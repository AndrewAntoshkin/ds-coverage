import { readFileSync } from "node:fs";

const NATIVE_CONTROLS = ["button", "input", "select", "textarea", "dialog"];

/**
 * Scan a single file for design-system imports, local custom components, and native HTML fallbacks.
 * Returns { dsImports, customComponents, customLocations, nativeControls, rawImports }
 */
export function scanFile(filePath, dsPackages) {
  const content = readFileSync(filePath, "utf8");
  const dsImports = [];
  const customComponents = [];
  const customLocations = [];
  const rawImports = [];

  for (const pkg of dsPackages) {
    const escaped = pkg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    // Named imports: import { Button, Input as DsInput } from "@acme/ui" (skip `import type`)
    const namedRe = new RegExp(
      `import\\s+(?!type\\b)\\{([^}]+)\\}\\s+from\\s+['"]${escaped}(?:\\/[^'"]*)?['"]`,
      "g"
    );
    let m;
    while ((m = namedRe.exec(content)) !== null) {
      const specs = m[1].split(",").map(s => s.trim()).filter(Boolean);
      for (const spec of specs) {
        if (/^type\s+/.test(spec)) continue;
        const name = spec.split(/\s+as\s+/)[0].trim();
        if (/^[A-Z]/.test(name)) {
          dsImports.push(name);
          rawImports.push({ component: name, package: pkg, file: filePath });
        }
      }
    }

    // Default imports: import Button from "@acme/ui/Button"
    const defRe = new RegExp(
      `import\\s+(?!type\\b)([A-Z]\\w*)\\s+from\\s+['"]${escaped}(?:\\/[^'"]*)?['"]`,
      "g"
    );
    let dm;
    while ((dm = defRe.exec(content)) !== null) {
      const name = dm[1];
      dsImports.push(name);
      rawImports.push({ component: name, package: pkg, file: filePath });
    }
  }

  // Local relative imports (skip if the specifier itself matches one of dsPackages)
  const isDsPath = (spec) => dsPackages.some(pkg => spec === pkg || spec.startsWith(pkg + "/"));

  const defaultImportRe = /import\s+(?!type\b)([A-Z]\w*)\s+from\s+['"](\.\.?\/[^'"]+)['"]/g;
  let dm;
  while ((dm = defaultImportRe.exec(content)) !== null) {
    if (isDsPath(dm[2])) continue;
    const name = dm[1];
    customComponents.push(name);
    customLocations.push({ component: name, file: filePath, source: dm[2] });
  }

  const namedLocalRe = /import\s+(?!type\b)\{([^}]+)\}\s+from\s+['"](\.\.?\/[^'"]+)['"]/g;
  let nm;
  while ((nm = namedLocalRe.exec(content)) !== null) {
    if (isDsPath(nm[2])) continue;
    const specs = nm[1].split(",").map(s => s.trim()).filter(Boolean);
    for (const spec of specs) {
      if (/^type\s+/.test(spec)) continue;
      const name = spec.split(/\s+as\s+/)[0].trim();
      if (/^[A-Z]/.test(name) && !dsImports.includes(name)) {
        customComponents.push(name);
        customLocations.push({ component: name, file: filePath, source: nm[2] });
      }
    }
  }

  // Native HTML control tags in JSX/TSX/Vue/Svelte (e.g. <button, <input, <select)
  const nativeControls = {};
  for (const tag of NATIVE_CONTROLS) {
    const tagRe = new RegExp(`<${tag}(?=[\\s>/])`, "g");
    const count = (content.match(tagRe) || []).length;
    if (count > 0) nativeControls[tag] = count;
  }

  return { dsImports, customComponents, customLocations, nativeControls, rawImports };
}

/**
 * Detect possible duplicates: local components with the same name as DS components (or DS inventory).
 */
export function findDuplicates(allDsComponents, allCustomComponents, inventory = []) {
  const dsSet = new Set([...allDsComponents, ...inventory]);
  return [...new Set(allCustomComponents)].filter(c => dsSet.has(c));
}

/**
 * Map each duplicate component name to the files importing a local version.
 */
export function mapDuplicateLocations(duplicates, customLocations) {
  const dupSet = new Set(duplicates);
  const map = {};
  for (const loc of customLocations) {
    if (!dupSet.has(loc.component)) continue;
    if (!map[loc.component]) map[loc.component] = [];
    if (!map[loc.component].includes(loc.file)) {
      map[loc.component].push(loc.file);
    }
  }
  return map;
}

/**
 * Diff current coverage report against a previous baseline JSON report.
 */
export function diffBaseline(baseline, current) {
  const prevRate = typeof baseline.adoptionRate === "number" ? baseline.adoptionRate : null;
  const currRate = typeof current.adoptionRate === "number" ? current.adoptionRate : null;
  const adoptionDelta = prevRate !== null && currRate !== null
    ? Number((currRate - prevRate).toFixed(1))
    : null;

  const prevDups = new Set(baseline.duplicates || []);
  const currDups = new Set(current.duplicates || []);
  const newDuplicates = [...currDups].filter(d => !prevDups.has(d));
  const resolvedDuplicates = [...prevDups].filter(d => !currDups.has(d));

  return {
    baselineAdoptionRate: prevRate,
    adoptionDelta,
    dsUsesDelta: (current.dsUses || 0) - (baseline.dsUses || 0),
    customCountDelta: (current.customCount || 0) - (baseline.customCount || 0),
    newDuplicates,
    resolvedDuplicates,
  };
}
