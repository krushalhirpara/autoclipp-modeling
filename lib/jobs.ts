import { catalogueLink } from "./r2";
import "server-only";
import { z } from "zod";
import { type Transaction, type DocumentData } from "firebase-admin/firestore";
import {
  doc,
  services,
  digest,
  now,
  fail,
  limit,
  log,
  recentDocs,
  throttle,
} from "./server";
import { id, schemas } from "./schema";
import { configured } from "./provider";
import {
  estimate,
  providers,
  registry,
  views,
  type Provider,
} from "./registry";
export const settings = z.object({
  provider: z.enum(["gemini", "openai", "local"]),
  model: z.enum(["cpu-v1", "gemini-3.1-flash-image", "gpt-image-2.6-sunburst"]),
  enabled: z.boolean(),
  cost: z.int().min(1).max(1000),
  outputs: z.int().min(1).max(4),
});
export const caps = z.object({
  daily: z.int().min(0).max(100000),
  budget: z.number().min(0).max(100000),
  concurrent: z.int().min(1).max(10),
});
export const input = z.strictObject({
  key: z.uuid(),
  toolId: id,
  inputAssetIds: z.array(id).max(4),
  prompt: z.string().trim().max(1200),
  options: z.record(z.string().max(48), z.string().max(120)),
  views: z.array(z.enum(views as [string, ...string[]])).max(4),
  aspectRatio: z.string().max(8),
  requestedResolution: z.string().max(4),
  requestedOutputs: z.int().min(1).max(4),
  consent: z.literal(true),
  unitCredits: z.int().positive(),
});
export type Spec = z.infer<typeof input>;
export const findTool = (slug: string) =>
  registry.find((t) => t.slug === slug) ?? fail("Unknown tool", 404);
const demo = () =>
  process.env.FIREBASE_PROJECT_ID === "demo-autoclipp" &&
  process.env.FIRESTORE_EMULATOR_HOST === "127.0.0.1:8080" &&
  process.env.AI_TEST_ONLY === "yes";
