import { randomBytes } from "node:crypto";
import { tx, audit, insert } from "./db.mjs";
import { referral, rewardRegistration } from "./community.mjs";
import { fail } from "./service.mjs";
import { requireTerms } from "./terms.mjs";
export function cloudConfig() {
  const { HAZTAP_FIREBASE_PROJECT_ID: projectId, HAZTAP_FIREBASE_API_KEY: apiKey, HAZTAP_FIREBASE_AUTH_DOMAIN: authDomain } = process.env;
  if (projectId || apiKey || authDomain) {
    if (!projectId || !apiKey) throw Error("Configure the Firebase project ID and web API key.");
    if (process.env.FIREBASE_AUTH_EMULATOR_HOST)
      throw Error("Remove FIREBASE_AUTH_EMULATOR_HOST before connecting HAZTAP to Firebase.");
    return { provider: "firebase", projectId, apiKey, authDomain: authDomain || `${projectId}.firebaseapp.com` };
  }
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
async function supabaseUser(config, token) {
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
  return response.json();
}

async function firebaseUser(config, token) {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST)
    fail("Kimlik xidməti ilə bağlantı alınmadı.", 503);
  let identity;
  try {
    if (process.env.VERCEL === "1" || process.env.HAZTAP_PRESENTATION === "1") {
      const { verifyFirebaseIdentity } = await import("./vercel-identity.mjs");
      identity = await verifyFirebaseIdentity(token, config.projectId);
    } else {
      const { initializeApp, getApps } = await import("firebase-admin/app");
      const { getAuth } = await import("firebase-admin/auth");
      const appName = `haztap-${config.projectId}`;
      const app = getApps().find(({ name }) => name === appName) ??
        initializeApp({ projectId: config.projectId }, appName);
      identity = await getAuth(app).verifyIdToken(token);
    }
  } catch (error) {
    const transient = ["auth/internal-error","ERR_JWKS_TIMEOUT","ERR_MODULE_NOT_FOUND","ERR_REQUIRE_ESM"].includes(error.code) || error instanceof TypeError;
    fail(transient ? "Firebase ilə bağlantı alınmadı." : "Sessiyanı yeniləmək üçün yenidən daxil olun.", transient ? 503 : 401);
  }
  const url = new URL("https://identitytoolkit.googleapis.com/v1/accounts:lookup");
  url.searchParams.set("key", config.apiKey);
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken: token }),
      signal: AbortSignal.timeout(8000),
      redirect: "error",
    });
  } catch {
    fail("Kimlik xidməti ilə bağlantı alınmadı.", 503);
  }
  if (!response.ok)
    fail("Sessiyanı yeniləmək üçün yenidən daxil olun.", response.status >= 500 || response.status === 429 ? 503 : 401);
  const account = (await response.json()).users?.[0];
  if (!account || account.localId !== identity.uid || account.disabled ||
    account.email !== identity.email || Number(account.validSince || 0) > identity.auth_time)
    fail("Sessiyanı yeniləmək üçün yenidən daxil olun.", 401);
  return identity;
}

export async function stageFirebaseProfile(db, config, token, input) {
  requireTerms(input.termsVersion);
  const user = await firebaseUser(config, token);
  if (!user.email) fail("E-poçtla qeydiyyat tələb olunur.", 403);
  const uid = `${config.projectId}:${user.uid}`;
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 80) : "";
  const code = typeof input.referral === "string" ? input.referral.trim().slice(0, 64).toUpperCase() : "";
  if (!name || !["student", "teacher"].includes(input.kind)) fail("Şagird və ya müəllim hesabı seçin.");
  tx(db, () => {
    if (db.prepare("SELECT 1 FROM external_users WHERE uid=?").get(uid)) return;
    if (code) referral(db, code, input.kind);
    db.prepare(`INSERT INTO pending_firebase_profiles (uid,name,kind,referral,termsVersion) VALUES (?,?,?,?,?)
      ON CONFLICT(uid) DO UPDATE SET termsVersion=excluded.termsVersion`)
      .run(uid, name, input.kind, code, input.termsVersion);
  });
}

