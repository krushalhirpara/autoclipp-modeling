# Generation operations

The Node API authenticates a revoked-session-checked Firebase cookie and checks account status, email verification and write origin. Input references are Firestore IDs. The API validates ownership on submission. The worker checks it again, validates private R2 metadata, decodes images, strips metadata and resizes inputs to at most 2048 px. No arbitrary URLs are accepted.

A Firestore transaction creates generations/{id}, aiQueue/{id}, usage counters and the wallet reserve. IDs derive from UID and a request UUID. Reusing a UUID for different input fails. The durable queue uses a single indexed due field. Generations reuse the userId and createdAt index in firestore.indexes.json. Keep administrative queue, usage, staging, settings and configuration collections private. Default rules deny access to them.

## Deployment

Deploy the Next.js application on Vercel. Run a separate supervised Node process with the same backend secrets and installed dependencies, including tsx. From the project root run:

    node --conditions=react-server --env-file=.env.local --import tsx scripts/worker.ts

Omit --env-file on hosts injecting environment variables. Use one supervised process initially. Additional workers can compete via transactions. Use --once for an external scheduler with a sufficient run duration. A stale heartbeat blocks submission. Monitor queue age and staging failures. Keep server clocks synchronized. Do not use post-response work on Vercel.

The worker claims queued jobs, calls one adapter per requested output, validates the result and stores PNG originals with WebP preview and thumbnail companions. Each output is linked in an atomic metadata and usage transaction. Generated files are automatically saved. Completed multi-view catalogues include a private ZIP when quota permits. Deleting any member invalidates the stored ZIP. The browser can assemble a ZIP from accessible images if no archive was stored. No external queue vendor is required.

Only unclaimed work can be cancelled. An expired processing lease is settled from existing outputs without replaying an uncertain paid call. Capture charges for usable outputs and refund the remainder. A known pre-dispatch input error permits an explicit new request. Do not retry timeouts automatically. Reconcile unknown provider charges against the billing console. Old staging records for completed jobs without a corresponding asset can be removed by the worker after 24 hours. Existing ready assets are excluded.