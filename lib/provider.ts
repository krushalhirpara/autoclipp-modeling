import "server-only";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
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
  operation?: string;
};
export type Adapter = (
  r: Render,
) => Promise<{
  bytes: Buffer;
  requestId: string | null;
  actualCost: number | null;
}>;
const home = path.join(process.env.LOCALAPPDATA || "", "AutoClipp");
const python = path.join(home, "venv", "Scripts", "python.exe");
export function configured(provider: Provider) {
  if (provider !== "local")
    return Boolean(
      provider === "gemini"
        ? process.env.GEMINI_API_KEY
        : process.env.OPENAI_API_KEY,
    );
  return (
    !!process.env.LOCALAPPDATA &&
    [
      python,
      path.join(home, "x4.pth"),
      path.join(home, "models", "u2netp", "u2netp.onnx"),
    ].every((p) => existsSync(p))
  );
}
let occupied = false;
export const render: Adapter = async (r) => {
  if (
    r.provider !== "local" ||
    process.env.LOCAL_CPU_ENABLED !== "true" ||
    !configured("local") ||
    r.model !== providers.local.model ||
    r.images.length !== 1 ||
    !r.operation ||
    occupied
  )
    throw Error("UNAVAILABLE");
  const op = r.operation,
    input = r.images[0].bytes;
  occupied = true;
  try {
    const bytes = await new Promise<Buffer>((resolve, reject) => {
      const child = execFile(
        python,
        ["-I", "scripts/local.py", op],
        {
          encoding: "buffer",
          timeout: r.timeout,
          maxBuffer: 25000000,
          windowsHide: true,
          env: {
            NODE_ENV: process.env.NODE_ENV,
            LOCALAPPDATA: process.env.LOCALAPPDATA,
            SystemRoot: process.env.SystemRoot,
            TEMP: process.env.TEMP,
            USERPROFILE: process.env.USERPROFILE,
            PATH: process.env.PATH,
          },
        },
        (e, out) => (e ? reject(Error("CPU_PROCESSING_FAILED")) : resolve(out)),
      );
      child.stdin?.on("error", () => {}).end(input);
    });
    const meta = await sharp(bytes, { limitInputPixels: 25000000 }).metadata();
    if (op === "2x" || op === "4x") {
      const src = await sharp(input).metadata(),
        scale = Number(op[0]);
      if (
        meta.width !== src.width * scale ||
        meta.height !== src.height * scale
      )
        throw Error("INVALID_OUTPUT");
    }
    return { bytes, requestId: null, actualCost: 0 };
  } finally {
    occupied = false;
  }
};
