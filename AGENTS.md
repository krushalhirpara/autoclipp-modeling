# AutoClipp project rules

- Work exclusively inside this autoclipp-modeling repository. Keep all frontend, backend, database, AI tools, admin panel, configuration and other project files here.
- Do not create separate projects outside this repository or another GitHub repository.
- Use main as the primary development branch. Keep origin connected to https://github.com/krushalhirpara/autoclipp-modeling.git.
- Preserve existing files and functionality. Respect uncommitted user changes.
- Never commit API keys, passwords, .env files or other sensitive credentials. Review staged changes for secrets before committing.
- Test completed milestones and commit them with meaningful messages. Push completed and tested changes to the connected GitHub repository.

## Phase 1 architecture

- Use the Next.js App Router, TypeScript, Tailwind, shadcn UI conventions, Lucide and Framer Motion. Shared UI lives in components and components/ui.
- Keep studio metadata in lib/data.ts. Reuse app/tools/[slug] and components/workspace.tsx. Public information pages use app/[page].
- Keep app/dashboard gated on the server. Replace the production redirect only with verified Supabase sessions. Never expose development preview data as authenticated state.
- Future Gemini generation and Razorpay payment verification belong behind authenticated server handlers. Keep provider secrets server-only. Do not simulate successful results.
- Run lint, check, build and the browser checks documented in README.md before pushing milestones.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