export async function verifiedAccount(db, config, token) {
  const firebase = config.provider === "firebase";
  const identity = firebase ? await firebaseUser(config, token) : null;
  const user = firebase ? {
    id: `${config.projectId}:${identity.uid}`,
    email: identity.email,
  } : await supabaseUser(config, token);
  if (!user.id || !user.email) fail("E-poçtla giriş tələb olunur.", 403);
  if (!firebase && !user.email_confirmed_at)
    fail("E-poçtunuzu təsdiqləyin.", 403);
  return tx(db, () => {
    // One event per verified Firebase sign-in, including native clients and token refreshes.
    function recordLogin(account) {
      if (Number.isSafeInteger(identity?.auth_time)) {
        const at = identity.auth_time * 1000;
        db.prepare("INSERT INTO events(actor,event,reference,at) SELECT ?,'login','Firebase',? WHERE NOT EXISTS (SELECT 1 FROM events WHERE actor=? AND event='login' AND at=?)").run(account, at, account, at);
      }
    }
    const known = db
      .prepare(
        "SELECT a.* FROM external_users e JOIN accounts a ON a.id=e.account WHERE uid=?",
      )
      .get(user.id);
    const owner = firebase ? (process.env.HAZTAP_PRESENTATION==="1" ? known?.role==="operator" : identity.uid === process.env.HAZTAP_FIREBASE_ADMIN_UID)
      : user.id === process.env.HAZTAP_ADMIN_UID;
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
      recordLogin(known.id);
      return known;
    }
    const meta = (firebase ? db.prepare("SELECT name,kind,referral,termsVersion FROM pending_firebase_profiles WHERE uid=?").get(user.id) : user.user_metadata) || {},
      kind = owner ? "owner" : meta.kind;
    if (
      !["owner", "student", "teacher"].includes(kind) ||
      (!owner && kind === "owner")
    )
      fail("Şagird və ya müəllim hesabı seçin.");
    if (!owner) requireTerms(meta.termsVersion);
    const id = firebase ? "firebase-" + randomBytes(16).toString("hex") : user.id,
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
    insert(db, "external_users", { uid: user.id, account: id });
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
    if (kind === "teacher") insert(db,"teacher_checks",{teacher:id,updated:Date.now()});
    if (kind === "student")
      insert(db, "students", { family: id, name });
    if (!owner) {
      let ref = null;
      try {
        ref = referral(db, meta.referral, kind);
      } catch (e) {
        if (e.status !== 400) throw e;
      }
      rewardRegistration(db, id, ref, kind);
    }
    audit(db, id, "register", kind);
    recordLogin(id);
    if (!owner) audit(db, id, "acceptTerms", meta.termsVersion);
    if (firebase) db.prepare("DELETE FROM pending_firebase_profiles WHERE uid=?").run(user.id);
    return db.prepare("SELECT * FROM accounts WHERE id=?").get(id);
  });
}

export async function claimOwner(db,config,token,code){
 if(process.env.HAZTAP_PRESENTATION!=="1"||config?.provider!=="firebase"||typeof code!=="string"||code.length!==64)fail("Keçid düzgün deyil.",403)
 const {createHash}=await import('node:crypto')
 const hash=createHash("sha256").update(code).digest("hex")
 const check=()=>{if(db.prepare("SELECT 1 FROM accounts WHERE role='operator'").get()||!db.prepare("SELECT 1 FROM owner_setup WHERE digest=?").get(hash))fail("Kod yanlışdır və ya artıq istifadə olunub.",403)}
 check()
 if(!token)return {valid:true}
 const identity=await firebaseUser(config,token)
 if(!identity.email||identity.auth_time*1000<Date.now()-600000)fail("Yenidən daxil olun.",403)
 return tx(db,()=>{
 check()
 const uid=config.projectId+":"+identity.uid
 const email=identity.email.toLowerCase()
 if(db.prepare("select 1 from logins where email=?").get(email)||db.prepare("select 1 from external_users where uid=?").get(uid))fail("Bu ünvan artıq profildə istifadə olunur.",409)
 const id="firebase-"+randomBytes(16).toString("hex")
 insert(db,"accounts",{id,role:"operator",name:"Administrator",contact:email,code:"HAZ-"+randomBytes(6).toString("hex")})
 insert(db,"external_users",{uid,account:id})
 insert(db,"logins",{account:id,email,kind:"owner",salt:"external",hash:"external"})
 db.exec("delete from owner_setup")
 audit(db,id,"register","owner")
 return {ok:true}
 })
}
