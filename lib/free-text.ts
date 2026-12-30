import "server-only";
import { z } from "zod";
import { services, fail, doc } from "./server";
import { id } from "./schema";
import { read } from "./worker";

const model = "gemini-3.1-flash-lite";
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

export async function freeKey() {
  const key = process.env.GEMINI_API_KEY,
    resource = process.env.GEMINI_KEY_RESOURCE;
  if (
    !key ||
    !resource ||
    !/^projects\/\d+\/locations\/global\/keys\/[a-zA-Z0-9-]+$/.test(resource) ||
    process.env.AI_TEST_ONLY === "yes"
  )
    return;
  const token = await services().auth.app.options.credential?.getAccessToken();
  if (!token) return;
  async function get(url: string) {
    const res = await fetch(url, {
      headers: { Authorization: "Bearer " + token!.access_token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return res.json();
  }
  const info = await get(
    "https://cloudbilling.googleapis.com/v1/" +
      resource.split("/locations")[0] +
      "/billingInfo",
  );
  if (info?.billingEnabled !== false || info.billingAccountName) return;
  const result = await get(
    "https://apikeys.googleapis.com/v2/" + resource + "/keyString",
  );
  if (result?.keyString === key) return key;
}
export async function writeCopy(uid: string, raw: unknown) {
  const data = z
    .strictObject({
      mode: z.enum(modes),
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
  const key = await freeKey();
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
  const text = (await res.json()).candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== "string" || !text.trim()) fail("No text returned.", 502);
  return { text };
}
