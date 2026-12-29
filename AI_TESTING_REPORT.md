# Phase 3 verification

## Live prerequisites

On the configured autoclipp-ai-e17a7 Firebase project and autoclipp-storage R2 bucket, a disposable verified test user signed in through Edge. The dashboard displayed the trial balance of five. The ordinary session received HTTP 403 from the admin endpoint. Both AI Virtual Try-On inputs uploaded and appeared in Saved Images. For each asset the test checked ownership-scoped metadata with ready status, R2 HeadObject length, signed download length and deletion followed by HTTP 404. Only this run's disposable records and objects were removed. Older retained verification images were excluded.

The Google sign-in provider was enabled. A fresh interactive Google consent flow was not performed. The deployed rules matched firestore.rules. The Firestore index list was empty and index creation returned HTTP 403. An operator with datastore.indexes.create, index read permissions and access to service status must deploy firestore.indexes.json using the procedure in FIREBASE_SETUP.md. Verify all nine indexes. The owner-only history fallback is bounded at 500 matching records. The queue uses a single-field due query. Do not treat this as a production launch sign-off.

## Isolated automated verification

Run with Java 21 and the local Auth and Firestore emulators for demo-autoclipp as described in README.md. Use separate runs on port 4569.

- scripts/ai-test.ts exercises real transaction logic and Sharp against local emulators, S3rver and an injected fixture adapter. Verified consent rejection, unavailable inputs, concurrent claims, request deduplication, per-user concurrency, insufficient funds, budget refusal, cancellation, timeout refunds, partial and full settlement, cross-user denial, private asset reads, interrupted lease settlement without provider replay, extra reference requirement, ZIP download and invalidation.
- scripts/test.mjs covers email and simulated Google sessions, protected pages, rules denials, AI admin restrictions, disabled catalogue, competing wallet operations, signed URL expiry, invalid uploads, quota, deletion, reset and logout.
- smoke.mjs checks the production app on port 3100, including 42 public pages at widths 320, 375, 390, 768, 1024, 1440 and 1920. scripts/upload-ui.mjs uses a simulated rate-limit response for upload retry and removal across 30 local tools. These tests do not assess visual fidelity or live model quality.

## Launch gates

No Gemini or OpenAI key was available. No live provider call, billing, real generation, provider-produced R2 output, model fidelity test or production worker deployment was performed. Model request shapes require a credentialed smoke test. All tools default off. The mock input fixture is never shown as a production result. Actual provider costs remain unknown until externally reconciled. Native super-resolution, dedicated garment fitting, dedicated segmentation and product video adapters are not included. Do not enable a workflow until its output quality and privacy requirements have been verified. No live Razorpay processing was added.

ESLint, TypeScript, the Next.js production build and all four local test suites passed during this run.
