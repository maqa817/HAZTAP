import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { fixture } from "./harness.mjs";
const f = await fixture(),
  browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHANNEL }
      : process.platform === "win32"
        ? { channel: "msedge" }
        : {},
  );
try {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  const click = (n) => p.getByRole("button", { name: n, exact: true }).click();
  await p.goto(f.url + "/qrup/1");
  await p.getByRole("link", { name: "Müəllimin profilinə bax" }).click();
  await p
    .getByRole("heading", { name: "Nigar Məmmədova", exact: true })
    .waitFor();
  await click("Profili paylaş");
  assert.equal(
    await p.evaluate(() => navigator.clipboard.readText()),
    f.url + "/muellim/t1",
  );
  const offers = p.locator(".folio-offer");
  assert.equal(await offers.count(), 3);
  await click("Bildirişi bağla");
  await mkdir(".test-output", { recursive: true });
  for (const [width, height] of [
    [1360, 940],
    [375, 812],
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => document.fonts.ready);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.screenshot({ path: ".test-output/teacher-" + width + ".png" });
  }
  await click("Haqqında");
  await p.getByRole("heading", { name: "Müəllim haqqında" }).waitFor();
  await click("Qruplar (3)");
  await p.evaluate(async () => {
    const running = document
      .getAnimations()
      .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime));
    await Promise.allSettled(running.map((a) => a.finished));
  });
  const report = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    report.violations.map((v) => v.id),
    [],
  );
  await click("Portfel (3)");
  await p
    .getByRole("heading", { name: "Qrup layihəsi üzrə iştirak sertifikatı" })
    .waitFor();
  await click("Qruplar (3)");
  const g = offers
    .filter({ has: p.getByRole("link", { name: "Sınaq dərsinə yazıl" }) })
    .first();
  const select = g.getByRole("combobox");
  const shortcuts = g.locator(".session-options button");
  await shortcuts.nth(1).click();
  assert.equal(await select.evaluate((el) => el.selectedIndex), 1);
  await shortcuts.first().click();
  assert.equal(await select.evaluate((el) => el.selectedIndex), 0);
  await select.selectOption({ index: 1 });
  assert.equal(await shortcuts.nth(1).getAttribute("aria-pressed"), "true");
  const picked = Number(await select.inputValue());
  await g.getByRole("link", { name: "Sınaq dərsinə yazıl" }).click();
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Ailə", exact: true })
    .click();
  await click("Sorğunu göndər");
  await p.waitForURL("**/kabinet");
  const familyState = await p.evaluate(
    async () => await (await fetch("/api/state")).json(),
  );
  assert.equal(familyState.bookings[0].sid, picked);
  await p.locator(".account").click();
  await click("Müəllim · Nigar Məmmədova");
  await click("Profil");
  await click("Profili redaktə et");
  await click("Davam et");
  await p.locator(".portrait-box input").setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: await p.locator(".portrait-box .folio-avatar").screenshot(),
  });
  await p.locator(".portrait-box img").waitFor();
  await click("Davam et");
  await p.getByRole("heading", { name: "Dərslərin necə keçir?" }).waitFor();
  await click("Davam et");
  await click("Nailiyyət");
  let dlg = p.getByRole("dialog", { name: "Profilə əlavə et" });
  await dlg.getByLabel("Paylaşımın növü").selectOption("outcome");
  await dlg.getByLabel("Başlıq").fill("Müstəqil məsələ həlli");
  await dlg.getByLabel("Açıqlama").fill("Şagird tapşırığı sərbəst izah etdi.");
  await dlg.getByLabel("Aid olduğu qrup").selectOption("1");
  await click("Əlavə et");
  await click("Davam et");
  await click("Portfel (4)");
  await p.getByRole("heading", { name: "Müstəqil məsələ həlli" }).waitFor();
  assert.equal(
    (await f.read()).teachers.find((t) => t.id === "t1").entries.length,
    3,
  );
  await click("Geri");
  await click("Davam et");
  await click("Profili yadda saxla");
  await p.locator(".studio-banner img").waitFor();
  await click("Profili redaktə et");
  await click("Portfel");
  await click("Profildən sil · Müstəqil məsələ həlli");
  await click("Paylaşımı sil");
  await p.keyboard.press("Escape");
  await click("Yadda saxlamadan çıx");
  await p.getByRole("link", { name: "Profilə bax", exact: true }).click();
  await p.reload();
  await click("Portfel (4)");
  await p.locator(".folio-avatar img").waitFor();
  await click("Şagird uğuru");
  assert.equal(await p.locator(".folio-post").count(), 2);
  await p.getByRole("heading", { name: "Müstəqil məsələ həlli" }).waitFor();
  console.log(
    "PASS shareable teacher page, phone and desktop layouts, accessible controls, selected trial date, teacher publish and reload.",
  );
} finally {
  await browser.close();
  await f.close();
}
