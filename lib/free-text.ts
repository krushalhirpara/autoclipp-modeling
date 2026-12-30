import "server-only";
import { z } from "zod";
import { fail, doc } from "./server";
import { id, schemas } from "./schema";
import { read } from "./worker";

import { checkGemini, model } from "./gemini-check";
import { services, digest, now, log } from "./server";

const modes = [
  "Prompt",
  "Product description",
  "Image analysis",
  "Garment description",
  "Fashion recommendations",
  "SEO content",
  "Product title",
  "Product tags",
] as const;

export async function writeCopy(uid: string, raw: unknown) {
  const data = z
    .strictObject({
      mode: z.enum(modes),
      key: z.uuid(),
      asset: id.optional(),
      brief: z.string().trim().max(1200),
      consent: z.literal(true),
    })
    .parse(raw);
  if (
    !data.asset &&
    (!data.brief ||
      ["Image analysis", "Garment description"].includes(data.mode))
  )
    fail("Provide a photo or a suitable brief.");
  const quota = doc("settings", "freeTextCooldown");
  if ((await quota.get()).get("until") > Date.now())
    fail("Free quota paused.", 429);
  const jid = digest(uid + ":copy:" + data.key),
    ref = doc("textGenerations", jid),
    wallet = doc("wallets", uid),
    fingerprint = digest(JSON.stringify(data));
  const prior = await ref.get();
  if (prior.exists) {
    if (prior.get("fingerprint") !== fingerprint) fail("Request conflict", 409);
    if (prior.get("status") === "completed") return { text: prior.get("text") };
    fail("Request already submitted", 409);
  }
  if (!((await wallet.get()).get("balance") >= 1))
    fail("Insufficient credits", 409);
  const key = process.env.GEMINI_API_KEY;
  if (!key)
    fail(
      "Gemini blocked. Free project and key ownership could not be verified.",
      503,
    );
  const photo = data.asset ? await read(uid, data.asset) : null;
  const parts: unknown[] = [
    {
      text:
        "Write concise fashion commerce copy. Task: " +
        data.mode +
        ". Use only supplied details. Brief: " +
        data.brief,
    },
  ];
  if (photo)
    parts.push({
      inlineData: {
        mimeType: photo.mime,
        data: photo.bytes.toString("base64"),
      },
    });
  if (!(await checkGemini()).ready)
    fail("Free Gemini project unavailable. No credits spent.", 503);
  await services().db.runTransaction(async (tx) => {
    const [old, pause] = await tx.getAll(ref, quota);
    if (old.exists) fail("Request already submitted", 409);
    if (pause.get("until") > Date.now()) fail("Free quota paused.", 429);
    tx.create(ref, {
      userId: uid,
      status: "processing",
      mode: data.mode,
      asset: data.asset ?? null,
      model,
      fingerprint,
      createdAt: now(),
    });
  });
  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
        model +
        ":generateContent",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            maxOutputTokens: 800,
            responseModalities: ["TEXT"],
          },
        }),
      },
    );
    if (res.status === 429) {
      await quota.set({ until: Date.now() + 86400000 });
      fail("Free quota exhausted. Requests paused for 24 hours.", 429);
    }
    if (!res.ok) fail("Free Gemini unavailable.", 503);
    const candidate = (await res.json()).candidates?.[0];
    if (candidate?.finishReason !== "STOP")
      fail("Incomplete response. No credit spent.", 502);
    const text = candidate.content?.parts?.find(
      (part: { text?: string; thought?: boolean }) =>
        !part.thought && part.text,
    )?.text;
    if (typeof text !== "string" || !text.trim())
      fail("No text returned.", 502);
    await finishCopy(uid, jid, text);
    return { text };
  } catch (error) {
    await services().db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).get("status") === "processing")
        tx.update(ref, { status: "failed" });
    });
    throw error;
  }
}
export async function finishCopy(uid: string, jid: string, text: string) {
  const ref = doc("textGenerations", jid),
    wallet = doc("wallets", uid),
    debit = doc("creditTransactions", digest(jid + ":copy"));
  await services().db.runTransaction(async (tx) => {
    const [job, w] = await tx.getAll(ref, wallet);
    if (job.get("userId") !== uid) fail("Invalid owner", 403);
    if (job.get("status") === "completed") return;
    if (job.get("status") !== "processing") fail("Invalid job", 409);
    const balance = w.get("balance");
    if (!Number.isSafeInteger(balance) || balance < 1)
      fail("Insufficient credits", 409);
    tx.update(wallet, {
      balance: balance - 1,
      totalUsed: w.get("totalUsed") + 1,
      updatedAt: now(),
    });
    tx.create(
      debit,
      schemas.creditTransactions.parse({
        userId: uid,
        transactionId: debit.id,
        transactionType: "deduct",
        amount: 1,
        balanceBefore: balance,
        balanceAfter: balance - 1,
        description: "Gemini writing assistant",
        referenceId: jid,
        idempotencyKey: debit.id,
        createdAt: now(),
      }),
    );
    tx.update(ref, {
      status: "completed",
      text,
      credits: 1,
      completedAt: now(),
    });
    log(tx, uid, "Generated text", "textGenerations", jid);
  });
}
