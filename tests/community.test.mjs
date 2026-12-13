import terms from "../shared/terms.json" with { type: "json" };
import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./harness.mjs";
import { register } from "../server/identity.mjs";
import { search } from "../shared/domain.ts";
test("registration rejects seven characters and accepts eight", async (t) => {
  const f = await fixture();
  t.after(f.close);
  const profile = {
    kind: "student",
    name: "Test",
    email: "length@example.invalid",
    termsVersion: terms.version,
  };
  await assert.rejects(
    register(f.personalDb, { ...profile, password: "Try123!" }),
    { status: 400 },
  );
  for (const termsVersion of [undefined, false, true, "outdated"]) {
    const result = await f.request("register", {
      ...profile,
      password: "Try1234!",
      termsVersion,
    });
    assert.equal(result.status, 400);
  }
  const id = await register(f.personalDb, { ...profile, password: "Try1234!" });
  assert.equal(
    f.personalDb
      .prepare(
        "SELECT reference FROM events WHERE actor=? AND event='acceptTerms'",
      )
      .get(id).reference,
    terms.version,
  );
});

test("registration referrals, role shops, stock, cash reconciliation, themes and VIP", async (t) => {
  const f = await fixture();
  t.after(f.close);
  const signup = async (name, kind, referral = "") => {
    const r = await f.request("register", {
      name,
      kind,
      email: name + "@test.example",
      termsVersion: terms.version,
      password: "ten-characters",
      referral,
      native: true,
    });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    return r.data.token;
  };
  const teacher = await signup("tutor", "teacher"),
    tc = (await f.read(teacher)).me.code;
  const s1 = await signup("learner", "student", tc),
    sc = (await f.read(s1)).me.code;
  const s2 = await signup("friend", "student", sc);
  assert.notEqual(tc, sc);
  assert.equal((await f.request("register", { kind: "guardian" })).status, 400);
  const wallet = async (token) =>
    (await f.request("community", null, token)).data;
  const act = (token, op, props) =>
    f.request("community-action", { op, ...props }, token);
  assert.equal((await wallet(teacher)).points, 25);
  assert.equal((await wallet(s1)).points, 25);
  assert.equal((await wallet(s2)).points, 0);
  assert.ok((await wallet(teacher)).catalog.every((s) => s.kind !== "exam"));
  assert.ok((await wallet(s1)).catalog.every((s) => s.kind === "exam"));
  assert.equal(
    (await act(s1, "redeem", { sku: 1, key: "wrong-role" })).status,
    403,
  );
  await register(
    f.personalDb,
    { name: "Owner", email: "root@test.example", password: "ten-characters" },
    true,
  );
  const owner = (
    await f.request("login", {
      email: "root@test.example",
      password: "ten-characters",
      native: true,
    })
  ).data.token;
  const teacherId = (await f.read(teacher)).me.id,
    studentId = (await f.read(s1)).me.id;
  assert.equal((await f.request("admin?section=ledger", null, s1)).status, 403);
  await act(owner, "adjust", {
    account: studentId,
    delta: 80,
    reason: "Study grant",
    key: "study-grant",
  });
  assert.equal((await act(s1, "redeem", { sku: 4, key: "test" })).status, 409);
  assert.equal((await wallet(s1)).points, 105);
  await act(owner, "stock", { sku: 4, codes: "EXAM-UNUSED" });
  const duplicate = await Promise.all([
    act(s1, "redeem", { sku: 4, key: "test" }),
    act(s1, "redeem", { sku: 4, key: "test" }),
  ]);
  assert.deepEqual(
    duplicate.map((r) => r.status),
    [200, 200],
  );
  assert.equal((await wallet(s1)).rewards[0].code, "EXAM-UNUSED");
  assert.equal((await wallet(s1)).points, 5);
  assert.equal((await wallet(s2)).rewards.length, 0);
  const pack = (
    await act(owner, "saveItem", {
      kind: "pack",
      title: "150 points",
      cost: 150,
      price: 300,
      link: "https://example.com/pay",
    })
  ).data.id;
  const pay = (await act(teacher, "topup", { sku: pack, evidence: "PAY-1" }))
    .data.id;
  assert.equal((await wallet(teacher)).points, 25);
  assert.equal(
    (await act(owner, "settleTopup", { id: pay, status: "approved" })).status,
    200,
  );
  assert.notEqual(
    (await act(owner, "settleTopup", { id: pay, status: "approved" })).status,
    200,
  );
  assert.equal(
    (await act(teacher, "redeem", { sku: 1, key: "new-theme" })).status,
    200,
  );
  assert.equal(
    (await act(teacher, "redeem", { sku: 3, key: "new-vip" })).status,
    200,
  );
  const tutor = (await f.read()).teachers.find((t) => t.id === teacherId);
  assert.ok(tutor.vip);
  assert.equal(tutor.theme, "cobalt");
  assert.equal((await wallet(teacher)).points, 25);
  const groups = (await f.read()).groups;
  assert.equal(
    search(
      groups.map((g) => ({ ...g, vip: g.id === 2 })),
      {},
    )[0].id,
    2,
  );
  await act(owner, "restrict", {
    account: teacherId,
    block: true,
    reason: "Review",
  });
  assert.ok(!(await f.read()).teachers.some((t) => t.id === teacherId));
  assert.equal((await f.request("community", null, teacher)).status, 403);
});
test("interest invitations gate private messages and an administrator may inspect history", async (t) => {
  const f = await fixture();
  t.after(f.close);
  const [s, tutor, other, admin] = await Promise.all(
    ["family", "t1", "family2", "operator"].map(f.login),
  );
  const act = (token, op, p) =>
    f.request("community-action", { op, ...p }, token);
  assert.equal((await act(null, "invite", { teacher: "t1" })).status, 401);
  const { id } = (await act(s, "invite", { teacher: "t1", gid: 1 })).data;
  assert.equal((await act(s, "invite", { teacher: "t1" })).data.id, id);
  const send = () =>
    act(s, "sendMessage", { id, body: "When does class start?", key: "one" });
  assert.equal((await send()).status, 403);
  assert.equal(
    (await act(other, "answerInvite", { id, status: "accepted" })).status,
    403,
  );
  await act(tutor, "answerInvite", { id, status: "accepted" });
  await send();
  await send();
  assert.equal((await f.request("thread?id=" + id, null, other)).status, 403);
  const c = (await f.request("thread?id=" + id, null, admin)).data;
  assert.equal(c.messages.length, 1);
  assert.equal(c.thread.groupTitle, "Riyaziyyat hazırlığı");
  await act(admin, "closeThread", { id });
  assert.equal((await send()).status, 403);
});

