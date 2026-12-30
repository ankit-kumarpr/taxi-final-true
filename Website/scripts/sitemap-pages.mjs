/**
 * Tracks when each static page's source last changed.
 * Writes src/data/pageUpdates.json, which the sitemap reads for <lastmod>.
 * Commit that file so production builds keep the real update times.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const manifestPath = path.join(src, "data", "pageUpdates.json");

const PAGES = ["/", "/about", "/fleet", "/tour-packages", "/contact", "/blog", "/faq", "/privacy-policy", "/terms"];

/** Shared plumbing that is not page content. */
const IGNORED = [
  "src/lib/api.ts",
  "src/lib/crm.ts",
  "src/lib/utils.ts",
  "src/lib/seo.ts",
  "src/lib/sanitizeBlogHtml.ts",
  "src/lib/useReducedMotionSafe.ts",
  "src/types/",
  "src/components/ui/",
  "src/components/common/",
];

const rel = (file) => path.relative(root, file).split(path.sep).join("/");
const isIgnored = (file) => IGNORED.some((prefix) => rel(file).startsWith(prefix));

function resolveImport(from, spec) {
  let base;
  if (spec.startsWith("@/")) base = path.join(src, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (/\.tsx?$/.test(candidate) && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function collectFiles(entry) {
  const files = new Map();
  const visit = (file) => {
    if (files.has(file) || isIgnored(file)) return;
    const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    files.set(file, text);
    for (const match of text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      const dep = resolveImport(file, match[1]);
      if (dep) visit(dep);
    }
  };
  visit(entry);
  return [...files.entries()].sort(([a], [b]) => rel(a).localeCompare(rel(b), "en"));
}

function git(...args) {
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

/** Best estimate of when these files last changed. */
function changedAt(files) {
  const paths = files.map(([file]) => rel(file));
  const status = git("status", "--porcelain", "--", ...paths);
  if (status === "") {
    const committed = git("log", "-1", "--format=%cI", "--", ...paths);
    if (committed) return new Date(committed).toISOString();
  }
  const newest = Math.max(...files.map(([file]) => fs.statSync(file).mtimeMs));
  return new Date(Math.min(newest, Date.now())).toISOString();
}

function readManifest() {
  try {
    return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch {
    return {};
  }
}

function syncPageUpdates() {
  const previous = readManifest();
  const next = {};
  let changed = Object.keys(previous).length !== PAGES.length;

  for (const route of PAGES) {
    const entry = path.join(src, "app", route === "/" ? "" : route.slice(1), "page.tsx");
    if (!fs.existsSync(entry)) continue;
    const files = collectFiles(entry);
    const hash = createHash("sha256");
    for (const [file, text] of files) hash.update(`${rel(file)}\n${text}\n`);
    const digest = hash.digest("hex").slice(0, 16);

    const old = previous[route];
    if (old?.hash === digest && old.updatedAt) {
      next[route] = old;
      continue;
    }
    let updatedAt = changedAt(files);
    if (old?.updatedAt && updatedAt <= old.updatedAt) updatedAt = new Date().toISOString();
    next[route] = { hash: digest, updatedAt };
    changed = true;
  }

  if (changed) fs.writeFileSync(manifestPath, `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

const result = syncPageUpdates();
if (process.argv.includes("--print")) process.stdout.write(JSON.stringify(result));
