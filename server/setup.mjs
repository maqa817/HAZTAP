import { database, seed } from "./db.mjs";
const db = database();
if (process.argv.includes("--seed")) seed(db);
console.log(
  "HAZTAP database ready. Schema version",
  db.prepare("PRAGMA user_version").get().user_version,
);
db.close();
