import { constants, cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
const config = existsSync(join(root, "wrangler.json")) ? "wrangler.json" : "wrangler.example.json";
const { vars } = JSON.parse(readFileSync(join(root, config), "utf8"));
const site = new URL(vars.NEXT_PUBLIC_SITE_URL);
if (site.protocol !== "https:" || site.origin !== vars.NEXT_PUBLIC_SITE_URL)
  throw new Error("Configure a public HTTPS origin in wrangler.json.");

// OpenNext embeds .env.local in the bundle. Build from an allowlist so local
// credentials, SQLite data and the running Next dev server stay isolated.
const stage = mkdtempSync(join(tmpdir(), "dear-localhost-build-"));
const copy = (from, to) => cpSync(from, to, {
  recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE,
});
try {
  if (existsSync(join(root, "scripts", "package-extension.mjs"))) {
    execFileSync(process.execPath, [join(root, "scripts", "package-extension.mjs")], {
      cwd: root,
      stdio: "inherit",
    });
  }
  copy(join(root, config), join(stage, "wrangler.json"));
  for (const name of [
    "package.json", "package-lock.json", "next.config.mjs", "open-next.config.ts",
    "postcss.config.js", "tailwind.config.ts", "tsconfig.json",
    "public", "src",
  ]) copy(join(root, name), join(stage, name));

  const stagedNodeModules = join(stage, "node_modules");
  if (process.platform === "win32") {
    const res = spawnSync(
      "robocopy",
      [join(root, "node_modules"), stagedNodeModules, "/E", "/MT:16", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/NC", "/NS"],
      { stdio: "inherit" },
    );
    if (res.error || (res.status ?? 8) >= 8) {
      throw new Error(`robocopy failed with status ${res.status}`);
    }
  } else {
    copy(join(root, "node_modules"), stagedNodeModules);
  }

  const openNextCli = join(stagedNodeModules, "@opennextjs", "cloudflare", "dist", "cli", "index.js");
  execFileSync(process.execPath, [openNextCli, "build"], {
    cwd: stage,
    env: {
      ...process.env,
      WORKERS_BUILD: "1",
      NEXT_PUBLIC_SITE_URL: site.origin,
      PATH: join(stagedNodeModules, ".bin") + delimiter + process.env.PATH,
    },
    stdio: "inherit",
  });
  const output = join(root, ".open-next");
  rmSync(output, { recursive: true, force: true });
  copy(join(stage, ".open-next"), output);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
