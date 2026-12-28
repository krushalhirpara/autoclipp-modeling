# Environment

From the repository root in PowerShell run `if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }`. Edit the ignored file locally. Never paste credentials into chat. Use the same names in Vercel settings without surrounding shell quotes.

- NEXT_PUBLIC_APP_NAME is AutoClipp AI. NEXT_PUBLIC_APP_URL is the exact browser origin, http://localhost:3000 for development. Use HTTPS in production. Rebuild after public configuration changes.
- NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID, NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID and NEXT_PUBLIC_FIREBASE_APP_ID come from the Firebase web registration. NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID is optional. Web config is public.
- FIREBASE_PROJECT_ID must match the web project. FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY belong to its server identity. Use a quoted PEM with escaped newline characters (\\n in the JSON representation, one backslash followed by n in the env file) or the multiline value in the hosting secret editor.
- CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_ENDPOINT and R2_REGION identify the private bucket and credentials. R2_SIGNED_URL_EXPIRY defaults to 300 seconds, maximum 900.
- TRIAL_CREDITS defaults to 5 per verified UID. STORAGE_QUOTA_MB defaults to 500 MiB including reservations. Trusted users/{uid}.quotaBytes overrides the default. UPLOAD_MAX_MB defaults to 20 MiB (maximum 50). MAX_CONCURRENT_UPLOADS defaults to 3. Tool-only local previews have a separate 20 MiB limit.
- Leave Gemini, OpenAI and Razorpay variables empty.

Restart npm run dev after edits. Without credentials the public site still works. Account requests report missing setup. Use an isolated deployment and separate test credentials for staging.