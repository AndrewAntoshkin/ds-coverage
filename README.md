# ds-coverage

Measure real design-system component adoption across your codebase, track trends between releases, detect native HTML fallbacks, and pinpoint local component duplicates with file paths.

## Features

- **Adoption rate & component inventory coverage:** tracks both `DS / (DS + custom)` adoption and usage against an `--inventory` manifest.
- **TypeScript-aware import scanning:** handles named imports, default subpath imports (`@acme/ui/Button`), path aliases (`@/components/ui`), and ignores `import type`.
- **Local duplicate pinpointing:** flags local components shadowing DS components and lists the exact files importing them.
- **Native control tracking:** counts raw `<button>`, `<input>`, `<select>`, `<textarea>`, `<dialog>` fallbacks.
- **Baseline diff & CI gates (`--baseline`):** compare PR adoption against `main` and fail CI on `--fail-on-drop`, `--fail-on-new-dupes`, or `--min <percent>`.

## Usage

```bash
npx @andrewaitken/ds-coverage src/ --ds @acme/ui
```

### Track adoption trends in CI

```bash
# Save baseline on main
npx @andrewaitken/ds-coverage src/ --ds @acme/ui --format json --out coverage-main.json

# Gate PRs against baseline & output Markdown report
npx @andrewaitken/ds-coverage src/ --ds @acme/ui \
  --baseline coverage-main.json \
  --fail-on-drop \
  --fail-on-new-dupes \
  --format markdown --out coverage-pr.md
```

## License

MIT · Part of the [design-system & AI tooling suite](https://antoshkin.tech/en/projects).
