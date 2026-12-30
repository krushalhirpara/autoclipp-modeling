import { checkGemini, model } from "../lib/gemini-check";
void checkGemini().then((result) => {
  console.log({ model, ...result });
  if (!result.ready) process.exitCode = 1;
});
