import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
// This ignored file contains only the disposable folder created by the QA app.
const qa = config({ path: ".env.drive-qa.local", quiet: true }).parsed;
if (!qa?.GOOGLE_DRIVE_FOLDER_ID) throw new Error("Configure the private QA Drive folder before running.");
const port = process.env.PLAYWRIGHT_PORT ?? "3110";
if (!/^\d+$/.test(port) || +port < 1024 || +port > 65535) throw new Error("Invalid QA server port.");
const env = { ...process.env, GOOGLE_DRIVE_FOLDER_ID: qa.GOOGLE_DRIVE_FOLDER_ID,
  PLAYWRIGHT_PORT: port, PLAYWRIGHT_SERVER_MODE: "production", PLAYWRIGHT_EXTERNAL_SERVER: "1" };
// Never attach to an unrelated development server already using this port.
const probe = createServer();
probe.listen(+port, "127.0.0.1");
await once(probe, "listening");
await new Promise(resolve => probe.close(resolve));

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--port", port], { env, stdio: "inherit" });
let tests;
let code = 1;
try {
  const started = Date.now();
  while (true) {
    if (server.exitCode !== null) throw new Error("QA server exited before readiness.");
    try {
      const ready = await fetch(`http://localhost:${port}/login`, { signal: AbortSignal.timeout(1500) });
      if (ready.ok) break;
    } catch { /* startup is still in progress */ }
    if (Date.now() - started > 60_000) throw new Error("QA server readiness timed out.");
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  tests = spawn(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)], { env, stdio: "inherit" });
  const [exitCode] = await once(tests, "exit");
  code = exitCode ?? 1;
} finally {
  if (tests && tests.exitCode === null) tests.kill();
  // Direct children avoid the npm/cmd process-tree shutdown hang seen in the
  // baseline. Terminate only the server created by this invocation.
  if (server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    const timer = setTimeout(() => server.kill("SIGKILL"), 5000);
    timer.unref();
    await exited;
    clearTimeout(timer);
  }
}
process.exitCode = code;
