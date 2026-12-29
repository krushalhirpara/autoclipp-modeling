import "server-only";
import { providers, type Provider } from "./registry";
export type RequestImage = { bytes: Buffer; mime: string };
export type Render = {
  provider: Provider;
  model: string;
  prompt: string;
  images: RequestImage[];
  size: string;
  ratio: string;
  transparent: boolean;
  timeout: number;
};
export type Adapter = (r: Render) => Promise<{
  bytes: Buffer;
  requestId: string | null;
  actualCost: number | null;
}>;
export function configured(provider: Provider) {
  return Boolean(
    provider === "gemini"
      ? process.env.GEMINI_API_KEY
      : process.env.OPENAI_API_KEY,
  );
}
async function response(r: Response) {
  if (!r.ok) throw Error(r.status === 400 ? "REJECTED" : "PROVIDER_ERROR");
  if (Number(r.headers.get("content-length")) > 40000000)
    throw Error("INVALID_OUTPUT");
  return r.json();
}
const gemini: Adapter = async (r) => {
  const result = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/interactions",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(r.timeout),
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY!,
        "Api-Revision": "2026-05-20",
      },
      body: JSON.stringify({
        model: r.model,
        store: false,
        input: [
          ...r.images.map((i) => ({
            type: "image",
            mime_type: i.mime,
            data: i.bytes.toString("base64"),
          })),
          { type: "text", text: r.prompt },
        ],
        response_format: {
          type: "image",
          mime_type: "image/png",
          aspect_ratio: r.ratio,
          image_size: r.size,
        },
      }),
    },
  );
  const data = await response(result);
  type Part = { type: string; data?: string; mime_type?: string };
  const image = data.steps
    ?.filter((step: { type: string }) => step.type === "model_output")
    .flatMap((step: { content: Part[] }) => step.content)
    .find((part: Part) => part.type === "image");
  if (!image?.data || image.mime_type !== "image/png") throw Error("NO_IMAGE");
  return {
    bytes: Buffer.from(image.data, "base64"),
    requestId: data.id ?? null,
    actualCost: null,
  };
};
const openai: Adapter = async (r) => {
  const params = {
    model: r.model,
    prompt: r.prompt,
    size:
      r.ratio === "1:1"
        ? "1024x1024"
        : r.ratio === "3:2"
          ? "1536x1024"
          : "1024x1536",
    quality: "medium",
    output_format: "png",
    background: r.transparent ? "transparent" : "auto",
  };
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.append(k, v);
  for (const i of r.images)
    form.append(
      "image[]",
      new Blob([new Uint8Array(i.bytes)], { type: i.mime }),
      "reference." + i.mime.split("/")[1],
    );
  const edits = !!r.images.length;
  const result = await fetch(
    "https://api.openai.com/v1/images/" + (edits ? "edits" : "generations"),
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(r.timeout),
      headers: {
        Authorization: "Bearer " + process.env.OPENAI_API_KEY,
        ...(edits ? {} : { "Content-Type": "application/json" }),
      },
      body: edits ? form : JSON.stringify(params),
    },
  );
  const image = (await response(result)).data?.[0]?.b64_json;
  if (!image) throw Error("NO_IMAGE");
  return {
    bytes: Buffer.from(image, "base64"),
    requestId: result.headers.get("x-request-id"),
    actualCost: null,
  };
};
export const render: Adapter = (r) => {
  if (!configured(r.provider) || providers[r.provider].model !== r.model)
    throw Error("UNAVAILABLE");
  return { gemini, openai }[r.provider](r);
};
