import { chromium } from "playwright";
import assert from "node:assert/strict";
const baseURL = "http://127.0.0.1:3100";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ baseURL });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const xml = await (await p.request.get("/sitemap.xml")).text();
  const routes = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(
    (m) => new URL(m[1]).pathname,
  );
  assert.equal(routes.length, 42);
  for (const path of routes) {
    assert.equal((await p.goto(path)).status(), 200, path);
    await p.locator("h1").first().waitFor();
    for (const width of [320, 375, 390, 768, 1024, 1440, 1920]) {
      await p.setViewportSize({ width, height: 900 });
      if (
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        errors.push(path + " " + width);
    }
  }
  console.log("42 pages checked", errors);
  assert.equal((await p.goto("/missing-page")).status(), 404);
  await p.goto("/dashboard");
  assert.ok(p.url().endsWith("/login"));
  await p.goto("/tools");
  await p.getByRole("searchbox").fill("saree");
  await p.locator(".card").first().click();
  await p.locator("input[type=file]").first().setInputFiles("public/0.webp");
  await p.locator(".drop img").waitFor();
  assert.ok(await p.getByText("Generate", { exact: true }).isDisabled());
  await p.getByText(/Upload failed/).waitFor();
  await p.getByText("Reset", { exact: true }).click();
  assert.equal(await p.locator(".drop img").count(), 0);
  await p.setViewportSize({ width: 320, height: 800 });
  await p.goto("/");
  await p.getByLabel("Navigation", { exact: true }).click();
  await p.getByRole("button", { name: "AI Tools" }).click();
  await p.locator(".mega a").first().click();
  await p.waitForURL("**/tools");
  assert.deepEqual(errors, []);
  console.log("PASS");
} finally {
  await b.close();
}
