import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { doc, services, now } from "../lib/server";
import { submit, settle, aiRoute } from "../lib/jobs";
import { heartbeat, work } from "../lib/worker";
import { owned, erase } from "../lib/assets";
import * as r from "../lib/r2";
import { providers } from "../lib/registry";
async function test() {
  Object.assign(process.env, {
    FIREBASE_PROJECT_ID: "demo-autoclipp",
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
    AI_TEST_ONLY: "yes",
    R2_ENDPOINT: "http://127.0.0.1:4569",
    R2_ACCESS_KEY_ID: "S3RVER",
    R2_SECRET_ACCESS_KEY: "S3RVER",
    R2_BUCKET_NAME: "demo-bucket",
  });
  const S3 = createRequire(process.cwd() + "/package.json")("s3rver");
  const directory = ".local-tests/" + randomUUID();
  mkdirSync(directory, { recursive: true });
  const mock = new S3({
    port: 4569,
    address: "127.0.0.1",
    silent: true,
    directory,
    configureBuckets: [{ name: "demo-bucket" }],
  });
  await mock.run();
  const db = services().db;
  try {
    const uid = randomUUID(),
      wallet = doc("wallets", uid),
      toolId = "ai-design-studio";
    await doc("users", uid).set({
      emailVerified: true,
      accountStatus: "active",
    });
    await wallet.set({ balance: 5, totalUsed: 0, totalRefunded: 0 });
    const { verifyBilling, verificationError } =
      await import("../lib/gemini-check");
    assert.equal(
      verificationError("apikeys.googleapis.com", {
        reason: "SERVICE_DISABLED",
        metadata: { consumer: "projects/123" },
      }),
      "apikeys.googleapis.com disabled in projects/123",
    );
    assert.equal(
      verificationError("apikeys.googleapis.com", {
        reason: "SERVICE_DISABLED",
        metadata: { consumer: "invalid" },
      }),
      "permission or service unavailable",
    );
    const billing = { projectId: "owner", billingEnabled: false };
    assert.equal(verifyBilling("123", billing, "owner", "123").ready, true);
    assert.equal(verifyBilling("123", billing, "owner").canPin, true);
    for (const details of [
      {},
      { ...billing, projectId: "another" },
      { ...billing, billingEnabled: true },
      { ...billing, billingAccountName: "linked" },
    ]) {
      assert.equal(verifyBilling("123", details, "owner", "123").ready, false);
      assert.ok(!verifyBilling("123", details, "owner").canPin);
    }
    assert.equal(verifyBilling("123", billing, "owner", "456").ready, false);
    console.log("PASS cross-project billing and number verification");
    const { writeCopy, finishCopy } = await import("../lib/free-text");
    const textUid = randomUUID(),
      textId = randomUUID(),
      credit = doc("wallets", textUid);
    await credit.set({ balance: 2, totalUsed: 0, totalRefunded: 0 });
    const copy = {
      key: randomUUID(),
      mode: "Prompt",
      brief: "Blue cotton",
      consent: true,
    };
    await assert.rejects(writeCopy(textUid, { ...copy, consent: false }));
    await assert.rejects(
      writeCopy(textUid, { ...copy, mode: "Image analysis" }),
      /photo/,
    );
    const cooldown = doc("settings", "freeTextCooldown");
    await cooldown.set({ until: Date.now() + 30000 });
    try {
      await assert.rejects(writeCopy(textUid, copy), /quota/);
    } finally {
      await cooldown.delete();
    }
    await assert.rejects(writeCopy(textUid, copy), /Gemini/);
    assert.equal((await credit.get()).get("balance"), 2);
    const record = doc("textGenerations", textId);
    await record.create({
      userId: textUid,
      mode: "Prompt",
      status: "processing",
      createdAt: now(),
    });
    await assert.rejects(finishCopy(uid, textId, "test"), /owner/);
    await Promise.all([
      finishCopy(textUid, textId, "test fixture"),
      finishCopy(textUid, textId, "test fixture"),
    ]);
    assert.equal((await credit.get()).get("balance"), 1);
    const history = await aiRoute(
      "GET ai/copy",
      ["ai", "copy"],
      textUid,
      true,
      false,
      async () => ({}),
    );
    assert.deepEqual(history, [
      { id: textId, mode: "Prompt", text: "test fixture" },
    ]);
    console.log(
      "PASS free-tier gate, quota, consent, ownership, text history and single debit",
    );
    await doc("aiConfig", toolId).set({
      provider: "gemini",
      model: providers.gemini.model,
      cost: 1,
      outputs: 4,
      enabled: true,
    });
    const caps = doc("settings", "aiLimits");
    await caps.set({ daily: 30, budget: 10000, concurrent: 1 });
    await heartbeat();
    const spec = {
      toolId,
      key: randomUUID(),
      inputAssetIds: [],
      consent: true,
      unitCredits: 1,
      prompt: "flower",
      options: {},
      views: [],
      requestedResolution: "1K",
      aspectRatio: "1:1",
      requestedOutputs: 2,
    };
    const send = (patch = {}) =>
      submit(uid, { ...spec, key: randomUUID(), ...patch });
    const balance = async () => (await wallet.get()).get("balance");
    await assert.rejects(send({ consent: false }));
    await assert.rejects(send({ inputAssetIds: ["not-owned"] }));
    const [a, b] = await Promise.all([submit(uid, spec), submit(uid, spec)]);
    assert.equal(a.generationId, b.generationId);
    assert.equal(await balance(), 3);
    await assert.rejects(send(), /limit/);
    let calls = 0;
    async function adapter() {
      if (++calls === 2) throw Error("mock");
      return {
        bytes: readFileSync("public/0.webp"),
        requestId: "test",
        actualCost: 0,
      };
    }
    await Promise.all([
      work(a.generationId, adapter),
      work(b.generationId, adapter),
    ]);
    const job = await doc("generations", a.generationId).get();
    assert.equal(calls, 2);
    assert.equal(job.get("status"), "partially_completed");
    assert.equal(await balance(), 4);
    const asset = await owned(uid, job.get("outputAssetIds")[0]);
    assert.equal(await r.exists(asset.objectKey), true);
    await assert.rejects(owned("other", asset.assetId));
    await assert.rejects(
      aiRoute(
        "GET ai/generations/" + a.generationId,
        ["ai", "generations", a.generationId],
        "other",
        true,
        false,
        async () => ({}),
      ),
    );
    await erase(asset);
    const timeout = await send();
    await work(timeout.generationId, async () => {
      throw new DOMException("test", "TimeoutError");
    });
    assert.equal(
      (await doc("generations", timeout.generationId).get()).get("errorCode"),
      "TIMEOUT",
    );
    assert.equal(await balance(), 4);
    const cancel = await send();
    await settle(cancel.generationId, "CANCELLED", true);
    await settle(cancel.generationId, null);
    assert.equal(await balance(), 4);
    const complete = await send({ requestedOutputs: 1 });
    await work(complete.generationId, adapter);
    assert.equal(
      (await doc("generations", complete.generationId).get()).get("status"),
      "completed",
    );
    assert.equal(await balance(), 3);
    await assert.rejects(send({ requestedOutputs: 4 }), /limit|Insufficient/);

    const source = (await doc("generations", complete.generationId).get()).get(
      "outputAssetIds",
    )[0];
    const cat = "ai-catalogue-generator";
    await doc("aiConfig", cat).set(
      (await doc("aiConfig", toolId).get()).data()!,
    );
    await assert.rejects(
      send({ toolId: cat, views: ["Front", "Back"], inputAssetIds: [source] }),
    );
    const interrupted = await send({ requestedOutputs: 1 });
    await doc("generations", interrupted.generationId).update({
      status: "processing",
    });
    const priorCalls = calls;
    await work(interrupted.generationId, adapter);
    assert.equal(calls, priorCalls);
    assert.equal(await balance(), 3);
    const catalogue = await send({
      toolId: cat,
      views: ["Front", "Detail"],
      inputAssetIds: [source],
    });
    await work(catalogue.generationId, adapter);
    const done = await doc("generations", catalogue.generationId).get();
    assert.ok(done.get("archiveSize") > 0);
    const path = "ai/generations/" + catalogue.generationId + "/archive";
    const zip = (await aiRoute(
      "GET " + path,
      path.split("/"),
      uid,
      true,
      false,
      async () => ({}),
    )) as { url: string };
    const response = await fetch(zip.url);
    assert.equal(response.status, 200);
    const content = Buffer.from(await response.arrayBuffer());
    assert.equal(content.readUInt16BE(0), 0x504b);
    await erase(await owned(uid, done.get("outputAssetIds")[0]));
    assert.equal((await fetch(zip.url)).status, 404);
    console.log(
      "PASS interrupted claim, reference input, catalogue ZIP, removal",
    );
    await caps.update({ budget: 0 });
    await assert.rejects(send(), /limit/);
    if (process.env.TEST_CPU === "yes") {
      process.env.LOCAL_CPU_ENABLED = "true";
      await heartbeat();
      await caps.update({ budget: 10000 });
      const { render } = await import("../lib/provider");
      const local = await send({
        toolId: "product-photo-enhancer",
        requestedResolution: "Auto",
        aspectRatio: "Source",
        inputAssetIds: [source],
        requestedOutputs: 1,
        options: { Operation: "Compress" },
        prompt: "",
      });
      await work(local.generationId, (r) => render(r));
      const row = await doc("generations", local.generationId).get();
      assert.equal(row.get("status"), "completed");
      const saved = await owned(uid, row.get("outputAssetIds")[0]);
      assert.equal(saved.mimeType, "image/jpeg");
      assert.equal(
        (await r.download(saved.objectKey)).ContentLength,
        saved.fileSize,
      );
      assert.equal(await balance(), 0);
      console.log("PASS CPU job, JPEG download, history, balance");
    }
    console.log(
      "PASS duplicate submit, concurrent claim, consent, limits, storage, partial, timeout, cancellation, capture, refund, isolation and budget",
    );
  } finally {
    await mock.close();
    await db.terminate();
  }
}
test().catch((e) => {
  console.error(e.name, e.code, e.message?.slice(0, 150));
  process.exitCode = 1;
});
