import { isSample } from "./bonus-samples.mjs";
import { readJournal, writeJournal } from "./journal.mjs";
import { randomUUID } from "node:crypto";
import curriculum from "../shared/curriculum.json" with { type: "json" };
import { matchesMediaType, teachers, updatePortfolio } from "./portfolio.mjs";
import {
  DAY,
  active,
  audit,
  free,
  insert,
  maintain,
  now,
  schedule,
  tx,
} from "./db.mjs";
export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}
const need = (value, message, status) => {
  if (!value) fail(message, status);
};
const short = (x, max = 120) => {
  need(
    typeof x === "string" && x.trim().length > 0 && x.trim().length <= max,
    "Məlumatı yoxlayın.",
  );
  return x.trim();
};
const int = (x, min, max) => {
  need(
    Number.isInteger(x) && x >= min && x <= max,
    "Ədədi icazə verilən həddə daxil edin.",
  );
  return x;
};
const choice = (x, values) => {
  need(values.includes(x), "Seçimi yoxlayın.");
  return x;
};
const owns = (yes) => need(yes, "Bu əməliyyata icazəniz yoxdur.", 403);
function group(db, id) {
  return (
    db.prepare("SELECT * FROM groups WHERE id=?").get(id) ||
    fail("Qrup tapılmadı.", 404)
  );
}
function dated(db, gid, sid) {
  const s = db
    .prepare(
      "SELECT * FROM sessions WHERE id=? AND gid=? AND at>? AND cancelled=0",
    )
    .get(sid, gid, now());
  need(s, "Bu dərsin vaxtı keçib və ya dərs ləğv edilib.", 409);
  return s;
}
function available(db, g) {
  need(
    g.status === "active" && free(db, g) > 0,
    "Bu qrupda hazırda boş yer yoxdur.",
    409,
  );
  need(
    g.checked > now() - 7 * DAY,
    "Müəllim boş yerləri yenidən təsdiqləməlidir.",
    409,
  );
}
function noOverlap(db, student, at, duration, except = 0) {
  const conflict = db
    .prepare(
      `SELECT id FROM bookings WHERE student=? AND id!=? AND status IN ${active} AND agreedAt<? AND agreedAt+duration*60000>?`,
    )
    .get(student, except, at + duration * 60000, at);
  const second = db
    .prepare(
      `SELECT b.id FROM second_trials t JOIN bookings b ON b.id=t.booking WHERE b.student=? AND b.id!=? AND b.status IN ${active} AND t.at<? AND t.at+b.duration*60000>?`,
    )
    .get(student, except, at + duration * 60000, at);
  need(!conflict && !second, "Bu şagirdin həmin vaxt başqa dərsi var.", 409);
}
function secondTrial(db, g, bid, student, at) {
  if (g.trial !== 2) return;
  const s = db
    .prepare(
      "SELECT id,at FROM sessions WHERE gid=? AND at>? AND cancelled=0 ORDER BY at LIMIT 1",
    )
    .get(g.id, at);
  need(s, "İkinci sınaq dərsi üçün vaxt yoxdur.", 409);
  noOverlap(db, student, s.at, g.duration, bid);
  db.prepare(
    "INSERT INTO second_trials(booking,sid,at) VALUES(?,?,?) ON CONFLICT(booking) DO UPDATE SET sid=excluded.sid,at=excluded.at",
  ).run(bid, s.id, s.at);
}
const sectorNames = new Map([
  ...[
    "az",
    "azərbaycan",
    "azərbaycan dili",
    "azərbaycan bölməsi",
    "azerbaijani",
  ].map((value) => [value, "Azərbaycan"]),
  ...[
    "ru",
    "rus",
    "rus dili",
    "rus bölməsi",
    "русский",
    "русский язык",
    "russian",
  ].map((value) => [value, "Rus"]),
  ...[
    "en",
    "ingilis",
    "ingilis dili",
    "ingilis bölməsi",
    "english",
    "английский",
  ].map((value) => [value, "İngilis"]),
]);
const teachingSector = (value) =>
  sectorNames.get(value.trim().toLocaleLowerCase("az")) ?? value;

