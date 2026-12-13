import { DatabaseSync } from "node:sqlite";
import { seedPortfolios } from "./portfolio.mjs";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
export const DAY = 86400000;
export const active = "('pending','alternative','confirmed')";
export const now = () => Date.now();
export function database(path = process.env.HAZTAP_DB || "data/haztap.sqlite") {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  if (!db.prepare("PRAGMA table_info(pending_firebase_profiles)").all().some(c => c.name === "termsVersion"))
    db.exec("ALTER TABLE pending_firebase_profiles ADD COLUMN termsVersion TEXT");
  return db;
}
export function tx(db, work) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
export function insert(db, table, row) {
  const keys = Object.keys(row);
  return Number(
    db
      .prepare(
        `INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`,
      )
      .run(...Object.values(row)).lastInsertRowid,
  );
}
export function audit(db, actor, event, reference) {
  insert(db, "events", {
    actor,
    event,
    reference: String(reference),
    at: now(),
  });
}
export function schedule(db, g, daysAhead = 42) {
  const base = new Date(now() + 4 * 3600000);
  base.setUTCHours(0, 0, 0, 0);
  const [h, m] = g.time.split(":").map(Number);
  const days = g.days.split(",").map(Number);
  const stmt = db.prepare("INSERT OR IGNORE INTO sessions(gid,at) VALUES(?,?)");
  for (let i = 0; i < daysAhead; i++) {
    const day = new Date(+base + i * DAY);
    if (days.includes(day.getUTCDay()))
      stmt.run(g.id, +day + ((h - 4) * 60 + m) * 60000);
  }
}
export function maintain(db) {
  const expired = db
    .prepare(
      "SELECT id FROM bookings WHERE status IN ('pending','alternative') AND expires<=?",
    )
    .all(now());
  for (const b of expired) {
    db.prepare("UPDATE bookings SET status='expired' WHERE id=?").run(b.id);
    audit(db, null, "expired", b.id);
  }
  for (const g of db
    .prepare("SELECT id,days,time FROM groups WHERE status='active'")
    .all())
    schedule(db, g);
}
export function free(db, g) {
  return (
    g.capacity -
    g.occupied -
    db
      .prepare(
        `SELECT count(*) n FROM bookings WHERE gid=? AND status IN ${active}`,
      )
      .get(g.id).n
  );
}
export function seed(db) {
  tx(db, () => {
    if (db.prepare("SELECT id FROM accounts LIMIT 1").get()) return;
    for (const [id, role, name] of [
      ["family", "family", "Demo ailə"],
      ["family2", "family", "İkinci ailə"],
      ["t1", "teacher", "Nigar Məmmədova"],
      ["t2", "teacher", "Rauf Əliyev"],
      ["t3", "teacher", "Aysel Qasımova"],
      ["operator", "operator", "Operator"],
    ]) {
      insert(db, "accounts", {
        id,
        role,
        name,
        contact: id + "@example.invalid",
        code: "HAZ-" + id.toUpperCase(),
      });
    }
    for (const [family, name] of [
      ["family", "Şagird A"],
      ["family", "Şagird B"],
      ["family2", "Şagird C"],
      ["family2", "Şagird D"],
      ["family2", "Şagird E"],
    ])
      insert(db, "students", { family, name });
    for (const [id, name, experience, credential, intro, method] of [
      [
        "t1",
        "Nigar Məmmədova",
        8,
        "reviewed",
        "Riyaziyyatı gündəlik nümunələrlə izah edirəm. Dərsin əvvəlində çətinlik yaradan mövzuları birlikdə müəyyənləşdiririk.",
        "Hər mövzudan sonra kiçik qruplarda məsələ həlli və fərdi rəy.",
      ],
      [
        "t2",
        "Rauf Əliyev",
        6,
        "submitted",
        "Buraxılış imtahanına hazırlaşan şagirdlərlə işləyirəm.",
        "Mövzu təkrarı, vaxtla test və səhvlərin müzakirəsi.",
      ],
      [
        "t3",
        "Aysel Qasımova",
        5,
        "none",
        "Dil və riyaziyyat üzrə fərqli səviyyələr üçün dərslər keçirəm.",
        "Qısa izah, fərdi tapşırıq və birgə yoxlama.",
      ],
    ])
      insert(db, "teachers", {
        id,
        name,
        experience,
        credential,
        intro,
        method,
        document: credential === "none" ? "" : "Demo sənəd • " + id,
      });
    const weekday = new Date(now() + 4 * 3600000).getUTCDay();
    const days = (offset) =>
      [(weekday + offset) % 7, (weekday + offset + 3) % 7].sort().join(",");
    const fixtures = [
      [
        "t1",
        "Riyaziyyat",
        9,
        "Əhmədli",
        days(1),
        "16:00",
        5000,
        8,
        8,
        4,
        1,
        "Əsas",
      ],
      [
        "t2",
        "Riyaziyyat",
        9,
        "Xalqlar Dostluğu",
        days(1),
        "18:30",
        5500,
        12,
        10,
        9,
        2,
        "Orta",
      ],
      [
        "t3",
        "Riyaziyyat",
        9,
        "Əhmədli",
        days(2),
        "14:00",
        4500,
        8,
        8,
        8,
        0,
        "Başlanğıc",
      ],
      [
        "t1",
        "Riyaziyyat",
        9,
        "Xalqlar Dostluğu",
        days(2),
        "17:30",
        5000,
        8,
        10,
        5,
        1,
        "Orta",
      ],
      [
        "t2",
        "Riyaziyyat",
        11,
        "Onlayn",
        days(3),
        "19:00",
        6500,
        12,
        8,
        3,
        0,
        "İrəli",
      ],
      [
        "t3",
        "Azərbaycan dili",
        11,
        "Neftçilər",
        days(3),
        "13:00",
        7000,
        8,
        1,
        0,
        1,
        "Orta",
      ],
      [
        "t1",
        "Riyaziyyat",
        9,
        "Əhmədli",
        days(3),
        "11:00",
        5000,
        8,
        8,
        3,
        0,
        "İrəli",
      ],
    ];
    for (const [i, f] of fixtures.entries()) {
      const [
        teacher,
        subject,
        grade,
        area,
        days,
        time,
        price,
        lessons,
        capacity,
        occupied,
        trial,
        level,
      ] = f;
      const id = insert(db, "groups", {
        teacher,
        title: subject + " hazırlığı",
        grade,
        subject,
        goal: grade === 9 ? "Buraxılış" : "Qəbul",
        language: "Azərbaycan",
        level,
        format: area === "Onlayn" ? "Onlayn" : "Əyani",
        kind: capacity === 1 ? "Fərdi" : "Qrup",
        area,
        meeting:
          area === "Onlayn"
            ? "Demo görüş otağı 5"
            : area + " · Demo tədris binası, otaq " + (10 + i),
        price,
        lessons,
        duration: i === 1 ? 75 : 90,
        days,
        time,
        capacity,
        occupied,
        trial,
        checked: now() - (i === 3 ? 9 * DAY : (i + 1) * 3600000),
      });
      schedule(db, { id, days, time });
    }
    for (const [index, [gid, student, status]] of [
      [1, 3, "pending"],
      [4, 4, "confirmed"],
      [7, 5, "confirmed"],
    ].entries()) {
      const g = db.prepare("SELECT * FROM groups WHERE id=?").get(gid);
      let s = db
        .prepare(
          "SELECT * FROM sessions WHERE gid=? AND at>? ORDER BY at LIMIT 1",
        )
        .get(gid, now());
      if (index === 2) {
        const at = s.at - 7 * DAY;
        s = { id: insert(db, "sessions", { gid, at }), at };
      }
      const paid = index === 2;
      const booking = insert(db, "bookings", {
        student,
        gid,
        sid: s.id,
        requestKey: "seed-" + index,
        status,
        expires: Math.min(now() + DAY, s.at),
        agreedAt: s.at,
        price: g.price,
        duration: g.duration,
        lessons: g.lessons,
        trial: g.trial,
        meeting: g.meeting,
        created: paid ? s.at - DAY : now(),
        attendance: paid ? "attended" : "unknown",
        enrollment: paid ? "continuing" : "undecided",
        payment: paid ? "confirmed" : "none",
      });
      if (paid) {
        insert(db, "acquisition", { student, teacher: g.teacher, booking });
        insert(db, "fees", {
          booking,
          teacher: g.teacher,
          amount: 1000,
          due: now() + 7 * DAY,
          created: now(),
        });
      }
    }
  });
  tx(db, () => seedPortfolios(db));
}
