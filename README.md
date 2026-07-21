# Deception Game Data

A tiny static tool for designing a Mafia / Town-of-Salem–style deception game. Runs entirely in the browser — no backend.

## Tabs

- **Game Sheet** — 15 numbered slots, each with a Role dropdown (fed by your Role List) and a notes box.
- **Role List** — define each role and write down how it works. These populate the Role dropdown.
- **Templates** — save the current 15-role lineup as a named mode, then load it back onto the sheet in one click.

## Data & storage

All data lives in the browser's **localStorage**, so it persists in the same browser until you clear it. Use **Export** to download everything as JSON and **Import** to load it into another browser.

## Hosting

Served via GitHub Pages. The workflow in `.github/workflows/deploy.yaml` publishes the repo root (containing `index.html`) on every push to `main`.
