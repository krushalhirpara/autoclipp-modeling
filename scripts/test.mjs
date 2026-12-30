import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import S3rver from "s3rver";
const projectId = "demo-autoclipp",
  base = "http://127.0.0.1:3100";
Object.assign(process.env, {
  FIREBASE_PROJECT_ID: projectId,
  AI_TEST_ONLY: "yes",
  GEMINI_API_KEY: "",
  OPENAI_API_KEY: "",
  AI_GENERATION_ENABLED: "false",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  NEXT_PUBLIC_APP_URL: base,
  APP_ORIGIN: base,
  R2_ENDPOINT: "http://127.0.0.1:4569",
  R2_BUCKET_NAME: "demo-bucket",
  R2_ACCESS_KEY_ID: "S3RVER",
  R2_SECRET_ACCESS_KEY: "S3RVER",
  R2_SIGNED_URL_EXPIRY: "15",
  STORAGE_QUOTA_MB: "1",
  TRIAL_CREDITS: "5",
});
const dir = ".local-tests/" + randomUUID();
mkdirSync(dir, { recursive: true });
const server = new S3rver({
  port: 4569,
  address: "127.0.0.1",
  silent: true,
  directory: dir,
  configureBuckets: [{ name: "demo-bucket" }],
});
// Let Chromium send the original file bytes to the local S3 endpoint.
server.middleware.unshift(async (ctx, next) => {
  if (ctx.get("origin") === base) {
    ctx.set("Access-Control-Allow-Origin", base);
    ctx.set("Access-Control-Allow-Methods", "PUT, GET, HEAD");
    ctx.set("Access-Control-Allow-Headers", "content-type");
    if (ctx.method === "OPTIONS") {
      ctx.status = 204;
      return;
    }
    delete ctx.req.headers.origin;
  }
  await next();
});
await server.run();
const rules = await initializeTestEnvironment({
  projectId,
  firestore: {
    host: "127.0.0.1",
    port: 8080,
    rules: readFileSync("firestore.rules", "utf8"),
  },
});
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", "3100", "-H", "127.0.0.1"],
  { stdio: "inherit" },
);
const app = initializeApp({ projectId }),
  db = getFirestore(app);
const email = randomUUID() + "@example.test",
  password = randomUUID();
