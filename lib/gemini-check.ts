import "server-only";
import { get } from "node:https";
import { services } from "./server";
export const model = "gemini-3.1-flash-lite";

// Keep lookupKey outside Next's fetch tracing. Google requires a query parameter.
// Never return raw upstream errors, URLs, tokens or API keys.
async function inspect(
  host: string,
  path: string,
  headers: Record<string, string>,
) {
  return new Promise<Record<string, unknown>>((resolve) => {
    const req = get(
      { hostname: host, path, headers, signal: AbortSignal.timeout(8000) },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("error", () => resolve({}));
        res.on("data", (chunk) => {
          body += chunk;
          if (body.length > 65536) res.destroy();
        });
        res.on("end", () => {
          try {
            const parsed = JSON.parse(body);
            if (res.statusCode === 200) resolve(parsed);
            else
              resolve({
                failure: verificationError(host, parsed.error?.details?.[0]),
              });
          } catch {
            resolve({});
          }
        });
      },
    );
    req.on("error", () => resolve({}));
  });
}
export function verificationError(
  host: string,
  detail?: { reason?: string; metadata?: { consumer?: string } },
) {
  const consumer = detail?.metadata?.consumer;
  if (
    detail?.reason === "SERVICE_DISABLED" &&
    typeof consumer === "string" &&
    /^projects\/\d+$/.test(consumer)
  )
    return host + " disabled in " + consumer;
  return "permission or service unavailable";
}

// Diagnostic only. Project identity alone must never authorize a generation.
export async function projectDiagnostics() {
  const id = process.env.GEMINI_FREE_PROJECT_ID;
  if (
    !id ||
    !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(id) ||
    process.env.AI_TEST_ONLY === "yes" ||
    process.env.FIRESTORE_EMULATOR_HOST
  )
    return;
  const token = await services().auth.app.options.credential?.getAccessToken();
  if (!token) return;
  const headers = { Authorization: "Bearer " + token.access_token };
  const [project, billing] = await Promise.all([
    inspect(
      "cloudresourcemanager.googleapis.com",
      "/v3/projects/" + id,
      headers,
    ),
    inspect(
      "cloudbilling.googleapis.com",
      "/v1/projects/" + id + "/billingInfo",
      headers,
    ),
  ]);
  const number =
    project.projectId === id && typeof project.name === "string"
      ? /^projects\/(\d+)$/.exec(project.name)?.[1]
      : undefined;
  return {
    expectedProject: id,
    number,
    billingCheck:
      billing.failure ||
      (number && verifyBilling(number, billing, id).canPin
        ? "unlinked for expected project"
        : "unverified or linked"),
  };
}
export async function checkGemini() {
  const key = process.env.GEMINI_API_KEY;
  if (
    !key ||
    process.env.AI_TEST_ONLY === "yes" ||
    process.env.FIRESTORE_EMULATOR_HOST
  )
    return { ready: false, reason: "Live Gemini checks are off." };
  try {
    const token =
      await services().auth.app.options.credential?.getAccessToken();
    if (!token)
      return { ready: false, reason: "Missing verification credentials." };
    const headers = { Authorization: "Bearer " + token.access_token };
    const lookup = await inspect(
      "apikeys.googleapis.com",
      "/v2/keys:lookupKey?keyString=" + encodeURIComponent(key),
      headers,
    );
    const name = typeof lookup.name === "string" ? lookup.name : "";
    const project = /^projects\/(\d+)\/locations\/global\/keys\/[\w-]+$/.exec(
      name,
    )?.[1];
    if (
      !project ||
      lookup.parent !== "projects/" + project + "/locations/global"
    )
      return {
        ready: false,
        reason:
          "API Keys lookup failed: " + (lookup.failure || "unverified owner"),
      };
    if (
      process.env.GEMINI_KEY_RESOURCE &&
      process.env.GEMINI_KEY_RESOURCE !== name
    )
      return { ready: false, reason: "Key resource mismatch." };
    const meta = await inspect(
      "generativelanguage.googleapis.com",
      "/v1beta/models/" + model,
      { "x-goog-api-key": key },
    );
    if (
      meta.name !== "models/" + model ||
      !Array.isArray(meta.supportedGenerationMethods) ||
      !meta.supportedGenerationMethods.includes("generateContent")
    )
      return { ready: false, project, reason: "Model unavailable." };
    const billing = await inspect(
      "cloudbilling.googleapis.com",
      "/v1/projects/" + project + "/billingInfo",
      headers,
    );
    return verifyBilling(
      project,
      billing,
      process.env.GEMINI_FREE_PROJECT_ID,
      process.env.GEMINI_FREE_PROJECT_NUMBER,
    );
  } catch {
    return { ready: false, reason: "Verification unavailable." };
  }
}

export function verifyBilling(
  project: string,
  billing: Record<string, unknown>,
  expectedId?: string,
  pin?: string,
) {
  if (
    !expectedId ||
    !/^\d+$/.test(project) ||
    billing.projectId !== expectedId ||
    billing.billingEnabled !== false ||
    (billing.billingAccountName !== undefined &&
      billing.billingAccountName !== "")
  ) {
    return {
      ready: false,
      reason: "Project mismatch, billing linked or unverified.",
    };
  }
  if (pin !== project)
    return {
      ready: false,
      project,
      canPin: !pin,
      reason: pin
        ? "Project number mismatch."
        : "Verified owner and unlinked billing. Project number not yet pinned.",
    };
  return { ready: true, project, reason: "Free project verified." };
}
