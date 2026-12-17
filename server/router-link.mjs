import {
  randomBytes,
  createHash,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { audit } from "./db.mjs";
import { fail } from "./service.mjs";
const attempts = new Map();
function wrappingKey() {
  const raw = process.env.HAZTAP_AI_ENCRYPTION_KEY?.trim();
  return /^[0-9a-f]{64}$/i.test(raw || "") ? Buffer.from(raw, "hex") : null;
}
export function keyFromServer(db) {
  if (process.env.OPENROUTER_API_KEY)
    return process.env.OPENROUTER_API_KEY.trim();
  const key = wrappingKey();
  if (!key) return null;
  const row = db.prepare("SELECT * FROM ai_connection WHERE id=1").get();
  if (!row) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, row.iv);
    decipher.setAuthTag(row.tag);
    return Buffer.concat([
      decipher.update(row.value),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}
export function canLink() {
  return (
    !!wrappingKey() &&
    !!process.env.HAZTAP_WEB_ORIGIN?.startsWith("https://") &&
    !process.env.OPENROUTER_API_KEY
  );
}
export async function linkRouter(db, a, p) {
  if (a?.role !== "operator" || !canLink()) fail("İcazə yoxdur.", 403);
  if (p.action === "remove") {
    attempts.delete(a.id);
    db.prepare("DELETE FROM ai_connection WHERE id=1").run();
    audit(db, a.id, "disconnectAI", "");
    return { ok: true };
  }
  const message = "Bağlantı alınmadı. Yenidən cəhd et.";
  if (p.action === "start") {
    const verifier = randomBytes(48).toString("base64url"),
      nonce = randomBytes(24).toString("hex");
    attempts.set(a.id, { nonce, verifier, expires: Date.now() + 600000 });
    const query = new URLSearchParams({
      callback_url: process.env.HAZTAP_WEB_ORIGIN + "/admin",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      key_label: "HAZTAP",
    });
    return { nonce, url: "https://openrouter.ai/auth?" + query };
  }
  const session = attempts.get(a.id);
  if (
    p.action !== "finish" ||
    !session ||
    p.nonce !== session.nonce ||
    Date.now() > session.expires ||
    typeof p.code !== "string" ||
    !p.code ||
    p.code.length > 2048
  )
    fail(message);
  attempts.delete(a.id);
  let token;
  try {
    const response = await fetch("https://openrouter.ai/api/v1/auth/keys", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: p.code,
        code_verifier: session.verifier,
        code_challenge_method: "S256",
      }),
    });
    if (!response.ok) throw Error();
    token = (await response.json()).key;
    if (typeof token !== "string" || !token.startsWith("sk-or-")) throw Error();
  } catch {
    fail(message, 502);
  }
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", wrappingKey(), iv);
  const value = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  db.prepare(
    "INSERT OR REPLACE INTO ai_connection(id,iv,tag,value) VALUES(1,?,?,?)",
  ).run(iv, cipher.getAuthTag(), value);
  audit(db, a.id, "connectAI", "");
  return { ok: true };
}
