import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { insert, audit, tx } from "./db.mjs";
import { referral, rewardRegistration } from "./community.mjs";
import { fail } from "./service.mjs";
import { requireTerms } from "./terms.mjs";
const derive = promisify(scrypt);
const key = (p, s) =>
  derive(p, s, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
const cleanEmail = (v) =>
  String(v || "")
    .trim()
    .toLowerCase();
export async function register(db, p, owner = false) {
  const kind = owner ? "owner" : p.kind;
  if (!["student", "teacher", ...(owner ? ["owner"] : [])].includes(kind))
    fail("Hesab növünü seçin.");
  if (!owner) requireTerms(p.termsVersion);
  const email = cleanEmail(p.email),
    name = String(p.name || "").trim();
  if (
    !name ||
    name.length > 80 ||
    !/^\S+@\S+\.\S+$/.test(email) ||
    email.length > 254
  )
    fail("Adınızı və e-poçt ünvanınızı yoxlayın.");
  if (
    typeof p.password !== "string" ||
    p.password.length < 8 ||
    p.password.length > 200
  )
    fail("Şifrə 8–200 simvoldan ibarət olmalıdır.");
  const salt = randomBytes(16).toString("hex"),
    hash = (await key(p.password, salt)).toString("hex");
  return tx(db, () => {
    if (db.prepare("SELECT 1 FROM logins WHERE email=?").get(email))
      fail(
        "Bu ünvanla qeydiyyat mümkün olmadı. Mövcud hesabınıza daxil olun.",
        409,
      );
    const id = randomUUID(),
      role =
        kind === "owner"
          ? "operator"
          : kind === "teacher"
            ? "teacher"
            : "family";
    insert(db, "accounts", {
      id,
      role,
      name,
      contact: email,
      code: "HAZ-" + randomBytes(6).toString("hex").toUpperCase(),
    });
    insert(db, "logins", { account: id, email, kind, salt, hash });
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
    if (kind === "teacher") insert(db,"teacher_checks",{teacher:id,updated:Date.now()});
    if (role === "family")
      insert(db, "students", {
        family: id,
        name:
          kind === "student"
            ? name
            : String(p.studentName || "Şagird")
                .trim()
                .slice(0, 40) || "Şagird",
      });
    if (kind === "student")
      rewardRegistration(db, id, referral(db, p.referral));
    audit(db, id, "register", kind);
    if (!owner) audit(db, id, "acceptTerms", p.termsVersion);
    return id;
  });
}
export async function authenticate(db, p) {
  const user = db
    .prepare("SELECT * FROM logins WHERE email=?")
    .get(cleanEmail(p.email));
  if (typeof p.password !== "string" || p.password.length > 200)
    fail("E-poçt və ya şifrə yanlışdır.", 401);
  const actual = await key(
    p.password,
    user?.salt || "66c04d6ed5a45f8afce02ef50c8dfec7",
  );
  if (!user || !timingSafeEqual(actual, Buffer.from(user.hash, "hex")))
    fail("E-poçt və ya şifrə yanlışdır.", 401);
  return user.account;
}
export function ownerAccess() {
  const directory =
    process.env.HAZTAP_OWNER_DIR ||
    join(
      process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
      "HAZTAP",
    );
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const path = join(directory, "owner-access.json");
  try {
    return { ...JSON.parse(readFileSync(path, "utf8")), path };
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const credentials = {
    email: "owner@haztap.local",
    password: randomBytes(24).toString("base64url"),
    databasePassword: randomBytes(24).toString("base64url"),
  };
  writeFileSync(path, JSON.stringify(credentials, null, 2), {
    flag: "wx",
    mode: 0o600,
  });
  return { ...credentials, path };
}
export async function ensureOwner(db) {
  const access = ownerAccess();
  if (!db.prepare("SELECT 1 FROM logins WHERE kind='owner'").get())
    await register(db, { ...access, name: "HAZTAP sahibi" }, true);
  return access.path;
}
