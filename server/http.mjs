import http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { authenticate, register } from "./identity.mjs";
import { DAY, now } from "./db.mjs";
import { command, fail, state } from "./service.mjs";
import {
  admin,
  community,
  communityAction,
  decorate,
  referral,
  transcript,
} from "./community.mjs";
import { cloudConfig, verifiedAccount } from "./cloud-auth.mjs";
import { tx, audit } from "./db.mjs";
const mime = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};
const digest = (t) => createHash("sha256").update(t).digest("hex");
export function application(
  demoDb,
  { demo = true, personalDb, dist = resolve("dist") } = {},
) {
  const attempts = new Map();
  const cloud = cloudConfig();
  return http.createServer(async (req, res) => {
    const json = (status, data) => {
      res.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      });
      res.end(JSON.stringify(data));
    };
    try {
      const parsed = new URL(req.url, "http://localhost"),
        path = parsed.pathname;
      if (path === "/api/config" && req.method === "GET")
        return json(200, { cloud, demo: demo && !cloud });
      res.setHeader("Referrer-Policy", "same-origin");
      res.setHeader("X-Frame-Options", "DENY");
      if (!path.startsWith("/api/")) {
        if (!["GET", "HEAD"].includes(req.method))
          return json(405, { error: "Metod dəstəklənmir." });
        let file = resolve(dist, "." + decodeURIComponent(path));
        if (file !== dist && !file.startsWith(dist + sep)) return json(404, {});
        if (!extname(file)) file = resolve(dist, "index.html");
        if (
          !(await stat(file)
            .then((s) => s.isFile())
            .catch(() => false))
        )
          return json(404, { error: "Səhifə tapılmadı." });
        res.writeHead(200, {
          "content-type": mime[extname(file)] || "application/octet-stream",
          "x-content-type-options": "nosniff",
          "referrer-policy": "same-origin",
        });
        return res.end(await readFile(file));
      }
      const token =
        req.headers.authorization?.replace(/^Bearer /, "") ||
        /(?:^|; )haztap=([a-f0-9]+)/.exec(req.headers.cookie || "")?.[1] ||
        "";
      const lookup = (d) =>
        d
          ?.prepare(
            "SELECT a.* FROM accounts a JOIN auth s ON s.account=a.id WHERE s.token=? AND s.expires>?",
          )
          .get(digest(token), now());
      const bearer = req.headers.authorization?.startsWith("Bearer ");
      const personal = cloud
        ? bearer && personalDb
          ? await verifiedAccount(personalDb, cloud, token)
          : null
        : token && lookup(personalDb);
      const db = personal ? personalDb : demoDb;
      const a = personal || (!cloud && lookup(db)) || null;
      if (
        a &&
        db.prepare("SELECT 1 FROM restrictions WHERE account=?").get(a.id)
      )
        fail("Hesab administrator tərəfindən dayandırılıb.", 403);
      if (req.method === "GET" && path === "/api/community")
        return json(200, community(db, a));
      if (req.method === "GET" && path === "/api/thread")
        return json(
          200,
          transcript(
            db,
            a,
            Number(parsed.searchParams.get("id")),
            Number(parsed.searchParams.get("before")),
          ),
        );
      if (req.method === "GET" && path === "/api/admin")
        return json(
          200,
          admin(
            db,
            a,
            parsed.searchParams.get("section") || "accounts",
            Number(parsed.searchParams.get("page") || 0),
          ),
        );
      const newSession = (target, id, native) => {
        const t = randomBytes(32).toString("hex");
        db.prepare("DELETE FROM auth WHERE token=? OR expires<=?").run(
          digest(token),
          now(),
        );
        target
          .prepare("INSERT INTO auth VALUES(?,?,?)")
          .run(digest(t), id, now() + 7 * DAY);
        res.setHeader(
          "set-cookie",
          "haztap=" + t + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800",
        );
        audit(target, id, "login", "");
        return json(200, native ? { token: t } : { ok: true });
      };
      if (req.method === "GET" && path.startsWith("/api/portfolio-media/")) {
        const id = path.slice("/api/portfolio-media/".length);
        const lookupMedia = (d) =>
          d
            ?.prepare(
              "SELECT bytes,mime FROM portfolio WHERE id=? AND bytes IS NOT NULL",
            )
            .get(id);
        const media = (demo && lookupMedia(demoDb)) || lookupMedia(personalDb);
        if (!media) fail("Fayl tapılmadı.", 404);
        res.writeHead(200, {
          "content-type": media.mime,
          "content-disposition":
            media.mime === "application/pdf"
              ? 'attachment; filename="sertifikat.pdf"'
              : "inline",
          "x-content-type-options": "nosniff",
          "cache-control": "no-store",
        });
        return res.end(media.bytes);
      }
      if (req.method === "GET" && path.startsWith("/api/document/")) {
        const [, , , teacher, kind] = path.split("/");
        if (!a || !(a.id === teacher || a.role === "operator"))
          fail("Sənədə giriş məhduddur.", 403);
        const doc = db
          .prepare(
            "SELECT mime,bytes FROM documents WHERE teacher=? AND kind=?",
          )
          .get(teacher, kind || "");
        if (!doc) fail("Sənəd tapılmadı.", 404);
        res.writeHead(200, {
          "content-type": doc.mime,
          "x-content-type-options": "nosniff",
          "content-disposition": "attachment",
          "cache-control": "no-store",
        });
        return res.end(doc.bytes);
      }
      if (req.method === "GET" && path === "/api/state") {
        const result = decorate(db, state(db, a), a);
        if (personalDb && (!personal || demo)) {
          const otherDb = personal ? demoDb : personalDb;
          const other = decorate(otherDb, state(otherDb, null), null);
          result.teachers.push(...other.teachers);
          result.groups.push(...other.groups);
        }
        return json(200, result);
      }
      if (req.method !== "POST")
        return json(404, { error: "Səhifə tapılmadı." });
      if (
        req.headers.origin &&
        new URL(req.headers.origin).host !== req.headers.host
      )
        fail("Mənbəyə icazə verilmir.", 403);
      if (!req.headers["content-type"]?.startsWith("application/json"))
        fail("JSON tələb olunur.", 415);
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 850000) fail("Fayl çox böyükdür.", 413);
      }
      let p;
      try {
        p = JSON.parse(body || "{}");
      } catch {
        fail("Məlumat oxunmadı.");
      }
      if (!p || typeof p !== "object" || Array.isArray(p))
        fail("Məlumat oxunmadı.");
      if (path === "/api/visit") {
        if (!a) fail("Hesaba daxil olun.", 401);
        const route = String(p.page || "");
        if (
          !/^\/(?:|kabinet|bonuslar|mesajlar|muqayise|admin|qrup\/[0-9]+|muellim\/[a-zA-Z0-9-]+)$/.test(
            route,
          )
        )
          fail("Səhifə uyğun deyil.");
        const recent = db
          .prepare(
            "SELECT at,reference FROM events WHERE actor=? AND event='visit' ORDER BY id DESC LIMIT 1",
          )
          .get(a.id);
        if (
          !recent ||
          (now() - recent.at > 1500 &&
            (recent.reference !== route || now() - recent.at > 60000))
        )
          audit(db, a.id, "visit", route);
        return json(200, { ok: true });
      }
      if (path === "/api/check-referral") {
        referral(personalDb || demoDb, p.code);
        return json(200, { ok: true });
      }
      if (path === "/api/community-action") {
        if (!a) fail("Hesaba daxil olun.", 401);
        return json(
          200,
          tx(db, () => communityAction(db, a, p.op, p)),
        );
      }
      if (path === "/api/register" || path === "/api/login") {
        if (cloud) fail("Supabase vasitəsilə daxil olun.", 403);
        if (!personalDb) fail("Hesab xidməti bağlıdır.", 503);
        const ip = req.socket.remoteAddress;
        const limit = attempts.get(ip) || { count: 0, until: 0 };
        if (limit.until < now()) {
          limit.count = 0;
          limit.until = now() + 60000;
        }
        if (++limit.count > 24)
          fail("Bir dəqiqədən sonra yenidən cəhd edin.", 429);
        attempts.set(ip, limit);
        const id =
          path === "/api/register"
            ? await register(personalDb, p)
            : await authenticate(personalDb, p);
        return newSession(personalDb, id, p.native);
      }
      if (path === "/api/demo") {
        if (!demo || cloud) fail("Demo girişi bağlıdır.", 403);
        const account = demoDb
          .prepare("SELECT id FROM accounts WHERE id=?")
          .get(p.account || "");
        if (!account) fail("Hesab tapılmadı.", 404);
        return newSession(demoDb, account.id, p.native);
      }
      if (path === "/api/logout") {
        if (a) audit(db, a.id, "logout", "");
        db.prepare("DELETE FROM auth WHERE token=?").run(digest(token));
        res.setHeader(
          "set-cookie",
          "haztap=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
        );
        return json(200, {});
      }
      if (path === "/api/action") {
        if (!demo && p.simulate) fail("Demo rejimi bağlıdır.");
        return json(
          200,
          command(
            !a && p.op === "report" && p.gid >= 100000 && personalDb
              ? personalDb
              : db,
            a,
            p.op,
            p,
          ),
        );
      }
      json(404, { error: "Ünvan tapılmadı." });
    } catch (e) {
      if (!e.status) console.error(e);
      json(e.status || 500, {
        error: e.status ? e.message : "Məlumat yüklənmədi. Yenidən cəhd edin.",
      });
    }
  });
}
