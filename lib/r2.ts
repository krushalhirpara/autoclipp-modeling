import "server-only";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from "sharp";
import { fail, limit } from "./server";
import { id, type Database } from "./schema";
export type Asset = Database["assets"];
export function key(
  uid: string,
  folder:
    | Asset["assetType"]
    | "temporary"
    | "generations"
    | "projects"
    | "videos"
    | "exports",
  assetId: string,
  parent?: string,
) {
  return [
    "users",
    id.parse(uid),
    folder,
    ...(["generations", "projects"].includes(folder) ? [id.parse(parent)] : []),
    id.parse(assetId),
  ].join("/");
}
export const bucket = () => process.env.R2_BUCKET_NAME || "autoclipp-storage";
export const expiry = () => limit("R2_SIGNED_URL_EXPIRY", 300, 900);
let client: S3Client;
function r2() {
  const {
    CLOUDFLARE_ACCOUNT_ID: account,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env;
  const endpoint =
    process.env.R2_ENDPOINT ||
    "https://" + account + ".r2.cloudflarestorage.com";
  const local =
    process.env.FIREBASE_PROJECT_ID?.startsWith("demo-") &&
    endpoint === "http://127.0.0.1:4569";
  if (
    !accessKeyId ||
    !secretAccessKey ||
    (!local && (!account || new URL(endpoint).protocol !== "https:"))
  )
    fail("R2 configuration required", 503);
  return (client ??= new S3Client({
    endpoint,
    region: process.env.R2_REGION || "auto",
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  }));
}
const params = (Key: string) => ({ Bucket: bucket(), Key });
export const temporary = (a: Asset) => key(a.userId, "temporary", a.assetId);
export const presign = (a: Asset) =>
  getSignedUrl(
    r2(),
    new PutObjectCommand({
      ...params(temporary(a)),
      ContentType: a.mimeType,
      ContentLength: a.fileSize,
    }),
    {
      expiresIn: expiry(),
      signableHeaders: new Set(["content-type", "content-length"]),
    },
  );
export const signed = (a: Asset, download = false) =>
  getSignedUrl(
    r2(),
    new GetObjectCommand({
      ...params(a.objectKey),
      ResponseContentDisposition: download ? "attachment" : "inline",
      ResponseCacheControl: "private, no-store",
    }),
    { expiresIn: expiry() },
  );
export const metadata = (k: string) =>
  r2().send(new HeadObjectCommand(params(k)));
export const exists = (k: string) =>
  metadata(k)
    .then(() => true)
    .catch((e) => {
      if (e.$metadata?.httpStatusCode === 404) return false;
      throw e;
    });
export const remove = (k: string) =>
  r2().send(new DeleteObjectCommand(params(k)));
export const download = (k: string) =>
  r2().send(new GetObjectCommand(params(k)));
export const put = (k: string, Body: Buffer, ContentType: string) =>
  r2().send(new PutObjectCommand({ ...params(k), ContentType, Body }));
export async function verify(a: Asset) {
  const k = temporary(a),
    head = await metadata(k);
  if (head.ContentLength !== a.fileSize || head.ContentType !== a.mimeType)
    fail("File metadata mismatch");
  const response = await download(k);
  if (!response.Body || response.ContentLength !== a.fileSize)
    fail("Size mismatch");
  const bytes = Buffer.from(await response.Body.transformToByteArray());
  const image = sharp(bytes, { limitInputPixels: 25000000, failOn: "warning" });
  const info = await image
    .metadata()
    .catch(() => fail("Invalid image signature"));
  if (
    "image/" + info.format !== a.mimeType ||
    info.width > 10000 ||
    info.height > 10000 ||
    (info.pages || 1) > 1
  )
    fail("Unsupported image or dimensions");
  await image
    .resize(16, 16)
    .raw()
    .toBuffer()
    .catch(() => fail("Corrupt image"));
  return { bytes, width: info.width, height: info.height };
}

export const catalogueLink = (uid: string, jid: string) =>
  getSignedUrl(
    r2(),
    new GetObjectCommand({
      ...params(key(uid, "generations", "catalogue", jid) + ".zip"),
      ResponseContentDisposition: "attachment; filename=catalogue.zip",
    }),
    { expiresIn: expiry() },
  );
