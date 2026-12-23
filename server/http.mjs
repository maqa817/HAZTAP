import {linkRouter} from "./router-link.mjs";
import { activity,timeline,exportActivity } from "./activity.mjs";
import { reviews,decide,checkAI,operator } from "./review.mjs";
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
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
import { claimOwner, cloudConfig, stageFirebaseProfile, verifiedAccount } from "./cloud-auth.mjs";
import { tx, audit } from "./db.mjs";
const mime = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".webmanifest": "application/manifest+json",
};
const digest = (t) => createHash("sha256").update(t).digest("hex");
const maxBodyBytes = 850000;
const sharedAttempts=new Map(); let nextSweep=0;
export function application(
  demoDb,
  { demo = true, personalDb, dist = resolve("dist"), production = process.env.NODE_ENV === "production" } = {},
) {
  const attempts = sharedAttempts;

  function throttle(key, max) {
    const time = now();
    if (time >= nextSweep) {
      for (const [id, limit] of attempts) if (limit.until <= time) attempts.delete(id);
      nextSweep = time + 60000;
    }
    let limit = attempts.get(key);
    if (!limit || limit.until <= time) {
      if (attempts.size >= 10000) fail("Bir dəqiqədən sonra yenidən cəhd edin.", 429);
      limit = { count: 0, until: time + 60000 };
      attempts.set(key, limit);
    }
    if (++limit.count > max) fail("Bir dəqiqədən sonra yenidən cəhd edin.", 429);
  }
  const cloud = cloudConfig();
  const distRoot = resolve(dist);
  const connect = cloud?.provider === "firebase"
    ? " https://identitytoolkit.googleapis.com https://securetoken.googleapis.com"
    : cloud ? ` ${cloud.url}` : "";
  const csp = [
    "default-src 'none'", "manifest-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://tile.openstreetmap.org", "font-src 'self'", `connect-src 'self'${connect}`,
    "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
  ].join("; ");
  const cookieFlags = "; HttpOnly; SameSite=Strict; Path=/" + (production ? "; Secure" : "");
  return http.createServer({ requestTimeout: 30000, headersTimeout: 10000 }, async (req, res) => {
    res.setHeader("Content-Security-Policy", csp);
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (production) res.setHeader("Strict-Transport-Security", "max-age=31536000");
    const json = (status, data) => {
      res.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      });
      res.end(JSON.stringify(data));
    };
    try {
      if (!req.url?.startsWith("/") || req.url.startsWith("//")) fail("Ünvan uyğun deyil.");
      const parsed = new URL(req.url, "http://localhost"),
        path = parsed.pathname;
      if (path === "/api/config" && req.method === "GET")
        return json(200, { cloud, demo: demo && !cloud });
      if (!path.startsWith("/api/")) {
        if (!["GET", "HEAD"].includes(req.method))
          return json(405, { error: "Metod dəstəklənmir." });
        let pathname;
        try { pathname = decodeURIComponent(path); } catch { fail("Ünvan uyğun deyil."); }
        let file = resolve(distRoot, "." + pathname);
        if (file !== distRoot && !file.startsWith(distRoot + sep)) return json(404, {});
        if (!extname(file)) file = resolve(distRoot, "index.html");
        const [rootPath, realFile] = await Promise.all([
          realpath(distRoot).catch(() => null), realpath(file).catch(() => null),
        ]);
        if (
          !rootPath || !realFile || !realFile.startsWith(rootPath + sep) ||
          !(await stat(realFile)
            .then((s) => s.isFile())
            .catch(() => false))
        )
          return json(404, { error: "Səhifə tapılmadı." });
        res.writeHead(200, {
          "content-type": mime[extname(file)] || "application/octet-stream",
          "x-content-type-options": "nosniff",
          "referrer-policy": "strict-origin-when-cross-origin",
        });
        return res.end(req.method === "HEAD" ? undefined : await readFile(realFile));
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
      const firebaseProfile = cloud?.provider === "firebase" &&
        path === "/api/firebase-profile" && req.method === "POST";
      const personal = cloud
        ? bearer && personalDb && !firebaseProfile && path!=="/api/claim-owner"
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
      if(req.method==="GET"&&path==="/api/teacher-checks")return json(200,reviews(db,a,parsed.searchParams));
      if(req.method==="GET"&&path==="/api/timeline")return json(200,timeline(db,a,parsed.searchParams));
      if(req.method==="GET"&&path==="/api/activity-export"){
        operator(a);
        throttle("export:"+a.id,8);
        const text=exportActivity(db,a,parsed.searchParams.get("account")||"");
        res.writeHead(200,{"content-type":"text/plain; charset=utf-8","content-disposition":"attachment; filename=haztap-activity.txt","cache-control":"no-store"});
        return res.end(text);
      }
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
        if (target !== db) target.prepare("DELETE FROM auth WHERE expires<=?").run(now());
        target
          .prepare("INSERT INTO auth VALUES(?,?,?)")
          .run(digest(t), id, now() + 7 * DAY);
        res.setHeader(
          "set-cookie",
          "haztap=" + t + cookieFlags + "; Max-Age=604800",
        );
        audit(target, id, "login", "");
        return json(200, native ? { token: t } : { ok: true });
      };
      if (req.method === "GET" && path.startsWith("/api/portfolio-media/")) {
        const id = path.slice("/api/portfolio-media/".length);
        const lookupMedia = (d) =>
          d
            ?.prepare(
              "SELECT p.bytes,p.mime FROM portfolio p WHERE p.id=? AND p.bytes IS NOT NULL AND (? OR (NOT EXISTS (SELECT 1 FROM restrictions r WHERE r.account=p.teacher) AND (p.teacher=? OR NOT EXISTS(SELECT 1 FROM teacher_checks c WHERE c.teacher=p.teacher AND c.status!='approved'))))",
            )
            .get(id, +(a?.role === "operator" && db === d),db===d?a?.id||"": "");
        const media = (demo && lookupMedia(demoDb)) || lookupMedia(personalDb);
        if (!media || !["image/png", "image/jpeg", "application/pdf"].includes(media.mime))
          fail("Fayl tapılmadı.", 404);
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
        if (production) {
          const samples = new Set(result.teachers.filter(t=>t.sample).map(t=>t.id));
          result.teachers = result.teachers.filter(t=>!t.sample);
          result.groups = result.groups.filter(g=>!samples.has(g.teacher));
        }
        return json(200, result);
      }
      if (req.method !== "POST")
        return json(404, { error: "Səhifə tapılmadı." });
      if (req.headers.origin) {
        const origin = URL.parse(req.headers.origin);
        if (!origin || (origin.host !== req.headers.host && origin.origin !== process.env.HAZTAP_WEB_ORIGIN) ||
          !(production ? origin.protocol === "https:" : ["http:", "https:"].includes(origin.protocol)))
          fail("Mənbəyə icazə verilmir.", 403);
      }
      if (req.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase() !== "application/json")
        fail("JSON tələb olunur.", 415);
      // A teacher can submit a portrait and multiple certificates in one edit.
      const bodyLimit = path === "/api/action" && a?.role === "teacher" ? 4000000 : maxBodyBytes;
      if (Number(req.headers["content-length"]) > bodyLimit) fail("Fayl çox böyükdür.", 413);
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > bodyLimit) fail("Fayl çox böyükdür.", 413);
        chunks.push(chunk);
      }
      let p;
      try {
        p = JSON.parse(bytes ? Buffer.concat(chunks, bytes).toString("utf8") : "{}");
      } catch {
        fail("Məlumat oxunmadı.");
      }
      if (!p || typeof p !== "object" || Array.isArray(p))
        fail("Məlumat oxunmadı.");
      if (bytes > maxBodyBytes && p.op !== "profile") fail("Fayl çox böyükdür.", 413);
      if(path==="/api/claim-owner"){throttle("owner:"+req.socket.remoteAddress,10);return json(200,await claimOwner(personalDb,cloud,bearer?token:"",p.code))}
 if(path==="/api/guest-chat" && personalDb && process.env.HAZTAP_PRESENTATION==="1"){
 const d=personalDb
 if(req.headers["sec-fetch-site"]==="cross-site")fail("İcazə yoxdur.",403)
 const teacher=typeof p.teacher==="string"?p.teacher:""
 if(!d.prepare("SELECT 1 FROM teachers t JOIN teacher_checks c ON c.teacher=t.id WHERE t.id=? AND c.status='approved' AND NOT EXISTS(SELECT 1 FROM restrictions WHERE account=t.id)").get(teacher)) fail("Müəllim tapılmadı.",404)
 const raw=/(?:^|; )haztap_guest=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||"")?.[1]
 const id=raw?"guest-"+digest(raw):""
 let guest=id&&d.prepare("SELECT * FROM accounts WHERE id=? AND role='guest'").get(id)
 const write=p.body!==undefined
 if(write) throttle("guest-send:"+req.socket.remoteAddress,45)
 else throttle("guest-read:"+req.socket.remoteAddress,240)
 let secret
 const result=tx(d,()=>{
 if(!guest && write){
 throttle("guest-new:"+req.socket.remoteAddress,10)
 secret=randomBytes(32).toString("hex")
 guest={id:"guest-"+digest(secret),role:"guest",name:"Qonaq "+randomBytes(3).toString("hex").toUpperCase()}
 d.prepare("INSERT INTO accounts(id,role,name,contact,code) VALUES(?,?,?,'',?)").run(guest.id,guest.role,guest.name,randomBytes(20).toString("hex"))
 }
 if(!guest)return {messages:[]}
 if(write)d.prepare("INSERT OR IGNORE INTO conversations(teacher,learner,status,at) VALUES(?,?,'accepted',?)").run(teacher,guest.id,now())
 const thread=d.prepare("SELECT id,status FROM conversations WHERE learner=? AND teacher=?").get(guest.id,teacher)
 if(!thread)return {messages:[]}
 if(write)communityAction(d,guest,"sendMessage",{id:thread.id,key:p.key,body:p.body})
 const data=transcript(d,guest,thread.id,0)
 return {closed:thread.status!=="accepted",messages:data.messages.map(m=>({id:m.id,mine:m.sender===guest.id,body:m.body,at:m.at}))}
 })
 if(secret)res.setHeader("Set-Cookie","haztap_guest="+secret+"; Path=/api/guest-chat; HttpOnly; SameSite=Strict; Secure; Max-Age=2592000")
 return json(200,result)
}
if(path==="/api/activity"){if(a)throttle("activity:"+a.id,80);return json(200,activity(db,a,p))}
      if(path==="/api/teacher-decision")return json(200,decide(db,a,p));
      if(path==="/api/router-link"){operator(a);throttle("router:"+a.id,10);return json(200,await linkRouter(db,a,p))}
      if(path==="/api/teacher-ai"){operator(a);throttle("ai:"+a.id,15);return json(200,await checkAI(db,a,p))}
      if (firebaseProfile) {
        if (!personalDb) fail("Hesab xidməti bağlıdır.", 503);
        if (!bearer || !token) fail("Hesaba daxil olun.", 401);
        throttle(`signup:${req.socket.remoteAddress}`, 60);
        await stageFirebaseProfile(personalDb, cloud, token, p);
        return json(200, { ok: true });
      }
      if (path === "/api/check-referral") {
        referral(personalDb || demoDb, p.code, p.kind);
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
        if (cloud) fail("HAZTAP giriş formasından istifadə edin.", 403);
        if (!personalDb) fail("Hesab xidməti bağlıdır.", 503);
        throttle(`login:${req.socket.remoteAddress}`, 24);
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
          "haztap=" + cookieFlags + "; Max-Age=0",
        );
        return json(200, {});
      }
      if (path === "/api/action") {
        if ((!demo || personal) && (p.simulate || p.op === "pay")) fail("Demo rejimi bağlıdır.");
        if (p.op === "report") throttle(`report:${a?.id || req.socket.remoteAddress}`, 10);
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
      if (res.headersSent) { res.destroy(); return; }
      json(e.status || 500, {
        error: e.status ? e.message : "Məlumat yüklənmədi. Yenidən cəhd edin.",
      });
    }
  });
}
