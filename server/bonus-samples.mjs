import { audit, tx } from "./db.mjs";

// These are public profile IDs. Names, email patterns and client claims cannot opt an account in.
const samples = new Set([
  "firebase-57825b03c2919ff40c8396201ef39b42",
  "firebase-7b3eb55154c3e84eab7f96775026402c",
  "firebase-e094bb5a28cfd51188c6362909ceb06c",
  "firebase-b1aafdf7aff01f0445e944be1eabb5e5",
  "firebase-4717b5310905029f0076cfba24536c93",
]);
export const isSample = (id) => samples.has(id);

export function prepareBonusSamples(db) {
  const add =
    db.prepare(`INSERT OR IGNORE INTO point_entries(account,delta,reason,ref,at)
    SELECT a.id, 200, 'Sınaq balansı', ?, ? FROM accounts a
    JOIN logins l ON l.account=a.id
    WHERE a.id=? AND a.role='teacher' AND l.email LIKE 'haztap.test.%@example.invalid'`);
  tx(db, () => {
    for (const id of samples) {
      if (add.run("bonus-preview:" + id, Date.now(), id).changes)
        audit(db, id, "bonusPreview", 200);
    }
  });
}
