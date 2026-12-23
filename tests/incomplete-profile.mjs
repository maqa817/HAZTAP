import { chromium } from "playwright";
import assert from "node:assert/strict";
import { fixture } from "./harness.mjs";

const f = await fixture();
const browser = await chromium.launch(process.platform === "win32" ? { channel: "msedge" } : {});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(4500);
  await p.addInitScript(() => localStorage.setItem("haztap-site-language", "en"));
  let calls = 0;
  await p.route("**/api/state", route => {
    if (++calls === 1) return route.fulfill({
      status: 400, json: { error: "Şagird və ya müəllim hesabı seçin." },
    });
    return route.continue();
  });
  await p.goto(f.url);
  await p.locator('a[href^="/muellim/"]').first().waitFor();
  assert.equal(calls, 2);
  await p.getByText("Complete registration", { exact: true }).click();
  await p.locator('dialog fieldset, [role="dialog"] fieldset').first().waitFor();
  await p.keyboard.press("Escape");
  const guest = p.getByText("Continue as guest", { exact: true });
  await guest.click();
  await guest.waitFor({ state: "hidden" });
  await p.locator('a[href^="/muellim/"]').first().waitFor();
  console.log("Guest directory and registration recovery passed");
} finally {
  await browser.close();
  await f.close();
}
