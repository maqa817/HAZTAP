import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixture } from "./harness.mjs";
const f = await fixture(),
  b = await chromium.launch(
    process.env.PLAYWRIGHT_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHANNEL }
      : process.platform === "win32"
        ? { channel: "msedge" }
        : {},
  );
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 940 } });
  p.setDefaultTimeout(5000);
  const button = (name) => p.getByRole("button", { name, exact: true }),
    click = (name) => button(name).click();
  const register = async (kind, name, email) => {
    const d = p.getByRole("dialog");
    await d.getByRole("button", { name: "Qeydiyyat", exact: true }).click();
    await d.getByLabel(kind, { exact: true }).check();
    await d
      .getByLabel(kind === "Şagird" ? "Ad və ya ləqəb" : "Ad və soyad", {
        exact: true,
      })
      .fill(name);
    await d.getByLabel("E-poçt").fill(email);
    await d.getByLabel(/Şifrə/).fill("test-only-passphrase");
    await d.getByRole("button", { name: "Hesabı yarat" }).click();
    await d
      .getByRole("button", { name: "Hesabı yarat" })
      .waitFor({ state: "hidden" });
  };
  await p.goto(f.url);
  await click("Qeydiyyat");
  await register("Müəllim", "Pilot müəllim", "teacher@example.invalid");
  await p
    .getByLabel("Özünüzü təqdim edin")
    .fill("Qrupda məsələ həlli və həftəlik təkrar.");
  await p
    .getByLabel("Tədris üsulu", { exact: true })
    .fill("Fərdi tapşırıq və birgə yoxlama.");
  await click("Profili yadda saxla");
  await click("Qruplar");
  await click("Yeni qrup yarat");
  await p.getByLabel("Məxfi görüş yeri").fill("Private example room");
  await click("Qrupu yadda saxla");
  await p.getByRole("link", { name: "Ailə görünüşü" }).click();
  const groupURL = p.url();
  assert.ok(groupURL.includes("100000"));
  await p.locator(".account").click();
  await click("Hesabdan çıx");
  await p.goto(groupURL);
  await click("Sınaq dərsinə yazıl");
  await register("Şagird", "Pilot şagird", "student@example.invalid");
  await click("Sorğunu göndər");
  await p.getByRole("heading", { name: "Şagird kabineti" }).waitFor();
  await click("Şagirdlər");
  await p.getByLabel("Üstünlük verilən ərazi").fill("Əhmədli");
  await click("Şagird profilini saxla");
  await p.reload();
  await click("Şagirdlər");
  assert.equal(
    await p.getByLabel("Üstünlük verilən ərazi").inputValue(),
    "Əhmədli",
  );
  await p.locator(".account").click();
  await click("Hesabdan çıx");
  await p.locator(".account").click();
  const dialog = p.getByRole("dialog");
  await dialog.getByLabel("E-poçt").fill("teacher@example.invalid");
  await dialog
    .getByLabel("Şifrə", { exact: true })
    .fill("test-only-passphrase");
  await click("Hesaba daxil ol");
  await p.getByText("Riyaziyyat hazırlığı · Pilot şagird").waitFor();
  await click("Sorğunu qəbul et");
  await p.getByText("Yer təsdiqlənib", { exact: true }).waitFor();
  const teacherState = await p.evaluate(
    async () => await (await fetch("/api/state")).json(),
  );
  assert.equal(teacherState.bookings[0].contact, "student@example.invalid");
  assert.equal(teacherState.me.demo, false);
  const demoOp = await f.login("operator");
  const demoState = await f.read(demoOp);
  assert.ok(!JSON.stringify(demoState).includes("student@example.invalid"));
  assert.ok(!JSON.stringify(demoState).includes("Private example room"));
  assert.equal(
    (await f.request("demo", { account: teacherState.me.id })).status,
    404,
  );
  assert.equal(
    (
      await f.request("register", {
        kind: "owner",
        email: "owner@example.invalid",
        name: "owner",
        password: "test-only-passphrase",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await f.request("login", {
        email: "teacher@example.invalid",
        password: "wrong",
      })
    ).status,
    401,
  );
  console.log(
    "PASS teacher registration, profile, listing creation, public share, student registration and private profile persistence, password sign-in and demo isolation.",
  );
} finally {
  await b.close();
  await f.close();
}
