import React from "react";
import {
  render,
  screen,
  fireEvent,
  act,
  waitFor,
  within,
} from "@testing-library/react-native";
import App from "../App";
import http from "node:http";
jest.mock("expo-secure-store", () => {
  let token = null;
  return {
    getItemAsync: async () => token,
    setItemAsync: async (k, v) => {
      token = v;
    },
    deleteItemAsync: async () => {
      token = null;
    },
  };
});
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
// Keep the native UI tree and the real JSON API. Replace the simulator's network transport.
global.fetch = (url, options = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      url,
      { method: options.method || "GET", headers: options.headers || {} },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (d) => (text += d));
        res.on("end", () =>
          resolve({
            ok: res.statusCode < 400,
            status: res.statusCode,
            json: async () => JSON.parse(text),
          }),
        );
      },
    );
    req.on("error", reject);
    if (options.body) req.write(options.body);
    req.end();
  });
test("parent and teacher use the native screens and create one fee visible over the shared web API", async () => {
  render(<App />);
  const press = async (n) => {
    const b = await screen.findByRole("button", { name: n, exact: true });
    await act(async () => {
      await fireEvent.press(b);
    });
  };
  await screen.findByText("Dərs qrupları");
  fireEvent.press(screen.getAllByRole("button", { name: "Qrupa bax" })[0]);
  await press("Nigar Məmmədova · Müəllimin profili");
  await press("Portfel");
  await screen.findByText("Qrup layihəsi üzrə iştirak sertifikatı");
  await press("Qruplar");
  fireEvent.press(
    screen.getAllByRole("button", { name: "Qrupu və dərs vaxtını seç" })[0],
  );
  await press("Sınaq dərsinə yazıl");
  await press("Ailə");
  await press("Sınaq dərsinə yazıl");
  await press("Sorğunu göndər");
  await screen.findByText("Ailə kabineti");
  await press("Demo ailə");
  await press("Müəllim · Nigar Məmmədova");
  await screen.findByText("Müəllim kabineti");
  const record = () => within(screen.getByTestId("booking-4"));
  const first = async (n) => {
    const b = await record().findByRole("button", { name: n, exact: true });
    await act(async () => {
      await fireEvent.press(b);
    });
  };
  await first("Sorğunu qəbul et");
  await first("İştirak edib (demo)");
  await record().findByText(/^İştirak edib/);
  await press("Nigar Məmmədova");
  await press("Ailə");
  await press("İlk aya davam et");
  await screen.findByText(/Ailə davam edir/);
  await press("Demo ailə");
  await press("Müəllim · Nigar Məmmədova");
  await press("İlk ayın ödənişini təsdiqlə (demo)");
  await screen.findByText("10 ₼ · Şagird A");
  const r = await fetch(process.env.HAZTAP_TEST_URL + "/api/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account: "operator", native: true }),
  });
  const { token } = await r.json();
  const state = await (
    await fetch(process.env.HAZTAP_TEST_URL + "/api/state", {
      headers: { Authorization: "Bearer " + token },
    })
  ).json();
  expect(state.fees.filter((f) => f.studentName === "Şagird A")).toHaveLength(
    1,
  );
});
