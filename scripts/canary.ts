import { render } from "../lib/provider";
import sharp from "sharp";
import { writeFile, mkdir } from "node:fs/promises";
async function run() {
  if (
    process.argv[2] !== "--confirm-one-billed-image" ||
    process.env.AI_GENERATION_ENABLED === "true" ||
    !process.env.GEMINI_API_KEY
  )
    throw Error("Missing approval, disabled staging mode or key");
  const model = "gemini-3.1-flash-image";
  await mkdir(".local-tests", { recursive: true });
  await writeFile(".local-tests/gemini-attempt", new Date().toISOString(), {
    flag: "wx",
  });
  const output = await render({
    provider: "gemini",
    model,
    prompt:
      "A flat textile swatch in indigo and cream with small geometric flowers. No people, text or logos.",
    images: [],
    ratio: "1:1",
    size: "1K",
    transparent: false,
    timeout: 120000,
  });
  const image = sharp(output.bytes, { limitInputPixels: 25000000 });
  const meta = await image.metadata();
  if (meta.width !== 1024 || meta.height !== 1024)
    throw Error("Unexpected dimensions");
  await image.png().toFile(".local-tests/gemini-swatch.png");
  console.log("Review .local-tests/gemini-swatch.png before activation.");
}
run().catch(() => {
  console.error(
    "No verified result. Check configuration, previous attempt marker and provider billing before any retry.",
  );
  process.exitCode = 1;
});
