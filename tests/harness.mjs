import { once } from "node:events";
import { database, seed } from "../server/db.mjs";
import { application } from "../server/http.mjs";
export async function fixture({ file = ":memory:", demo = true, production = false } = {}) {
  const db = database(file);
  seed(db);
  const personalDb = database(":memory:");
  const server = application(db, { demo, personalDb, production });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  const request = async (path, body, token) => {
    const res = await fetch(url + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { status: res.status, data };
  };
  const login = async (account) =>
    (await request("demo", { account, native: true })).data.token;
  return {
    db,
    personalDb,
    url,
    request,
    login,
    act: (t, op, p) => request("action", { op, ...p }, t),
    read: async (t) => (await request("state", null, t)).data,
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      db.close();
      personalDb.close();
    },
  };
}
