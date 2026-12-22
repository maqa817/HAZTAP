import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./harness.mjs";
test("profile and portfolio changes commit together and enforce ownership", async (t) => {
  const f = await fixture();
  t.after(f.close);
  const token = await f.login("t1");
  const state = await f.read(token);
  const own = state.teachers.find((p) => p.id === "t1");
  const foreign = state.teachers.find((p) => p.id === "t2").entries[0];
  const edits = [
    { id: own.entries[0].id, remove: true },
    { kind: "achievement", title: "New" },
    { id: foreign.id, remove: true },
  ];
  const profile = { ...state.profile, intro: "Updated", edits };
  assert.equal((await f.act(token, "profile", profile)).status, 404);
  assert.deepEqual((await f.read(token)).teachers, state.teachers);
  edits.pop();
  assert.equal((await f.act(token, "profile", profile)).status, 200);
  const after = (await f.read(token)).teachers.find((p) => p.id === "t1");
  assert.equal(after.intro, "Updated");
  assert.ok(after.entries.some((e) => e.title === "New"));
  assert.ok(!after.entries.some((e) => e.id === own.entries[0].id));
});
test("portfolio ownership, public attachments, group association and removal", async (t) => {
  const f = await fixture();
  t.after(f.close);
  const [teacher, other, family] = await Promise.all(
    ["t1", "t2", "family"].map(f.login),
  );
  const save = (token, obj) => f.act(token, "savePortfolio", obj);
  const entry = {
    kind: "certificate",
    title: "Qrup layihəsi",
    body: "Nümunə",
    gid: 1,
    file: {
      mime: "application/pdf",
      content: Buffer.from("%PDF-1.5\nDemo").toString("base64"),
    },
  };
  assert.equal((await save(family, entry)).status, 403);
  assert.equal((await save(other, entry)).status, 400);
  const result = await save(teacher, entry);
  assert.equal(result.status, 200);
  const id = result.data.id;
  const post = async () =>
    (await f.read()).teachers
      .find((p) => p.id === "t1")
      .entries.find((e) => e.id === id);
  assert.equal((await post()).gid, 1);
  assert.equal((await post()).mime, "application/pdf");
  assert.equal((await post()).bytes, undefined);
  const mediaURL = f.url + "/api/portfolio-media/" + id;
  const media = await fetch(mediaURL);
  assert.equal(media.status, 200);
  assert.equal(await media.text(), "%PDF-1.5\nDemo");
  assert.equal(
    (await save(other, { ...entry, id, title: "Other" })).status,
    404,
  );
  assert.equal((await f.act(other, "removePortfolio", { id })).status, 404);
  assert.equal(
    (
      await save(teacher, {
        ...entry,
        id,
        title: "Yenilənmiş başlıq",
        file: undefined,
      })
    ).status,
    200,
  );
  assert.equal((await post()).title, "Yenilənmiş başlıq");
  assert.equal(
    (
      await save(teacher, {
        kind: "social",
        title: "Profil",
        url: "javascript:alert(1)",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await save(teacher, {
        kind: "social",
        title: "Profil",
        url: "https://example.org/profile",
      })
    ).status,
    200,
  );
  assert.equal((await f.act(teacher, "removePortfolio", { id })).status, 200);
  assert.equal(await post(), undefined);
  assert.equal((await fetch(mediaURL)).status, 404);
  const publicText = JSON.stringify((await f.read()).teachers);
  assert.ok(
    !publicText.includes("@example.invalid") &&
      !publicText.includes("Demo sənəd •"),
  );
});
