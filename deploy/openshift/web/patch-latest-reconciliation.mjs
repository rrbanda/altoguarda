#!/usr/bin/env node
/**
 * The published web image orders reconciliation_runs by run_at ascending, so
 * GET /api/health/reconciliation returns the oldest row. The source already
 * uses desc(). This rewrites the shipped bundle until that image is rebuilt.
 *
 * No-op when the ascending call is already gone.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] || "/app/.next/server";

function walk(dir, acc = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, acc);
    else if (ent.name.endsWith(".js")) acc.push(p);
  }
  return acc;
}

const files = walk(root);
const descRe =
  /(\d+),e=>\{var t=e\.i\(\d+\);e\.s\(\["M",0,function\(e\)\{return t\.B`\$\{e\} asc`\},"A",0,function\(e\)\{return t\.B`\$\{e\} desc`\}\]\)\}/;
let descId = null;
for (const file of files) {
  const match = fs.readFileSync(file, "utf8").match(descRe);
  if (match) {
    descId = match[1];
    break;
  }
}

const from = ".orderBy(a.reconciliationRuns.runAt)";
let patched = 0;
for (const file of files) {
  let text = fs.readFileSync(file, "utf8");
  if (!text.includes(from) || !text.includes("reconciliationRuns")) continue;
  if (text.includes("RECON_DESC_PATCH")) continue;
  if (!descId) {
    console.error("reconciliation order patch: desc helper not found");
    process.exit(0);
  }
  const tryAt = text.indexOf("try{");
  if (tryAt < 0) {
    console.error("reconciliation order patch: module body not found");
    continue;
  }
  text =
    text.slice(0, tryAt + 4) +
    `var __reconDescMod=t.i(${descId});` +
    text.slice(tryAt + 4);
  text = text
    .split(from)
    .join(
      ".orderBy((0,__reconDescMod.A)(a.reconciliationRuns.runAt))/*RECON_DESC_PATCH*/"
    );
  fs.writeFileSync(file, text);
  patched += 1;
  console.log("patched reconciliation order in", path.basename(file));
}
if (patched === 0) {
  console.log("reconciliation order already descending");
}
