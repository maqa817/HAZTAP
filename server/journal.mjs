import { randomUUID } from "node:crypto";

export function readJournal(db, teacher) {
  const rows = (sql) => db.prepare(sql + " WHERE g.teacher=?").all(teacher);
  return {
    groups: rows(
      "SELECT id,title,starts,ends,clock,weekdays,fee,note FROM journal_groups g",
    ),
    pupils: rows(
      "SELECT s.* FROM journal_pupils s JOIN journal_groups g ON s.gid=g.id",
    ),
    payments: rows(
      "SELECT p.* FROM journal_payments p JOIN journal_pupils s ON s.id=p.pupil JOIN journal_groups g ON s.gid=g.id",
    ),
  };
}
function check(ok) {
  if (!ok) throw Object.assign(Error("Məlumatı yoxlayın."), { status: 400 });
}
function field(v, required = false) {
  check(
    typeof v === "string" &&
      v.length <= (required ? 100 : 1000) &&
      (!required || v.trim()),
  );
  return v.trim();
}
function date(v) {
  check(
    typeof v === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
  );
  return v;
}
function amount(n) {
  check(Number.isSafeInteger(n) && n >= 0 && n <= 100000000);
  return n;
}
// Runs inside command's transaction. All child records are scoped through the owned group.
export function writeJournal(db, teacher, p) {
  const gid = p.gid ?? randomUUID();
  check(typeof gid === "string");
  const group = db
    .prepare("SELECT * FROM journal_groups WHERE teacher=? AND id=?")
    .get(teacher, gid);
  check(group || (p.kind === "group" && p.gid == null));
  const add = (name, joined, note) =>
    db
      .prepare("INSERT INTO journal_pupils VALUES(?,?,?,?,?)")
      .run(randomUUID(), gid, field(name, true), joined, field(note));
  if (p.kind === "group") {
    const { title, starts, ends, weekdays, clock, fee, note } = p;
    date(starts);
    check(ends === "" || date(ends) >= starts);
    check(
      typeof weekdays === "string" && /^[0-6](,[0-6]){0,6}$/.test(weekdays),
    );
    check(typeof clock === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(clock));
    const values = [
      field(title, true),
      starts,
      ends,
      weekdays,
      clock,
      amount(fee),
      field(note),
    ];
    if (group)
      db.prepare(
        "UPDATE journal_groups SET title=?,starts=?,ends=?,weekdays=?,clock=?,fee=?,note=? WHERE id=?",
      ).run(...values, gid);
    else {
      db.prepare("INSERT INTO journal_groups VALUES(?,?,?,?,?,?,?,?,?)").run(
        gid,
        teacher,
        ...values,
      );
      check(Array.isArray(p.names) && p.names.length <= 100);
      for (const name of p.names) add(name, starts.slice(0, 7), "");
    }
  } else if (p.kind === "deleteGroup") {
    db.prepare("DELETE FROM journal_groups WHERE id=?").run(gid);
  } else if (p.kind === "add") {
    check(typeof p.joined === "string");
    date(p.joined + "-01");
    add(p.name, p.joined, p.note);
  } else {
    check(typeof p.pupil === "string");
    const pupil = db
      .prepare("SELECT * FROM journal_pupils WHERE gid=? AND id=?")
      .get(gid, p.pupil);
    check(pupil);
    if (p.kind === "deletePupil")
      db.prepare("DELETE FROM journal_pupils WHERE id=?").run(pupil.id);
    else if (p.kind === "payment") {
      check(typeof p.month === "string" && p.month >= pupil.joined);
      date(p.month + "-01");
      db.prepare("UPDATE journal_pupils SET name=?,note=? WHERE id=?").run(
        field(p.name, true),
        field(p.note),
        pupil.id,
      );
      db.prepare(
        "INSERT INTO journal_payments VALUES(?,?,?,?,?) ON CONFLICT(pupil,month) DO UPDATE SET due=excluded.due,paid=excluded.paid,memo=excluded.memo",
      ).run(pupil.id, p.month, amount(p.due), amount(p.paid), field(p.memo));
    } else check(false);
  }
  return { gid };
}
