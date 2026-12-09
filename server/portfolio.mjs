import { randomUUID } from "node:crypto";
import { audit } from "./db.mjs";
const kinds = [
  "achievement",
  "certificate",
  "outcome",
  "note",
  "social",
  "photo",
];
export function matchesMediaType(bytes, mime) {
  return (mime === "image/png" && bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") ||
    (mime === "image/jpeg" && bytes.subarray(0, 3).toString("hex") === "ffd8ff") ||
    (mime === "application/pdf" && bytes.subarray(0, 5).toString() === "%PDF-");
}
function reject(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}
function field(value, max, required = false) {
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (required && !value.trim())
  )
    reject("Mətni və uzunluğunu yoxlayın.");
  return value.trim();
}
export function teachers(db) {
  const people = db
    .prepare(
      "SELECT id,name,intro,method,experience,credential FROM teachers ORDER BY name",
    )
    .all();
  const byId = new Map(
    people.map((p) => [p.id, { ...p, entries: [], sectors: [] }]),
  );
  for (const row of db
    .prepare("SELECT teacher, sector FROM teacher_sectors ORDER BY sector")
    .all())
    byId.get(row.teacher)?.sectors.push(row.sector);
  for (const row of db
    .prepare(
      "SELECT id,teacher,kind,title,body,url,gid,created,mime FROM portfolio ORDER BY created DESC,rowid DESC",
    )
    .all()) {
    const { teacher, ...entry } = row;
    byId.get(teacher)?.entries.push(entry);
  }
  return [...byId.values()];
}
export function updatePortfolio(db, actor, op, p) {
  if (actor.role !== "teacher")
    reject("Bu profili yalnız müəllim dəyişə bilər.", 403);
  const old = p.id
    ? db
        .prepare("SELECT id,kind,mime FROM portfolio WHERE id=? AND teacher=?")
        .get(p.id, actor.id)
    : null;
  if (p.id && !old) reject("Paylaşım tapılmadı.", 404);
  if (op === "removePortfolio") {
    if (!old) reject("Paylaşım seçin.");
    db.prepare("DELETE FROM portfolio WHERE id=? AND teacher=?").run(
      old.id,
      actor.id,
    );
    audit(db, actor.id, op, old.id);
    return {};
  }
  if (!kinds.includes(p.kind) || (old && old.kind !== p.kind))
    reject("Paylaşım növünü yoxlayın.");
  const title = field(p.title, 100, true),
    body = field(p.body ?? "", 800),
    url = field(p.url ?? "", 500);
  if (url) {
    let dest;
    try {
      dest = new URL(url);
    } catch {}
    if (!dest || dest.protocol !== "https:" || dest.username || dest.password)
      reject("Etibarlı HTTPS keçidi daxil edin.");
  }
  if (p.kind === "social" && !url)
    reject("Sosial profilin keçidini daxil edin.");
  const gid = p.gid ?? null;
  if (
    gid !== null &&
    !db
      .prepare("SELECT 1 FROM groups WHERE id=? AND teacher=?")
      .get(gid, actor.id)
  )
    reject("Öz qrupunuzu seçin.");
  const id = old?.id ?? randomUUID();
  let bytes = null,
    mime = "";
  if (p.file) {
    if (
      !["photo", "certificate"].includes(p.kind) ||
      typeof p.file.content !== "string" ||
      p.file.content.length > 690000
    )
      reject("Fayl ən çox 500 KB ola bilər.");
    bytes = Buffer.from(p.file.content, "base64");
    mime = p.file.mime;
    const valid = (mime !== "application/pdf" || p.kind === "certificate") &&
      matchesMediaType(bytes, mime);
    if (!valid || bytes.length > 500000)
      reject("Faylın formatını və ölçüsünü yoxlayın.");
  }
  if (p.kind === "photo" && !bytes && !old?.mime) reject("Profil şəkli seçin.");
  if (
    !old &&
    p.kind === "photo" &&
    db
      .prepare("SELECT 1 FROM portfolio WHERE kind='photo' AND teacher=?")
      .get(actor.id)
  )
    reject("Mövcud profil şəklini redaktə edin.", 409);
  if (old) {
    db.prepare(
      "UPDATE portfolio SET title=?,body=?,url=?,gid=? WHERE id=? AND teacher=?",
    ).run(title, body, url, gid, id, actor.id);
    if (bytes || (p.clearFile && p.kind !== "photo"))
      db.prepare("UPDATE portfolio SET mime=?,bytes=? WHERE id=?").run(
        mime,
        bytes,
        id,
      );
  } else {
    db.prepare(
      "INSERT INTO portfolio(id,teacher,kind,title,body,url,gid,created,mime,bytes) VALUES(?,?,?,?,?,?,?,?,?,?)",
    ).run(id, actor.id, p.kind, title, body, url, gid, Date.now(), mime, bytes);
  }
  audit(db, actor.id, op, id);
  return { id };
}
export function seedPortfolios(db) {
  if (
    db.prepare("SELECT 1 FROM events WHERE event='seedPortfolios'").get() ||
    !db.prepare("SELECT 1 FROM teachers WHERE id='t1'").get()
  )
    return;
  const rows = [
    [
      "t1",
      "achievement",
      "Məsələ həlli dəftəri",
      "9-cu sinif qrupu üçün həndəsə məsələlərini üç çətinlik səviyyəsində topladım.",
      1,
    ],
    [
      "t1",
      "certificate",
      "Qrup layihəsi üzrə iştirak sertifikatı",
      "Nümunə sertifikat qeydi. Qrupun “Gündəlik həyatda həndəsə” layihəsinə aiddir.",
      1,
    ],
    [
      "t1",
      "outcome",
      "Həll yolunu izah etmək",
      "Nümunə şagird hekayəsi. Əvvəlcə tənlikləri şifahi izah etdik, sonra şagird addımları özü yazıb yoxlamağa başladı.",
      1,
    ],
    [
      "t2",
      "note",
      "İlk dərsə nə gətirim?",
      "Bir dəftər və qələm kifayətdir. İlk görüşdə mövzuları birlikdə seçəcəyik.",
      2,
    ],
    [
      "t3",
      "note",
      "Dərsdən əvvəl",
      "Çətinlik çəkdiyiniz bir tapşırığı qeyd edin. Dərsə onun müzakirəsi ilə başlaya bilərik.",
      null,
    ],
  ];
  const insert = db.prepare(
    "INSERT INTO portfolio(id,teacher,kind,title,body,gid,created) VALUES(?,?,?,?,?,?,?)",
  );
  for (const [teacher, kind, title, body, gid] of rows) {
    if (!db.prepare("SELECT 1 FROM teachers WHERE id=?").get(teacher)) continue;
    const linked =
      gid &&
      db
        .prepare("SELECT id FROM groups WHERE id=? AND teacher=?")
        .get(gid, teacher);
    insert.run(
      randomUUID(),
      teacher,
      kind,
      title,
      body,
      linked?.id ?? null,
      Date.now(),
    );
  }
  audit(db, null, "seedPortfolios", "demo");
}
