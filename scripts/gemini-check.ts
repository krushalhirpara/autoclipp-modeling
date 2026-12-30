import { appendFileSync, readFileSync } from "node:fs";
import { checkGemini, model, projectDiagnostics } from "../lib/gemini-check";
async function main() {
  let result = await checkGemini();
  if (
    process.argv.includes("--pin") &&
    "canPin" in result &&
    result.canPin &&
    result.project
  ) {
    const file = ".env.local";
    if (
      /^\s*(?:export\s+)?GEMINI_FREE_PROJECT_NUMBER\s*=/m.test(
        readFileSync(file, "utf8"),
      )
    )
      throw Error("Existing pin");
    appendFileSync(
      file,
      "\nGEMINI_FREE_PROJECT_NUMBER=" + result.project + "\n",
    );
    process.env.GEMINI_FREE_PROJECT_NUMBER = result.project;
    result = await checkGemini();
  }
  console.log({ model, ...result });
  if (!result.ready) {
    process.exitCode = 1;
    console.log(
      await projectDiagnostics().catch(
        () => "Project diagnostics unavailable.",
      ),
    );
  }
}
void main().catch(() => {
  console.error(
    "Could not save verified project number. Check existing settings.",
  );
  process.exitCode = 1;
});