test("confirmed Supabase identity provisions once and operator privilege follows the configured UUID", async (t) => {
  const { verifiedAccount } = await import("../server/cloud-auth.mjs");
  const f = await fixture();
  t.after(f.close);
  const tutorId = await register(f.personalDb, {
    kind: "teacher",
    email: "refer@test.example",
    termsVersion: terms.version,
    name: "Tutor",
    password: "ten-characters",
  });
  const code = f.personalDb
    .prepare("SELECT code FROM accounts WHERE id=?")
    .get(tutorId).code;
  const config = {
    url: "https://auth.fixture.invalid",
    key: "test-public-key",
  };
  const user = {
    id: "test-user",
    email: "student@test.example",
    email_confirmed_at: null,
    user_metadata: {
      kind: "student",
      name: "Student",
      referral: code,
      termsVersion: terms.version,
    },
  };
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, config.url + "/auth/v1/user");
    assert.equal(options.headers.Authorization, "Bearer fixture-access");
    return Response.json(user);
  });
  const verify = () => verifiedAccount(f.personalDb, config, "fixture-access");
  await assert.rejects(verify(), (e) => e.status === 403);
  user.email_confirmed_at = new Date().toISOString();
  user.user_metadata.kind = "owner";
  await assert.rejects(verify(), (e) => e.status === 400);
  user.user_metadata.kind = "student";
  assert.equal((await verify()).role, "family");
  await verify();
  assert.equal(
    f.personalDb
      .prepare("SELECT count(*) n FROM point_entries WHERE account=?")
      .get(tutorId).n,
    1,
  );
  mock.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  await assert.rejects(verify(), (e) => e.status === 401);
});

