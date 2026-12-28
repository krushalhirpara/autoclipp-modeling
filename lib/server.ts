import "server-only";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import {
  getFirestore,
  FieldValue,
  type Transaction,
} from "firebase-admin/firestore";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { id, schemas, type Database } from "./schema";
export function fail(message: string, status = 400): never {
  throw Object.assign(new Error(message), { http: status });
}
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const now = () => FieldValue.serverTimestamp();
export function limit(key: string, fallback: number, max = 1000000) {
  return z.coerce
    .number()
    .int()
    .positive()
    .max(max)
    .parse(process.env[key] || fallback);
}
export function services() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL,
    privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const demo =
    projectId?.startsWith("demo-") &&
    process.env.FIRESTORE_EMULATOR_HOST &&
    process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (!projectId || (!demo && (!privateKey || !clientEmail)))
    fail("Firebase configuration required", 503);
  const app =
    getApps()[0] ??
    initializeApp({
      projectId,
      ...(demo
        ? {}
        : { credential: cert({ projectId, clientEmail, privateKey }) }),
    });
  return { auth: getAuth(app), db: getFirestore(app) };
}
export const doc = (collection: string, key: string) =>
  services().db.collection(collection).doc(id.parse(key));
export function log(
  tx: Transaction,
  userId: string,
  action: string,
  resourceType: string,
  resourceId: string,
) {
  tx.create(
    services().db.collection("activityLogs").doc(),
    schemas.activityLogs.parse({
      userId,
      action,
      resourceType,
      resourceId,
      createdAt: now(),
    }),
  );
}
export const cookieName =
  process.env.NODE_ENV === "production" ? "__Host-autoclipp" : "autoclipp";
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
  maxAge: 432000,
};
export async function identity(admin = false) {
  const raw = (await cookies()).get(cookieName)?.value;
  if (!raw) fail("Sign in required", 401);
  const { auth } = services();
  const token = await auth
    .verifySessionCookie(raw, true)
    .catch(() => fail("Session expired", 401));
  const uid = id.parse(token.uid);
  const profile = (await doc("users", uid).get()).data();
  if (profile?.accountStatus !== "active") fail("Account unavailable", 403);
  const isAdmin =
    token.admin === true &&
    token.email_verified === true &&
    (await auth.getUser(uid)).customClaims?.admin === true;
  if (admin && !isAdmin) fail("Administrator required", 403);
  return { uid, isAdmin, profile, verified: !!token.email_verified };
}
export async function throttle(uid: string, scope: string, max: number) {
  const ref = doc("limits", digest(uid + ":" + scope));
  await services().db.runTransaction(async (t) => {
    const d = (await t.get(ref)).data(),
      minute = Math.floor(Date.now() / 60000);
    const count = d?.minute === minute ? d.count + 1 : 1;
    if (count > max) fail("Rate limit reached", 429);
    t.set(ref, { count, minute });
  });
}
export async function initialize(token: DecodedIdToken) {
  const { db, auth } = services(),
    uid = id.parse(token.uid),
    user = await auth.getUser(uid);
  const amount = z.coerce
    .number()
    .int()
    .min(0)
    .max(10000)
    .parse(process.env.TRIAL_CREDITS || 5);
  const profile = doc("users", uid),
    wallet = doc("wallets", uid),
    trial = doc("creditTransactions", digest(uid + ":trial"));
  await db.runTransaction(async (t) => {
    const [p, w, r] = await t.getAll(profile, wallet, trial);
    if (p.exists && p.get("accountStatus") !== "active")
      fail("Disabled account", 403);
    const at = now(),
      verified = user.emailVerified && !!token.email_verified;
    t.set(
      profile,
      schemas.users.parse({
        uid,
        fullName:
          p.get("fullName") ||
          user.displayName ||
          user.email?.split("@")[0] ||
          "Member",
        email: user.email || "",
        emailVerified: verified,
        photoURL: p.get("photoURL") || "",
        role: user.customClaims?.admin ? "admin" : "user",
        accountStatus: "active",
        createdAt: p.get("createdAt") || at,
        updatedAt: at,
        lastLoginAt: at,
      }),
      { merge: true },
    );
    const balance = w.get("balance") ?? 0,
      grant = verified && !r.exists && amount > 0;
    if (!w.exists || grant)
      t.set(
        wallet,
        schemas.wallets.parse({
          userId: uid,
          totalPurchased: 0,
          totalUsed: 0,
          totalRefunded: 0,
          ...w.data(),
          balance: balance + (grant ? amount : 0),
          updatedAt: at,
        }),
      );
    if (grant)
      t.create(
        trial,
        schemas.creditTransactions.parse({
          userId: uid,
          transactionId: trial.id,
          transactionType: "trial",
          amount,
          balanceBefore: balance,
          balanceAfter: balance + amount,
          description: "Verified trial",
          referenceId: uid,
          idempotencyKey: "trial",
          createdAt: at,
        }),
      );
    log(t, uid, "Signed in", "users", uid);
  });
}
type Operation = Exclude<
  Database["creditTransactions"]["transactionType"],
  "trial"
