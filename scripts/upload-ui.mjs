import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ baseURL: "http://localhost:3000" });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.name));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push("console");
  });
  await p.goto("/login", { waitUntil: "networkidle" });
  assert.equal((await p.request.get("/icon.svg")).status(), 200);
  assert.deepEqual(errors, []);
  const paths = [
    ...(await (await p.request.get("/sitemap.xml")).text()).matchAll(
      /<loc>[^<]+(\/tools\/[^<]+)<\/loc>/g,
    ),
  ].map((m) => m[1]);
  assert.equal(paths.length, 30);
  let calls = 0;
  await p.route("**/api/storage/presign-upload", (r) => {
    calls++;
    return r.fulfill({
      status: 429,
      json: { error: "Upload rate limit reached" },
    });
  });
  for (const path of paths) {
    await p.goto(path);
    const n = calls;
    await p.locator("input[type=file]").first().setInputFiles("public/0.webp");
    await p.getByText("Upload failed: Upload rate limit reached").waitFor();
    await p.getByRole("button", { name: "Retry" }).click();
    await p.getByRole("button", { name: "Retry" }).waitFor();
    assert.equal(calls, n + 2);
    await p.getByRole("button", { name: "Remove image" }).click();
    assert.equal(await p.locator(".drop img").count(), 0);
  }
  console.log(
    "30 tools: automatic start, simulated 429, retry and removal passed",
  );
} finally {
  await b.close();
}
