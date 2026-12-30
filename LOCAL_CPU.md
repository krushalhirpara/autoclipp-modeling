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

The assistant uses only gemini-3.1-flash-lite with text output. It stays blocked without GEMINI_KEY_RESOURCE in projects/NUMBER/locations/global/keys/KEY_ID format and GEMINI_API_KEY. A resource ID is separate from the secret. Verify current free-tier availability and leave billing disconnected. The existing server identity must be authorized to read the project's billing status and that specific key for comparison. Do not broaden administrator access just to activate this feature. Unverified status blocks requests. A quota response pauses requests for 24 hours. There is no retry or paid fallback. Only explicitly selected photos may be sent to Google. Never submit private customer data without appropriate consent.
