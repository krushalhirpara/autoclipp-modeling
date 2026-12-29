# Provider activation

Use Node.js with the built-in fetch implementation. lib/provider.ts implements the Adapter contract with official REST endpoints. Each output goes to one provider exactly once per claimed job. There is no automatic fallback. Set secrets only on the server and worker. Restrict worker access to trusted operators. Keep AI_GENERATION_ENABLED=false until validation is complete.

Gemini is the default. See GEMINI_SETUP.md. The optional OpenAI adapter accepts OPENAI_API_KEY and OPENAI_IMAGE_MODEL=gpt-image-2.6-sunburst. It calls [Images generations or edits](https://developers.openai.com/api/docs/guides/image-generation) with medium quality and PNG output. Square, landscape and portrait use 1024x1024, 1536x1024 and 1024x1536. The background removal path requires actual nonopaque alpha. Test quality before enabling. Keep other models blocked until their capabilities and pricing are reviewed.

The current allowlist binds each provider to one model. AI_DEFAULT_PROVIDER only selects the starting configuration. The active adapter must match AI_VERIFIED_MODEL. Never infer activation from the presence of a key. Use separate staging and production settings. Restrict billing and rotate exposed credentials. No payment integration is required.

## Data processing

The worker sends selected, re-encoded inputs, instructions and creative settings to the configured external provider. Use authorized adult images only. Review the provider's commercial terms and retention controls before collecting consent. The application applies basic text screening and provider safeguards. These do not independently establish identity, age or consent. Add an appropriate moderation review before public rollout. Do not include identifying details in prompts. Private Firestore records store job settings and prompts. R2 stores images. Do not log signed links, prompts or provider responses.