# Gemini validation

Use a billed Gemini Developer API project with access to [Gemini 3.1 Flash Image](https://ai.google.dev/gemini-api/docs/image-generation). Confirm availability in the target account and region. Set GEMINI_API_KEY in the secret store, GEMINI_IMAGE_MODEL=gemini-3.1-flash-image and AI_DEFAULT_PROVIDER=gemini. This model is an image generator. The adapter requests IMAGE output using the generateContent REST endpoint and inline image parts.

Keep the activation switches off for the initial test. Check [current prices](https://ai.google.dev/gemini-api/docs/pricing) and the account's spending controls. For the first check request one square 1K abstract swatch with no personal data. The published image component is USD 0.067, plus text and possible thinking costs. No automatic reruns. Inspect dimensions and quality. Do not enable the tool until the live test is successful and the result is reviewed.

Set AI_VERIFIED_MODEL to the exact tested model and AI_GENERATION_ENABLED=true only after sign-off. Start the worker, configure positive budgets and enable only reviewed workflows. Restart servers after editing environment variables. Do not put a key in a URL or a NEXT_PUBLIC variable.
After explicit cost approval only, run `node --conditions=react-server --env-file=.env.local --import tsx scripts/canary.ts --confirm-one-billed-image` from the trusted staging terminal. A local attempt marker prevents accidental resubmission on that host. Check billing before considering another attempt.

The signed-in resolution picker uses model capabilities independently of generation readiness. Gemini requests use 512, 1K, 2K or 4K. Extreme ratios that may fail the minimum decoded image size are omitted. A successful models.get call checks API access only. It does not prove billing eligibility. Keep generation off until explicit approval for a paid test and successful validation.
