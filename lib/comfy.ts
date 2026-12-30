import "server-only";
import sharp from "sharp";
import { setTimeout as pause } from "node:timers/promises";
import type { Adapter, Render } from "./provider";

const base = "http://127.0.0.1:8188";
export const checkpoint = "RealESRGAN_x2plus.pth";

async function local(
  path: string,
  signal: AbortSignal,
  body?: FormData | string,
) {
  const res = await fetch(base + path, {
    signal,
    redirect: "error",
    cache: "no-store",
    method: body ? "POST" : "GET",
    body,
    headers:
      typeof body === "string" ? { "Content-Type": "application/json" } : {},
  });
  if (!res.ok) throw Error("COMFY_UNAVAILABLE");
  return res;
}

export async function online() {
  try {
    const nodes = await (
      await local("/object_info", AbortSignal.timeout(3000))
    ).json();
    return Boolean(
      nodes.LoadImage &&
      nodes.PreviewImage &&
      nodes.ImageUpscaleWithModel &&
      nodes.UpscaleModelLoader.input.required.model_name[0].includes(
        checkpoint,
      ),
    );
  } catch {
    return false;
  }
}

// The browser cannot supply URLs, graph nodes, paths or model filenames.
export const upscale: (
  r: Omit<Render, "provider"> & { provider: "comfy" },
) => ReturnType<Adapter> = async (r) => {
  if (
    r.provider !== "comfy" ||
    r.model !== checkpoint ||
    r.images.length !== 1 ||
    r.ratio !== "Original" ||
    r.size !== "2x" ||
    r.transparent
  )
    throw Error("UNSUPPORTED_WORKFLOW");
  const signal = AbortSignal.timeout(r.timeout);
  const { data, info } = await sharp(r.images[0].bytes, {
    limitInputPixels: 6250000,
  })
    .rotate()
    .png()
    .toBuffer({ resolveWithObject: true });
  const name = crypto.randomUUID() + ".png";
  const form = new FormData();
  form.set(
    "image",
    new Blob([new Uint8Array(data)], { type: "image/png" }),
    name,
  );
  form.set("type", "temp");
  const upload = await (await local("/upload/image", signal, form)).json();
  if (upload.name !== name || upload.type !== "temp" || upload.subfolder)
    throw Error("INVALID_UPLOAD");
  const prompt = {
    "1": { class_type: "LoadImage", inputs: { image: name + " [temp]" } },
    "2": {
      class_type: "UpscaleModelLoader",
      inputs: { model_name: checkpoint },
    },
    "3": {
      class_type: "ImageUpscaleWithModel",
      inputs: { image: ["1", 0], upscale_model: ["2", 0] },
    },
    "4": { class_type: "PreviewImage", inputs: { images: ["3", 0] } },
  };
  const { prompt_id: id } = await (
    await local("/prompt", signal, JSON.stringify({ prompt }))
  ).json();
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id))
    throw Error("INVALID_JOB");
  for (;;) {
    await pause(1000, undefined, { signal });
    const job = (await (await local("/history/" + id, signal)).json())[id];
    if (!job) continue;
    const file = job.outputs?.["4"]?.images?.[0];
    if (
      !job.status?.completed ||
      job.status.status_str !== "success" ||
      file?.type !== "temp" ||
      file.subfolder ||
      !/^[\w-]+\.png$/.test(file.filename)
    )
      throw Error("COMFY_FAILED");
    const res = await local(
      "/view?type=temp&filename=" + encodeURIComponent(file.filename),
      signal,
    );
    const length = Number(res.headers.get("content-length"));
    if (!(length > 0 && length <= 40000000)) throw Error("INVALID_OUTPUT");
    const bytes = Buffer.from(await res.arrayBuffer());
    const meta = await sharp(bytes, { limitInputPixels: 25000000 }).metadata();
    if (
      meta.format !== "png" ||
      meta.width !== info.width * 2 ||
      meta.height !== info.height * 2
    )
      throw Error("INVALID_OUTPUT");
    return { bytes, requestId: id, actualCost: 0 };
  }
};
