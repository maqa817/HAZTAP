import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixture } from "./harness.mjs";
const f = await fixture(),
  browser = await chromium.launch(
    process.platform === "win32" ? { channel: "msedge" } : {},
  );
try {
  const ctx = await browser.newContext({
    viewport: { width: 1360, height: 980 },
  });
  await ctx.request.post(f.url + "/api/demo", { data: { account: "t1" } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(4500);
  p.on("pageerror", (e) => console.error(e));
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto(f.url + "/kabinet");
  await click("Qruplar");
  await click("Şəxsi qrup yarat");
  await p.getByLabel("Fənn (istəyə görə)").fill("Riyaziyyat · 9A");
  await p.getByLabel("Aylıq ödəniş (₼)").fill("80");
  await click("Davam et");
  await p.getByLabel("Başlama tarixi").fill("2026-09-01");
  await click("Cümə");
  await click("Davam et");
  await p
    .getByRole("dialog")
    .getByLabel("Şagirdlər")
    .fill("Nərmin Əliyeva\nƏli Məmmədli");
  await click("Yadda saxla");
  await p.locator(".jr-row").first().click();
  await p.getByLabel("Ödənilib (₼)").fill("30.50");
  await p.getByLabel("Ayın qeydi").fill("İlk həftə");
  await click("Yadda saxla");
  await p.getByText("İlk həftə", { exact: true }).waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: ".test-output/journal.png" });
  await click("Növbəti ay");
  assert.equal(await p.locator(".jr-totals b").nth(1).textContent(), "0 ₼");
  await click("Əvvəlki ay");
  await p.getByText("İlk həftə", { exact: true }).waitFor();
  await p.setViewportSize({ width: 375, height: 812 });
  await p
    .locator(".jr")
    .screenshot({ path: ".test-output/journal-mobile.png" });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.reload();
  await click("Qruplar");
  const state = await f.read(await f.login("t1"));
  assert.equal(state.journal.payments[0].paid, 3050);
  assert.equal((await f.read()).journal, undefined);
  const other = await f.login("t2");
  assert.deepEqual((await f.read(other)).journal.groups, []);
  assert.equal(
    (
      await f.act(other, "journal", {
        kind: "deleteGroup",
        gid: state.journal.groups[0].id,
      })
    ).status,
    400,
  );
  console.log(
    "PASS journal, payments, monthly navigation, persistence, owner isolation",
  );
} finally {
  await browser.close();
  await f.close();
}
