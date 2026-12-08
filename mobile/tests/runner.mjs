import { spawn } from "node:child_process";
import { once } from "node:events";
import { fixture } from "../../tests/harness.mjs";
const fixtureServer = await fixture();
try {
  const child = spawn(
    process.execPath,
    ["node_modules/jest/bin/jest.js", "--runInBand"],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        EXPO_PUBLIC_API_URL: fixtureServer.url,
        HAZTAP_TEST_URL: fixtureServer.url,
      },
    },
  );
  const [code] = await once(child, "exit");
  process.exitCode = code || 0;
} finally {
  await fixtureServer.close();
}
