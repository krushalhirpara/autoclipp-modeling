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
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      r.model +
      ":generateContent",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(r.timeout),
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY!,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              ...r.images.map((i) => ({
                inlineData: {
                  mimeType: i.mime,
                  data: i.bytes.toString("base64"),
                },
              })),
              { text: r.prompt },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: { aspectRatio: r.ratio, imageSize: r.size },
        },
      }),
    },
  );
  const data = await response(result);
  type Part = {
    thought?: boolean;
    inlineData?: { data: string; mimeType: string };
  };
  const image = data.candidates?.[0]?.content?.parts?.find(
    (part: Part) => !part.thought && part.inlineData,
  )?.inlineData;
  if (
    !image?.data ||
    !providers.gemini.formats.some((f) => image.mimeType === "image/" + f)
  )
    throw Error("NO_IMAGE");
  return {
    bytes: Buffer.from(image.data, "base64"),
    requestId: data.responseId ?? null,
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
