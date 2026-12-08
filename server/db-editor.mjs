import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { database, seed } from "./db.mjs";
import { ensureOwner, ownerAccess } from "./identity.mjs";
const demo = process.env.HAZTAP_DB || "data/haztap.sqlite",
  accounts = process.env.HAZTAP_ACCOUNTS_DB || "data/accounts.sqlite";
const db = database(demo);
seed(db);
db.close();
const users = database(accounts);
await ensureOwner(users);
users.close();
const access = ownerAccess(),
  exe = resolve(
    process.platform === "win32"
      ? ".dbtools/Scripts/sqlite_web.exe"
      : ".dbtools/bin/sqlite_web",
  );
if (!existsSync(exe))
  throw Error(
    "Install the pinned SQLite-Web package in .dbtools as described in README.md.",
  );
console.log(
  "Database editor: http://127.0.0.1:4180 · Password file: " + access.path,
);
const child = spawn(
  exe,
  [
    "-H",
    "127.0.0.1",
    "-p",
    "4180",
    "-x",
    "-P",
    "--foreign-keys",
    accounts,
    demo,
  ],
  {
    stdio: "inherit",
    windowsHide: true,
    env: { ...process.env, SQLITE_WEB_PASSWORD: access.databasePassword },
  },
);
child.on("exit", (code) => (process.exitCode = code ?? 1));
