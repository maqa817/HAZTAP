import { audit, DAY, now, tx } from "./db.mjs";

// One complimentary month per account. Restarting the service never renews it.
export function grantLaunchVip(db, id) {
  return tx(db, () => {
    const granted = db
      .prepare("SELECT 1 FROM events WHERE event='launchVip' AND reference=?")
      .get(id);
    if (granted) return false;
    const eligible = db
      .prepare(
        `SELECT 1 FROM teachers t
      WHERE t.id=? AND NOT EXISTS(SELECT 1 FROM teacher_checks c WHERE c.teacher=t.id AND c.status!='approved') AND NOT EXISTS(SELECT 1 FROM restrictions WHERE account=t.id)`,
      )
      .get(id);
    if (!eligible) return false;
    db.prepare("INSERT OR IGNORE INTO styles(teacher) VALUES(?)").run(id);
    db.prepare(
      "UPDATE styles SET vipUntil=max(vipUntil,?)+? WHERE teacher=?",
    ).run(now(), 30 * DAY, id);
    audit(db, null, "launchVip", id);
    return true;
  });
}
