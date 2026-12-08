import { randomBytes } from "node:crypto";
import { tx, audit, insert } from "./db.mjs";
import { referral, rewardRegistration } from "./community.mjs";
import { fail } from "./service.mjs";
export function cloudConfig() {
  const url = process.env.HAZTAP_SUPABASE_URL,
    key = process.env.HAZTAP_SUPABASE_KEY;
  if (!url && !key) return null;
  if (
    !url ||
    !key ||
    new URL(url).protocol !== "https:" ||
    key.startsWith("sb_secret_")
  )
    throw Error(
      "Set the HTTPS project URL and the public Supabase publishable key.",
    );
  if (!key.startsWith("sb_publishable_")) {
    let role;
    try {
      role = JSON.parse(Buffer.from(key.split(".")[1], "base64url")).role;
    } catch {}
    if (role !== "anon")
      throw Error("Supabase requires a publishable or anon key.");
  }
  return { url: new URL(url).origin, key };
}
export async function verifiedAccount(db, config, token) {
  let response;
  try {
    response = await fetch(config.url + "/auth/v1/user", {
      headers: { apikey: config.key, Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    fail("Kimlik xidməti ilə bağlantı alınmadı.", 503);
  }
  if (!response.ok)
    fail(
      "Sessiyanı yeniləmək üçün yenidən daxil olun.",
      response.status >= 500 ? 503 : 401,
    );
  const user = await response.json();
  if (!user.id || !user.email || !user.email_confirmed_at)
    fail("E-poçtunuzu təsdiqləyin.", 403);
  return tx(db, () => {
    const known = db
      .prepare(
        "SELECT a.* FROM external_users e JOIN accounts a ON a.id=e.account WHERE uid=?",
      )
      .get(user.id);
    const owner = user.id === process.env.HAZTAP_ADMIN_UID;
    if (known) {
      if (owner && known.role !== "operator") {
        db.prepare("UPDATE accounts SET role='operator' WHERE id=?").run(
          known.id,
        );
        db.prepare("UPDATE logins SET kind='owner' WHERE account=?").run(
          known.id,
        );
        known.role = "operator";
      } else if (known.role === "operator" && !owner)
        fail("Administrator girişi bağlıdır.", 403);
      return known;
    }
    const meta = user.user_metadata || {},
      kind = owner ? "owner" : meta.kind;
    if (
      !["owner", "student", "teacher"].includes(kind) ||
      (!owner && kind === "owner")
    )
      fail("Şagird və ya müəllim hesabı seçin.");
    const id = user.id,
      role = owner ? "operator" : kind === "teacher" ? "teacher" : "family";
    const name =
      String(meta.name || user.email.split("@")[0])
        .trim()
        .slice(0, 80) || "HAZTAP";
    const email = user.email.toLowerCase();
    if (db.prepare("SELECT 1 FROM logins WHERE email=?").get(email))
      fail(
        "Bu e-poçt yerli hesabla əlaqəlidir. Hesabın köçürülməsi üçün administratora müraciət edin.",
        409,
      );
    insert(db, "accounts", {
      id,
      role,
      name,
      contact: email,
      code: "HAZ-" + randomBytes(6).toString("hex").toUpperCase(),
    });
    insert(db, "external_users", { uid: id, account: id });
    insert(db, "logins", {
      account: id,
      email,
      kind,
      salt: "external",
      hash: "external",
    });
    if (kind === "teacher")
      insert(db, "teachers", {
        id,
        name,
        intro: "",
        method: "",
        experience: 0,
        credential: "none",
        document: "",
      });
    if (kind === "student") {
      insert(db, "students", { family: id, name });
      let ref = null;
      try {
        ref = referral(db, meta.referral);
      } catch (e) {
        if (e.status !== 400) throw e;
      }
      rewardRegistration(db, id, ref);
    }
    audit(db, id, "register", kind);
    return db.prepare("SELECT * FROM accounts WHERE id=?").get(id);
  });
}
