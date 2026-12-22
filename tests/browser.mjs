import { AxeBuilder } from "@axe-core/playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { fixture } from "./harness.mjs";
const f = await fixture(),
  browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHANNEL }
      : process.platform === "win32"
        ? { channel: "msedge" }
        : {},
  );
const errors = [];
const output = ".test-output";
await mkdir(output, { recursive: true });
try {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const p = await context.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(6000);
  const audit = async (name) => {
    const report = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      [],
      name,
    );
  };
  const button = (n) => p.getByRole("button", { name: n, exact: true }),
    click = (n) => button(n).click();
  const role = async (name) => {
    await p.locator(".account").click();
    await p.getByRole("button", { name: "Demo hesablar", exact: true }).click();
    await p
      .getByRole("dialog")
      .getByRole("button", { name, exact: true })
      .click();
    await p.waitForURL("**/kabinet");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
  };
  await p.goto(f.url);
  await p.locator(".teacher-card").first().waitFor();
  for (const [width, height] of [
    [1360, 940],
    [768, 960],
    [375, 812],
    [360, 800],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height });
    const phone = width <= 740;
    await p.locator(phone ? ".filterbar .sort" : ".results .sort").waitFor();
    assert.equal(await p.locator(".filterbar .sort").count(), phone ? 1 : 0);
    assert.equal(await p.locator(".filterbar .quick").count(), phone ? 0 : 3);
    if (phone) {
      const card = await p.locator(".teacher-card").first().boundingBox();
      assert.ok(
        card.width >= width * 0.84 &&
          card.x >= 0 &&
          card.x + card.width <= width,
      );
    }
    await p.evaluate(() => document.fonts.ready);
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await p.screenshot({ path: output + "/discovery-" + width + ".png" });
  }
  for (const language of ["ru", "en", "az"]) {
    await p.locator(".site-language").selectOption(language);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `320px layout overflows for ${language}`,
    );
  }
  await click("Qeydiyyat");
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Hesabı yarat" })
    .waitFor();
  await p.keyboard.press("Escape");
  await click("Menyu");
  await p.locator(".nav.expanded").waitFor();
  await p.keyboard.press("Escape");
  assert.equal(await button("Menyu").getAttribute("aria-expanded"), "false");
  await p.locator(".hero-jump").click();
  await p.waitForURL("**/#axtaris");
  assert.equal(
    await p
      .locator(".filterbar")
      .evaluate((el) => el === document.activeElement),
    true,
  );
  await p.setViewportSize({ width: 375, height: 812 });
  assert.equal(
    await p
      .locator(".writing-pencil")
      .evaluate((el) => el.getAnimations().length),
    0,
  );
  await p.emulateMedia({ reducedMotion: "no-preference" });
  assert.ok(
    await p
      .locator(".writing-pencil")
      .evaluate((el) =>
        el.getAnimations().some((a) => a.animationName === "write-title"),
      ),
  );
  await button("Növbəti səhifə").click();
  await button("Əvvəlki səhifə").click();
  await button("Növbəti səhifə").focus();
  await p.keyboard.press("Enter");
  assert.ok(
    (await p.locator(".schedule-page").innerText()).includes("Rauf Əliyev"),
  );
  await p.emulateMedia({ reducedMotion: "reduce" });
  await button("Əvvəlki səhifə").click();
  assert.ok(
    (await p.locator(".schedule-page").innerText()).includes("Nigar Məmmədova"),
  );
  await audit("Dərs cədvəli");
  const field = p.locator(".class-search input");
  await field.fill("nigar memmedova");
  await field.press("Enter");
  await p.waitForURL("**/*q=nigar*");
  const names = await p.locator(".teacher-card h2").allTextContents();
  assert.ok(
    names.length && names.every((name) => name.includes("Nigar Məmmədova")),
  );
  await p.locator(".teacher-link").first().click();
  await p.locator(".back").click();
  assert.equal(await field.inputValue(), "nigar memmedova");
  await field.clear();
  assert.equal(
    await field.evaluate((el) => el === document.activeElement),
    true,
  );
  await p.locator(".sort select").selectOption("price");
  const prices = (
    await p.locator(".teacher-card .teacher-fee strong").allTextContents()
  ).map((t) => parseFloat(t.replace(",", ".")));
  assert.ok(prices.length > 1 && prices.every(Number.isFinite));
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => a - b),
  );
  assert.equal(await p.locator('.nav a[href="/muellimler"]').count(), 0);
  await p.locator(".teacher-card").first().waitFor();
  await audit("Müəllimlər");
  await field.fill("zzzzzzzz");
  await field.press("Enter");
  await p.locator(".empty button").click();
  await field.fill("Nigar");
  await field.press("Enter");
  await p.locator(".teacher-link").click();
  await p.locator(".folio-cover h1").getByText("Nigar Məmmədova").waitFor();
  await p.locator(".back").click();
  assert.equal(await field.inputValue(), "Nigar");
  await p.goto(f.url);
  await p.locator(".teacher-card").first().waitFor();
  await click("Filtrlər");
  await click("Sınaq dərsi ilə");
  await p.locator(".extra-filters summary").click();
  await p.getByRole("dialog").getByLabel("Dərs günü").selectOption("3");
  await click("Nəticələri göstər");
  assert.equal(new URL(p.url()).searchParams.get("trial"), "1");
  assert.equal(new URL(p.url()).searchParams.get("day"), "3");
  await p.locator(".chips .clear-filters").click();
  await click("Filtrlər");
  await audit("Filtrlər");
  await p.getByRole("dialog").getByLabel("Aylıq büdcə (₼)").fill("1");
  await click("Nəticələri göstər");
  await p.getByText("Müəllim tapılmadı").waitFor();
  assert.ok(p.url().includes("budget=1"));
  await p.locator(".empty button").click();
  await click("Filtrlər");
  await p.keyboard.press("Escape");
  assert.equal(
    await button("Filtrlər").evaluate((e) => e === document.activeElement),
    true,
  );
  assert.equal(await p.locator(".phone-tabs a").count(), 3);
  assert.equal(await p.locator('a[href="/muqayise"]').count(), 0);
  assert.equal(await p.getByText(/müqayisə/i).count(), 0);
  await p.locator(".teacher-link").first().click();
  await p.getByLabel("Ən tez", { exact: true }).fill("23:59");
  await p.getByText("Uyğun qrup tapılmadı").waitFor();
  await p.getByRole("button", { name: /Bütün qrupları göstər/ }).click();
  await p.getByRole("link", { name: "Qrup haqqında" }).first().click();
  assert.equal(await p.getByText(/müqayisə/i).count(), 0);
  for (const width of [320, 390, 1440]) {
    await p.setViewportSize({ width, height: 850 });
    await p.locator(".teacher-actions").waitFor();
    await p.evaluate(() => document.fonts.ready);
    const [profile, question] = await p
      .locator(".teacher-actions a")
      .evaluateAll((links) =>
        links.map((link) => link.getBoundingClientRect().toJSON()),
      );
    assert.ok(profile.height >= 44 && question.height >= 44);
    assert.ok(
      profile.right + 8 <= question.left || profile.bottom + 8 <= question.top,
    );
    assert.ok(question.right <= width);
  }
  await p.setViewportSize({ width: 375, height: 812 });
  await click("Keçidi paylaş");
  assert.equal(
    await p.evaluate(() => navigator.clipboard.readText()),
    f.url + "/qrup/1",
  );
  await p.goto(f.url + "/qrup/1");
  await p.getByRole("heading", { name: "Nigar Məmmədova", level: 1 }).waitFor();
  await p.screenshot({ path: output + "/group-phone.png" });
  await audit("Qrup");
  await click("Sınaq dərsinə yazıl");
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Ailə", exact: true })
    .click();
  await click("Sorğunu göndər");
  await p.waitForURL("**/kabinet");
  await p.reload();
  await p.getByText("Müəllimin cavabı gözlənilir", { exact: true }).waitFor();
  await p.locator(".account").click();
  await click("Hesabdan çıx");
  await role("Ailə");
  await p.getByText("Müəllimin cavabı gözlənilir", { exact: true }).waitFor();
  await role("Müəllim · Nigar Məmmədova");
  const record = p.locator(".record").filter({ hasText: "Şagird A" });
  await record.getByRole("button", { name: "Sorğunu qəbul et" }).click();
  await record
    .getByRole("button", { name: "İştirak edib (demo)", exact: true })
    .click();
  await role("Ailə");
  await click("İlk aya davam et");
  await role("Müəllim · Nigar Məmmədova");
  await record
    .getByRole("button", { name: "İlk ayın ödənişini təsdiqlə (demo)" })
    .click();
  await click("Xidmət haqları");
  await p
    .locator(".panel")
    .filter({ hasText: "Şagird A" })
    .getByText("10 ₼ xidmət haqqı")
    .waitFor();
  await role("Operator");
  await click("Xidmət haqları");
  const invoice = p.locator("article").filter({ hasText: "Şagird A" });
  await invoice
    .getByRole("button", { name: "Hesablaşmanı təsdiqlə (demo)" })
    .click();
  await invoice.getByText("Hesablaşılıb").waitFor();
  await p.setViewportSize({ width: 1360, height: 940 });
  await p.screenshot({ path: output + "/operator-fees.png" });
  await audit("Operator");
  await p.goto(f.url);
  await p.setViewportSize({ width: 360, height: 800 });
  await p.addStyleTag({ content: "html{font-size:150%}" });
  await p.locator(".teacher-card").first().waitFor();
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "large text overflows",
  );
  await p.goto(f.url + "/qrup/999");
  await p.getByText("Qrup tapılmadı").waitFor();
  let release;
  const delayed = new Promise((r) => {
    release = r;
  });
  await p.route("**/api/state", async (route) => {
    await delayed;
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Məlumat yüklənmədi." }),
    });
  });
  await p.goto(f.url);
  await p.getByText("Müəllimlər yüklənir…").waitFor();
  release();
  await p.getByRole("alert").waitFor();
  await p.unrouteAll({ behavior: "wait" });
  await click("Yenidən yoxla");
  await p.locator(".teacher-card").first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS browser journey, clipboard share, sign-in persistence, responsive screenshots, large text, reduced motion, focus return and recovery.",
  );
} finally {
  await browser.close();
  await f.close();
}
