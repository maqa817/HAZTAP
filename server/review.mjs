import { keyFromServer, canLink } from "./router-link.mjs";
import { audit, now, tx } from "./db.mjs";
import { fail } from "./service.mjs";

const select = `SELECT t.id,t.name,t.intro,t.method,t.experience,t.credential,c.workplace,c.status,c.note,c.version,c.updated,c.ai,
(SELECT count(*) FROM groups WHERE teacher=t.id) AS groupsCount,
(SELECT count(*) FROM teachers d WHERE d.id<>t.id AND length(trim(t.intro))>=40 AND lower(trim(d.intro))=lower(trim(t.intro))) AS copies
FROM teacher_checks c JOIN teachers t ON c.teacher=t.id`;
export function operator(a) {
  if (a?.role !== "operator") fail("İcazə yoxdur.", 403);
}
export function signals(row) {
  const text = [row.name, row.intro, row.method, row.workplace]
    .join(" ")
    .toLocaleLowerCase("az");
  const flags = [];
  if (!row.intro || !row.method) flags.push("Profil tamamlanmayıb");
  if (row.copies) flags.push("Təqdimat başqa profildə də var");
  if (
    /https?:|www\.|t\.me\/|whatsapp|wa\.me|telegram|\d(?:[\s\-()]*\d){8,}/i.test(
      text,
    )
  )
    flags.push("Kənar əlaqə və ya keçid");
  if (/zəmanət|100\s*%|qaranti|гарант|guaranteed|mütləq qəbul/.test(text))
    flags.push("Nəticə vədi");
  if (
    /əvvəlcədən ödə|depozit|avans|kart[aı]?\s+(at|göndər|nömrə)|kripto|bitcoin|предоплат|pay first/.test(
      text,
    )
  )
    flags.push("Öncədən ödəniş tələbi");
  if (/(.)\1{7,}|ignore previous|system prompt/i.test(text))
    flags.push("Şübhəli mətn");
  return flags;
}
export function reviews(db, a, params) {
  operator(a);
  const page = Math.max(
    0,
    Math.min(100000, Number.parseInt(params.get("page")) || 0),
  );
  const filter = ["pending", "approved", "changes"].includes(
    params.get("status"),
  )
    ? params.get("status")
    : "pending";
  const rows = db
    .prepare(
      select + " WHERE c.status=? ORDER BY c.updated,t.id LIMIT 26 OFFSET ?",
    )
    .all(filter, page * 25);
  return {
    pending: db
      .prepare("SELECT count(*) n FROM teacher_checks WHERE status='pending'")
      .get().n,
    more: rows.length > 25,
    enabled: Boolean(keyFromServer(db)),
    canLink: canLink(),
    webOrigin: process.env.HAZTAP_WEB_ORIGIN,
    rows: rows.slice(0, 25).map((row) => ({
      ...row,
      flags: signals(row),
      ai: row.ai ? JSON.parse(row.ai) : null,
    })),
  };
}
function current(db, p) {
  if (typeof p.teacher !== "string" || !Number.isSafeInteger(p.version))
    fail("Profili seçin.");
  const row = db.prepare(select + " WHERE t.id=?").get(p.teacher);
  if (!row || row.version !== p.version)
    fail("Profil dəyişib. Siyahını yenilə.", 409);
  return row;
}
export function decide(db, a, p) {
  operator(a);
  return tx(db, () => {
    const row = current(db, p);
    if (!["approved", "changes"].includes(p.status)) fail("Qərarı seçin.");
    const note = typeof p.note === "string" ? p.note.trim() : "";
    if (p.status === "approved" && (!row.intro || !row.method))
      fail("Əvvəl müəllim profili tamamlamalıdır.");
    if (note.length > 400 || (p.status === "changes" && !note))
      fail("Düzəliş səbəbini yazın (1–400 simvol).");
    db.prepare(
      "UPDATE teacher_checks SET status=?,note=?,version=version+1,updated=? WHERE teacher=?",
    ).run(p.status, p.status === "changes" ? note : "", now(), row.id);
    audit(db, a.id, "teacher:" + p.status, row.id);
    audit(db, row.id, "profile:" + p.status, "");
    return { ok: true };
  });
}
export async function checkAI(db, a, p) {
  operator(a);
  const row = current(db, p);
  if (row.ai) return JSON.parse(row.ai);
  const key = keyFromServer(db);
  if (!key) fail("OpenRouter açarı qoşulmayıb. Yerli yoxlama aktivdir.", 503);
  // Send aggregate indicators only. No names, documents, contact data or free text leave the server.
  const data = {
    flags: signals(row),
    introLength: row.intro.length,
    methodLength: row.method.length,
    hasWorkplace: Boolean(row.workplace),
    duplicateCount: row.copies,
    hasTeachingGroup: row.groupsCount > 0,
  };
  let result;
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(22000),
      redirect: "error",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openrouter/free",
        max_tokens: 450,
        messages: [
          {
            role: "system",
            content:
              'Review anonymized tutor profile warning indicators. Reply only with JSON {"risk":"low" or "medium" or "high","reason":"one short sentence in Azerbaijani about what a moderator should check"}. Use evidence only. Missing information alone is not fraud. Never state a person is guilty or approved.',
          },
          { role: "user", content: JSON.stringify(data) },
        ],
      }),
    });
    if (!res.ok) throw Error();
    const text = (await res.json()).choices[0].message.content;
    const obj = JSON.parse(
      text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1),
    );
    if (
      !["low", "medium", "high"].includes(obj.risk) ||
      typeof obj.reason !== "string" ||
      !obj.reason.trim()
    )
      throw Error();
    result = {
      risk: obj.risk,
      reason: obj.reason.trim().slice(0, 360),
      at: now(),
    };
  } catch {
    fail(
      "AI hazırda cavab vermir. Yerli yoxlamaya bax və ya yenidən cəhd et.",
      503,
    );
  }
  const write = db
    .prepare(
      "UPDATE teacher_checks SET ai=? WHERE teacher=? AND version=? AND ai IS NULL",
    )
    .run(JSON.stringify(result), row.id, p.version);
  if (!write.changes) fail("Profil dəyişib. Siyahını yenilə.", 409);
  audit(db, a.id, "teacher:ai", row.id);
  return result;
}
