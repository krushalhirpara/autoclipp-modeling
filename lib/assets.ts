import "server-only";
import { z } from "zod";
import { schemas, upload, id } from "./schema";
import {
  recentDocs,
  doc,
  services,
  digest,
  now,
  fail,
  limit,
  log,
} from "./server";
import * as r from "./r2";
export const maxSize = () => limit("UPLOAD_MAX_MB", 20, 50) * 1048576;
export const quota = () => limit("STORAGE_QUOTA_MB", 500) * 1048576;
export async function authorize(uid: string, body: unknown) {
  const input = upload.parse(body);
  if (
    input.fileSize > maxSize() ||
    !input.originalFileName
      .toLowerCase()
      .replace(/\.jpg$/, ".jpeg")
      .endsWith("." + input.mimeType.slice(6))
  )
    fail("Invalid file size or extension");
  const assetId = crypto.randomUUID(),
    request = doc("uploadRequests", digest(uid + ":" + input.requestId)),
    ref = doc("assets", assetId),
    profile = doc("users", uid);
  const asset = schemas.assets.parse({
    ...input,
    userId: uid,
    assetId,
    projectId: null,
    generationId: null,
    bucketName: r.bucket(),
    objectKey: r.key(uid, input.assetType, assetId),
    width: 0,
    height: 0,
    uploadStatus: "pending",
    createdAt: now(),
    updatedAt: now(),
  });
  const url = await r.presign(asset);
  await services().db.runTransaction(async (t) => {
    const [user, prior] = await t.getAll(profile, request);
    if (prior.exists) fail("Duplicate request", 409);
    const pending = (user.get("pendingUploads") || 0) + 1,
      used = (user.get("storageBytes") || 0) + input.fileSize;
    if (pending > limit("MAX_CONCURRENT_UPLOADS", 3, 10))
      fail("Concurrent upload limit", 429);
    if (used > (user.get("quotaBytes") ?? quota()))
      fail("Storage quota exceeded", 413);
    t.update(profile, {
      pendingUploads: pending,
      storageBytes: used,
      updatedAt: now(),
    });
    t.create(request, { userId: uid, assetId, createdAt: now() });
    t.create(ref, asset);
  });
  return { assetId, url };
}
export async function owned(uid: string, key: string, admin = false) {
  const d = (await doc("assets", key).get()).data();
  if (!d || (!admin && d.userId !== uid)) fail("Asset not found", 404);
  const a = schemas.assets.parse(d);
  if (
    a.bucketName !== r.bucket() ||
    a.objectKey !==
      r.key(
        a.userId,
        a.assetType,
        key,
        a.generationId ?? a.projectId ?? undefined,
      )
  )
    fail("Storage configuration mismatch", 409);
  return a;
}
export async function erase(a: r.Asset, pendingOnly = false) {
  const ref = doc("assets", a.assetId),
    profile = doc("users", a.userId),
    db = services().db;
  const proceed = await db.runTransaction(async (t) => {
    const [d, p] = await t.getAll(ref, profile);
    if (!d.exists || (pendingOnly && d.get("uploadStatus") === "ready"))
      return false;
    if (d.get("uploadStatus") !== "deleting") {
      t.update(ref, { uploadStatus: "deleting", updatedAt: now() });
      if (p.get("photoURL") === a.assetId)
        t.update(profile, { photoURL: "", updatedAt: now() });
      if (d.get("uploadStatus") === "pending")
        t.update(profile, {
          pendingUploads: Math.max(0, (p.get("pendingUploads") || 0) - 1),
        });
    }
    return true;
  });
  if (!proceed) return;
  if (a.assetType === "generations" && a.generationId) {
    const job = doc("generations", a.generationId);
    if ((await job.get()).get("archiveSize")) {
      await r.remove(
        r.key(a.userId, "generations", "catalogue", a.generationId) + ".zip",
      );
      await db.runTransaction(async (tx) => {
        const [j, p] = await tx.getAll(job, profile);
        const size = j.get("archiveSize");
        if (size && j.get("userId") === a.userId) {
          tx.update(job, { archiveSize: 0 });
          tx.update(profile, {
            storageBytes: Math.max(0, p.get("storageBytes") - size),
            updatedAt: now(),
          });
        }
      });
    }
  }
  await Promise.all([
    r.remove(a.objectKey),
    r.remove(r.temporary(a)),
    ...(a.assetType === "generations"
      ? [".preview", ".thumb"].map((x) => r.remove(a.objectKey + x))
      : []),
  ]);
  await db.runTransaction(async (t) => {
    const [d, p] = await t.getAll(ref, profile);
    if (!d.exists) return;
    if (p.exists)
      t.update(profile, {
        storageBytes: Math.max(
          0,
          (p.get("storageBytes") || 0) - (a.storageSize ?? a.fileSize),
        ),
        updatedAt: now(),
      });
    t.delete(ref);
    log(t, a.userId, "Deleted image", "assets", a.assetId);
  });
}
export async function complete(a: r.Asset) {
  if (a.uploadStatus === "ready") return { assetId: a.assetId };
  if (a.uploadStatus !== "pending") fail("Upload unavailable", 409);
  let image;
  try {
    image = await r.verify(a);
  } catch (e) {
    await erase(a, true);
    throw e;
  }
  const { bytes, width, height } = image;
  await r.put(a.objectKey, bytes, a.mimeType);
  const profile = doc("users", a.userId),
    ref = doc("assets", a.assetId);
  const old = await services().db.runTransaction(async (t) => {
    const [d, p] = await t.getAll(ref, profile);
    if (!d.exists || d.get("uploadStatus") === "deleting") return null;
    if (d.get("uploadStatus") === "ready") return "";
    const avatar = a.assetType === "avatars";
    t.update(ref, { width, height, uploadStatus: "ready", updatedAt: now() });
    t.update(profile, {
      pendingUploads: Math.max(0, (p.get("pendingUploads") || 0) - 1),
      updatedAt: now(),
      ...(avatar ? { photoURL: a.assetId } : {}),
    });
    log(t, a.userId, "Uploaded " + a.originalFileName, "assets", a.assetId);
    return avatar ? p.get("photoURL") : "";
  });
  if (old === null) {
    await r.remove(a.objectKey);
    fail("Upload cancelled", 409);
  }
  await r.remove(r.temporary(a));
  if (old && old !== a.assetId) {
    const prior = await owned(a.userId, old);
    if (prior.assetType === "avatars") await erase(prior);
  }
  return { assetId: a.assetId };
}
export async function list(uid: string, url: URL) {
  const type = z
    .enum([
      "uploads",
      "avatars",
      "textile-designs",
      "model-images",
      "catalogues",
      "generations",
    ])
    .optional()
    .parse(url.searchParams.get("type") || undefined);
  let q = services()
    .db.collection("assets")
    .where("userId", "==", uid)
    .where("uploadStatus", "==", "ready");
  if (type) q = q.where("assetType", "==", type);
  let after;
  const cursor = url.searchParams.get("cursor");
  if (cursor) {
    const s = await doc("assets", id.parse(cursor)).get();
    if (s.get("userId") !== uid) fail("Invalid cursor");
    after = s;
  }
  const rows = await recentDocs(q, 13, after);
  return {
    items: rows.slice(0, 12).map((d) => {
      const a = d.data();
      return {
        assetId: d.id,
        originalFileName: a.originalFileName,
        width: a.width,
        height: a.height,
        fileSize: a.fileSize,
        createdAt: a.createdAt.toMillis(),
      };
    }),
    cursor: rows.length > 12 ? rows[11].id : null,
  };
}
