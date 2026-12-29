import { aiRoute } from "@/lib/jobs";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { id, schemas } from "@/lib/schema";
import {
  recentDocs,
  identity,
  doc,
  fail,
  services,
  throttle,
  credit,
  initialize,
  now,
  cookieName,
  cookieOptions,
} from "@/lib/server";
import {
  authorize,
  complete,
  erase,
  owned,
  list,
  maxSize,
  quota,
} from "@/lib/assets";
import { signed } from "@/lib/r2";
import { AggregateField } from "firebase-admin/firestore";
const ok = (data: unknown) =>
  NextResponse.json(
    { data },
    { headers: { "Cache-Control": "private, no-store" } },
  );
async function handle(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await params,
      route = req.method + " " + path.join("/"),
      jar = await cookies();
    if (
      req.method !== "GET" &&
      (req.headers.get("origin") !==
        new URL(
          process.env.APP_ORIGIN ||
            process.env.NEXT_PUBLIC_APP_URL ||
            "http://localhost:3000",
        ).origin ||
        req.headers.get("x-autoclipp") !== "1")
    )
      fail("Invalid origin", 403);
    if (Number(req.headers.get("content-length")) > 16384)
      fail("Body too large", 413);
    const body = async () => {
      if (!req.headers.get("content-type")?.startsWith("application/json"))
        fail("Expected JSON");
      return req.json().catch(() => fail("Invalid JSON"));
    };
    if (route === "POST auth/logout") {
      jar.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
      return ok(true);
    }
    if (route === "POST auth/session") {
      const { auth } = services();
      const { token } = z
        .object({ token: z.string().max(12000) })
        .parse(await body());
      const decoded = await auth
        .verifyIdToken(token, true)
        .catch(() => fail("Invalid login", 401));
      if (Date.now() / 1000 - decoded.auth_time > 300)
        fail("Sign in again", 401);
      await throttle(decoded.uid, "session", 10);
      await initialize(decoded);
      const session = await auth.createSessionCookie(token, {
        expiresIn: cookieOptions.maxAge * 1000,
      });
      jar.set(cookieName, session, cookieOptions);
      return ok(true);
    }
    if (route === "GET session") {
      const user = await identity().catch(() => null);
      return ok(
        user
          ? {
              name: user.profile.fullName,
              balance: (await doc("wallets", user.uid).get()).get("balance"),
            }
          : null,
      );
    }
    const { uid, profile, verified, isAdmin } = await identity(
      path[0] === "admin",
    );
    const { db } = services();
    if (req.method !== "GET") await throttle(uid, "writes", 60);
    if (path[0] === "ai")
      return ok(await aiRoute(route, path, uid, verified, isAdmin, body));
    const recent = async (c: string) =>
      (await recentDocs(db.collection(c).where("userId", "==", uid), 25)).map(
        (d) => ({
          ...d.data(),
          createdAt: d.get("createdAt").toMillis(),
        }),
      );
    if (route === "GET credits")
      return ok({
        wallet: (await doc("wallets", uid).get()).data(),
        transactions: await recent("creditTransactions"),
      });
    if (route === "GET dashboard") {
      const count = async (c: string) =>
        (await db.collection(c).where("userId", "==", uid).count().get()).data()
          .count;
      const [
        projects,
        generations,
        images,
        activity,
        history,
        billing,
        saved,
        transactions,
        wallet,
      ] = await Promise.all([
        count("projects"),
        count("generations"),
        db
          .collection("assets")
          .where("userId", "==", uid)
          .where("uploadStatus", "==", "ready")
          .count()
          .get(),
        recent("activityLogs"),
        recent("generations"),
        recent("payments"),
        recent("projects"),
        recent("creditTransactions"),
        doc("wallets", uid).get(),
      ]);
      return ok({
        uid,
        isAdmin,
        verified,
        name: profile.fullName,
        email: profile.email,
        photo: profile.photoURL,
        balance: wallet.get("balance"),
        projects,
        generations,
        images: images.data().count,
        used: profile.storageBytes || 0,
        quota: profile.quotaBytes ?? quota(),
        max: maxSize(),
        activity,
        history,
        billing,
        saved,
        transactions,
      });
    }
    if (route === "POST profile") {
      const fullName = z
        .string()
        .trim()
        .min(1)
        .max(80)
        .parse((await body())?.fullName);
      await doc("users", uid).update({ fullName, updatedAt: now() });
      return ok(true);
    }
    if (route === "POST profile/delete") {
      if (!verified) fail("Verify your email first", 403);
      await doc("supportTickets", "delete_" + uid).set(
        schemas.supportTickets.parse({
          userId: uid,
          subject: "Account deletion request",
          message: "Confirm identity before removal",
          status: "open",
          createdAt: now(),
          updatedAt: now(),
        }),
      );
      return ok(true);
    }
    if (route === "GET admin") {
      const count = async (c: string) =>
        (await db.collection(c).count().get()).data().count;
      const [users, projects, generations, storage, people, assets] =
        await Promise.all([
          count("users"),
          count("projects"),
          count("generations"),
          db
            .collection("users")
            .aggregate({ bytes: AggregateField.sum("storageBytes") })
            .get(),
          db.collection("users").limit(100).get(),
          db
            .collection("assets")
            .where("uploadStatus", "==", "ready")
            .limit(100)
            .get(),
        ]);
      return ok({
        users,
        projects,
        generations,
        storage: storage.data().bytes,
        people: people.docs.map((d) => ({
          uid: d.id,
          email: d.get("email"),
          status: d.get("accountStatus"),
        })),
        assets: assets.docs.map((d) => ({
          id: d.id,
          name: d.get("originalFileName"),
          uid: d.get("userId"),
        })),
      });
    }
    if (route === "POST admin/credits") {
      const b = z
        .object({
          uid: id,
          amount: z.int().positive(),
          type: z.enum(["add", "deduct"]),
          key: z.uuid(),
        })
        .parse(await body());
      return ok(await credit(b.uid, b.type, b.amount, b.key, "", uid));
    }
    if (route === "POST admin/status") {
      const b = z
        .object({ uid: id, status: z.enum(["active", "disabled"]) })
        .parse(await body());
      if (
        b.uid === uid ||
        (await services().auth.getUser(b.uid)).customClaims?.admin
      )
        fail("Protected account", 403);
      await doc("users", b.uid).update({
        accountStatus: b.status,
        updatedAt: now(),
      });
      if (b.status === "disabled")
        await services().auth.revokeRefreshTokens(b.uid);
      return ok(true);
    }
    if (route === "GET storage/assets") return ok(await list(uid, req.nextUrl));
    if (route === "POST storage/presign-upload") {
      if (!verified) fail("Verify email and sign in again", 403);
      await throttle(uid, "upload", 12);
      return ok(await authorize(uid, await body()));
    }
    if (route === "POST storage/complete-upload")
      return ok(
        await complete(await owned(uid, id.parse((await body())?.assetId))),
      );
    if (
      path[0] === "admin" &&
      path[1] === "assets" &&
      path.length === 3 &&
      req.method === "DELETE"
    ) {
      await erase(await owned(uid, path[2], true));
      return ok(true);
    }
    if (path[0] === "storage" && path[1] === "assets" && path.length >= 3) {
      const a = await owned(uid, path[2]);
      if (req.method === "DELETE" && path.length === 3) {
        await erase(a);
        return ok(true);
      }
      if (
        req.method === "GET" &&
        a.uploadStatus === "ready" &&
        (path.length === 3 || (path.length === 4 && path[3] === "download"))
      ) {
        await throttle(uid, "links", 150);
        return ok({
          url: await signed(a, path.length === 4),
          width: a.width,
          height: a.height,
          fileSize: a.fileSize,
        });
      }
    }
    fail("Not found", 404);
  } catch (e) {
    const err = e as Error & { http?: number };
    const status = err.http || (e instanceof z.ZodError ? 400 : 503);
    return NextResponse.json(
      {
        error: err.http
          ? err.message
          : status === 400
            ? "Invalid fields"
            : "Service unavailable",
        code: status,
      },
      { status },
    );
  }
}
export { handle as GET, handle as POST, handle as DELETE };
