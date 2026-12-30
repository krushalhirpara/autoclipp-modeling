# AutoClipp local CPU processing

Start one worker and one website from the repository root in separate PowerShell terminals. Keep both running. The worker polls Firestore every ten seconds and launches a private Python subprocess per job. There is no inference URL or inbound AI port. The ComfyUI draft is inactive. Do not run multiple workers on this machine.

```powershell
node --env-file=.env.local --conditions=react-server --import tsx scripts/worker.ts
```

```powershell
npm.cmd run dev -- -H 127.0.0.1 -p 3000
```

Open http://localhost:3000 and sign in with a verified account. Local processing requires LOCAL_CPU_ENABLED=true and AI_GENERATION_TIMEOUT_MS=300000 in .env.local. Keep AI_GENERATION_ENABLED=false. Paid image adapters are disconnected. Stop the worker with Ctrl+C after the queue drains. Its heartbeat expires after 60 seconds. Firebase and R2 operations still use the network and their normal quotas.

## Operations

- /tools/background-remover offers transparent PNG, white, black and lilac backgrounds using U²-Net human and object segmentation. Inspect fine edges before publication.
- /tools/product-photo-enhancer offers autocontrast and sharpening, longest-edge 512 or 1024 px resize, centered square crop, quality 70 JPEG compression and PNG, JPEG and WebP conversion. Ordinary transforms use RGB. Use the remover for transparent output. Compression may increase the size of already compressed inputs.
- /tools/image-upscaler accepts up to 768 px on each side. Real-ESRGAN x4plus runs in overlapping CPU tiles. The 2x option reduces the 4x prediction using Lanczos. Large requests may time out.
- All three use one input and one result. The worker caps the source at 2048 px per side. Outputs must be at least 256 px on both sides and pass the file size limit. A failed job returns its reservation. Cancel while queued. Active inference is bounded by the worker timeout.
- One credit per result and ten outputs per user per UTC day are defaults when no admin override exists. The worker processes one job at a time. The other 27 image workspaces have no active provider.

## Windows environment

This installation uses per-user Python 3.12.10 and %LOCALAPPDATA%\AutoClipp\venv. To reproduce it after reviewing model terms, use the following commands. Do not commit weights or environment files.

```powershell
$d = "$env:LOCALAPPDATA\AutoClipp"
& "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe" -m venv "$d\venv"
$p = "$d\venv\Scripts\python.exe"
& $p -m pip install "rembg[cpu]==2.0.99" psutil==7.2.2 pillow==13.0.0 onnxruntime==1.32.0
& $p -m pip install torch==2.16.0 --index-url https://download.pytorch.org/whl/cpu
$env:U2NET_HOME=$d
& $p -c "import rembg; rembg.new_session('u2netp',providers=['CPUExecutionProvider'])"
curl.exe -fsSL https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth -o "$d\x4.pth"
& $p scripts/local-test.py
```

The mask file lives under models/u2netp/u2netp.onnx in that external directory. rembg verifies its checksum. The upscaler verifies the x4plus SHA-256 before loading weights. See [rembg MIT](https://github.com/danielgatis/rembg), [U²-Net Apache 2.0](https://github.com/xuebinqin/U-2-Net) and [Real-ESRGAN BSD 3-Clause](https://github.com/xinntao/Real-ESRGAN/blob/master/LICENSE). Retain license notices when redistributing. No diffusion or virtual try-on checkpoints are installed.

For emulator testing follow README.md. Set $env:TEST_CPU="yes" before scripts/ai-test.ts to add real local compression through the isolated queue, storage, history and wallet test. Run scripts/test.mjs separately. The browser suite uses emulated identities and local S3.

## Optional text assistant

The Gemini writing assistant appears in every tool workspace. The eight modes return text only. Gemini project verification is separate from the local CPU worker and the paid image switch. Leave AI_GENERATION_ENABLED=false.

### Verify without generating

1. In [AI Studio API keys](https://aistudio.google.com/api-keys), locate the configured key privately. Check the owning project in [Projects](https://aistudio.google.com/projects) and confirm Free tier. Do not link billing, add prepaid credits or upgrade. A Firebase project ID alone does not prove key ownership.
2. In the Google Cloud API library for the verifier project autoclipp-ai-e17a7, enable [API Keys API](https://console.cloud.google.com/apis/library/apikeys.googleapis.com?project=autoclipp-ai-e17a7) and [Cloud Billing API](https://console.cloud.google.com/apis/library/cloudbilling.googleapis.com?project=autoclipp-ai-e17a7). Stop if asked to set up billing.
3. On the key owner's project, use IAM & Admin > Roles > Create role only if the current identity lacks these permissions. Add only apikeys.keys.lookup and resourcemanager.projects.get as needed. Under IAM > Grant access select the service account identified by FIREBASE_CLIENT_EMAIL and assign the custom role. Do not grant key-string retrieval, billing administration or project-wide editor access.
4. Set GEMINI_FREE_PROJECT_ID in .env.local to the project ID confirmed as Free in AI Studio. Keep FIREBASE_PROJECT_ID unchanged. Run the read-only check below. It looks up the key owner and uses that numeric project to request billing information. It only reports the number after Google's billing record matches the expected project ID, confirms billing is disabled and has no account attached. GEMINI_KEY_RESOURCE is optional. If used, its exact projects/NUMBER/locations/global/keys/KEY_ID path must match the lookup result. Never place the key string there.
5. To save the confirmed number, append --pin to the check command. This adds only GEMINI_FREE_PROJECT_NUMBER to .env.local after successful verification. It refuses to overwrite an existing setting. It never sends a generation request.
6. Repeat the check and restart the Next.js process after environment changes. A blocked check requires no changes to the CPU worker. If the owner has billing linked, leave the assistant blocked. Never unlink billing from a shared production project to get past this check.

```powershell
node --env-file=.env.local --conditions=react-server --import tsx scripts/gemini-check.ts
```

The server checks key ownership, the pinned project, gemini-3.1-flash-lite availability and unlinked billing before each generation. Google requires a query parameter for lookupKey. Keep HTTP debug and outbound URL logging disabled. The check is a snapshot. Keep the project unlinked and restrict who can change billing. There is no automatic retry or model fallback. HTTP 429 pauses all text requests for 24 hours. Only explicitly selected photos are sent. Free-tier data can be used for product improvement. Use non-sensitive samples.

After verification, sign in with a verified test account, open /tools/product-photo-enhancer and expand Gemini writing assistant. Try Prompt with a product brief, then Image analysis with an owned uploaded sample and Include the first photo selected. Consent is required. Check Recent writing history and wallet activity. Each completed response costs one AutoClipp credit, independent of Google billing. The server saves results in textGenerations and debits the wallet in one transaction. Failed and blocked requests do not debit the wallet. Never deliberately exhaust live quota to test rate limits.
