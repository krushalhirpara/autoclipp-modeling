# AutoClipp AI

Transform Your Ideas Into Reality.

## Local setup

Use Node.js LTS (tested on 26) and npm. Run `npm ci` then `npm run dev`. Visit http://localhost:3000, /tools and /dashboard. Both /dashboard and /admin require Firebase sessions.

## Checks

Run `npm run lint`, `npm run check` and `npm run build`. Start the production build with `npx next start -H 127.0.0.1 -p 3100`. In another terminal run `node smoke.mjs` with Microsoft Edge installed. The Playwright suite checks the sitemap routes at seven widths, errors, redirects, menu, search, local upload and reset.

## Configuration

See ENVIRONMENT_SETUP.md, FIREBASE_SETUP.md and CLOUDFLARE_R2_SETUP.md. The public site and local previews require no credentials. Selecting a source or reference image starts a private R2 upload after verified sign-in. Wait for Upload successful before leaving. Remove image clears the selection. Reset only clears the workspace. Manage stored files from Saved Images. Saved Images requires verified login and private R2. Review SECURITY.md and DEPLOYMENT.md before release. AI generation defaults to disabled. Contact delivery and purchases remain disabled.

## Structure

Next.js App Router uses app/[page] for public pages, app/tools/[slug] for the 30 catalogue entries in lib/data.ts and app/dashboard for the server-side access gate. Shared components include a shadcn-style Radix button, the directory and local workspace. Tailwind CSS, Manrope, Lucide and Framer Motion provide the presentation layer.

## Phase 2 tests

Use Java 21 and the pinned local Firebase CLI. With ports 8080, 9099, 4569 and 3100 available, run **npx firebase emulators:start --only "auth,firestore" --project demo-autoclipp** in one terminal. Build locally and run **node scripts/test.mjs** in another. This starts a temporary Next server and S3rver, uses Edge and isolated demo identities, and writes disposable files under .local-tests. Stop the emulators with Ctrl+C. Run smoke.mjs separately as above.

## Backend

The modular Firebase client exchanges a recent ID token for a server session. lib/schema.ts defines the collection contracts. lib/server.ts handles permissions and credits. lib/r2.ts and lib/assets.ts authorize and validate uploads. The Node API is in app/api/[...path]/route.ts. The dashboard displays up to 25 recent records per history. Admin lists are limited to 100 records. Asset search filters loaded pages. Live billing and generation records require future integrations.

The test server uses a separate APP_ORIGIN on port 3100. Keep that port free and never point the test script at live services. For a manual Google test open /login, choose Continue with Google, complete consent and reload /dashboard before logging out.

## Phase 3

Read AI_PROVIDER_SETUP.md, GEMINI_SETUP.md, AI_COST_MANAGEMENT.md, AI_TOOL_REGISTRY.md, AI_GENERATION_ARCHITECTURE.md and AI_TESTING_REPORT.md before activation. Start the demo emulators above, then run node --conditions=react-server --import tsx scripts/ai-test.ts separately from scripts/test.mjs. Both use port 4569. Never point tests at real billing. Run the worker separately from Next.js.
