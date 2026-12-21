import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixture } from "./harness.mjs";
import terms from "../shared/terms.json" with { type: "json" };

const f = await fixture();
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const token = (
    await f.request("register", {
      name: "Teacher",
      kind: "teacher",
      email: "host@test.invalid",
      password: "ten-characters",
      termsVersion: terms.version,
      native: true,
    })
  ).data.token;
  const { me } = await f.read(token);
  const teacher = await browser.newPage({
    viewport: { width: 375, height: 815 },
  });
  await teacher
    .context()
    .addCookies([{ name: "haztap", value: token, url: f.url }]);
  await teacher.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    });
  });
  const link = f.url + "/?ref=" + me.code;
  for (const path of ["/kabinet", "/bonuslar"]) {
    await teacher.goto(f.url + path);
    await teacher
      .getByRole("button", { name: "Dəvət linkini kopyala" })
      .click({ timeout: 8000 });
    assert.equal(await teacher.evaluate(() => window.copied), link);
    assert.ok(
      await teacher.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  for (const role of ["Müəllim", "Şagird"]) {
    const page = await browser.newPage({
      viewport: { width: 375, height: 815 },
    });
    page.setDefaultTimeout(8000);
    await page.goto(link);
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(role, { exact: true }).check();
    assert.equal(
      await dialog.getByLabel("Dəvət kodu (istəyə görə)").inputValue(),
      me.code,
    );
    await dialog
      .getByLabel(role === "Şagird" ? "Ad" : "Ad və soyad", { exact: true })
      .fill(role);
    await dialog
      .getByLabel("E-poçt")
      .fill((role === "Şagird" ? "student" : "teacher") + "@test.invalid");
    await dialog.getByLabel("Şifrə", { exact: true }).fill("Try1234!");
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Hesabı yarat" }).click();
    await page.waitForURL("**/kabinet");
    await page.goto(link);
    await page.locator(".nav").waitFor({ state: "attached" });
    assert.equal(await dialog.count(), 0);
    await page.close();
  }
  await teacher.reload();
  await teacher
    .locator(".invite-strip")
    .getByText("2", { exact: true })
    .waitFor({ timeout: 8000 });
  const wallet = (await f.request("community", null, token)).data;
  assert.equal(wallet.invited, 2);
  assert.equal(wallet.points, 50);
  console.log("PASS teacher link, both roles, 2 sign-ups and 50 points");
} finally {
  await browser.close();
  await f.close();
}