async function auth(action, body) {
  const r = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:" +
      action +
      "?key=demo",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, returnSecureToken: true }),
    },
  );
  const d = await r.json();
  assert.ok(r.ok, d.error?.message);
  return d;
}
async function api(
  path,
  data,
  cookie = "",
  status = 200,
  method = data ? "POST" : "GET",
) {
  const res = await fetch(base + "/api/" + path, {
    method,
    headers: {
      cookie,
      origin: base,
      "x-autoclipp": "1",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  const j = await res.json();
  assert.equal(res.status, status, path + " " + res.status + " " + j.error);
  return path === "auth/session"
    ? res.headers.get("set-cookie").split(";")[0]
    : j.data;
}
const login = async (e = email, p = password) =>
  api("auth/session", {
    token: (await auth("signInWithPassword", { email: e, password: p }))
      .idToken,
  });
async function code(type, params) {
  await auth("sendOobCode", { requestType: type, ...params });
  const codes = await (
    await fetch(
      "http://127.0.0.1:9099/emulator/v1/projects/" + projectId + "/oobCodes",
    )
  ).json();
  return codes.oobCodes.find((c) => c.email === email && c.requestType === type)
    .oobCode;
}
try {
  await new Promise((r) => setTimeout(r, 2500));
  await api("dashboard", undefined, "", 401);
  assert.equal(
    (await fetch(base + "/api/auth/session", { method: "POST" })).status,
    403,
  );
  const { localId: uid, idToken } = await auth("signUp", { email, password });
  const google = await auth("signInWithIdp", {
    requestUri: "http://localhost",
    postBody: new URLSearchParams({
      providerId: "google.com",
      id_token: JSON.stringify({
        sub: randomUUID(),
        email: randomUUID() + "@example.test",
        email_verified: true,
      }),
    }).toString(),
  });
  await api("auth/session", { token: google.idToken });
  console.log("Emulated Google PASS");
  const first = await login();
  assert.equal((await api("dashboard", undefined, first)).balance, 0);
  await auth("update", { oobCode: await code("VERIFY_EMAIL", { idToken }) });
  const session = await login();
  await login();
  const dashboard = await api("dashboard", undefined, session);
  assert.equal(dashboard.balance, 5);
  assert.equal(dashboard.transactions.length, 1);
  await api("admin", undefined, session, 403);
  const other = randomUUID() + "@example.test";
  await auth("signUp", { email: other, password });
  const second = await login(other);
  const own = rules.authenticatedContext(uid).firestore();
  await assertSucceeds(getDoc(doc(own, "users", uid)));
  await assertFails(
    getDoc(doc(rules.unauthenticatedContext().firestore(), "users", uid)),
  );
  await assertFails(
    getDoc(
      doc(
        rules.authenticatedContext(uid).firestore(),
        "users",
        (await api("dashboard", undefined, second)).uid,
      ),
    ),
  );
  for (const c of ["users", "payments", "wallets", "assets", "settings"])
    await assertFails(setDoc(doc(own, c, uid), { role: "admin", balance: 99 }));
  console.log("Auth, trial, rules PASS");
  await getAuth(app).setCustomUserClaims(uid, { admin: true });
  const admin = await login();
  await api("admin", undefined, admin);
  const trySlug = "ai-virtual-try-on";
  const rule = db.doc("aiConfig/" + trySlug);
  await rule.delete();
  await db.doc("settings/aiWorker").delete();
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const p = await browser.newPage();
    await p.goto(base + "/login");
    const authToken = (await auth("signInWithPassword", { email, password }))
      .idToken;
    assert.equal(
      await p.evaluate(
        async (token) =>
          (
            await fetch("/api/auth/session", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-AutoClipp": "1",
              },
              body: JSON.stringify({ token }),
            })
          ).status,
        authToken,
      ),
      200,
    );
    await p.goto(base + "/tools/ai-virtual-try-on");
    await p
      .getByText("Generation is disabled for this tool.", { exact: true })
      .waitFor({ timeout: 15000 });
    const sizes = p.locator("select[name=size]");
    for (const value of ["512", "1K", "2K", "4K"]) {
      await sizes.selectOption(value);
      assert.equal(await sizes.inputValue(), value);
    }
    assert.ok(
      await p
        .getByRole("button", { name: "Generate", exact: true })
        .isDisabled(),
    );
    console.log(
      "Authenticated Virtual Try-On resolution selection and disabled gate PASS",
    );

    const config = {
      slug: trySlug,
      settings: {
        provider: "gemini",
        model: "gemini-3.1-flash-image",
        enabled: true,
        cost: 1,
        outputs: 1,
      },
      rules: { daily: 5, budget: 1, concurrent: 1 },
    };
    // Isolate the local daily usage fixture from previous worker tests.
    assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
    await db
      .doc("aiUsage/" + new Date().toISOString().slice(0, 10))
      .set({ estimatedMilliUSD: 0 });
    await api("ai/manage", config, admin);
    await db.doc("settings/aiWorker").set({ until: Date.now() + 120000 });
    await p.reload({ waitUntil: "networkidle" });
    const generate = p.getByRole("button", { name: "Generate", exact: true });
    const files = p.locator("input[type=file]");
    const uploads = [];
    p.on("response", async (response) => {
      if (response.url().endsWith("/complete-upload") && response.ok())
        uploads.push((await response.json()).data.assetId);
    });
    for (let i = 0; i < 2; i++)
      await files.nth(i).setInputFiles("public/" + i + ".webp");
    await p
      .getByText(/Upload successful/)
      .nth(1)
      .waitFor({ timeout: 18000 })
      .catch(async (e) => {
        console.log(
          await p.locator(".studio-input [role=status]").allTextContents(),
        );
        throw e;
      });
    assert.equal(await p.locator(".studio-input img").count(), 2);
    assert.ok(await generate.isDisabled());
    await p.getByRole("checkbox").check();
    await p
      .locator("button:enabled")
      .filter({ hasText: /^Generate$/ })
      .waitFor({ timeout: 6000 });
    assert.ok(await generate.isEnabled());
    for (const width of [320, 390, 768, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "studio width " + width,
      );
    }
    const result = p.waitForResponse(
      (r) => r.url().endsWith("/api/ai/generate"),
      { timeout: 8000 },
    );
    await generate.click();
    const res = await result;
    assert.equal(res.status(), 200);
    const job = (await res.json()).data.generationId;
    assert.equal((await api("credits", undefined, admin)).wallet.balance, 4);
    await api("ai/generations/" + job + "/cancel", {}, admin);
    assert.equal((await api("credits", undefined, admin)).wallet.balance, 5);
    await db.doc("settings/aiWorker").update({ cpu: true });
    for (const slug of [
      "background-remover",
      "product-photo-enhancer",
      "image-upscaler",
    ]) {
      await p.goto(base + "/tools/" + slug, { waitUntil: "networkidle" });
      await files.first().setInputFiles("public/0.webp");
      await p
        .getByText(/Upload successful/)
        .first()
        .waitFor({ timeout: 20000 });
      assert.equal(await p.locator(".studio-input img").count(), 1);
      assert.ok(await generate.isDisabled());
      await p.getByRole("checkbox").check();
      assert.ok(await generate.isEnabled(), slug);
      if (slug !== "image-upscaler") {
        const accepted = p.waitForResponse((r) =>
          r.url().endsWith("/api/ai/generate"),
        );
        await generate.click();
        const response = await accepted;
        assert.equal(response.status(), 200);
        await api(
          "ai/generations/" +
            (await response.json()).data.generationId +
            "/cancel",
          {},
          admin,
        );
      }
    }
    console.log("PASS local CPU controls, consent and admission");
    for (const asset of uploads)
      await api("storage/assets/" + asset, undefined, admin, 200, "DELETE");
    await db.doc("settings/aiWorker").delete();
    await rule.delete();
    console.log(
      "PASS two previews, consent, enabled Generate, queue, reserve, cancellation and refund",
    );
    for (const route of ["/dashboard", "/admin"]) {
      await p.goto(base + route);
      await p
        .getByText(
          route === "/dashboard" ? "Recent activity" : "Users and credits",
        )
        .first()
        .waitFor({ timeout: 7000 });
      for (const width of [320, 375, 390, 768, 1024, 1440, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          route + width,
        );
      }
    }
  } finally {
    await browser.close();
  }
  console.log("Protected screens PASS");
  await api("ai/providers/status", undefined, session, 403);
  await api("ai/providers/status", undefined, admin);
  const catalog = await api("ai/tools", undefined, admin);
  assert.equal(catalog.tools.length, 30);
  assert.ok(catalog.tools.every((t) => !t.available));
  const tryOn = catalog.tools.find((t) => t.slug === "ai-virtual-try-on");
  assert.deepEqual(tryOn.sizes, ["1K", "512", "2K", "4K"]);
  assert.ok(tryOn.reason);
  assert.deepEqual(
    catalog.tools.find((t) => t.slug === "ai-product-video").sizes,
    [],
  );
  console.log("AI admin, resolutions and disabled gates PASS");
  const adjustment = { uid, type: "deduct", amount: 4, key: randomUUID() };
  await Promise.all([1, 2].map(() => api("admin/credits", adjustment, admin)));
  assert.equal((await api("credits", undefined, admin)).wallet.balance, 1);
  await api("admin/credits", { ...adjustment, key: randomUUID() }, admin, 409);
  console.log("Admin, concurrent credits PASS");
  const file = readFileSync("public/0.webp");
  const sign = (bytes, status = 200) =>
    api(
      "storage/presign-upload",
      {
        assetType: "uploads",
        mimeType: "image/webp",
        originalFileName: "image.webp",
        fileSize: bytes,
        requestId: randomUUID(),
      },
      session,
      status,
    );
  await sign(1048577, 413);
  const abandoned = await sign(10);
  await new Promise((r) => setTimeout(r, 16500));
  assert.equal(
    (
      await fetch(abandoned.url, {
        method: "PUT",
        body: Buffer.alloc(10),
        headers: { "content-type": "image/webp" },
      })
    ).status,
    403,
  );
  await api(
    "storage/assets/" + abandoned.assetId,
    undefined,
    session,
    200,
    "DELETE",
  );
  console.log("Expiration and cancel PASS");
  for (const bytes of [Buffer.from("invalid"), file]) {
    const { assetId, url } = await sign(bytes.length);
    assert.equal(new URL(url).searchParams.get("X-Amz-Expires"), "15");
    const put = await fetch(url, {
      method: "PUT",
      body: bytes,
      headers: { "content-type": "image/webp" },
    });
    assert.equal(put.status, 200, "PUT " + put.status);
    await api(
      "storage/complete-upload",
      { assetId },
      session,
      bytes === file ? 200 : 400,
    );
    const path = "storage/assets/" + assetId;
    if (bytes === file) {
      await api(path, undefined, second, 404);
      await api(path, undefined, second, 404, "DELETE");
      for (const suffix of ["", "/download"]) {
        const { url } = await api(path + suffix, undefined, session);
        assert.deepEqual(
          Buffer.from(await (await fetch(url)).arrayBuffer()),
          file,
        );
      }
      assert.equal(
        (await api("storage/assets", undefined, session)).items.length,
        1,
      );
      await api(path, undefined, session, 200, "DELETE");
    }
    assert.equal((await db.doc("assets/" + assetId).get()).exists, false);
  }
  assert.equal((await api("dashboard", undefined, session)).used, 0);
  console.log("Private uploads, rejection, quota, downloads and deletion PASS");
  const newPassword = randomUUID();
  await auth("resetPassword", {
    oobCode: await code("PASSWORD_RESET", { email }),
    newPassword,
  });
  await api("auth/logout", {}, await login(email, newPassword));
  console.log("Password reset and logout PASS");
} finally {
  child.kill();
  await rules.cleanup();
  await db.terminate();
  await server.close();
}