function publicGroup(db, g) {
  const { meeting, ...pub } = g;
  const t = db
    .prepare(
      "SELECT id,name,intro,method,experience,credential FROM teachers WHERE id=?",
    )
    .get(g.teacher);
  const sessions = db
    .prepare(
      "SELECT id,at FROM sessions WHERE gid=? AND at>? AND cancelled=0 ORDER BY at LIMIT 12",
    )
    .all(g.id, now());
  return {
    ...pub,
    location: g.format === "Əyani" ? db.prepare("SELECT lat,lng FROM lesson_locations WHERE gid=?").get(g.id) : undefined,
    language: teachingSector(g.language),
    person: t,
    sessions,
    free: free(db, g),
    stale: g.checked <= now() - 7 * DAY,
  };
}
export function state(db, a) {
  return tx(db, () => {
    maintain(db);
    const all = db.prepare("SELECT * FROM groups").all();
    const checks=new Map(db.prepare("SELECT teacher,workplace,status,note FROM teacher_checks").all().map(row=>[row.teacher,row]));
    const visible=id=>a?.role==="operator"||a?.id===id||!checks.has(id)||checks.get(id).status==="approved";
    const groups = all
      .filter(g=>visible(g.teacher))
      .filter(
        (g) =>
          g.status === "active" ||
          a?.role === "operator" ||
          a?.id === g.teacher,
      )
      .map((g) => publicGroup(db, g));
    const identity =
      a &&
      db.prepare("SELECT kind,email FROM logins WHERE account=?").get(a.id);
    const profile =
      a?.role === "teacher"
        ? db
            .prepare(
              "SELECT id,name,intro,method,experience,credential FROM teachers WHERE id=?",
            )
            .get(a.id)
        : null;
    if (profile)
      profile.sectors = db
        .prepare(
          "SELECT sector FROM teacher_sectors WHERE teacher=? ORDER BY sector",
        )
        .all(a.id)
        .map((row) => row.sector);
    if(profile){
      const check=checks.get(a.id);
      profile.workplace=check?.workplace||"";
      profile.reviewStatus=check?.status||"approved";
      profile.reviewNote=check?.note||"";
    }
    const base = {
      teachers: teachers(db).filter(t=>visible(t.id)).map(t=>({...t,subject:db.prepare("SELECT subject FROM directory_subjects WHERE teacher=?").get(t.id)?.subject,workplace:checks.get(t.id)?.workplace||""})),
      groups,
      profile,
      me: a
        ? {
            demo: !identity,
            kind: identity?.kind || a.role,
            email: identity?.email,
            id: a.id,
            role: a.role,
            name: a.name,
            code: a.code,
            referrer: a.referrer,
          }
        : null,
      students: [],
      bookings: [],
      fees: [],
      issues: [],
      reviews: [],
      events: [],
      referrals: [],
    };
    if (!a) return base;
    const op = a.role === "operator";
    const students = db
      .prepare(
        "SELECT s.id,s.name,p.grade,p.subject,p.area,p.goal FROM students s LEFT JOIN learner_profiles p ON p.student=s.id WHERE family=?",
      )
      .all(a.id);
    const bookings = db
      .prepare(
        `SELECT b.*,s.name studentName,s.family,g.teacher,g.title,g.area,t.name teacherName FROM bookings b JOIN students s ON s.id=b.student JOIN groups g ON g.id=b.gid JOIN teachers t ON t.id=g.teacher WHERE ? OR s.family=? OR g.teacher=? ORDER BY b.created DESC,b.id DESC`,
      )
      .all(+op, a.id, a.id)
      .map((b) => {
        if (!op && a.id !== b.teacher && b.status !== "confirmed")
          delete b.meeting;
        if (b.status === "confirmed")
          b.contact = db
            .prepare(
              "SELECT a.contact FROM accounts a LEFT JOIN logins l ON l.account=a.id WHERE a.id=? AND l.account IS NULL",
            )
            .get(a.id === b.family ? b.teacher : b.family)?.contact;
        if (b.status === "alternative")
          b.proposedAt = db
            .prepare("SELECT at FROM sessions WHERE id=?")
            .get(b.sid).at;
        b.second = db
          .prepare(
            "SELECT at,sid,attendance FROM second_trials WHERE booking=?",
          )
          .get(b.id);
        return b;
      });
    const fees = db
      .prepare(
        "SELECT f.*,s.name studentName,g.title,t.name teacherName,b.price FROM fees f JOIN bookings b ON b.id=f.booking JOIN students s ON s.id=b.student JOIN groups g ON g.id=b.gid JOIN teachers t ON t.id=f.teacher WHERE ? OR f.teacher=? ORDER BY f.id DESC",
      )
      .all(+op, a.id);
    const issues = db
      .prepare("SELECT * FROM issues WHERE ? OR author=? ORDER BY id DESC")
      .all(+op, a.id);
    const reviews = db
      .prepare(
        "SELECT id,name,credential,document FROM teachers WHERE ? OR id=?",
      )
      .all(+op, a.id);
    for (const r of reviews)
      r.files = db
        .prepare("SELECT kind,filename FROM documents WHERE teacher=?")
        .all(r.id);
    const events = op
      ? db.prepare("SELECT e.*,a.role actorRole,a.name actorName,coalesce(b.name,p.title,g.title) detail FROM events e LEFT JOIN accounts a ON e.actor=a.id LEFT JOIN accounts b ON b.id=e.reference LEFT JOIN portfolio p ON p.id=e.reference LEFT JOIN groups g ON e.event='saveGroup' AND e.reference=cast(g.id as text) ORDER BY e.at DESC,e.id DESC").all()
      : [];
    const referrals = db
      .prepare(
        `SELECT f.id,CASE WHEN f.collected=f.amount AND f.refund=0 AND f.amount>0 AND f.created+?<=? THEN 'eligible' ELSE 'waiting' END status FROM fees f JOIN bookings b ON b.id=f.booking JOIN students s ON s.id=b.student JOIN accounts a ON a.id=s.family WHERE a.referrer=? AND a.referrer!=f.teacher`,
      )
      .all(14 * DAY, now(), a.id);
    return {
      ...base,
      ...(a.role === "teacher" && { journal: readJournal(db,a.id) }),
      students,
      bookings,
      fees,
      issues,
      reviews,
      events,
      referrals,
    };
  });
}
export function command(db, a, op, p) {
  return tx(db, () => {
    maintain(db);
    if (op === "report") {
      const listing = group(db, p.gid);
      need(listing.status === "active" || a?.role === "operator" || a?.id === listing.teacher,
        "Qrup tapılmadı.", 404);
      const id = insert(db, "issues", {
        gid: p.gid,
        author: a?.id ?? null,
        note: short(p.note, 500),
      });
      audit(db, a?.id ?? null, "report", id);
      return {};
    }
    need(a, "Davam etmək üçün demo hesab seçin.", 401);
    const operator = a.role === "operator";
    const teacher = a.role === "teacher";
    if(op==="journal"){
      owns(teacher);
      return writeJournal(db,a.id,p);
    }
    const family = a.role === "family";
    const log = (what, id) => audit(db, a.id, what, id);
    if (op === "savePortfolio" || op === "removePortfolio")
      return updatePortfolio(db, a, op, p);
    if (op === "learnerProfile") {
      owns(
        family &&
          db
            .prepare("SELECT 1 FROM students WHERE family=? AND id=?")
            .get(a.id, p.student),
      );
      db.prepare("UPDATE students SET name=? WHERE id=?").run(
        short(p.name, 40),
        p.student,
      );
      db.prepare(
        "INSERT INTO learner_profiles VALUES(?,?,?,?,?) ON CONFLICT(student) DO UPDATE SET grade=excluded.grade,subject=excluded.subject,area=excluded.area,goal=excluded.goal",
      ).run(
        p.student,
        int(p.grade, 9, 11),
        short(p.subject),
        String(p.area || "").slice(0, 80),
        choice(p.goal, ["Qəbul", "Buraxılış"]),
      );
      log(op, p.student);
      return {};
    }
    if (op === "student") {
      owns(family);
      const id = insert(db, "students", {
        family: a.id,
        name: short(p.name, 40),
      });
      log(op, id);
      return { id };
    }
    if (op === "refer") {
      const ref = db
        .prepare("SELECT id FROM accounts WHERE code=?")
        .get(short(p.code).toUpperCase());
      need(
        ref && ref.id !== a.id && !a.referrer,
        "Bu dəvət kodundan istifadə etmək mümkün deyil.",
      );
      need(
        !db
          .prepare(
            "SELECT 1 FROM bookings b JOIN students s ON s.id=b.student WHERE s.family=?",
          )
          .get(a.id),
        "Dəvət ilk sorğudan əvvəl qəbul edilir.",
      );
      db.prepare("UPDATE accounts SET referrer=? WHERE id=?").run(ref.id, a.id);
      log(op, ref.id);
      return {};
    }
    if (op === "book") {
      owns(
        family &&
          db
            .prepare("SELECT 1 FROM students WHERE id=? AND family=?")
            .get(p.student, a.id),
      );
      const key = short(p.key);
      const old = db
        .prepare(
          "SELECT id,gid,sid FROM bookings WHERE student=? AND requestKey=?",
        )
        .get(p.student, key);
      if (old) {
        need(
          old.gid === p.gid && old.sid === p.sid,
          "Bu sorğu açarı artıq istifadə edilib.",
          409,
        );
        return { id: old.id };
      }
      const g = group(db, p.gid),
        s = dated(db, g.id, p.sid);
      owns(!db.prepare("SELECT 1 FROM teacher_checks WHERE teacher=? AND status!='approved'").get(g.teacher));
      available(db, g);
      if (p.terms)
        need(
          ["price", "lessons", "duration", "trial"].every(
            (k) => p.terms[k] === g[k],
          ),
          "Qrupun şərtləri dəyişib. Məlumatı yeniləyib yenidən yoxlayın.",
          409,
        );
      need(
        !db
          .prepare(
            `SELECT 1 FROM bookings WHERE gid=? AND student=? AND status IN ${active}`,
          )
          .get(g.id, p.student),
        "Bu şagird artıq qrup üçün qeydiyyatdadır.",
        409,
      );
      noOverlap(db, p.student, s.at, g.duration);
      const id = insert(db, "bookings", {
        student: p.student,
        gid: g.id,
        sid: s.id,
        requestKey: key,
        status: "pending",
        expires: Math.min(now() + DAY, s.at),
        agreedAt: s.at,
        price: g.price,
        duration: g.duration,
        lessons: g.lessons,
        trial: g.trial,
        meeting: g.meeting,
        created: now(),
      });
      secondTrial(db, g, id, p.student, s.at);
      log(op, id);
      return { id };
    }
    if (op === "document") {
      owns(teacher);
      const kind = choice(p.kind, ["identity", "credential"]);
      const mime = choice(p.mime, [
        "application/pdf",
        "image/png",
        "image/jpeg",
      ]);
      const filename = short(p.filename, 120);
      const bytes = Buffer.from(short(p.content, 750000), "base64");
      need(
        bytes.length > 0 && bytes.length <= 500000,
        "Fayl ən çox 500 KB ola bilər.",
      );
      need(matchesMediaType(bytes, mime), "Faylın formatını və ölçüsünü yoxlayın.");
      db.prepare(
        "INSERT INTO documents VALUES(?,?,?,?,?) ON CONFLICT(teacher,kind) DO UPDATE SET filename=excluded.filename,mime=excluded.mime,bytes=excluded.bytes",
      ).run(a.id, kind, filename, mime, bytes);
      if (kind === "credential")
        db.prepare(
          "UPDATE teachers SET credential='submitted',document=? WHERE id=?",
        ).run(filename, a.id);
      log("document " + kind, a.id);
      return {};
    }
    if (op === "profile") {
      owns(teacher);
      if (p.edits !== undefined) {
        need(Array.isArray(p.edits) && p.edits.length <= 100, "Məlumatı yoxlayın.");
        for (const edit of p.edits) {
          need(edit && typeof edit === "object" && (!("id" in edit) || typeof edit.id === "string"), "Məlumatı yoxlayın.");
          updatePortfolio(db, a, edit.remove ? "removePortfolio" : "savePortfolio", edit);
        }
      }
      const g = db.prepare("SELECT * FROM teachers WHERE id=?").get(a.id);
      if (p.sectors !== undefined) {
        need(
          Array.isArray(p.sectors) &&
            p.sectors.every((s) => curriculum.sectors.includes(s)),
          "Tədris bölməsini yoxlayın.",
        );
        db.prepare("DELETE FROM teacher_sectors WHERE teacher=?").run(a.id);
        const save = db.prepare(
          "INSERT INTO teacher_sectors(teacher,sector) VALUES(?,?)",
        );
        for (const sector of new Set(p.sectors)) save.run(a.id, sector);
      }
      const doc =
        p.document === undefined ? g.document : short(p.document, 800000);
      db.prepare(
        "UPDATE teachers SET name=?,intro=?,method=?,experience=?,document=?,credential=? WHERE id=?",
      ).run(
        short(p.name),
        short(p.intro, 600),
        p.method ? short(p.method, 600) : "",
        int(p.experience, 0, 65),
        doc,
        doc !== g.document ? "submitted" : g.credential,
        a.id,
      );
      db.prepare("UPDATE accounts SET name=? WHERE id=?").run(
        short(p.name),
        a.id,
      );
      const workplace=p.workplace===undefined?undefined:String(p.workplace).trim();
      need(!workplace||workplace.length<=120,"İş yeri ən çox 120 simvol ola bilər.");
      const check=db.prepare("SELECT * FROM teacher_checks WHERE teacher=?").get(a.id);
      if(check){
        const changed=g.name!==p.name||g.intro!==p.intro||g.method!==p.method||g.experience!==p.experience|| (workplace!==undefined && workplace!==check.workplace);
        if(changed||check.status==="changes"){
          db.prepare("UPDATE teacher_checks SET workplace=?,status='pending',note='',ai=NULL,version=version+1,updated=? WHERE teacher=?").run(workplace??check.workplace,now(),a.id);
          log("reviewRequested",a.id);
        }
      } else if(workplace){
        insert(db,"teacher_checks",{teacher:a.id,status:"pending",workplace,updated:now()});
        log("reviewRequested",a.id);
      }
      log(op, a.id);
      return {};
    }
    if (op === "review") {
      owns(operator);
      const val = choice(p.value, [
        "submitted",
        "reviewed",
        "independent",
        "none",
      ]);
      const t = db
        .prepare("SELECT document FROM teachers WHERE id=?")
        .get(p.teacher);
      need(
        t && (val === "none" || t.document),
        "Əvvəlcə sənəd təqdim olunmalıdır.",
      );
      db.prepare("UPDATE teachers SET credential=? WHERE id=?").run(
        val,
        p.teacher,
      );
      log("review " + val, p.teacher);
      return {};
    }
    if (op === "saveGroup") {
      owns(!isSample(a.id));
      const old = p.gid ? group(db, p.gid) : null;
      owns((teacher && (!old || old.teacher === a.id)) || (operator && !!old));
      const days = [...new Set(short(p.days).split(","))].sort();
      need(
        days.every((d) => /^[0-6]$/.test(d)),
        "Dərs günlərini seçin.",
      );
      need(/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time), "Vaxtı yoxlayın.");
      const capacity = int(p.capacity, 1, 80),
        remaining = int(p.free, 0, capacity);
      const reserved = old ? old.capacity - old.occupied - free(db, old) : 0;
      need(
        capacity >= remaining + reserved,
        "Rezerv olunmuş yerləri saxlamaq lazımdır.",
        409,
      );
      const row = {
        teacher: old?.teacher || a.id,
        title: short(p.subject) + " · " + int(p.grade, 9, 11) + (p.grade === 9 ? "-cu sinif" : "-ci sinif"),
        subject: short(p.subject),
        area: short(p.area),
        grade: int(p.grade, 9, 11),
        goal: choice(p.goal, ["Qəbul", "Buraxılış"]),
        language: teachingSector(short(p.language)),
        level: short(p.level),
        format: choice(p.format, ["Əyani", "Onlayn"]),
        kind: choice(p.kind, ["Qrup", "Fərdi"]),
        meeting: short(p.meeting || (old?.format===p.format && old.meeting) || (p.format==="Onlayn"?"Onlayn":p.area), 300),
        price: int(p.price, 1, 1000000),
        lessons: int(p.lessons, 1, 60),
        duration: int(p.duration, 10, 360),
        days: days.join(","),
        time: p.time,
        capacity,
        occupied: capacity - remaining - reserved,
        trial: int(p.trial, 0, 2),
        checked: now(),
      };
      if (old) {
        db.prepare(
          "UPDATE groups SET " +
            Object.keys(row)
              .map((k) => k + "=?")
              .join(",") +
            " WHERE id=?",
        ).run(...Object.values(row), old.id);
        if (row.time !== old.time || row.days !== old.days)
          db.prepare(
            "UPDATE sessions SET cancelled=1 WHERE gid=? AND at>? AND id NOT IN (SELECT sid FROM bookings WHERE gid=?)",
          ).run(old.id, now(), old.id);
      }
      const personal = db
        .prepare("SELECT 1 FROM logins WHERE account=?")
        .get(a.id);
      const id =
        old?.id ??
        insert(
          db,
          "groups",
          personal
            ? {
                ...row,
                id: db
                  .prepare(
                    "SELECT MAX(COALESCE(MAX(id),0)+1,100000) n FROM groups",
                  )
                  .get().n,
              }
            : row,
        );
      if (row.format !== "Əyani" || p.location === null || (p.location === undefined && old && old.area !== row.area)) {
        db.prepare("DELETE FROM lesson_locations WHERE gid=?").run(id);
      } else if (p.location !== undefined) {
        const {lat,lng}=p.location;
        need(Number.isFinite(lat) && Math.abs(lat)<=85 && Number.isFinite(lng) && Math.abs(lng)<=180,"Xəritədə yeri yoxlayın.");
        db.prepare("INSERT INTO lesson_locations VALUES(?,?,?) ON CONFLICT(gid) DO UPDATE SET lat=excluded.lat,lng=excluded.lng").run(id,lat,lng);
      }
      schedule(db, { ...row, id });
      log(op, id);
      return { id };
    }
    if (["availability", "listing", "cancelSession"].includes(op)) {
      const g = group(db, p.gid);
      owns(operator || g.teacher === a.id);
      if (op === "availability") {
        const count = int(p.free, 0, g.capacity);
        const used = g.capacity - free(db, g) - g.occupied;
        need(
          count + used <= g.capacity,
          "Rezerv olunmuş yerlər qorunmalıdır.",
          409,
        );
        db.prepare("UPDATE groups SET occupied=?,checked=? WHERE id=?").run(
          g.capacity - used - count,
          now(),
          g.id,
        );
      }
      if (op === "listing") {
        const status = choice(p.status, [
          "active",
          "paused",
          "closed",
          "review",
        ]);
        if (status === "review" || g.status === "review") owns(operator);
        db.prepare("UPDATE groups SET status=? WHERE id=?").run(status, g.id);
      }
      if (op === "cancelSession") {
        dated(db, g.id, p.sid);
        db.prepare("UPDATE sessions SET cancelled=1 WHERE id=?").run(p.sid);
        db.prepare(
          "UPDATE bookings SET status='cancelled',reason='Dərs ləğv edilib' WHERE (sid=? OR id IN (SELECT booking FROM second_trials WHERE sid=?)) AND status IN ('pending','alternative','confirmed') AND enrollment!='continuing'",
        ).run(p.sid, p.sid);
      }
      log(op, g.id);
      return {};
    }
    if (op === "resolve") {
      owns(operator);
      const result = db
        .prepare(
          "UPDATE issues SET status='resolved',resolution=? WHERE id=? AND status='open'",
        )
        .run(short(p.note, 500), p.id);
      need(result.changes, "Müraciət tapılmadı.");
      log(op, p.id);
      return {};
    }
    if (["settle", "refund"].includes(op)) {
      owns(operator);
      const fee = db
        .prepare(
          "SELECT f.*,b.price FROM fees f JOIN bookings b ON b.id=f.booking WHERE f.id=?",
        )
        .get(p.id);
      need(fee, "Haqq tapılmadı.");
      if (op === "settle")
        db.prepare("UPDATE fees SET collected=amount WHERE id=?").run(fee.id);
      else {
        const refund = int(p.refund, fee.refund, fee.price);
        const amount = Math.round((1000 * (fee.price - refund)) / fee.price);
        if (refund === fee.price)
          db.prepare(
            "UPDATE bookings SET status='cancelled',payment='reversed',enrollment='stopped' WHERE payment='carried' AND student=(SELECT student FROM bookings WHERE id=?) AND gid IN(SELECT id FROM groups WHERE teacher=?)",
          ).run(fee.booking, fee.teacher);
        db.prepare("UPDATE fees SET amount=?,refund=? WHERE id=?").run(
          amount,
          refund,
          fee.id,
        );
        db.prepare(
          "UPDATE bookings SET payment=?, enrollment=CASE WHEN ? THEN 'stopped' ELSE enrollment END,status=CASE WHEN ? THEN 'cancelled' ELSE status END WHERE id=?",
        ).run(
          refund === fee.price ? "reversed" : "partial",
          +(refund === fee.price),
          +(refund === fee.price),
          fee.booking,
        );
      }
      log(op + " " + (p.refund ?? fee.amount), fee.id);
      return {};
    }
    const b = db
      .prepare(
        "SELECT b.*,s.family,g.teacher FROM bookings b JOIN students s ON s.id=b.student JOIN groups g ON g.id=b.gid WHERE b.id=?",
      )
      .get(p.id ?? -1);
    need(b, "Rezervasiya tapılmadı.", 404);
    const ownFamily = b.family === a.id,
      ownTeacher = b.teacher === a.id;
    owns(ownFamily || ownTeacher || operator);
    const update = (values) =>
      db
        .prepare(
          "UPDATE bookings SET " +
            Object.keys(values)
              .map((k) => k + "=?")
              .join(",") +
            " WHERE id=?",
        )
        .run(...Object.values(values), b.id);
    if (op === "restore") {
      owns(operator);
      need(
        ["cancelled", "declined", "expired"].includes(b.status) &&
          b.payment === "none",
        "Bu rezervasiyanı bərpa etmək mümkün deyil.",
      );
      const g = group(db, b.gid),
        s = dated(db, g.id, p.sid);
      available(db, g);
      noOverlap(db, b.student, s.at, b.duration, b.id);
      need(
        !db
          .prepare(
            `SELECT id FROM bookings WHERE student=? AND gid=? AND status IN ${active}`,
          )
          .get(b.student, b.gid),
        "Şagird üçün açıq sorğu var.",
      );
      update({
        status: "alternative",
        sid: s.id,
        expires: Math.min(now() + DAY, s.at),
        attendance: "unknown",
        enrollment: "undecided",
        reason: "",
      });
    } else if (op === "dispute") {
      insert(db, "issues", {
        gid: b.gid,
        booking: b.id,
        author: a.id,
        note: short(p.note, 500),
      });
    } else if (op === "cancel" || op === "decline") {
      owns(op === "cancel" ? ownFamily || operator : ownTeacher || operator);
      if (b.status === "cancelled" || b.status === "declined") return {};
      need(
        ["pending", "alternative", "confirmed"].includes(b.status) &&
          b.payment === "none",
        "Bu rezervasiyanı ləğv etmək mümkün deyil.",
        409,
      );
      update({
        status: op === "cancel" ? "cancelled" : "declined",
        reason: String(p.reason || "").slice(0, 160),
      });
    } else if (op === "accept") {
      owns(ownTeacher || operator);
      if (b.status === "confirmed") return {};
      need(b.status === "pending", "Sorğunun vəziyyəti dəyişib.", 409);
      dated(db, b.gid, b.sid);
      update({ status: "confirmed" });
    } else if (op === "alternative") {
      owns(ownTeacher);
      need(
        ["pending", "alternative"].includes(b.status),
        "Sorğu açıq deyil.",
        409,
      );
      const s = dated(db, b.gid, p.sid);
      need(s.at !== b.agreedAt, "Fərqli vaxt seçin.");
      noOverlap(db, b.student, s.at, b.duration, b.id);
      update({
        status: "alternative",
        previousSid: b.previousSid || b.sid,
        sid: s.id,
        expires: Math.min(now() + DAY, s.at),
      });
    } else if (op === "acceptTime") {
      owns(ownFamily);
      if (b.status === "confirmed") return {};
      need(b.status === "alternative", "Yeni vaxt təklif olunmayıb.", 409);
      const s = dated(db, b.gid, b.sid);
      noOverlap(db, b.student, s.at, b.duration, b.id);
      secondTrial(
        db,
        { ...group(db, b.gid), trial: b.trial, duration: b.duration },
        b.id,
        b.student,
        s.at,
      );
      update({ status: "confirmed", agreedAt: s.at });
    } else if (op === "attendance") {
      owns(ownTeacher || operator);
      const value = choice(p.value, ["attended", "missed"]);
      if (p.second) {
        const s = db
          .prepare("SELECT * FROM second_trials WHERE booking=?")
          .get(b.id);
        need(
          s && b.status === "confirmed" && b.attendance === "attended",
          "İlk dərsdə iştirak qeyd edilməlidir.",
        );
        if (s.attendance === value) return {};
        need(
          b.payment === "none" && (s.at <= now() || p.simulate === true),
          "İkinci dərsin vaxtını yoxlayın.",
        );
        db.prepare("UPDATE second_trials SET attendance=? WHERE booking=?").run(
          value,
          b.id,
        );
        log("attendance 2", b.id);
        return {};
      }
      if (b.attendance === value) return {};
      need(b.status === "confirmed", "Dərs təsdiqlənməlidir.");
      need(
        b.payment === "none" && (b.agreedAt <= now() || p.simulate === true),
        "Dərsin vaxtı hələ çatmayıb və ya ödəniş edilib.",
      );
      update({
        attendance: value,
        ...(value === "missed" ? { status: "cancelled" } : {}),
      });
    } else if (op === "continue" || op === "stop") {
      owns(ownFamily);
      need(
        b.status === "confirmed" &&
          (b.attendance === "attended" || b.trial === 0) &&
          b.payment === "none",
        "İştirak və ödəniş vəziyyətini yoxlayın.",
      );
      update(
        op === "continue"
          ? { enrollment: "continuing" }
          : {
              enrollment: "stopped",
              status: "cancelled",
              reason: String(p.reason || "").slice(0, 160),
            },
      );
    } else if (op === "pay") {
      owns(ownTeacher || operator);
      if (b.payment === "confirmed") return {};
      need(
        b.payment === "none" &&
          b.status === "confirmed" &&
          b.enrollment === "continuing",
        "Ailə davam etmək istədiyini təsdiqləməlidir.",
      );
      update({ payment: "confirmed" });
      const ins = db
        .prepare(
          "INSERT OR IGNORE INTO acquisition(student,teacher,booking) VALUES(?,?,?)",
        )
        .run(b.student, b.teacher, b.id);
      if (ins.changes)
        insert(db, "fees", {
          booking: b.id,
          teacher: b.teacher,
          amount: 1000,
          created: now(),
          due: now() + 7 * DAY,
        });
    } else if (op === "existing") {
      owns(operator);
      need(b.payment === "none", "Ödəniş artıq qeydə alınıb.");
      db.prepare(
        "INSERT OR IGNORE INTO acquisition(student,teacher,imported) VALUES(?,?,1)",
      ).run(b.student, b.teacher);
    } else if (op === "transfer") {
      owns(ownFamily || operator);
      need(
        b.status === "confirmed" &&
          ["confirmed", "carried"].includes(b.payment),
        "Ödənişli qeydiyyat tələb olunur.",
      );
      const g = group(db, p.gid);
      need(
        g.teacher === b.teacher && g.id !== b.gid,
        "Eyni müəllimin başqa qrupunu seçin.",
      );
      available(db, g);
      const s = dated(db, g.id, p.sid);
      noOverlap(db, b.student, s.at, g.duration, b.id);
      need(
        !db
          .prepare(
            `SELECT id FROM bookings WHERE student=? AND gid=? AND status IN ${active}`,
          )
          .get(b.student, g.id),
        "Şagird artıq bu qrupdadır.",
      );
      update({ status: "transferred" });
      insert(db, "bookings", {
        student: b.student,
        gid: g.id,
        sid: s.id,
        requestKey: randomUUID(),
        status: "confirmed",
        expires: 0,
        agreedAt: s.at,
        price: g.price,
        lessons: g.lessons,
        duration: g.duration,
        trial: 0,
        meeting: g.meeting,
        attendance: "unknown",
        enrollment: "continuing",
        payment: "carried",
        created: now(),
      });
    } else fail("Əməliyyat tapılmadı.", 404);
    log(op, b.id);
    return { id: b.id };
  });
}
