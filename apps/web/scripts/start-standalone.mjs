import { cpSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";

const standalone = resolve(".next/standalone");
const server = resolve(standalone, "server.js");
if (!existsSync(server)) {
  throw new Error("Standalone server is missing. Run `npm run build` first.");
}

const standaloneNext = resolve(standalone, ".next");
mkdirSync(standaloneNext, { recursive: true });
cpSync(resolve(".next/static"), resolve(standaloneNext, "static"), { recursive: true });
if (existsSync("public")) {
  cpSync(resolve("public"), resolve(standalone, "public"), { recursive: true });
}

const child = spawn(process.execPath, [server], {
  cwd: standalone,
  env: process.env,
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("error", (error) => {
  console.error("Could not start the Next.js standalone server:", error);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
