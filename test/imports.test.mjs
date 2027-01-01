// Every browser module must import files that are really in the repository.
// A file left out of a commit breaks the live site while it still works on the
// developer's machine, and no other test loads these modules in a browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, access } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));

async function modules(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await modules(p));
    else if (/\.(m?js|html)$/.test(entry.name)) out.push(p);
  }
  return out;
}

test("every relative import and script in public/ points at a file that exists", async () => {
  for (const file of await modules(PUBLIC)) {
    const src = await readFile(file, "utf8");
    const refs = [...src.matchAll(/(?:from\s+|import\s*\(\s*|<script[^>]+src=)["']([^"']+)["']/g)].map(m => m[1])
      .filter(r => r.startsWith("."));
    for (const ref of refs) {
      const target = resolve(dirname(file), ref);
      await access(target).catch(() => assert.fail(`${file.slice(PUBLIC.length)} imports ${ref}, which does not exist`));
    }
  }
});

test("those files are committed, not only on this machine", () => {
  let tracked;
  try { tracked = execFileSync("git", ["ls-files", "public"], { encoding: "utf8" }); }
  catch { return; } // not a git checkout (e.g. a deploy bundle): nothing to check
  const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard", "public"], { encoding: "utf8" }).trim();
  assert.equal(untracked, "", `files in public/ not added to git yet:\n${untracked}`);
  assert.ok(tracked.includes("public/js/keyboard.js"));
});
