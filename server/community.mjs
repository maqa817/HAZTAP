import { isSample } from "./bonus-samples.mjs";
import { audit, DAY, insert, now } from "./db.mjs";

function requireThat(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
const field = (value, limit) => {
  requireThat(
    typeof value === "string" && value.trim() && value.trim().length <= limit,
    "Məlumatı yoxlayın.",
  );
  return value.trim();
};
const integer = (value, min, max) => {
  requireThat(
    Number.isSafeInteger(value) && value >= min && value <= max,
    "Ədəd düzgün deyil.",
  );
  return value;
};
const balance = (db, id) =>
  db
    .prepare(
      "SELECT coalesce(sum(delta),0) n FROM point_entries WHERE account=?",
    )
    .get(id).n;
const credit = (db, account, delta, reason, ref) =>
  insert(db, "point_entries", { account, delta, reason, ref, at: now() });
export function referral(db, raw, kind = "student") {
  const code = String(raw || "")
    .trim()
    .toUpperCase();
  if (!code) return null;
  const ref = db
    .prepare(
      "SELECT a.id,a.role FROM accounts a LEFT JOIN logins l ON l.account=a.id WHERE a.code=? AND a.role!='operator' AND coalesce(l.kind,'student')!='guardian' AND NOT EXISTS(SELECT 1 FROM restrictions WHERE account=a.id)",
    )
    .get(code);
  requireThat(ref && !isSample(ref.id), "Dəvət kodu tapılmadı.");
  requireThat(
    kind !== "teacher" || ref.role === "teacher",
    "Müəllim kimi qeydiyyat üçün müəllimin dəvət kodunu yaz və ya bu sahəni boş saxla.",
  );
  return ref.id;
}
export function rewardRegistration(db, account, ref, kind) {
  if (!ref || ref === account) return;
  // Claim the referral and credit it inside the same registration transaction.
  const claimed = db
    .prepare(
      "UPDATE accounts SET referrer=? WHERE id=? AND referrer IS NULL AND role!='operator'",
    )
    .run(ref, account);
  if (!claimed.changes) return;
  const { referralPoints } = db
    .prepare("SELECT referralPoints FROM community_settings")
    .get();
  const reason = kind === "teacher" ? "Müəllim dəvəti" : "Şagird dəvəti";
  credit(db, ref, referralPoints, reason, "registration:" + account);
  audit(db, account, "referral", ref);
}
export function decorate(db, state, a) {
  const styles = new Map(
    db
      .prepare("SELECT * FROM styles")
      .all()
      .map((s) => [s.teacher, s]),
  );
  const hidden = new Set(
    db
      .prepare("SELECT account FROM restrictions")
      .all()
      .map((s) => s.account),
  );
  state.teachers = state.teachers.filter(
    (t) => a?.role === "operator" || !hidden.has(t.id),
  );
  state.groups = state.groups.filter(
    (g) => a?.role === "operator" || !hidden.has(g.teacher),
  );
  for (const teacher of state.teachers) {
    const s = styles.get(teacher.id);
    if (isSample(teacher.id)) teacher.sample = true;
    teacher.theme = s?.theme || "ink";
    teacher.vip = !!s && s.vipUntil > now();
    const contact =
      a &&
      (a.role === "operator" ||
        a.id === teacher.id ||
        db
          .prepare(
            "SELECT 1 FROM conversations WHERE learner=? AND teacher=? AND status='accepted'",
          )
          .get(a.id, teacher.id));
    if (!contact)
      teacher.entries = teacher.entries.filter((e) => e.kind !== "social");
  }
  for (const group of state.groups)
    group.vip = (styles.get(group.teacher)?.vipUntil || 0) > now();
  return state;
}
const catalogSql =
  "SELECT s.*, (SELECT count(*) FROM vouchers v WHERE v.sku=s.id AND v.redeemed IS NULL) stock FROM shop s";
const threadSql =
  "SELECT c.*,(SELECT g.title FROM interest_context x JOIN groups g ON g.id=x.gid WHERE x.thread=c.id) groupTitle,l.name learnerName,t.name teacherName FROM conversations c JOIN accounts l ON l.id=c.learner JOIN accounts t ON t.id=c.teacher";
export function community(db, a) {
  requireThat(a, "Hesaba daxil olun.", 401);
  const role = a.role;
  const legacy =
    db.prepare("SELECT kind FROM logins WHERE account=?").get(a.id)?.kind ===
    "guardian";
  const kinds =
    role === "teacher"
      ? "('theme','vip','pack')"
      : role === "family" && !legacy
        ? "('exam')"
        : "('')";
  return {
    points: balance(db, a.id),
    plan: role === "family" ? db.prepare("SELECT subject,completed FROM study_plans WHERE account=?").get(a.id) || null : null,
    goal: db.prepare("SELECT sku FROM bonus_goals WHERE account=?").get(a.id)?.sku ?? null,
    invited: db
      .prepare("SELECT count(*) n FROM point_entries WHERE account=? AND ref LIKE 'registration:%'")
      .get(a.id).n,
    referralPoints: db
      .prepare("SELECT referralPoints FROM community_settings")
      .get().referralPoints,
    catalog: db
      .prepare(
        catalogSql + " WHERE active=1 AND kind IN " + kinds + " ORDER BY id",
      )
      .all(),
    ledger: db
      .prepare(
        "SELECT delta,reason,at FROM point_entries WHERE account=? ORDER BY id DESC LIMIT 60",
      )
      .all(a.id),
    rewards: db
      .prepare(
        "SELECT id,sku,title,code,at FROM rewards WHERE account=? ORDER BY id DESC",
      )
      .all(a.id),
    payments: db
      .prepare(
        "SELECT id,points,price,status,at FROM topups WHERE account=? ORDER BY id DESC LIMIT 60",
      )
      .all(a.id),
    threads: db
      .prepare(
        threadSql +
          " WHERE c.teacher=? OR c.learner=? ORDER BY c.at DESC,c.id DESC",
      )
      .all(a.id, a.id),
    style:
      db
        .prepare("SELECT theme,vipUntil FROM styles WHERE teacher=?")
        .get(a.id) || null,
  };
}
export function transcript(db, a, id, before) {
  requireThat(a, "Hesaba daxil olun.", 401);
  const c = db.prepare(threadSql + " WHERE c.id=?").get(id);
  requireThat(
    c && (a.role === "operator" || [c.learner, c.teacher].includes(a.id)),
    "Yazışmaya giriş bağlıdır.",
    403,
  );
  if (
    a.role === "operator" &&
    !db
      .prepare(
        "SELECT 1 FROM events WHERE actor=? AND event='readConversation' AND reference=? AND at>? LIMIT 1",
      )
      .get(a.id, String(id), now() - 300000)
  )
    audit(db, a.id, "readConversation", id);
  const messages = db
    .prepare(
      "SELECT m.id,m.sender,a.name,m.body,m.at FROM messages m JOIN accounts a ON a.id=m.sender WHERE thread=? AND m.id<? ORDER BY m.id DESC LIMIT 51",
    )
    .all(id, before || Number.MAX_SAFE_INTEGER);
  return {
    thread: c,
    more: messages.length > 50,
    messages: messages.slice(0, 50).reverse(),
  };
}
export function admin(db, a, section, page) {
  requireThat(a?.role === "operator", "Yalnız administrator üçün.", 403);
  const tables = {
    accounts:
      "SELECT a.id,a.name,a.role,a.contact,a.code,ref.name referrer, r.reason restriction,coalesce((SELECT sum(delta) FROM point_entries WHERE account=a.id),0) points FROM accounts a LEFT JOIN accounts ref ON ref.id=a.referrer LEFT JOIN restrictions r ON r.account=a.id ORDER BY a.rowid DESC",
    shop: catalogSql + " ORDER BY s.id",
    stock:
      "SELECT v.id,s.title,v.code,v.redeemed FROM vouchers v JOIN shop s ON s.id=v.sku ORDER BY v.id DESC",
    payments:
      "SELECT p.*,a.name FROM topups p JOIN accounts a ON a.id=p.account ORDER BY (p.status='pending') DESC,p.id DESC",
    rewards:
      "SELECT r.id,a.name,r.title,r.cost,r.code,r.at FROM rewards r JOIN accounts a ON a.id=r.account ORDER BY r.id DESC",
    ledger:
      "SELECT p.id,a.name,p.delta,p.reason,p.at FROM point_entries p JOIN accounts a ON a.id=p.account ORDER BY p.at DESC,p.id DESC",
    threads: threadSql + " ORDER BY c.at DESC,c.id DESC",
    events:
      "SELECT e.id,a.name,e.event,coalesce(b.name,p.title,g.title,e.reference) reference,e.at FROM events e LEFT JOIN accounts a ON a.id=e.actor LEFT JOIN accounts b ON e.reference=b.id LEFT JOIN portfolio p ON p.id=e.reference LEFT JOIN groups g ON e.event='saveGroup' AND e.reference=cast(g.id as text) ORDER BY e.at DESC,e.id DESC",
    posts:
      "SELECT p.id,t.name,p.kind,p.title,p.body FROM portfolio p JOIN teachers t ON t.id=p.teacher ORDER BY p.created DESC",
  };
  requireThat(Object.hasOwn(tables, section), "Bölmə tapılmadı.", 404);
  const rows = db
    .prepare(tables[section] + " LIMIT 41 OFFSET ?")
    .all(integer(page, 0, 100000) * 40);
  return {
    rows: rows.slice(0, 40),
    more: rows.length > 40,
    referralPoints: db
      .prepare("SELECT referralPoints FROM community_settings")
      .get().referralPoints,
  };
}
export function communityAction(db, a, op, p) {
  const operator = a.role === "operator",
    teacher = a.role === "teacher";
  const student =
    a.role === "family" &&
    db.prepare("SELECT kind FROM logins WHERE account=?").get(a.id)?.kind !==
      "guardian";
  const allow = (ok) => requireThat(ok, "Bu əməliyyata icazə yoxdur.", 403);
  const item = () =>
    db
      .prepare("SELECT * FROM shop WHERE id=? AND active=1")
      .get(integer(p.sku, 1, 100000000));
  let ref = "";
  if (op === "studyPlan") {
    allow(student);
    db.prepare("INSERT INTO study_plans(account,subject,completed) VALUES(?,?,?) ON CONFLICT(account) DO UPDATE SET subject=excluded.subject,completed=excluded.completed")
      .run(a.id,field(p.subject,60),integer(p.completed,0,127));
    ref=a.id;
  } else if (op === "goal") {
    const s = item();
    requireThat(s, "Mükafat mövcud deyil.");
    allow((s.kind === "exam" && student) || (["vip", "theme"].includes(s.kind) && teacher));
    db.prepare("INSERT INTO bonus_goals(account,sku) VALUES(?,?) ON CONFLICT(account) DO UPDATE SET sku=excluded.sku").run(a.id,s.id);
    ref=s.id;
  } else if (op === "invite") {
    allow(student);
    const id = field(p.teacher, 80);
    allow(!isSample(id) && !db.prepare("SELECT 1 FROM teacher_checks WHERE teacher=? AND status!='approved'").get(id));
    requireThat(
      db
        .prepare(
          "SELECT 1 FROM teachers WHERE id=? AND NOT EXISTS(SELECT 1 FROM restrictions WHERE account=?)",
        )
        .get(id, id),
      "Müəllim tapılmadı.",
    );
    db.prepare(
      "INSERT OR IGNORE INTO conversations(learner,teacher,at) VALUES(?,?,?)",
    ).run(a.id, id, now());
    ref = db
      .prepare("SELECT id FROM conversations WHERE learner=? AND teacher=?")
      .get(a.id, id).id;
    if (p.gid) {
      const group = db
        .prepare(
          "SELECT id FROM groups WHERE id=? AND teacher=? AND status='active'",
        )
        .get(integer(p.gid, 1, Number.MAX_SAFE_INTEGER), id);
      requireThat(group, "Qrup müəllimə aid deyil.");
      db.prepare("INSERT OR IGNORE INTO interest_context VALUES(?,?)").run(
        ref,
        group.id,
      );
    }
  } else if (
    op === "answerInvite" ||
    op === "sendMessage" ||
    op === "closeThread"
  ) {
    ref = integer(p.id, 1, Number.MAX_SAFE_INTEGER);
    const c = db.prepare("SELECT * FROM conversations WHERE id=?").get(ref);
    requireThat(c, "Yazışma tapılmadı.", 404);
    if (op === "answerInvite") {
      allow(c.teacher === a.id);
      requireThat(
        c.status === "pending" && ["accepted", "declined"].includes(p.status),
        "Dəvət artıq cavablandırılıb.",
      );
      db.prepare("UPDATE conversations SET status=?,at=? WHERE id=?").run(
        p.status,
        now(),
        ref,
      );
    } else if (op === "closeThread") {
      allow(operator || a.id === c.teacher || a.id === c.learner);
      db.prepare(
        "UPDATE conversations SET status='closed',at=? WHERE id=?",
      ).run(now(), ref);
    } else {
      allow([c.teacher, c.learner].includes(a.id) && c.status === "accepted");
      requireThat(
        !db
          .prepare("SELECT 1 FROM restrictions WHERE account IN (?,?)")
          .get(c.teacher, c.learner),
        "Yazışma bağlıdır.",
      );
      const body = field(p.body, 2000),
        key = field(p.key, 100);
      const existing = db
        .prepare("SELECT thread,body FROM messages WHERE sender=? AND req=?")
        .get(a.id, key);
      if (existing) {
        requireThat(
          existing.thread === ref && existing.body === body,
          "Sorğu uyğun gəlmir.",
        );
        return {};
      }
      requireThat(
        db
          .prepare("SELECT count(*) n FROM messages WHERE sender=? AND at>?")
          .get(a.id, now() - 60000).n < 30,
        "Bir dəqiqə gözləyin.",
        429,
      );
      insert(db, "messages", {
        thread: ref,
        sender: a.id,
        body,
        at: now(),
        req: key,
      });
      db.prepare("UPDATE conversations SET at=? WHERE id=?").run(now(), ref);
    }
  } else if (op === "redeem") {
    const s = item(),
      key = field(p.key, 100);
    requireThat(s, "Mükafat mövcud deyil.");
    allow(
      (s.kind === "exam" && student) ||
        (["vip", "theme"].includes(s.kind) && teacher),
    );
    if (s.kind === "vip") requireThat(!db.prepare("SELECT 1 FROM teacher_checks WHERE teacher=? AND status!='approved'").get(a.id),"VIP üçün profil təsdiqi gözlənilir.");
    const prior = db
      .prepare("SELECT sku FROM rewards WHERE account=? AND req=?")
      .get(a.id, key);
    if (prior) {
      requireThat(prior.sku === s.id, "Sorğu uyğun gəlmir.");
      return {};
    }
    if (p.cost !== undefined) requireThat(p.cost === s.cost, "Qiymət dəyişib. Səhifəni yenilə.", 409);
    if (s.kind === "theme")
      requireThat(
        !db
          .prepare("SELECT 1 FROM rewards WHERE account=? AND sku=?")
          .get(a.id, s.id),
        "Bu tema artıq sizindir.",
      );
    requireThat(
      balance(db, a.id) >= s.cost,
      "Balansda kifayət qədər xal yoxdur.",
    );
    const voucher =
      s.kind === "exam" &&
      db
        .prepare(
          "SELECT id,code FROM vouchers WHERE sku=? AND redeemed IS NULL LIMIT 1",
        )
        .get(s.id);
    requireThat(
      s.kind !== "exam" || voucher,
      "Bu imtahan üçün kod qalmayıb.",
      409,
    );
    ref = insert(db, "rewards", {
      account: a.id,
      sku: s.id,
      title: s.title,
      cost: s.cost,
      code: voucher?.code || "",
      at: now(),
      req: key,
    });
    credit(db, a.id, -s.cost, s.title, "reward:" + ref);
    db.prepare("DELETE FROM bonus_goals WHERE account=? AND sku=?").run(a.id,s.id);
    if (voucher)
      db.prepare("UPDATE vouchers SET redeemed=? WHERE id=?").run(
        ref,
        voucher.id,
      );
    if (s.kind !== "exam") {
      db.prepare("INSERT OR IGNORE INTO styles(teacher) VALUES(?)").run(a.id);
      if (s.kind === "vip")
        db.prepare(
          "UPDATE styles SET vipUntil=max(vipUntil,?)+? WHERE teacher=?",
        ).run(now(), Number(s.variant) * DAY, a.id);
      else
        db.prepare("UPDATE styles SET theme=? WHERE teacher=?").run(
          s.variant,
          a.id,
        );
    }
  } else if (op === "theme") {
    allow(teacher);
    const variant = field(p.theme, 20);
    requireThat(
      variant === "ink" ||
        db
          .prepare(
            "SELECT 1 FROM rewards r JOIN shop s ON s.id=r.sku WHERE account=? AND s.kind='theme' AND variant=?",
          )
          .get(a.id, variant),
      "Bu tema alınmayıb.",
    );
    db.prepare(
      "INSERT INTO styles(teacher,theme) VALUES(?,?) ON CONFLICT(teacher) DO UPDATE SET theme=excluded.theme",
    ).run(a.id, variant);
    ref = variant;
  } else if (op === "topup") {
    allow(teacher);
    const s = item(),
      evidence = field(p.evidence, 120);
    requireThat(s?.kind === "pack" && s.link, "Ödəniş paketi bağlıdır.");
    requireThat(
      !db
        .prepare("SELECT 1 FROM topups WHERE account=? AND evidence=?")
        .get(a.id, evidence),
      "Bu ödəniş artıq göndərilib.",
    );
    ref = insert(db, "topups", {
      account: a.id,
      sku: s.id,
      points: s.cost,
      price: s.price,
      evidence,
      at: now(),
    });
  } else {
    allow(operator);
    if (op === "settleTopup") {
      const row = db
        .prepare("SELECT * FROM topups WHERE id=?")
        .get(integer(p.id, 1, Number.MAX_SAFE_INTEGER));
      requireThat(
        row?.status === "pending" &&
          ["approved", "declined"].includes(p.status),
        "Ödəniş uyğun deyil.",
      );
      if (p.status === "approved") {
        requireThat(
          !db
            .prepare(
              "SELECT 1 FROM topups WHERE evidence=? AND status='approved'",
            )
            .get(row.evidence),
          "Bu qəbz artıq təsdiqlənib.",
        );
        credit(
          db,
          row.account,
          row.points,
          "Təsdiqlənmiş ödəniş",
          "topup:" + row.id,
        );
      }
      db.prepare("UPDATE topups SET status=? WHERE id=?").run(p.status, row.id);
      ref = row.id;
    } else if (op === "saveItem") {
      const current =
        p.id &&
        db
          .prepare("SELECT * FROM shop WHERE id=?")
          .get(integer(p.id, 1, 100000000));
      const kind = current?.kind || p.kind;
      requireThat(
        current || ["exam", "pack"].includes(kind),
        "Məhsul növü uyğun deyil.",
      );
      const title = field(p.title, 100),
        cost = integer(p.cost, 1, 1000000),
        active = p.active === false ? 0 : 1;
      let link = "",
        price = 0;
      if (kind === "pack") {
        link = field(p.link, 600);
        requireThat(
          /^https:\/\/[^\s]+$/.test(link),
          "HTTPS ödəniş keçidi daxil edin.",
        );
        price = integer(p.price, 1, 10000000);
      }
      if (current) {
        db.prepare(
          "UPDATE shop SET title=?,cost=?,active=?,link=?,price=? WHERE id=?",
        ).run(title, cost, active, link, price, current.id);
        ref = current.id;
      } else
        ref = insert(db, "shop", { kind, title, cost, active, link, price });
    } else if (op === "stock") {
      const sku = integer(p.sku, 1, 100000000);
      requireThat(
        db.prepare("SELECT 1 FROM shop WHERE id=? AND kind='exam'").get(sku),
        "İmtahanı seçin.",
      );
      const codes = field(p.codes, 12000)
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      requireThat(codes.length <= 100, "Bir dəfəyə 100 kod əlavə edin.");
      for (const code of codes) {
        field(code, 140);
        requireThat(
          !db.prepare("SELECT 1 FROM vouchers WHERE code=?").get(code),
          "Təkrarlanan kod var.",
        );
        insert(db, "vouchers", { sku, code });
      }
      ref = sku;
    } else if (op === "adjust") {
      const account = field(p.account, 80),
        delta = integer(p.delta, -1000000, 1000000),
        reason = field(p.reason, 180),
        key = "adjust:" + field(p.key, 100);
      requireThat(
        db.prepare("SELECT 1 FROM accounts WHERE id=?").get(account),
        "Hesab tapılmadı.",
      );
      if (db.prepare("SELECT 1 FROM point_entries WHERE ref=?").get(key))
        return {};
      requireThat(
        delta !== 0 && balance(db, account) + delta >= 0,
        "Balans mənfi ola bilməz.",
      );
      credit(db, account, delta, reason, key);
      ref = account;
    } else if (op === "restrict") {
      const account = field(p.account, 80);
      requireThat(
        db
          .prepare("SELECT 1 FROM accounts WHERE id=? AND role!='operator'")
          .get(account),
        "Hesab uyğun deyil.",
      );
      if (p.block)
        db.prepare("INSERT OR REPLACE INTO restrictions VALUES(?,?)").run(
          account,
          field(p.reason, 180),
        );
      else db.prepare("DELETE FROM restrictions WHERE account=?").run(account);
      ref = account;
    } else if (op === "referralRate") {
      db.prepare(
        "UPDATE community_settings SET referralPoints=? WHERE id=1",
      ).run(integer(p.points, 1, 100000));
      ref = p.points;
    } else if (op === "removeStock") {
      ref = integer(p.id, 1, Number.MAX_SAFE_INTEGER);
      requireThat(
        db
          .prepare("DELETE FROM vouchers WHERE id=? AND redeemed IS NULL")
          .run(ref).changes === 1,
        "Yalnız istifadə edilməmiş kod silinə bilər.",
      );
    } else if (op === "resetStyle") {
      ref = field(p.account, 80);
      db.prepare(
        "UPDATE styles SET theme='ink',vipUntil=0 WHERE teacher=?",
      ).run(ref);
    } else if (op === "renameAccount") {
      ref = field(p.account, 80);
      const name = field(p.name, 80);
      requireThat(
        db.prepare("SELECT 1 FROM accounts WHERE id=?").get(ref),
        "Hesab tapılmadı.",
      );
      db.prepare("UPDATE accounts SET name=? WHERE id=?").run(name, ref);
      db.prepare("UPDATE teachers SET name=? WHERE id=?").run(name, ref);
    } else if (op === "moderatePost") {
      ref = field(p.id, 100);
      db.prepare("DELETE FROM portfolio WHERE id=?").run(ref);
    } else requireThat(false, "Əməliyyat tapılmadı.");
  }
  audit(db, a.id, op, ref);
  return { id: ref };
}
