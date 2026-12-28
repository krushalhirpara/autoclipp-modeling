# AutoClipp AI

Transform Your Ideas Into Reality.

## Local setup

Use Node.js LTS (tested on 26) and npm. Run `npm ci` then `npm run dev`. Visit http://localhost:3000, /tools and /dashboard. The dashboard preview is development-only. Production redirects to /login.

## Checks

Run `npm run lint`, `npm run check` and `npm run build`. Start the production build with `npx next start -H 127.0.0.1 -p 3100`. In another terminal run `node smoke.mjs` with Microsoft Edge installed. The Playwright suite checks the sitemap routes at seven widths, errors, redirects, menu, search, local upload and reset.

## Configuration

Set NEXT_PUBLIC_SITE_URL to the canonical origin before a deployment and rebuild for sitemap, robots and Open Graph URLs. No credentials are needed locally. The four WebP images are original AI-generated examples. Uploaded images stay in the current page. Generation, account access, contact delivery and purchases are unavailable. Policy text is draft.

## Structure

Next.js App Router uses app/[page] for public pages, app/tools/[slug] for the 30 catalogue entries in lib/data.ts and app/dashboard for the server-side access gate. Shared components include a shadcn-style Radix button, the directory and local workspace. Tailwind CSS, Manrope, Lucide and Framer Motion provide the presentation layer.
