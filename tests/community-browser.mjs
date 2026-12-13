import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixture } from "./harness.mjs";
const f = await fixture(),
  browser = await chromium.launch(
    process.platform === "win32" ? { channel: "msedge" } : {},
  );
try {
  async function session(id, width) {
    const c = await browser.newContext({
      viewport: { width, height: 850 },
      reducedMotion: "reduce",
    });
    await c.addCookies([
      { name: "haztap", value: await f.login(id), url: f.url },
    ]);
    const p = await c.newPage();
    p.setDefaultTimeout(7000);
    return p;
  }
  const admin = await session("operator", 1280),
    learner = await session("family", 375),
    teacher = await session("t1", 375);
  await admin.goto(f.url + "/admin");
  await admin.getByRole("button", { name: "Bonus mağazası" }).click();
  await admin
    .getByText("Yeni imtahan və ya xal paketi", { exact: true })
    .click();
  await admin.getByLabel("Məhsulun adı").fill("Sınaq yoxlaması");
  await admin.getByLabel("Qiymət (xal)").fill("10");
  await admin.getByRole("button", { name: "Yadda saxla", exact: true }).click();
  const row = admin.getByRole("row").filter({ hasText: "Sınaq yoxlaması" });
  await row.getByRole("button").click();
  await admin
    .getByLabel("Hər sətirdə bir istifadə edilməmiş imtahan kodu")
    .fill("UI-EXAM-CODE");
  await admin.getByRole("button", { name: "Kodları əlavə et" }).click();
  await admin
    .getByRole("button", { name: "İstifadəçilər", exact: true })
    .click();
  await admin
    .getByRole("row")
    .filter({ hasText: "Demo ailə" })
    .getByRole("button")
    .click();
  await admin.getByLabel("Xal dəyişikliyi (+/−)").fill("12");
  await admin.getByLabel("Dəyişiklik səbəbi").fill("Test grant");
  await admin.getByRole("button", { name: "Balansı yenilə" }).click();
  await admin
    .getByRole("row")
    .filter({ hasText: "Demo ailə" })
    .getByRole("cell", { name: "12", exact: true })
    .waitFor();
  await learner.goto(f.url + "/bonuslar");
  await learner.locator(".study-plan summary").click();
  await learner.getByLabel("Fənn və ya mövzu").fill("Kəsrlər");
  await learner.locator(".study-body input[type=checkbox]").first().check();
  await learner.getByRole("button", { name: "Planı saxla" }).click();
  await learner
    .getByRole("button", { name: "Planı saxla" })
    .evaluate((el) => el.blur());
  await learner.locator(".study-body button.blue:disabled").waitFor();
  await learner
    .getByRole("button", { name: "Hədəf seç · Güvən sınaq imtahanı" })
    .click();
  await learner.locator(".goal h2").getByText("Güvən sınaq imtahanı").waitFor();
  await learner.reload();
  await learner.locator(".goal h2").getByText("Güvən sınaq imtahanı").waitFor();
  await learner.locator(".study-plan summary").click();
  assert.equal(
    await learner.getByLabel("Fənn və ya mövzu").inputValue(),
    "Kəsrlər",
  );
  assert.ok(
    await learner
      .locator(".study-body input[type=checkbox]")
      .first()
      .isChecked(),
  );
  const reward = learner
    .locator("article")
    .filter({ hasText: "Sınaq yoxlaması" });
  await reward.getByRole("button", { name: "İmtahan kodunu al" }).click();
  await learner
    .getByRole("dialog")
    .getByRole("button", { name: "Təsdiqlə", exact: true })
    .click();
  await learner.getByText("UI-EXAM-CODE").waitFor();
  await teacher.goto(f.url + "/bonuslar");
  await teacher.getByRole("button", { name: "Hədəf seç · Şam meşəsi" }).click();
  await teacher.locator(".goal h2").getByText("Şam meşəsi").waitFor();
  for (const page of [teacher, learner])
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await learner.goto(f.url + "/mesajlar?muellim=t1&qrup=1");
  await learner.getByRole("button", { name: "Maraq dəvəti göndər" }).click();
  await teacher.goto(f.url + "/mesajlar");
  await teacher.getByRole("button", { name: "Dəvəti qəbul et" }).click();
  await teacher
    .getByLabel("Mesaj", { exact: true })
    .fill("Dərs saat dörddə başlayır.");
  await teacher.getByRole("button", { name: "Göndər", exact: true }).click();
  await learner.reload();
  await learner
    .getByText("Dərs saat dörddə başlayır.", { exact: true })
    .waitFor();
  await admin.getByRole("button", { name: "Yazışmalar", exact: true }).click();
  await admin
    .getByRole("row")
    .filter({ hasText: "Nigar Məmmədova" })
    .getByRole("button")
    .click();
  await admin
    .getByText("Dərs saat dörddə başlayır.", { exact: true })
    .waitFor();
  await admin.setViewportSize({ width: 375, height: 812 });
  assert.ok(
    await admin.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Admin mobile overflow",
  );
  await admin.screenshot({ path: ".test-output/admin-chat-mobile.png" });
  console.log(
    "PASS admin inventory and points, student voucher redemption, accepted invitations, private messages and admin transcript.",
  );
} finally {
  await browser.close();
  await f.close();
}
