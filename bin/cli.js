#!/usr/bin/env node

import { resolve } from "node:path";
import { existsSync, writeFileSync, readFileSync } from "node:fs";
import { walkDir } from "../lib/walk.js";
import { scanFile, findDuplicates, mapDuplicateLocations, diffBaseline } from "../lib/scanner.js";
import { loadInventory } from "../lib/inventory.js";
import { formatTerminal, formatMarkdown, formatJSON } from "../lib/reporter.js";

const args = process.argv.slice(2);
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

if (args.includes("--help") || args.includes("-h")) {
  console.log(`
  ds-coverage v${pkg.version} — Measure design system adoption

  Usage:
    ds-coverage [path] [options]

  Options:
    --ds <packages>         Comma-separated DS package names or aliases (required)
                            e.g. --ds @company/ui,@/components/ui
    --inventory <file>      JSON or JS/TS file listing all DS components
    --baseline <file>       Previous JSON report to compute adoption delta & new duplicates
    --format <type>         Output: terminal (default), markdown, json
    --out <file>            Write report to file
    --min <percent>         Fail if adoption/coverage is below threshold (e.g. --min 70)
    --fail-on-drop          Fail if adoption drops vs --baseline
    --fail-on-new-dupes     Fail if new local duplicates appear vs --baseline
    --version               Print version
    --help                  Print this help

  Examples:
    ds-coverage src/ --ds @acme/ui
    ds-coverage src/ --ds @acme/ui --format json --out coverage.json
    ds-coverage src/ --ds @acme/ui --baseline coverage-main.json --fail-on-drop --fail-on-new-dupes
`);
  process.exit(0);
}

if (args.includes("--version")) {
  console.log(pkg.version);
  process.exit(0);
}

function getFlagValue(flag) {
  const idx = args.indexOf(flag);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
}

const VALUE_FLAGS = new Set(["--ds", "--inventory", "--baseline", "--format", "--out", "--min"]);
let targetArg = null;
for (let i = 0; i < args.length; i++) {
  if (VALUE_FLAGS.has(args[i])) { i++; continue; }
  if (!args[i].startsWith("-")) { targetArg = args[i]; break; }
}
const target = targetArg ? resolve(targetArg) : resolve(".");

const dsArg = getFlagValue("--ds");
if (!dsArg) {
  console.error("Error: --ds <packages> is required. Example: --ds @acme/ui");
  process.exit(1);
}
const dsPackages = dsArg.split(",").map(p => p.trim()).filter(Boolean);

const inventoryPath = getFlagValue("--inventory");
const baselinePath = getFlagValue("--baseline");
const format = (getFlagValue("--format") || "terminal").toLowerCase();
const outPath = getFlagValue("--out");
const minArg = getFlagValue("--min");
const minThreshold = minArg !== null ? parseFloat(minArg) : null;
const failOnDrop = args.includes("--fail-on-drop");
const failOnNewDupes = args.includes("--fail-on-new-dupes");
const isJson = format === "json";

if (!existsSync(target)) {
  console.error(`Path not found: ${target}`);
  process.exit(1);
}

const inventory = inventoryPath ? loadInventory(inventoryPath) : [];
const files = walkDir(target);

if (!files.length) {
  if (isJson) console.log(formatJSON({ filesScanned: 0, adoptionRate: 0, dsUses: 0, customCount: 0, duplicates: [], packages: [] }));
  else console.log("No source files found.");
  process.exit(0);
}

if (!isJson) {
  console.error(`Scanning ${files.length} files for ${dsPackages.join(", ")}...`);
}

const allDsComponents = [];
const allCustomComponents = [];
const allCustomLocations = [];
const nativeControls = {};
const componentCounts = new Map();
const packageStats = new Map();

for (const name of dsPackages) {
  packageStats.set(name, { components: new Set(), totalImports: 0 });
}

for (const f of files) {
  try {
    const result = scanFile(f, dsPackages);
    allDsComponents.push(...result.dsImports);
    allCustomComponents.push(...result.customComponents);
    allCustomLocations.push(...result.customLocations);

    for (const [tag, count] of Object.entries(result.nativeControls)) {
      nativeControls[tag] = (nativeControls[tag] || 0) + count;
    }

    for (const imp of result.rawImports) {
      componentCounts.set(imp.component, (componentCounts.get(imp.component) || 0) + 1);
      const ps = packageStats.get(imp.package);
      if (ps) {
        ps.components.add(imp.component);
        ps.totalImports++;
      }
    }
  } catch {
    // skip unreadable files
  }
}

const duplicates = findDuplicates(allDsComponents, allCustomComponents, inventory);
const duplicateLocations = mapDuplicateLocations(duplicates, allCustomLocations);

const sorted = [...componentCounts.entries()].sort((a, b) => b[1] - a[1]);
const topUsed = sorted.slice(0, 15);
const leastUsed = sorted.filter(([, c]) => c <= 2);

const packages = dsPackages.map(name => {
  const ps = packageStats.get(name);
  const used = ps.components.size;
  const total = inventory.length || null;
  const unused = inventory.filter(c => !ps.components.has(c));
  const pct = total ? `${Math.round((used / total) * 100)}%` : `${used} components`;
  return { name, used, total, totalImports: ps.totalImports, coverage: pct, unused };
});

const dsUses = allDsComponents.length;
const customUses = allCustomComponents.length;
const adoptionRate = dsUses + customUses > 0 ? Number(((dsUses / (dsUses + customUses)) * 100).toFixed(1)) : 0;
const nativeTotal = Object.values(nativeControls).reduce((a, b) => a + b, 0);

const report = {
  filesScanned: files.length,
  adoptionRate,
  dsUses,
  customCount: new Set(allCustomComponents).size,
  nativeTotal,
  nativeControls,
  duplicates,
  duplicateLocations,
  topUsed,
  leastUsed,
  packages,
};

if (baselinePath) {
  if (!existsSync(resolve(baselinePath))) {
    console.error(`Baseline file not found: ${baselinePath}`);
    process.exit(1);
  }
  const baseline = JSON.parse(readFileSync(resolve(baselinePath), "utf8"));
  report.baselineDiff = diffBaseline(baseline, report);
}

let output;
if (format === "markdown" || format === "md") output = formatMarkdown(report);
else if (format === "json") output = formatJSON(report);
else output = formatTerminal(report);

if (outPath) {
  writeFileSync(resolve(outPath), output, "utf8");
  if (!isJson) console.error(`Report written to ${outPath}`);
} else {
  console.log(output);
}

let failed = false;
if (minThreshold !== null && !Number.isNaN(minThreshold)) {
  if (inventory.length > 0) {
    for (const p of packages) {
      const pct = parseFloat(p.coverage);
      if (!Number.isNaN(pct) && pct < minThreshold) {
        console.error(`Inventory coverage ${p.coverage} is below threshold ${minThreshold}% for ${p.name}`);
        failed = true;
      }
    }
  } else if (adoptionRate < minThreshold) {
    console.error(`Adoption rate ${adoptionRate}% is below threshold ${minThreshold}%`);
    failed = true;
  }
}

if (failOnDrop && report.baselineDiff && report.baselineDiff.adoptionDelta !== null && report.baselineDiff.adoptionDelta < 0) {
  console.error(`Adoption dropped by ${report.baselineDiff.adoptionDelta} pp vs baseline`);
  failed = true;
}

if (failOnNewDupes && report.baselineDiff && report.baselineDiff.newDuplicates.length > 0) {
  console.error(`New local duplicates introduced: ${report.baselineDiff.newDuplicates.join(", ")}`);
  failed = true;
}

if (failed) process.exit(1);
