import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

const ROOT = resolve(import.meta.dirname, "..");

function toSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toLibName(slug: string): string {
  return `${slug.replace(/-/g, "_")}_lib`;
}

function editJson(relPath: string, updater: (data: Record<string, unknown>) => void) {
  const fullPath = resolve(ROOT, relPath);
  const data = JSON.parse(readFileSync(fullPath, "utf8")) as Record<string, unknown>;
  updater(data);
  writeFileSync(fullPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function editText(relPath: string, updater: (content: string) => string) {
  const fullPath = resolve(ROOT, relPath);
  const next = updater(readFileSync(fullPath, "utf8"));
  writeFileSync(fullPath, next, "utf8");
}

async function main() {
  const { values } = parseArgs({
    options: {
      name: { type: "string" },
      slug: { type: "string" },
      id: { type: "string" },
      repo: { type: "string" },
      description: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });

  if (values.help) {
    stdout.write(
      "Usage: bun run setup [-- --name <Name> --slug <slug> --id <bundle-id> --repo <url> --description <text>]\n",
    );
    return;
  }

  let appName = values.name?.trim() ?? "";
  let slug = values.slug?.trim() ?? "";
  let identifier = values.id?.trim() ?? "";
  let repoUrl = values.repo?.trim() ?? "";
  let description = values.description?.trim() ?? "";

  if (!appName || !slug || !identifier || !repoUrl) {
    const rl = createInterface({ input: stdin, output: stdout });
    try {
      if (!appName) {
        appName = (await rl.question("App display name (e.g. My App): ")).trim();
      }
      if (!appName) throw new Error("App name is required.");

      const defaultSlug = toSlug(appName);
      if (!slug) {
        slug = (await rl.question(`Package slug (${defaultSlug}): `)).trim() || defaultSlug;
      }

      const defaultId = `com.kumix.${slug.replace(/-/g, "")}`;
      if (!identifier) {
        identifier = (await rl.question(`Bundle identifier (${defaultId}): `)).trim() || defaultId;
      }

      const defaultRepo = `https://github.com/kumixlabs/${slug}`;
      if (!repoUrl) {
        repoUrl =
          (await rl.question(`GitHub repository URL (${defaultRepo}): `)).trim() || defaultRepo;
      }

      if (!description) {
        const defaultDesc = `${appName} — A lightweight desktop app built with Tauri 2, React, TypeScript, @kumix/ui, and Tailwind CSS.`;
        description = (await rl.question(`Description (${defaultDesc}): `)).trim() || defaultDesc;
      }
    } finally {
      rl.close();
    }
    slug = toSlug(slug || appName);
  } else {
    slug = toSlug(slug || appName);
    description =
      description ||
      `${appName} — A lightweight desktop app built with Tauri 2, React, TypeScript, @kumix/ui, and Tailwind CSS.`;
  }
  if (!slug) throw new Error("A valid alphanumeric package slug is required.");

  const cleanRepo = repoUrl.replace(/\/+$/, "").replace(/\.git$/, "");
  const libName = toLibName(slug);
  const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")) as {
    name: string;
  };
  const cargoTomlRaw = readFileSync(resolve(ROOT, "src-tauri/Cargo.toml"), "utf8");
  const oldPkgName = cargoTomlRaw.match(/^name\s*=\s*"([^"]+)"/m)?.[1] ?? pkg.name;
  const oldLibName =
    cargoTomlRaw.match(/\[lib\][\s\S]*?name\s*=\s*"([^"]+)"/)?.[1] ?? toLibName(oldPkgName);
  const oldTauri = JSON.parse(readFileSync(resolve(ROOT, "src-tauri/tauri.conf.json"), "utf8")) as {
    productName: string;
  };
  const oldName = oldTauri.productName;

  editJson("package.json", (pkg) => {
    pkg.name = slug;
    pkg.description = description;
    pkg.homepage = cleanRepo;
    pkg.repository = { type: "git", url: `git+${cleanRepo}.git` };
    pkg.bugs = { url: `${cleanRepo}/issues` };
  });

  editJson("src-tauri/tauri.conf.json", (conf) => {
    conf.productName = appName;
    conf.identifier = identifier;
    const app = conf.app as { windows?: Array<Record<string, unknown>> } | undefined;
    if (app?.windows?.[0]) {
      app.windows[0].title = appName;
    }
    const plugins = conf.plugins as { updater?: Record<string, unknown> } | undefined;
    if (plugins?.updater) {
      plugins.updater.endpoints = [`${cleanRepo}/releases/latest/download/latest.json`];
      plugins.updater.pubkey = "";
    }
  });

  editJson("src-tauri/tauri.windows.conf.json", (conf) => {
    const app = conf.app as { windows?: Array<Record<string, unknown>> } | undefined;
    if (app?.windows?.[0]) {
      app.windows[0].title = appName;
    }
  });

  editText("src-tauri/Cargo.toml", (toml) =>
    toml
      .replace(/^name = ".*"$/m, `name = ${JSON.stringify(slug)}`)
      .replace(/^description = ".*"$/m, `description = ${JSON.stringify(description)}`)
      .replace(/^repository = ".*"$/m, `repository = ${JSON.stringify(cleanRepo)}`)
      .replace(/(\[lib\][\s\S]*?name = ")([^"]+)(")/m, `$1${libName}$3`),
  );

  // Keep Cargo.lock in sync so `cargo check --locked` / `cargo test --locked` pass immediately.
  editText("src-tauri/Cargo.lock", (lock) =>
    lock.replace(
      new RegExp(`(\\[\\[package\\]\\]\\r?\\nname = ")${escapeRegExp(oldPkgName)}(")`),
      `$1${slug}$2`,
    ),
  );
  try {
    execFileSync(
      "cargo",
      ["metadata", "--manifest-path", "src-tauri/Cargo.toml", "--offline", "--format-version", "1"],
      { cwd: ROOT, stdio: "ignore" },
    );
  } catch {
    // Offline metadata refresh is best-effort when Rust isn't installed or cached yet.
  }

  editText("src-tauri/src/main.rs", (rs) =>
    rs.replace(`${oldLibName}::run()`, `${libName}::run()`),
  );

  editText("src-tauri/src/lib.rs", (rs) => rs.replaceAll(oldName, appName));

  editText("index.html", (html) => html.replace(/<title>.*<\/title>/, `<title>${appName}</title>`));

  for (const localeFile of ["messages/en.json", "messages/id.json"]) {
    editJson(localeFile, (msg) => {
      const app = msg.App as Record<string, unknown>;
      const settings = msg.Settings as Record<string, unknown>;
      app.name = appName;
      settings.appVersion = `${appName} v{version}`;
    });
  }

  editText("src/lib/tauri.ts", (ts) => ts.replaceAll(oldName, appName));
  editText("src/stores/app-store.ts", (ts) =>
    ts.replace(
      /export const STORAGE_KEY = "[^"]+";/,
      `export const STORAGE_KEY = "${slug}-store";`,
    ),
  );

  stdout.write(`\nConfigured "${appName}" (${slug}, ${identifier}).\n`);
  stdout.write("Next steps:\n");
  stdout.write(`  1. bun tauri signer generate -w src-tauri/${slug}.key\n`);
  stdout.write(
    `  2. Copy src-tauri/${slug}.key.pub into src-tauri/tauri.conf.json (plugins.updater.pubkey)\n`,
  );
  stdout.write(
    "  3. Replace public/logo.png & public/favicon.png and run bun tauri icon public/logo.png\n",
  );
}

void main();