>;
export async function credit(
  uid: string,
  type: Operation,
  amount: number,
  key: string,
  referenceId = "",
  actor = "system",
) {
  z.int().positive().parse(amount);
  id.parse(key);
  const ref = doc("creditTransactions", digest(uid + ":op:" + key)),
    wallet = doc("wallets", uid);
  return services().db.runTransaction(async (t) => {
    const [prior, w] = await t.getAll(ref, wallet);
    if (prior.exists) {
      if (
        prior.get("amount") !== amount ||
        prior.get("transactionType") !== type ||
        prior.get("referenceId") !== referenceId
      )
        fail("Operation conflict", 409);
      return ref.id;
    }
    const data = schemas.wallets.parse(w.data());
    if (type === "refund" || type === "capture") {
      const source = doc("creditTransactions", referenceId),
        s = await t.get(source);
      if (
        s.get("userId") !== uid ||
        s.get("amount") !== amount ||
        s.get("settled") ||
        !(
          type === "refund" ? ["reserve", "deduct", "capture"] : ["reserve"]
        ).includes(s.get("transactionType"))
      )
        fail("Invalid settlement", 409);
      t.update(source, { settled: true });
      if (type === "refund" && s.get("transactionType") !== "reserve")
        data.totalUsed -= amount;
    }
    const balanceBefore = data.balance;
    data.balance +=
      type === "capture"
        ? 0
        : ["refund", "add"].includes(type)
          ? amount
          : -amount;
    if (data.balance < 0) fail("Insufficient credits", 409);
    if (type === "add") data.totalPurchased += amount;
    if (type === "refund") data.totalRefunded += amount;
    if (type === "deduct" || type === "capture") data.totalUsed += amount;
    t.set(wallet, schemas.wallets.parse({ ...data, updatedAt: now() }));
    t.create(
      ref,
      schemas.creditTransactions.parse({
        userId: uid,
        transactionId: ref.id,
        transactionType: type,
        amount,
        balanceBefore,
        balanceAfter: data.balance,
        description: type + " by " + actor,
        referenceId,
        idempotencyKey: key,
        createdAt: now(),
      }),
    );
    log(t, uid, type, "creditTransactions", ref.id);
    return ref.id;
  });
}

export async function recentDocs(
  query: import("firebase-admin/firestore").Query,
  limit: number,
  cursor?: import("firebase-admin/firestore").DocumentSnapshot,
) {
  try {
    const ordered = query.orderBy("createdAt", "desc");
    return (
      await (cursor ? ordered.startAfter(cursor) : ordered).limit(limit).get()
    ).docs;
  } catch (err) {
    if ((err as { code: number }).code !== 9) throw err;
    // Only while composite indexes are unavailable. Bound the fallback read cost.
    const rows = (await query.limit(501).get()).docs;
    if (rows.length > 500) fail("Firestore index required", 503);
    rows.sort(
      (a, b) =>
        b.get("createdAt").toMillis() - a.get("createdAt").toMillis() ||
        b.id.localeCompare(a.id),
    );
    const start = cursor ? rows.findIndex((d) => d.id === cursor.id) + 1 : 0;
    return rows.slice(start, start + limit);
  }
}
