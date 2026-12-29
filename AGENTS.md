# AutoClipp project rules

- Work exclusively inside this autoclipp-modeling repository. Keep all frontend, backend, database, AI tools, admin panel, configuration and other project files here.
- Do not create separate projects outside this repository or another GitHub repository.
- Use main as the primary development branch. Keep origin connected to https://github.com/krushalhirpara/autoclipp-modeling.git.
- Preserve existing files and functionality. Respect uncommitted user changes.
- Never commit API keys, passwords, .env files or other sensitive credentials. Review staged changes for secrets before committing.
- Test completed milestones and commit them with meaningful messages. Push completed and tested changes to the connected GitHub repository.

## Phase 2 architecture

- All studio source and reference fields reuse components/assets.tsx for private uploads. Preserve automatic tool uploads after selection and server-side validation. Keep live credentials out of automated test fixtures. Test only with isolated accounts and remove their test data.

- Use the Next.js App Router, TypeScript, Tailwind, shadcn UI conventions, Lucide and Framer Motion. Shared UI lives in components and components/ui.
- Keep studio metadata in lib/data.ts. Reuse app/tools/[slug] and components/workspace.tsx. Public information pages use app/[page].
- Keep app/dashboard gated on the server. Replace the production redirect only with verified Firebase sessions. Never expose development preview data as authenticated state.
- Future Gemini generation and Razorpay payment verification belong behind authenticated server handlers. Keep provider secrets server-only. Do not simulate successful results.
- Run lint, check, build and the browser checks documented in README.md before pushing milestones.

- Use Firebase Authentication, Firebase Admin and Firestore only for identity and data. Cloudflare R2 is the only object store. Do not add Supabase, PostgreSQL or Firebase Storage.
- Keep all protected API paths in app/api/[...path]/route.ts behind server identity checks. Keep wallet transactions in lib/server.ts and storage operations in lib/assets.ts and lib/r2.ts. Verify rules with demo-autoclipp and local S3 tests. Never expose signed links or secrets in logs.
- Commit only placeholders in .env.example. Never stage local emulator artifacts. Read SECURITY.md before changing privileged workflows.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Phase 3 generation

- Keep the public registry in lib/registry.ts, transactional admission and settlement in lib/jobs.ts and durable claims in lib/worker.ts. Do not retry uncertain payments or generation calls. Never run the billed canary automatically.
- Check current official API docs before changing model capabilities. Keep untested tools off. Preserve private asset ownership and billing limits. No Razorpay processing yet.
