# stats

**📊 See the stats: [rokucommunity.github.io/stats](https://rokucommunity.github.io/stats/)**

Download history for RokuCommunity's npm packages and VS Code extension, plus a small static site that charts it.

A GitHub Action ([update.yml](.github/workflows/update.yml)) runs nightly, pulls the latest numbers, and commits them back to this repo. Nothing needs a human (or an AI) in the loop.

## Viewing the site

Clone the repo and open `docs/index.html` in a browser (it works straight from disk). For development, run the live-reload server, which reloads the page whenever anything in `docs/` changes (including a `npm run build`):

```sh
npm run dev               # http://localhost:5150, reachable from the local network
npm run dev -- --port 5160
```

## Running it yourself

Needs Node 20+. No dependencies to install.

```sh
npm run update            # fetch npm + VS Code numbers, then rebuild docs/data.js
npm run fetch             # npm only (incremental)
npm run fetch -- --full   # re-download the full npm history
npm run fetch -- ropm     # update a single package
npm run fetch:vscode      # snapshot today's VS Code Marketplace totals
npm run fetch:telemetry   # copy VS Code usage aggregates from telemetry-archive (uses your gh login)
npm run build             # rebuild docs/data.js from data/
```

To trigger the nightly job by hand: **Actions → Update stats → Run workflow**.

## What's tracked

| File | Contents |
|---|---|
| [packages.json](packages.json) | npm packages to track. Add a name here and the next run backfills its whole history. |
| [vscode-extensions.json](vscode-extensions.json) | VS Code extension ids to snapshot (Marketplace + Open VSX). `formerIds` lists ids the extension was published under before, so the Wayback backfill can find older captures. |
| [events.json](events.json) | Dates to mark on the chart, e.g. `[{ "date": "YYYY-MM-DD", "label": "Dev Summit 2026" }]`. |
| `data/downloads/*.json` | Daily npm downloads per package (scoped names use `__` for `/`). |
| `data/vscode/*.json` | VS Code install and download totals, one snapshot per day, plus every release date (used to estimate Marketplace downloads before tracking began). |
| `data/telemetry/vscode-extension.json` | Daily VS Code extension usage from the extension's telemetry: unique machines over the site's ranges, debug sessions, and machine counts by editor, OS, country and Roku OS. Only the fields the site shows are copied; [fetch-telemetry.mjs](scripts/fetch-telemetry.mjs) holds the whitelist. The raw data lives in the private telemetry-archive repo, which builds counts-only aggregates; the nightly job reads them with a read-only token from the rokucommunity-bot app. |
| `docs/` | The site. `docs/data.js` is generated; don't edit it by hand. |

## Caveats

- npm keeps download data back to 2015-01-10, so the npm history here is complete. The counts include CI installs and registry mirrors, not just people, so read them as trends rather than headcounts.
- The VS Code Marketplace only exposes a running install total, not history. Snapshots before tracking started were recovered once from Wayback Machine captures of the extension page (`npm run backfill:vscode`), so early points are sparse.
- Telemetry starts 2026-09-12 (App Insights' retention when archiving began), and its first day is partial. It only counts people who leave telemetry on, and a machine is one editor install.