export function ready(provider: Provider, model: string) {
  if (!demo())
    return (
      provider === "local" &&
      model === "cpu-v1" &&
      configured(provider) &&
      process.env.LOCAL_CPU_ENABLED === "true"
    );
  return providers[provider].model === model;
}
export function config(slug: string, data?: DocumentData) {
  const tool = findTool(slug),
    provider: Provider =
      process.env.AI_DEFAULT_PROVIDER === "openai" ? "openai" : "gemini";
  const s = settings.parse(
    data ??
      (tool.local
        ? {
            provider: "local",
            model: "cpu-v1",
            enabled: true,
            cost: 1,
            outputs: 1,
          }
        : {
            provider,
            model:
              (provider === "gemini"
                ? process.env.GEMINI_IMAGE_MODEL
                : process.env.OPENAI_IMAGE_MODEL) || providers[provider].model,
            enabled: false,
            cost: tool.creditCost,
            outputs: tool.maxOutputs,
          }),
  );
  return {
    ...s,
    outputs: Math.min(
      tool.maxOutputs,
      s.outputs,
      limit("AI_MAX_OUTPUTS_PER_REQUEST", 4, 4),
    ),
    available:
      s.enabled &&
      tool.providers.includes(s.provider) &&
      ready(s.provider, s.model),
  };
}
export function limits(data?: DocumentData) {
  return caps.parse(
    data ?? {
      daily: Number(
        process.env.AI_DAILY_GENERATION_LIMIT ||
          (process.env.LOCAL_CPU_ENABLED === "true" ? 10 : 0),
      ),
      budget: Number(process.env.AI_DAILY_PROVIDER_BUDGET || 0),
      concurrent: limit("AI_MAX_CONCURRENT_GENERATIONS_PER_USER", 2, 10),
    },
  );
}
export async function catalog(admin = false) {
  const db = services().db;
  const [configs, policy, health] = await Promise.all([
    db.collection("aiConfig").get(),
    doc("settings", "aiLimits").get(),
    doc("settings", "aiWorker").get(),
  ]);
  const map = new Map(configs.docs.map((d) => [d.id, d.data()])),
    rules = limits(policy.data()),
    online = health.get("until") > Date.now();
  const tools = registry.map((t) => {
    const c = config(t.slug, map.get(t.slug)),
      spec = providers[c.provider];
    const supported = t.providers.includes(c.provider);
    const reason = !supported
      ? "No compatible provider configured for this tool."
      : !demo() && c.provider !== "local"
        ? "No verified free image generator for this tool. Uploads do not spend credits."
        : !c.enabled
          ? "Generation is disabled for this tool."
          : !c.available
            ? "Provider activation is pending."
            : rules.daily <= 0 || (c.provider !== "local" && rules.budget <= 0)
              ? "Generation budget is not configured."
              : !online || (c.provider === "local" && !health.get("cpu"))
                ? "Image worker offline."
                : "";
    const available = !reason;
    return {
      slug: t.slug,
      cost: c.cost,
      outputs: c.outputs,
      ratios: spec.ratios,
      sizes: supported ? spec.sizes : [],
      reason,
      maxInputs: limit("AI_MAX_INPUT_IMAGES", 4, 4),
      ...(admin ? c : {}),
      available,
    };
  });
  return admin
    ? {
        tools,
        rules,
        online,
        keys: { gemini: configured("gemini"), openai: configured("openai") },
      }
    : { tools };
}
export function validate(s: Spec, c: ReturnType<typeof config>) {
  const t = findTool(s.toolId),
    n = s.inputAssetIds.length,
    model = providers[c.provider];
  if (!c.available) fail("Generation is disabled for this tool", 503);
  if (
    t.local &&
    (n !== 1 ||
      !t.controls.Operation.includes(s.options.Operation) ||
      Object.keys(s.options).length !== 1 ||
      s.prompt)
  )
    fail("Choose one local operation");
  if (s.unitCredits !== c.cost)
    fail("Credit price changed. Reload the tool.", 409);
  if (
    n < t.required ||
    n >
      Math.min(
        limit("AI_MAX_INPUT_IMAGES", 4, 4),
        Math.max(2, 1 + t.optionalReferences),
      ) ||
    new Set(s.inputAssetIds).size !== n ||
    (!n && !s.prompt)
  )
    fail("Check required images or prompt");
  if (
    !model.sizes.includes(s.requestedResolution) ||
    !model.ratios.includes(s.aspectRatio) ||
    s.requestedOutputs > c.outputs
  )
    fail("Unsupported output settings");
  if (
    t.catalog &&
    (s.views.length !== s.requestedOutputs ||
      new Set(s.views).size !== s.views.length ||
      (s.views.some((v) => ["Back", "Left side", "Right side"].includes(v)) &&
        n < 2))
  )
    fail("Select distinct views and provide references for unseen sides");
  if (!t.catalog && s.views.length) fail("Unexpected views");
  for (const [k, v] of Object.entries(s.options))
    if (
      !["Palette", "Thread color"].includes(k) &&
      (!Object.hasOwn(t.controls, k) || !t.controls[k].includes(v))
    )
      fail("Invalid controls");
  if (
    /\b(nude|naked|nsfw|undress|sexual|minor|child|teen|deepfake|impersonate)\b|https?:\/\//i.test(
      JSON.stringify([s.prompt, s.options]),
    )
  )
    fail(
      "Only authorized, clothed adult imagery and plain descriptions are supported",
    );
}
export function entry(
  tx: Transaction,
  uid: string,
  jid: string,
  kind: "reserve" | "capture" | "refund",
  amount: number,
  before: number,
  after: number,
) {
  if (!amount) return;
  const ref = doc("creditTransactions", digest(jid + ":" + kind));
  tx.create(ref, {
    ...schemas.creditTransactions.parse({
      userId: uid,
      transactionId: ref.id,
      transactionType: kind,
      amount,
      balanceBefore: before,
      balanceAfter: after,
      description: "Image generation " + kind,
      referenceId: jid,
      idempotencyKey: ref.id,
      createdAt: now(),
    }),
    settled: true,
  });
}
export async function submit(uid: string, raw: unknown) {
  const s = input.parse(raw),
    jid = digest(uid + ":image:" + s.key),
    job = doc("generations", jid),
    profile = doc("users", uid),
    wallet = doc("wallets", uid),
    day = new Date().toISOString().slice(0, 10),
    userDay = doc("aiUsage", digest(uid + day)),
    platform = doc("aiUsage", day);
  return services().db.runTransaction(async (tx) => {
    const prior = await tx.get(job);
    if (prior.exists) {
      if (prior.get("fingerprint") !== digest(JSON.stringify(s)))
        fail("Request key reused", 409);
      return { generationId: jid };
    }
    const [p, w, u, b, cfg, policy, worker, ...assets] = await tx.getAll(
      profile,
      wallet,
      userDay,
      platform,
      doc("aiConfig", s.toolId),
      doc("settings", "aiLimits"),
      doc("settings", "aiWorker"),
      ...s.inputAssetIds.map((k) => doc("assets", k)),
    );
    const c = config(s.toolId, cfg.data()),
      rules = limits(policy.data());
    validate(s, c);
    if (
      !(worker.get("until") > Date.now()) ||
      (c.provider === "local" && !worker.get("cpu"))
    )
      fail("Image worker offline", 503);
    if (!p.get("emailVerified") || p.get("accountStatus") !== "active")
      fail("Verified account required", 403);
    for (const a of assets)
      if (
        a.get("userId") !== uid ||
        a.get("uploadStatus") !== "ready" ||
        !["image/png", "image/webp", "image/jpeg"].includes(a.get("mimeType"))
      )
        fail("Input unavailable", 403);
    if (
      s.toolId === "image-upscaler" &&
      Math.max(assets[0].get("width"), assets[0].get("height")) > 768
    )
      fail("Upscaling requires an image up to 768 px per side");
    const active = p.get("activeGenerations") || 0,
      count = (u.get("outputs") || 0) + s.requestedOutputs,
      price =
        estimate(c.provider, s.requestedResolution, assets.length) *
        s.requestedOutputs,
      spend = (b.get("estimatedMilliUSD") || 0) + price;
    if (
      active >= rules.concurrent ||
      count > rules.daily ||
      (price > 0 && spend > Math.floor(rules.budget * 1000))
    )
      fail("Generation or daily spending limit reached", 429);
    const amount = c.cost * s.requestedOutputs,
      balance = w.get("balance");
    if (!Number.isSafeInteger(balance) || balance < amount)
      fail("Insufficient credits", 409);
    tx.set(userDay, { outputs: count });
    tx.set(platform, { estimatedMilliUSD: spend });
    tx.update(profile, { activeGenerations: active + 1 });
    tx.update(wallet, { balance: balance - amount, updatedAt: now() });
    entry(tx, uid, jid, "reserve", amount, balance, balance - amount);
    tx.create(job, {
      ...s,
      fingerprint: digest(JSON.stringify(s)),
      userId: uid,
      generationId: jid,
      projectId: null,
      toolType: s.toolId,
      provider: c.provider,
      aiProvider: c.provider,
      model: c.model,
      outputAssetIds: [],
      successfulOutputs: 0,
      actualResolution: [],
      status: "queued",
      generationStatus: "queued",
      reservedCredits: amount,
      chargedCredits: 0,
      creditsUsed: 0,
      refundedCredits: 0,
      estimatedProviderCost: price / 1000,
      actualProviderCost: null,
      providerRequestId: [],
      errorCode: null,
      safeErrorMessage: null,
      createdAt: now(),
      startedAt: null,
      completedAt: null,
    });
    tx.create(doc("aiQueue", jid), { due: Date.now() });
    log(tx, uid, "Queued image generation", "generations", jid);
    return { generationId: jid };
  });
}
export async function settle(
  jid: string,
  error: string | null,
  queuedOnly = false,
) {
  const ref = doc("generations", jid);
  await services().db.runTransaction(async (tx) => {
    const j = await tx.get(ref);
    if (j.get("completedAt")) return;
    if (queuedOnly && j.get("status") !== "queued")
      fail("Only queued jobs can be cancelled", 409);
    const uid = j.get("userId"),
      wallet = doc("wallets", uid),
      profile = doc("users", uid);
    const [w, p] = await tx.getAll(wallet, profile);
    const successes = j.get("outputAssetIds").length,
      charged = successes * j.get("unitCredits"),
      refund = j.get("reservedCredits") - charged,
      balance = w.get("balance");
    if (refund < 0 || !Number.isSafeInteger(balance + refund))
      fail("Settlement needs review");
    const status =
      successes === j.get("requestedOutputs")
        ? "completed"
        : successes
          ? "partially_completed"
          : queuedOnly
            ? "cancelled"
            : "failed";
    entry(tx, uid, jid, "capture", charged, balance, balance);
    entry(tx, uid, jid, "refund", refund, balance, balance + refund);
    tx.update(wallet, {
      balance: balance + refund,
      totalUsed: w.get("totalUsed") + charged,
      totalRefunded: w.get("totalRefunded") + refund,
      updatedAt: now(),
    });
    tx.update(profile, {
      activeGenerations: Math.max(0, p.get("activeGenerations") - 1),
    });
    tx.update(ref, {
      chargedCredits: charged,
      creditsUsed: charged,
      refundedCredits: refund,
      status,
      generationStatus: status,
      completedAt: now(),
      errorCode: refund ? error : null,
      safeErrorMessage: refund
        ? "Unused credits returned. " +
          (queuedOnly
            ? "Job cancelled."
            : "Check inputs or contact support before retrying.")
        : null,
    });
    tx.delete(doc("aiQueue", jid));
    log(tx, uid, status, "generations", jid);
  });
}
export async function aiRoute(
  route: string,
  path: string[],
  uid: string,
  verified: boolean,
  admin: boolean,
  body: () => Promise<unknown>,
) {
  if (route === "GET ai/tools")
    return {
      ...(await catalog()),
      balance: (await doc("wallets", uid).get()).get("balance"),
      verified,
    };
  if (route === "GET ai/providers/status" || path[1] === "manage") {
    if (!admin) fail("Admin required", 403);
    if (route === "GET ai/providers/status") {
      const rows = (
        await services()
          .db.collection("generations")
          .orderBy("createdAt", "desc")
          .limit(50)
          .get()
      ).docs;
      return {
        ...(await catalog(true)),
        history: rows.map((d) => ({
          id: d.id,
          status: d.get("status"),
          provider: d.get("provider"),
          cost: d.get("estimatedProviderCost"),
          actual: d.get("actualProviderCost"),
          error: d.get("errorCode"),
        })),
        usage:
          (
            await doc("aiUsage", new Date().toISOString().slice(0, 10)).get()
          ).data() ?? {},
      };
    }
    if (route === "POST ai/manage") {
      const b = z
          .object({ slug: id, settings, rules: caps })
          .parse(await body()),
        t = findTool(b.slug);
      if (
        b.settings.model !== providers[b.settings.provider].model ||
        !t.providers.includes(b.settings.provider)
      )
        fail("Unsupported model or tool");
      const batch = services().db.batch();
      batch.set(doc("aiConfig", b.slug), b.settings, { merge: true });
      batch.set(
        doc("aiTools", b.slug),
        { creditCost: b.settings.cost, isActive: b.settings.enabled },
        { merge: true },
      );
      batch.set(doc("settings", "aiLimits"), b.rules, { merge: true });
      await batch.commit();
      return true;
    }
    fail("Unknown operation", 404);
  }
  if (!verified) fail("Verify email first", 403);
  if (route === "GET ai/copy")
    return (
      await recentDocs(
        services().db.collection("textGenerations").where("userId", "==", uid),
        10,
      )
    )
      .filter((d) => d.get("status") === "completed")
      .map((d) => ({ id: d.id, mode: d.get("mode"), text: d.get("text") }));
  if (route === "GET ai/generations")
    return (
      await recentDocs(
        services().db.collection("generations").where("userId", "==", uid),
        25,
      )
    ).map((d) => d.data());
  if (route.startsWith("POST ")) await throttle(uid, "generation", 10);
  if (route === "POST ai/copy")
    return (await import("./free-text")).writeCopy(uid, await body());
  if (route === "POST ai/generate") return submit(uid, await body());
  if (path[1] === "generations" && path[2]) {
    const j = (await doc("generations", path[2]).get()).data();
    if (!j || j.userId !== uid) fail("Not found", 404);
    if (
      path.length === 4 &&
      path[3] === "archive" &&
      route.startsWith("GET ") &&
      j.archiveSize &&
      j.status === "completed"
    ) {
      await throttle(uid, "links", 150);
      return { url: await catalogueLink(uid, path[2]) };
    }
    if (path.length === 3 && route.startsWith("GET ")) return j;
    if (path.length === 4 && route.startsWith("POST ")) {
      if (path[3] === "cancel") {
        await settle(path[2], "CANCELLED", true);
        return true;
      }
      if (
        path[3] === "retry" &&
        j.status === "failed" &&
        j.errorCode === "INPUT"
      ) {
        const key = z.uuid().parse(((await body()) as { key: string }).key);
        return submit(uid, { ...input.strip().parse(j), key });
      }
    }
  }
  fail("Action unavailable", 409);
}
