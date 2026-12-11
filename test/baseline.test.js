import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { scanFile, findDuplicates, mapDuplicateLocations, diffBaseline } from "../lib/scanner.js";

const TMP = join(import.meta.dirname, "__tmp_cov_v2");

describe("ds-coverage v0.2 features", () => {
  before(() => mkdirSync(TMP, { recursive: true }));
  after(() => rmSync(TMP, { recursive: true, force: true }));

  it("ignores TypeScript type-only imports and detects default DS imports & native controls", () => {
    const f = join(TMP, "Page.tsx");
    writeFileSync(
      f,
      `import type { ButtonProps } from "@acme/ui";\n` +
      `import { type InputProps, Input } from "@acme/ui";\n` +
      `import Button from "@acme/ui/Button";\n` +
      `export const Page = () => <div><Button /><Input /><button>raw</button></div>;\n`
    );
    const res = scanFile(f, ["@acme/ui"]);
    assert.deepEqual(res.dsImports.sort(), ["Button", "Input"]);
    assert.equal(res.nativeControls.button, 1);
  });

  it("maps duplicate locations and computes baseline diffs", () => {
    const f = join(TMP, "Checkout.tsx");
    writeFileSync(f, `import Button from "./Button";\nimport { Card } from "@acme/ui";\n`);
    const res = scanFile(f, ["@acme/ui"]);
    const dups = findDuplicates(res.dsImports, res.customComponents, ["Button", "Card"]);
    assert.deepEqual(dups, ["Button"]);
    const locs = mapDuplicateLocations(dups, res.customLocations);
    assert.deepEqual(locs.Button, [f]);

    const diff = diffBaseline(
      { adoptionRate: 70.0, dsUses: 14, customCount: 6, duplicates: [] },
      { adoptionRate: 64.5, dsUses: 13, customCount: 7, duplicates: ["Button"] }
    );
    assert.equal(diff.adoptionDelta, -5.5);
    assert.deepEqual(diff.newDuplicates, ["Button"]);
  });
});
