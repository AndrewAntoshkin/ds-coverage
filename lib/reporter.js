import { relative } from "node:path";

/**
 * Format coverage report in terminal, markdown, or JSON.
 */

export function formatTerminal(report, { baseDir = process.cwd() } = {}) {
  const lines = ["\n  Design System Coverage Report", "  ──────────────────────────────"];

  for (const pkg of report.packages) {
    lines.push(`\n  Package: ${pkg.name}`);
    lines.push(`  Components used:     ${pkg.used} of ${pkg.total || "?"} (${pkg.coverage})`);
    lines.push(`  Total imports:       ${pkg.totalImports}`);
    if (pkg.unused.length) {
      lines.push(`  Unused components:   ${pkg.unused.join(", ")}`);
    }
  }

  lines.push("\n  ─────────────────────────────");
  lines.push(`  Files scanned:       ${report.filesScanned}`);
  lines.push(`  Adoption rate:       ${report.adoptionRate}% (DS uses / DS + custom imports)`);
  lines.push(`  DS component uses:   ${report.dsUses}`);
  lines.push(`  Custom components:   ${report.customCount}`);

  if (report.nativeTotal > 0) {
    const breakdown = Object.entries(report.nativeControls || {})
      .map(([k, v]) => `<${k}>: ${v}`)
      .join(", ");
    lines.push(`  Native controls:     ${report.nativeTotal} (${breakdown})`);
  }

  if (report.baselineDiff) {
    const d = report.baselineDiff;
    const sign = d.adoptionDelta > 0 ? "+" : "";
    lines.push("\n  Baseline comparison:");
    if (d.adoptionDelta !== null) {
      lines.push(`    Adoption delta:    ${d.baselineAdoptionRate}% -> ${report.adoptionRate}% (${sign}${d.adoptionDelta} pp)`);
    }
    if (d.newDuplicates.length) {
      lines.push(`    New duplicates:    ${d.newDuplicates.join(", ")}`);
    }
    if (d.resolvedDuplicates.length) {
      lines.push(`    Resolved dupes:    ${d.resolvedDuplicates.join(", ")}`);
    }
  }

  if (report.duplicates.length) {
    lines.push(`\n  Possible local duplicates (${report.duplicates.length}):`);
    for (const dup of report.duplicates) {
      const files = (report.duplicateLocations?.[dup] || []).map(f => relative(baseDir, f) || f);
      const loc = files.length ? ` -> ${files.slice(0, 3).join(", ")}${files.length > 3 ? ` (+${files.length - 3})` : ""}` : "";
      lines.push(`    ${dup}${loc}`);
    }
  }

  lines.push("");
  if (report.topUsed.length) {
    lines.push("  Top used:");
    for (const [name, count] of report.topUsed.slice(0, 10)) {
      lines.push(`    ${name} (${count})`);
    }
  }
  if (report.leastUsed.length) {
    lines.push("\n  Least used (1-2 imports):");
    for (const [name, count] of report.leastUsed) {
      lines.push(`    ${name} (${count})`);
    }
  }

  lines.push("");
  return lines.join("\n");
}

export function formatMarkdown(report, { baseDir = process.cwd() } = {}) {
  const lines = ["# Design System Coverage Report\n"];

  const deltaNote = report.baselineDiff && report.baselineDiff.adoptionDelta !== null
    ? ` (${report.baselineDiff.adoptionDelta >= 0 ? "+" : ""}${report.baselineDiff.adoptionDelta} pp vs baseline)`
    : "";

  lines.push(`**Adoption rate:** ${report.adoptionRate}%${deltaNote} · **${report.filesScanned}** files scanned\n`);

  for (const pkg of report.packages) {
    lines.push(`## \`${pkg.name}\`\n`);
    lines.push(`- **Components used:** ${pkg.used} of ${pkg.total || "?"} (${pkg.coverage})`);
    lines.push(`- **Total imports:** ${pkg.totalImports}`);
    if (pkg.unused.length) {
      lines.push(`- **Unused:** ${pkg.unused.map(u => `\`${u}\``).join(", ")}`);
    }
    lines.push("");
  }

  lines.push("## Summary\n");
  lines.push("| Metric | Value |");
  lines.push("|--------|------:|");
  lines.push(`| Adoption rate | ${report.adoptionRate}% |`);
  lines.push(`| Files scanned | ${report.filesScanned} |`);
  lines.push(`| DS component uses | ${report.dsUses} |`);
  lines.push(`| Custom components | ${report.customCount} |`);
  if (report.nativeTotal > 0) {
    lines.push(`| Native HTML controls | ${report.nativeTotal} |`);
  }
  if (report.duplicates.length) {
    lines.push(`| Possible duplicates | ${report.duplicates.map(d => `\`${d}\``).join(", ")} |`);
  }

  if (report.duplicates.length && report.duplicateLocations) {
    lines.push("\n## Local Duplicates\n");
    lines.push("| Component | Files |");
    lines.push("|-----------|-------|");
    for (const dup of report.duplicates) {
      const files = (report.duplicateLocations[dup] || []).map(f => `\`${relative(baseDir, f) || f}\``);
      lines.push(`| \`${dup}\` | ${files.join(", ") || "—"} |`);
    }
  }

  if (report.topUsed.length) {
    lines.push("\n## Most Used\n");
    lines.push("| Component | Imports |");
    lines.push("|-----------|--------:|");
    for (const [name, count] of report.topUsed.slice(0, 15)) {
      lines.push(`| \`${name}\` | ${count} |`);
    }
  }

  if (report.leastUsed.length) {
    lines.push("\n## Least Used (candidates for deprecation)\n");
    lines.push("| Component | Imports |");
    lines.push("|-----------|--------:|");
    for (const [name, count] of report.leastUsed) {
      lines.push(`| \`${name}\` | ${count} |`);
    }
  }

  lines.push("");
  return lines.join("\n");
}

export function formatJSON(report) {
  return JSON.stringify(report, null, 2);
}
