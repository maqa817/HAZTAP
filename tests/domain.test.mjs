import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fixture } from "./harness.mjs";
const setup = async (t) => {
  const f = await fixture();
  t.after(f.close);
  const [family, other, teacher, otherTeacher, op] = await Promise.all(
    ["family", "family2", "t1", "t2", "operator"].map(f.login),
  );
  return { ...f, family, other, teacher, otherTeacher, op };
};
const book = async (f, t = f.family, gid = 1, student = 1, key = "first") => {
  const g = (await f.read()).groups.find((g) => g.id === gid);
  return f.act(t, "book", { gid, student, sid: g.sessions[0].id, key });
};
const ok = async (p) => {
  const r = await p;
  assert.equal(r.status, 200, JSON.stringify(r));
  return r.data;
};
test("atomic final seat, idempotent cancellation, two dated free trials", async (t) => {
  const f = await setup(t);
  const r = await Promise.all([
    book(f, f.family, 2, 1, "raceA"),
    book(f, f.other, 2, 3, "raceB"),
  ]);
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]);
  const index = r.findIndex((x) => x.status === 200),
    token = index === 0 ? f.family : f.other,
    id = r[index].data.id;
  assert.equal((await f.read()).groups.find((g) => g.id === 2).free, 0);
  const b = (await f.read(token)).bookings.find((b) => b.id === id);
  assert.ok(b.second.at > b.agreedAt);
  await ok(f.act(token, "cancel", { id }));
  await ok(f.act(token, "cancel", { id }));
  assert.equal((await f.read()).groups.find((g) => g.id === 2).free, 1);
});
test("alternative time requires family consent and keeps original agreement until acceptance", async (t) => {
  const f = await setup(t),
    { id } = await ok(book(f));
  const before = (await f.read(f.family)).bookings[0];
  const g = (await f.read()).groups[0],
    other = g.sessions[1];
  await ok(f.act(f.teacher, "alternative", { id, sid: other.id }));
  let b = (await f.read(f.family)).bookings[0];
  assert.equal(b.status, "alternative");
  assert.equal(b.agreedAt, before.agreedAt);
  assert.equal(b.proposedAt, other.at);
  assert.equal(b.meeting, undefined);
  assert.equal((await f.act(f.teacher, "accept", { id })).status, 409);
  await ok(f.act(f.family, "acceptTime", { id }));
  b = (await f.read(f.family)).bookings[0];
  assert.equal(b.agreedAt, other.at);
  assert.ok(b.meeting);
});
test("booking retries, sibling conflict, payment, settlement, transfer and integer refund", async (t) => {
  const f = await setup(t),
    { id } = await ok(book(f));
  assert.equal((await ok(book(f))).id, id);
  const original = (await f.read(f.family)).bookings[0];

  f.db
    .prepare("UPDATE groups SET time=?,days=?,checked=? WHERE id=?")
    .run("16:00", (await f.read()).groups[0].days, Date.now(), 4);
  const conflict = (await f.read()).groups
    .find((g) => g.id === 4)
    .sessions.find((s) => s.at === original.agreedAt);
  assert.equal(
    (
      await f.act(f.family, "book", {
        gid: 4,
        sid: conflict.id,
        student: 1,
        key: "overlap",
      })
    ).status,
    409,
  );
  await ok(
    f.act(f.family, "book", {
      gid: 4,
      sid: conflict.id,
      student: 2,
      key: "sibling",
    }),
  );
  await ok(f.act(f.teacher, "accept", { id }));
  const held = (await f.read()).groups[0].free;
  await ok(f.act(f.teacher, "accept", { id }));
  assert.equal((await f.read()).groups[0].free, held);
  const initial = (await f.read(f.op)).fees.length;
  f.db
    .prepare("UPDATE groups SET price=8800,meeting=? WHERE id=1")
    .run("changed");
  const b = (await f.read(f.family)).bookings.find((x) => x.id === id);
  assert.equal(b.price, 5000);
  assert.notEqual(b.meeting, "changed");
  await ok(
    f.act(f.teacher, "attendance", { id, value: "attended", simulate: true }),
  );
  await ok(
    f.act(f.teacher, "attendance", { id, value: "attended", simulate: true }),
  );
  assert.equal((await f.read(f.op)).fees.length, initial);
  assert.notEqual((await f.act(f.teacher, "pay", { id })).status, 200);
  await ok(f.act(f.family, "continue", { id }));
  await Promise.all([
    ok(f.act(f.teacher, "pay", { id })),
    ok(f.act(f.teacher, "pay", { id })),
  ]);
  let fees = (await f.read(f.op)).fees;
  assert.equal(fees.length, initial + 1);
  let fee = fees.find((x) => x.booking === id);
  assert.equal(fee.amount, 1000);
  assert.equal(fee.collected, 0);
  await ok(f.act(f.op, "settle", { id: fee.id }));
  await ok(f.act(f.op, "refund", { id: fee.id, refund: 1234 }));
  fee = (await f.read(f.op)).fees.find((x) => x.booking === id);
  assert.equal(fee.amount, 753);
  assert.equal(fee.collected, 1000);
  await ok(f.act(f.op, "refund", { id: fee.id, refund: 5000 }));
  fee = (await f.read(f.op)).fees.find((x) => x.booking === id);
  assert.equal(fee.amount, 0);
  assert.equal(
    (await f.read(f.family)).bookings.find((x) => x.id === id).payment,
    "reversed",
  );
  await ok(f.act(f.op, "settle", { id: fee.id }));
  assert.equal(
    (await f.read(f.op)).fees.find((x) => x.booking === id).collected,
    0,
  );
});
test("same-teacher transfer retains original fee, imported learner is exempt", async (t) => {
  const f = await setup(t),
    { id } = await ok(book(f)),
    initial = (await f.read(f.op)).fees.length;
  const paid = async (id, imported = false) => {
    await ok(f.act(f.teacher, "accept", { id }));
    await ok(
      f.act(f.teacher, "attendance", { id, value: "attended", simulate: true }),
    );
    await ok(f.act(f.family, "continue", { id }));
    if (imported) await ok(f.act(f.op, "existing", { id }));
    await ok(f.act(f.teacher, "pay", { id }));
  };
  await paid(id);
  const g = (await f.read()).groups.find((g) => g.id === 7);
  await ok(
    f.act(f.family, "transfer", { id, gid: g.id, sid: g.sessions[0].id }),
  );
  assert.equal((await f.read(f.op)).fees.length, initial + 1);
  const fresh = await ok(book(f, f.family, 1, 2, "imported"));
  await paid(fresh.id, true);
  assert.equal((await f.read(f.op)).fees.length, initial + 1);
});
test("private API and static files enforce account scope", async (t) => {
  const f = await setup(t),
    { id } = await ok(book(f));
  const pub = JSON.stringify(await f.read());
  for (const word of [
    "@example.invalid",
    "Demo sənəd •",
    "Demo tədris binası",
    "Şagird A",
  ])
    assert.ok(!pub.includes(word));
  assert.equal(
    (await f.read(f.other)).bookings.some((x) => x.id === id),
    false,
  );
  assert.equal((await f.read(f.family)).reviews.length, 0);
  assert.equal((await f.read(f.otherTeacher)).reviews.length, 1);
  for (const token of [f.other, f.otherTeacher])
    assert.equal((await f.act(token, "accept", { id })).status, 403);
  assert.equal(
    (await f.act(f.family, "review", { teacher: "t1", value: "reviewed" }))
      .status,
    403,
  );
  assert.equal(
    (
      await f.act(f.other, "book", {
        gid: 1,
        sid: 1,
        student: 1,
        key: "not-mine",
      })
    ).status,
    403,
  );
  for (const path of [
    "/data/haztap.sqlite",
    "/server/db.mjs",
    "/.git/config.txt",
  ])
    assert.equal((await fetch(f.url + path)).status, 404);
  assert.equal(
    (await f.act(null, "attendance", { id, value: "attended" })).status,
    401,
  );
});
test("expiry, cancellation of a session, stale/full checks, moderation and disputes", async (t) => {
  const f = await setup(t),
    { id } = await ok(book(f));
  f.db.prepare("UPDATE bookings SET expires=0 WHERE id=?").run(id);
  assert.equal((await f.read(f.family)).bookings[0].status, "expired");
  assert.equal((await f.read()).groups[0].free, 3);
  assert.equal((await book(f, f.family, 3)).status, 409);
  assert.equal((await book(f, f.family, 4)).status, 409);
  const next = await ok(book(f, f.family, 1, 1, "retry"));
  await ok(f.act(f.teacher, "accept", { id: next.id }));
  const b = (await f.read(f.family)).bookings.find((x) => x.id === next.id);
  await ok(f.act(f.family, "dispute", { id: b.id, note: "Vaxtı yoxlayın" }));
  const i = (await f.read(f.op)).issues[0];
  await ok(f.act(f.op, "resolve", { id: i.id, note: "Əlaqə saxlanıldı" }));
  await ok(f.act(f.teacher, "cancelSession", { gid: b.gid, sid: b.sid }));
  assert.equal(
    (await f.read(f.family)).bookings.find((x) => x.id === b.id).status,
    "cancelled",
  );
  await ok(f.act(f.op, "listing", { gid: 1, status: "review" }));
  assert.ok(!(await f.read()).groups.some((x) => x.id === 1));
  assert.equal(
    (await f.act(f.teacher, "listing", { gid: 1, status: "active" })).status,
    403,
  );
});
test("durable records survive restart and demo sign-out/re-entry", async () => {
  const dir = await mkdtemp(join(tmpdir(), "haztap-test-"));
  const file = join(dir, "demo.sqlite");
  let f = await fixture({ file });
  try {
    const token = await f.login("family");
    const row = await ok(book(f, token));
    await f.request("logout", {}, token);
    assert.equal((await f.read(token)).me, null);
    await f.close();
    f = await fixture({ file });
    const token2 = await f.login("family");
    assert.ok((await f.read(token2)).bookings.some((b) => b.id === row.id));
  } finally {
    await f.close();
    await rm(dir, { recursive: true });
  }
});
test("production protects HTTP responses and disables demo actions", async (t) => {
  const f = await fixture({ demo: false, production: true });
  t.after(f.close);
  const config = await fetch(f.url + "/api/config");
  assert.match(config.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.match(config.headers.get("strict-transport-security"), /max-age=/);
  assert.equal(config.headers.get("cache-control"), "no-store");
  const origin = await fetch(f.url + "/api/check-referral", {
    method: "POST",
    headers: { Origin: "null", "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(origin.status, 403);
  const oversized = await fetch(f.url + "/api/check-referral", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "ə".repeat(430000) }),
  });
  assert.equal(oversized.status, 413);
  for (const [op, options] of [["pay", {}], ["attendance", { simulate: true }]]) {
    const action = await f.act("", op, options);
    assert.equal(action.status, 400);
    assert.match(action.data.error, /Demo rejimi/);
  }
});
test("private uploads are binary attachments scoped to their teacher and operator", async (t) => {
  const f = await setup(t),
    content = Buffer.from("%PDF-1.7 fictional credential contents").toString("base64");
  assert.equal((await f.act(f.teacher, "document", {
    kind: "credential", mime: "application/pdf", filename: "wrong.pdf",
    content: Buffer.from("plain text").toString("base64"),
  })).status, 400);
  await ok(
    f.act(f.teacher, "document", {
      kind: "credential",
      mime: "application/pdf",
      filename: "fictional.pdf",
      content,
    }),
  );
  const url = f.url + "/api/document/t1/credential";
  for (const token of [null, f.family, f.otherTeacher]) {
    assert.equal(
      (
        await fetch(url, {
          headers: token ? { Authorization: "Bearer " + token } : {},
        })
      ).status,
      403,
    );
  }
  for (const token of [f.op, f.teacher]) {
    const r = await fetch(url, {
      headers: { Authorization: "Bearer " + token },
    });
    assert.equal(r.status, 200);
    assert.equal(await r.text(), "%PDF-1.7 fictional credential contents");
    assert.equal(r.headers.get("cache-control"), "no-store");
  }
  assert.ok(!JSON.stringify(await f.read()).includes("fictional.pdf"));
});
test("cancelled request can be restored with consent and cannot replace an existing hold", async (t) => {
  const f = await setup(t),
    { id } = await ok(book(f));
  const g = (await f.read()).groups[0];
  await ok(f.act(f.family, "cancel", { id }));
  await ok(f.act(f.op, "restore", { id, sid: g.sessions[1].id }));
  assert.equal((await f.read(f.family)).bookings[0].status, "alternative");
  await ok(f.act(f.family, "acceptTime", { id }));
  assert.equal((await f.read(f.family)).bookings[0].agreedAt, g.sessions[1].at);
});
test("teacher edits never reprice an existing booking and stale quotes require reconfirmation", async (t) => {
  const f = await setup(t),
    g = (await f.read()).groups[0];
  const { id } = await ok(book(f));
  await ok(
    f.act(f.teacher, "saveGroup", {
      ...g,
      gid: g.id,
      free: g.free - 1,
      price: 7500,
      meeting: "Məxfi otaq",
    }),
  );
  const r = await f.act(f.family, "book", {
    gid: g.id,
    sid: g.sessions[0].id,
    student: 2,
    key: "old-quote",
    terms: {
      price: g.price,
      lessons: g.lessons,
      duration: g.duration,
      trial: g.trial,
    },
  });
  assert.equal(r.status, 409);
  assert.equal(
    (await f.read(f.family)).bookings.find((b) => b.id === id).price,
    g.price,
  );
});
test("referral eligibility waits for collection and refund window", async (t) => {
  const f = await setup(t);
  assert.notEqual(
    (await f.act(f.family, "refer", { code: "HAZ-FAMILY" })).status,
    200,
  );
  await ok(f.act(f.family, "refer", { code: "HAZ-T2" }));
  assert.notEqual(
    (await f.act(f.family, "refer", { code: "HAZ-T3" })).status,
    200,
  );
  const { id } = await ok(book(f));
  await ok(f.act(f.teacher, "accept", { id }));
  await ok(
    f.act(f.teacher, "attendance", { id, value: "attended", simulate: true }),
  );
  await ok(f.act(f.family, "continue", { id }));
  await ok(f.act(f.teacher, "pay", { id }));
  const fee = (await f.read(f.op)).fees.find((x) => x.booking === id);
  assert.equal((await f.read(f.otherTeacher)).referrals[0].status, "waiting");
  await ok(f.act(f.op, "settle", { id: fee.id }));
  assert.equal((await f.read(f.otherTeacher)).referrals[0].status, "waiting");
  f.db.prepare("UPDATE fees SET created=0 WHERE id=?").run(fee.id);
  assert.equal((await f.read(f.otherTeacher)).referrals[0].status, "eligible");
  await ok(f.act(f.op, "refund", { id: fee.id, refund: 5000 }));
  assert.equal((await f.read(f.otherTeacher)).referrals[0].status, "waiting");
});

test("public lesson pin is separate from the private address",async t=>{
 const f=await setup(t),g=(await f.read()).groups[0];
 const save=location=>f.act(f.teacher,"saveGroup",{...g,gid:g.id,format:"Əyani",meeting:"Hidden address",location});
 const read=async()=> (await f.read()).groups.find(row=>row.id===g.id);
 const pin={lat:40.401234,lng:49.871234};
 await ok(save(pin));assert.deepEqual((await read()).location,pin);assert.equal((await read()).meeting,undefined);
 assert.equal((await save({lat:111,lng:49})).status,400);
 await ok(save(null));assert.equal((await read()).location,undefined);
});
