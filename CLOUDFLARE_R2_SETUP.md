# Private object storage

In Cloudflare → R2 Object Storage, create autoclipp-storage. Leave r2.dev, custom public domains and public access disabled. Under Manage R2 API tokens create an Object Read & Write token scoped to this bucket only. Save the access key ID, secret access key, account ID and S3 endpoint as described in ENVIRONMENT_SETUP.md. The default endpoint is https://ACCOUNT_ID.r2.cloudflarestorage.com. Use the displayed endpoint for jurisdictional buckets. Region is auto.

In bucket Settings → CORS Policy, paste the array below. Replace the example production origin with the exact approved HTTPS origin. Omit localhost on a production-only bucket.

```json
[{"AllowedOrigins":["http://localhost:3000","https://your-approved-domain.example"],"AllowedMethods":["PUT","GET","HEAD"],"AllowedHeaders":["Content-Type"],"ExposeHeaders":["ETag","Content-Length"],"MaxAgeSeconds":300}]
```

Test a small WebP in Dashboard → Saved Images after sign-in. Inspect the browser PUT to the S3 endpoint, preview, download, delete and verify absence in the bucket. Never paste signed URLs in logs or tickets.

The browser writes only to users/{uid}/temporary/{uuid}. The server reads and validates the image before saving the verified bytes to uploads, avatars, textile-designs, model-images or catalogues under that user. Reserve projects/{projectId}, generations/{generationId}, videos and exports for trusted future jobs. Do not accept MP4 or ZIP yet. Reserve public/website-assets for explicitly approved delivery only. No anonymous bucket reader is configured.

Run the cleanup procedure in SECURITY.md. Track bytes and Class A/B requests in the R2 dashboard. Validation adds reads, writes and transient copies. Monitor hosting bandwidth and compute separately. Check [current R2 pricing](https://developers.cloudflare.com/r2/pricing/) before planning capacity.
Studio source uploads map to textile-designs, model-images and catalogues. Reference files use uploads. Selecting a tool image automatically starts upload. Wait for verified success before navigating away. Rotate any shared credentials before deployment and retest with a disposable image.