test("Firebase registration needs a valid active UID but no email verification", async (t) => {
  const { initializeApp, deleteApp } = await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");
  const { verifiedAccount, stageFirebaseProfile } =
    await import("../server/cloud-auth.mjs");
  const config = {
    provider: "firebase",
    projectId: "fixture-local",
    apiKey: "fixture",
  };
  const app = initializeApp(
    { projectId: config.projectId },
    "haztap-" + config.projectId,
  );
  t.after(() => deleteApp(app));
  const f = await fixture();
  t.after(f.close);
  const account = {
    localId: "student-test",
    email: "student@example.invalid",
    emailVerified: false,
    validSince: "10",
  };
  const identity = {
    uid: account.localId,
    email: account.email,
    email_verified: false,
    auth_time: 20,
  };
  const auth = getAuth(app);
  t.mock.method(auth, "verifyIdToken", async (token) => {
    if (token !== "fixture-token") throw Error("bad token");
    return identity;
  });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ users: [account] }),
  );
  const args = [f.personalDb, config, "fixture-token"];
  const verify = () => verifiedAccount(...args);
  await assert.rejects(verifiedAccount(f.personalDb, config, "invalid"), {
    status: 401,
  });
  await assert.rejects(
    stageFirebaseProfile(...args, {
      name: "Test",
      kind: "owner",
      termsVersion: terms.version,
    }),
    { status: 400 },
  );
  await assert.rejects(
    stageFirebaseProfile(...args, { name: "Test", kind: "student" }),
    { status: 400 },
  );
  await stageFirebaseProfile(...args, {
    name: "Test",
    kind: "student",
    termsVersion: terms.version,
  });
  const registered = await verify();
  assert.equal(registered.role, "family");
  assert.equal(registered.name, "Test");
  assert.equal(
    f.personalDb
      .prepare(
        "SELECT reference FROM events WHERE actor=? AND event='acceptTerms'",
      )
      .get(registered.id).reference,
    terms.version,
  );
  assert.equal((await verify()).id, registered.id);
  account.disabled = true;
  await assert.rejects(verify(), { status: 401 });
  account.disabled = false;
  account.validSince = "30";
  await assert.rejects(verify(), { status: 401 });
  account.validSince = "10";
  account.localId = "other";
  await assert.rejects(verify(), { status: 401 });
  identity.uid = account.localId;
  await stageFirebaseProfile(...args, {
    name: "Other",
    kind: "teacher",
    termsVersion: terms.version,
  });
  await assert.rejects(verify(), { status: 409 });
});

test("bonus goals and plans are private, costs checked, VIP extends and themes are reusable", async (t) => {
  const f = await fixture();
  t.after(f.close);
  const teacher = await f.login("t1"),
    student = await f.login("family"),
    admin = await f.login("operator");
  const wallet = async (token) =>
    (await f.request("community", null, token)).data;
  const act = (token, op, p) =>
    f.request("community-action", { op, ...p }, token);
  assert.equal((await act(student, "goal", { sku: 3 })).status, 403);
  assert.equal((await act(teacher, "goal", { sku: 4 })).status, 403);
  assert.equal((await act(student, "goal", { sku: 4 })).status, 200);
  assert.equal(
    (await act(student, "studyPlan", { subject: "Faiz", completed: 5 })).status,
    200,
  );
  assert.equal(
    (await act(student, "studyPlan", { subject: "Faiz", completed: 128 }))
      .status,
    400,
  );
  assert.equal(
    (await act(teacher, "studyPlan", { subject: "Faiz", completed: 0 })).status,
    403,
  );
  assert.deepEqual((await wallet(student)).plan, {
    subject: "Faiz",
    completed: 5,
  });
  assert.equal((await wallet(student)).goal, 4);
  assert.equal((await wallet(teacher)).plan, null);
  assert.equal((await wallet(teacher)).goal, null);
  const amount = (await wallet(teacher)).points;
  assert.equal(
    (
      await act(admin, "adjust", {
        account: "t1",
        delta: 400,
        reason: "Test credit",
        key: "bonus-coverage",
      })
    ).status,
    200,
  );
  assert.equal(
    (await act(teacher, "redeem", { sku: 3, cost: 1, key: "stale" })).status,
    409,
  );
  assert.equal((await wallet(teacher)).points, amount + 400);
  assert.equal((await act(teacher, "goal", { sku: 3 })).status, 200);
  for (const key of ["first", "first"])
    assert.equal(
      (await act(teacher, "redeem", { sku: 3, cost: 100, key })).status,
      200,
    );
  const first = await wallet(teacher);
  assert.equal(first.goal, null);
  assert.equal(first.points, amount + 300);
  await act(teacher, "redeem", { sku: 3, cost: 100, key: "second" });
  assert.equal(
    (await wallet(teacher)).style.vipUntil,
    first.style.vipUntil + 7 * 86400000,
  );
  for (const variant of ["cobalt", "copper", "pine", "violet"]) {
    const item = first.catalog.find((s) => s.variant === variant);
    assert.equal(
      (
        await act(teacher, "redeem", {
          sku: item.id,
          cost: item.cost,
          key: variant,
        })
      ).status,
      200,
    );
    assert.equal((await wallet(teacher)).style.theme, variant);
  }
  for (const theme of ["ink", "pine", "violet"]) {
    assert.equal((await act(teacher, "theme", { theme })).status, 200);
    assert.equal((await wallet(teacher)).style.theme, theme);
  }
  assert.equal((await wallet(teacher)).points, amount);
});
