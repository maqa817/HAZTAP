import { grantLaunchVip } from "./launch-vip.mjs";
import { database, seed } from "./db.mjs";
import { ensureOwner } from "./identity.mjs";
import { application } from "./http.mjs";
import { cloudConfig } from "./cloud-auth.mjs";
const production = process.env.NODE_ENV === "production";
const cloud = cloudConfig();
if (
  production &&
  (!cloud || !process.env.HAZTAP_ACCOUNTS_DB ||
    !(cloud.provider === "firebase" ? process.env.HAZTAP_FIREBASE_ADMIN_UID : process.env.HAZTAP_ADMIN_UID))
)
  throw Error(
    "Configure authentication, the administrator UID and persistent HAZTAP_ACCOUNTS_DB before production startup.",
  );
if (!process.argv.includes("--built")) await (await import("vite")).build({});
const demo = !production && !cloud;
const db = demo ? database() : database(":memory:");
if (demo) seed(db);
const host = process.env.HAZTAP_HOST || "127.0.0.1",
  port = Number(process.env.PORT || 4173);
const personalDb = database(
  process.env.HAZTAP_ACCOUNTS_DB || "data/accounts.sqlite",
);
if (production && process.env.HAZTAP_LAUNCH_VIP)
  grantLaunchVip(personalDb, process.env.HAZTAP_LAUNCH_VIP);
if (!cloud) console.log("Owner access file:", await ensureOwner(personalDb));
application(db, { personalDb, demo, production }).listen(port, host, () =>
  console.log(`HAZTAP local demo: http://${host}:${port}`),
);
