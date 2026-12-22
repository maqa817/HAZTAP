import { register as createOwner } from "../server/identity.mjs";
import terms from "../shared/terms.json" with { type: "json" };
import assert from "node:assert/strict";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium, devices } from "playwright";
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
      .getByLabel(kind === "Şagird" ? "Ad" : "Ad və soyad", {
        exact: true,
      })
      .fill(name);
    await d.getByLabel("E-poçt").fill(email);
    const password = d.getByLabel("Şifrə", { exact: true });
    assert.equal(await password.getAttribute("minlength"), "8");
    await password.fill("Try1234!");
    const submit = d.getByRole("button", { name: "Hesabı yarat" });
    assert.equal(await submit.isDisabled(), true);
    await d
      .getByRole("checkbox", { name: "İstifadə şərtlərini qəbul edirəm" })
      .check();
    assert.equal(await submit.isEnabled(), true);
    await d.getByRole("button", { name: "Hesabı yarat" }).click();
    await d
      .getByRole("button", { name: "Hesabı yarat" })
      .waitFor({ state: "hidden" });
  };
  await p.goto(f.url + "/muellimler");
  await p.locator(".map-count").first().waitFor();
  await p.locator(".map-controls select").selectOption("Əhmədli");
  await p.getByText("≈ 0.0 km").first().waitFor();
  await p.locator(".mode-toggle").click();
  await p.reload();
  assert.equal(
    await p.locator(".mode-toggle").getAttribute("aria-pressed"),
    "true",
  );
  await p.locator(".mode-toggle").click();
  await click("Müəllim kimi qeydiyyat");
  assert.ok(await p.getByLabel("Müəllim", { exact: true }).isChecked());
  await register("Müəllim", "Pilot müəllim", "teacher@example.invalid");
  await p.getByRole("heading", { name: "Qeyd dəftərim" }).waitFor();
  await p.getByText("Müəllimlər üçün ilk 3 ay ödənişsizdir!").waitFor();
  await click("Profili redaktə et");
  await click("Davam et");
  assert.equal(
    await p
      .getByLabel("Özünüzü təqdim edin")
      .evaluate((el) => el.validity.valueMissing),
    true,
  );
  await p
    .getByLabel("Özünüzü təqdim edin")
    .fill("Qrupda məsələ həlli və həftəlik təkrar.");
  await click("Davam et");
  await click("Hələlik keç");
  await p
    .getByLabel("Tədris üsulu", { exact: true })
    .fill("Fərdi tapşırıq və birgə yoxlama.");
  await click("Davam et");
  await click("Hələlik keç");
  await p
    .locator(".studio-preview .teacher-story")
    .getByText("Fərdi tapşırıq və birgə yoxlama.")
    .waitFor();
  await click("Profili yadda saxla");
  await click("Qruplar");
  await click("Yeni qrup yarat");
  assert.equal(await p.getByLabel("Qrupun adı").count(), 0);
  await p.getByLabel("Dərs ünvanı (yalnız təsdiqdən sonra)").fill("Private example room");
  await p.locator('input[name=time]').fill("1745");
  assert.equal(await p.locator('input[name=time]').inputValue(),"17:45");
  await click("Dərs yerini xəritədə göstər");
  await p.locator(".lesson-map.leaflet-container").click({position:{x:140,y:160}});
  await p.locator(".lesson-dot").waitFor();
  await click("Qrupu yadda saxla");
  await p.getByRole("link", { name: "Ailə görünüşü" }).click();
  const groupURL = p.url();
  assert.ok(groupURL.includes("100000"));
  assert.ok(!(await f.read()).groups.some((g) => g.id === 100000));
  await createOwner(
    f.personalDb,
    {
      name: "Owner",
      email: "owner@example.invalid",
      password: "test-only-token",
    },
    true,
  );
  const reviewer = await b.newPage();
  reviewer.setDefaultTimeout(6500);
  await reviewer.goto(f.url);
  await reviewer.locator(".account").click();
  const sign = reviewer.getByRole("dialog");
  await sign.getByLabel("E-poçt").fill("owner@example.invalid");
  await sign.getByLabel("Şifrə", { exact: true }).fill("test-only-token");
  await sign.getByRole("button", { name: "Hesaba daxil ol" }).click();
  await reviewer.locator(".account.signed-in").waitFor();
  await reviewer.goto(f.url + "/admin");
  const adminTab = (name) =>
    reviewer
      .locator(".admin-tabs")
      .getByRole("button", { name, exact: true })
      .click();
  await adminTab("Müəllim müraciətləri");
  await reviewer.getByRole("button", { name: "Profili təsdiqlə" }).click();
  await reviewer.locator(".check-row").waitFor({ state: "hidden" });
  assert.ok((await f.read()).groups.some((g) => g.id === 100000));
  await adminTab("Sessiyalar");
  await reviewer
    .locator(".log-person")
    .filter({ hasText: "Pilot müəllim" })
    .click();
  await reviewer.locator(".activity-line").first().waitFor();
  await reviewer.close();
  await p.locator(".account").click();
  await click("Hesabdan çıx");
  const pin=(await f.read()).groups.find(g=>g.id===100000).location;
  assert.ok(pin);
  await p.goto(f.url+"/muellimler");
  await p.locator(".map-count.exact").click();
  const destinations=await p.locator(".directions a").evaluateAll(links=>links.map(el=>el.href));
  assert.equal(destinations.length,3);
  assert.ok(destinations.every(url=>url.includes(pin.lat+","+pin.lng)));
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
  await dialog.getByLabel("Şifrə", { exact: true }).fill("Try1234!");
  await click("Hesaba daxil ol");
  await p.getByText("Riyaziyyat · 9-cu sinif · Pilot şagird").waitFor();
  await click("Sorğunu qəbul et");
  await p.getByText("Yer təsdiqlənib", { exact: true }).waitFor();
  const teacherState = await p.evaluate(
    async () => await (await fetch("/api/state")).json(),
  );
  assert.equal(teacherState.bookings[0].meeting, "Private example room");
  assert.ok(!JSON.stringify(teacherState).includes("student@example.invalid"));
  assert.equal(teacherState.me.email, "teacher@example.invalid");
  assert.equal(
    f.personalDb
      .prepare("SELECT email FROM logins WHERE email=?")
      .get("student@example.invalid")?.email,
    "student@example.invalid",
  );
  assert.equal((await f.request("visit", { page: "/kabinet" })).status, 404);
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
        password: "Try1234!",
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

  const context = await b.newContext({
    ...devices["iPhone 13"],
    deviceScaleFactor: 1,
    bypassCSP: true,
  });
  const phone = await context.newPage();
  const email = "firebase-test@example.invalid";
  const uid = "firebase-browser-fixture";
  const now = Math.floor(Date.now() / 1000);
  const token =
    [
      { alg: "RS256" },
      { iat: now, exp: now + 3600, sub: uid, email, email_verified: false },
    ]
      .map((value) => Buffer.from(JSON.stringify(value)).toString("base64url"))
      .join(".") + ".fixture";
  const guest = await f.read();
  const mail = [];
  const profiles = [];
  const resets = [];
  await phone.route("**/api/firebase-profile", (route) => {
    profiles.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  const visits = [];
  let privateReads = 0;
  await phone.route("**/api/config", (route) =>
    route.fulfill({
      json: {
        demo: false,
        cloud: {
          provider: "firebase",
          projectId: uid,
          apiKey: "fixture",
          authDomain: uid + ".firebaseapp.com",
        },
      },
    }),
  );
  await phone.route("**/api/state", (route) => {
    if (!route.request().headers().authorization)
      return route.fulfill({ json: guest });
    privateReads++;
    return route.fulfill({
      json: {
        ...guest,
        me: {
          id: uid,
          name: "Test account",
          email,
          demo: false,
          role: "family",
          kind: "student",
        },
      },
    });
  });
  // All identity and mail calls stay in the fixture.
  await phone.route(
    /^https:\/\/(identitytoolkit|securetoken)\.googleapis\.com\//,
    (route) => {
      const endpoint = new URL(route.request().url()).pathname
        .split("/")
        .at(-1);
      switch (endpoint) {
        case "accounts:resetPassword": {
          const { oobCode, newPassword } = route.request().postDataJSON();
          if (oobCode !== "test-reset")
            return route.fulfill({
              status: 400,
              json: { error: { message: "INVALID_OOB_CODE" } },
            });
          if (newPassword) resets.push(oobCode);
          return route.fulfill({
            json: { requestType: "PASSWORD_RESET", email },
          });
        }
        case "accounts:signUp":
        case "accounts:signInWithPassword":
          return route.fulfill({
            json: {
              localId: uid,
              email,
              idToken: token,
              refreshToken: "fixture",
              expiresIn: "3600",
            },
          });
        case "accounts:lookup":
          return route.fulfill({
            json: { users: [{ localId: uid, email, emailVerified: false }] },
          });
        case "accounts:sendOobCode":
          mail.push(route.request().postDataJSON().requestType);
          return route.fulfill({ json: { email } });
        case "recaptchaConfig":
          return route.fulfill({ json: {} });
        default:
          return route.abort();
      }
    },
  );
  phone.on("request", (request) => {
    if (request.url().endsWith("/api/visit")) visits.push(request.url());
  });
  await phone.goto(f.url);
  const sheet = phone.getByRole("dialog");
  const tap = (name) => sheet.getByRole("button", { name, exact: true }).tap();
  await phone.locator(".account").tap();
  await phone.screenshot({
    path: ".test-output/login.png",
    animations: "disabled",
  });
  await sheet.getByLabel("E-poçt").fill(email);
  await phone.touchscreen.tap(8, 8);
  await phone.evaluate(() => window.dispatchEvent(new Event("focus")));
  assert.equal(await sheet.getByLabel("E-poçt").inputValue(), email);
  await tap("Şifrəni göstər");
  assert.equal(
    await sheet.getByLabel("Şifrə", { exact: true }).getAttribute("type"),
    "text",
  );
  await tap("Şifrəni gizlət");
  await tap("Qeydiyyat");
  await phone.screenshot({
    path: ".test-output/register.png",
    animations: "disabled",
  });
  await sheet.getByLabel("Ad", { exact: true }).fill("Test student");
  await sheet.getByLabel("Şifrə", { exact: true }).fill("Try1234!");
  const accept = sheet.getByRole("checkbox", {
    name: "İstifadə şərtlərini qəbul edirəm",
  });
  const create = sheet.getByRole("button", { name: "Hesabı yarat" });
  assert.equal(await accept.isChecked(), false);
  assert.equal(await create.isDisabled(), true);
  assert.equal(await sheet.getByText(/Administrator/).count(), 0);
  await tap("Şərtləri oxu");
  const conditions = phone.getByRole("dialog", { name: "İstifadə şərtləri" });
  await conditions.getByText(/Administrator maraq dəvətlərini/).waitFor();
  await phone.keyboard.press("Escape");
  await conditions.waitFor({ state: "hidden" });
  await tap("Şərtləri oxu");
  await conditions.getByRole("button", { name: "Qeydiyyata qayıt" }).tap();
  assert.equal(
    await sheet.getByLabel("Ad", { exact: true }).inputValue(),
    "Test student",
  );
  assert.equal(await accept.isChecked(), false);
  await accept.check();
  assert.equal(await create.isEnabled(), true);
  await accept.uncheck();
  assert.equal(await create.isDisabled(), true);
  await accept.check();
  await tap("Hesabı yarat");
  await phone.waitForURL("**/kabinet");
  assert.deepEqual(profiles, [
    {
      name: "Test student",
      kind: "student",
      referral: "",
      termsVersion: terms.version,
    },
  ]);
  assert.deepEqual(mail, []);
  await phone.reload();
  await phone.locator(".account.signed-in").tap();
  await tap("Hesabdan çıx");
  await phone.waitForURL(f.url + "/");
  privateReads = 0;
  await phone.locator(".account").tap();
  await tap("Şifrəni unutdum");
  assert.deepEqual(mail, []);
  await tap("Girişə qayıt");
  await sheet.getByLabel("E-poçt").fill(email);
  await sheet.getByLabel("Şifrə", { exact: true }).fill("Try1234!");
  await tap("Hesaba daxil ol");
  await phone.waitForURL("**/kabinet");
  assert.equal(privateReads, 1);
  assert.deepEqual(mail, []);
  await phone.locator(".account").tap();
  await sheet.getByText(email, { exact: true }).waitFor();
  await phone.screenshot({ path: ".test-output/haztap-mobile-account.png" });
  await tap("Şifrəni yenilə");
  assert.equal(await sheet.getByLabel("E-poçt").inputValue(), email);
  assert.deepEqual(mail, []);
  const audit = await new AxeBuilder({ page: phone })
    .include("dialog")
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    audit.violations.map((violation) => violation.id),
    [],
  );
  await phone.screenshot({
    path: ".test-output/haztap-mobile-password-reset.png",
  });
  await tap("Bərpa məktubunu göndər");
  await sheet
    .getByRole("status")
    .getByText(/bərpa məktubu göndərildi/)
    .waitFor();
  await tap("Hesab ayarlarına qayıt");
  await tap("Hesabdan çıx");
  await phone.waitForURL(f.url + "/");
  await phone.reload();
  await phone.locator(".filterbar").waitFor();
  assert.equal(await phone.locator(".signup").isVisible(), true);
  assert.deepEqual(mail, ["PASSWORD_RESET"]);
  await phone.locator(".account").tap();
  await tap("Şifrəni unutdum");
  await sheet.getByLabel("E-poçt").fill(email);
  await tap("Bərpa məktubunu göndər");
  await sheet.locator("summary").tap();
  const codeField = sheet.getByLabel("Bərpa kodu və ya keçid");
  await codeField.fill("old-code");
  await sheet.getByLabel("Şifrə", { exact: true }).fill("New1234!");
  await tap("Şifrəni yenilə");
  await sheet.getByRole("alert").waitFor();
  assert.deepEqual(resets, []);
  await codeField.fill(
    "https://fixture.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=test-reset",
  );
  await tap("Şifrəni yenilə");
  await sheet.getByText(/Şifrə dəyişdirildi/).waitFor();
  assert.deepEqual(resets, ["test-reset"]);
  assert.deepEqual(mail, ["PASSWORD_RESET", "PASSWORD_RESET"]);
  assert.deepEqual(visits, []);
  console.log(
    "PASS no automatic Firebase emails, explicit password recovery, mobile account settings, and sign-out.",
  );
} finally {
  await b.close();
  await f.close();
}
