import { audit, now, tx } from "./db.mjs";
import { fail } from "./service.mjs";
import { operator } from "./review.mjs";
const pages = [
  "/",
  "/muellimler",
  "/muellim",
  "/qrup",
  "/kabinet",
  "/mesajlar",
  "/bonuslar",
  "/admin",
  "/istifade-sertleri",
  "/sifre-yenile",
];
const timeout = 30 * 60 * 1000;
export function activity(db, a, p) {
  if (!a) fail("Hesaba daxil olun.", 401);
  if (
    typeof p.tab !== "string" ||
    !/^[a-f0-9]{32}$/.test(p.tab) ||
    !pages.includes(p.page) ||
    !["view", "logout", "leave", "pulse"].includes(p.event)
  )
    fail("Sessiya düzgün deyil.");
  return tx(db, () => {
    const prev = db
      .prepare("SELECT * FROM activity_sessions WHERE account=? AND tab=?")
      .get(a.id, p.tab);
    const stamp = now();
    if (["leave", "logout"].includes(p.event)) {
      if (prev && !prev.ended) {
        db.prepare(
          "UPDATE activity_sessions SET ended=?,last=? WHERE account=? AND tab=?",
        ).run(stamp, stamp, a.id, p.tab);
        audit(db, a.id, p.event, prev.page);
      }
    } else if (!prev || prev.ended || stamp - prev.last > timeout) {
      const tab = prev ? p.tab + "-" + stamp : p.tab;
      if (prev)
        db.prepare(
          "UPDATE activity_sessions SET tab=? WHERE account=? AND tab=?",
        ).run(tab, a.id, p.tab);
      db.prepare(
        "INSERT INTO activity_sessions(account,tab,started,last,page) VALUES(?,?,?,?,?)",
      ).run(a.id, p.tab, stamp, stamp, p.page);
      audit(db, a.id, "session", p.page);
    } else {
      if (prev.page !== p.page) audit(db, a.id, "view", p.page);
      db.prepare(
        "UPDATE activity_sessions SET last=?,page=? WHERE account=? AND tab=?",
      ).run(stamp, p.page, a.id, p.tab);
    }
    return { ok: true };
  });
}
export function timeline(db, a, params) {
  operator(a);
  const account = params.get("account") || "",
    q = (params.get("q") || "").trim().slice(0, 100);
  const page = Math.min(100000, Math.max(0, parseInt(params.get("page")) || 0));
  if (!account) {
    const people = db
      .prepare(
        `SELECT a.id,a.name,a.role,l.email,
 (SELECT count(*) FROM activity_sessions WHERE account=a.id) sessions,
 (SELECT max(at) FROM events WHERE actor=a.id) updated
 FROM accounts a LEFT JOIN logins l ON l.account=a.id
 WHERE instr(lower(a.name),lower(?)) OR instr(lower(l.email),lower(?)) OR a.id=?
 ORDER BY updated DESC,a.id LIMIT 31 OFFSET ?`,
      )
      .all(q, q, q, page * 30);
    return { people: people.slice(0, 30), more: people.length > 30 };
  }
  const user = db
    .prepare("SELECT id,name,role FROM accounts WHERE id=?")
    .get(account);
  if (!user) fail("Hesab tapılmadı.", 404);
  const sessions = db
    .prepare(
      "SELECT started,last,ended,page FROM activity_sessions WHERE account=? ORDER BY started DESC LIMIT 21 OFFSET ?",
    )
    .all(account, page * 20);
  const events = db
    .prepare(
      "SELECT event,at,reference FROM events WHERE actor=? ORDER BY at DESC,id DESC LIMIT 51 OFFSET ?",
    )
    .all(account, page * 50);
  return {
    user,
    sessions: sessions.slice(0, 20),
    events: events.slice(0, 50),
    more: events.length > 50 || sessions.length > 20,
  };
}
const clean = (x) =>
  String(x ?? "")
    .replace(/[\t\r\n\x00-\x1f]/g, " ")
    .replace(/^([=+@-])/, "'$1");
export function exportActivity(db, a, account) {
  operator(a);
  const lines = [
    "UTC\tAccount\tName\tRole\tEvent\tReference\tLast seen UTC\tEnd UTC",
  ];
  const time = (t) => (t ? new Date(t).toISOString() : "");
  const write = (...values) => lines.push(values.map(clean).join("\t"));
  for (const r of db
    .prepare(
      "SELECT e.actor,a.name,a.role,e.at,e.event,e.reference FROM events e JOIN accounts a ON e.actor=a.id WHERE (?='' OR e.actor=?) ORDER BY e.at,e.id",
    )
    .iterate(account, account))
    write(time(r.at), r.actor, r.name, r.role, r.event, r.reference, "", "");
  for (const s of db
    .prepare(
      "SELECT s.*,a.name,a.role FROM activity_sessions s JOIN accounts a ON s.account=a.id WHERE (?='' OR s.account=?) ORDER BY s.started",
    )
    .iterate(account, account))
    write(
      time(s.started),
      s.account,
      s.name,
      s.role,
      "session_summary",
      s.page,
      time(s.last),
      time(s.ended),
    );
  audit(db, a.id, "exportActivity", account || "all");
  return "\uFEFF" + lines.join("\r\n");
}
