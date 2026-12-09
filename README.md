<p align="center">
  <img src="public/mark.svg" width="88" height="88" alt="Atlas holding a celestial network"/>
</p>

<h1 align="center">StackAtlas</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/stackatlas"><img alt="npm version" src="https://img.shields.io/npm/v/stackatlas"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="Local-first" src="https://img.shields.io/badge/storage-local--first-087568">
  <img alt="Zero backend" src="https://img.shields.io/badge/backend-zero-242936">
  <img alt="Português do Brasil and English" src="https://img.shields.io/badge/languages-PT--BR%20%2F%20EN-6041a6">
</p>

<p align="center">
  <a href="https://brunnojob.github.io/stackatlas/">Live Demo</a> ·
  <a href="https://www.npmjs.com/package/stackatlas">npm Package</a> ·
  <a href="#github-action">GitHub Action</a>
</p>

## About

StackAtlas is an Argo CD-inspired topology canvas for domains, projects, databases, and recurring infrastructure costs. Run it on `localhost` with `npx stackatlas`. It needs zero logins, zero API tokens, and zero cloud backend. Your workspace data is saved privately in your browser using IndexedDB.

Follow a domain to the project it serves, see which databases each project uses, and trace the subscriptions that keep those resources running. New workspaces start empty. **Load Demo Stack** in the header adds example data and asks before replacing saved records.

## Quick start

```sh
npx stackatlas
```

Requires Node.js 22.12 or later. StackAtlas opens your browser at `http://localhost:4173` and uses the next free loopback port if 4173 is occupied.

<details>
<summary><strong>CLI options</strong></summary>

Use `--port` to set the starting port and `--no-open` to skip opening the browser.

```sh
npx stackatlas --port 4300 --no-open
```

</details>

## Live Previews

**Dashboard, themes, and languages**

![StackAtlas workspace switching between Light, Matte, Black, English, and Brazilian Portuguese](docs/assets/preview-overview.gif)

**From topology to JSON backup**

![StackAtlas on localhost adding a domain, inspecting its linked project, database, and subscription, and exporting JSON](docs/assets/preview-workflow.gif)

<details>
<summary><strong>Themes &amp; Languages</strong></summary>

- **Light** uses soft slate and white surfaces.
- **Matte** uses low-glare graphite and is the default.
- **Black** uses deep black with higher-contrast text and nodes.
- **EN** and **PT-BR** switch interface labels, status, forms, dates, and currency formatting immediately.

StackAtlas remembers both preferences in `localStorage`. Currency amounts are tracked in USD. Your saved names and notes retain the text you entered.

</details>

<details>
<summary><strong>Core Views</strong></summary>

| View | What it shows |
| --- | --- |
| Topology Graph | Linked domains, projects, databases, and subscriptions. Switch between graph and list, or inspect resources from the canvas. |
| Domains &amp; Subscriptions | Renewal dates, registrars, billing cycles, recurring costs, browser alerts, and `.ics` calendar reminders. |
| Execution Queue | Projects grouped by status, with repository links, technology, dependencies, and next steps. |
| Database Map | Engines, environments, provider subscriptions, and the projects that depend on each database. |

</details>

<details>
<summary><strong>JSON Backup / Restore</strong></summary>

Use **Export JSON** to download your workspace. **Import JSON** validates version 1 records and their relationships before restoring them. StackAtlas asks before replacing saved data.

The browser separates data by origin, including the port. Reuse the same CLI port or export a backup to move between devices and origins. Keep backups private when they contain infrastructure details.

</details>

## GitHub Action

<details>
<summary><strong>Validate a workspace in CI</strong></summary>

Export a workspace to `stackatlas-workspace.json` and provide it in the runner's checkout. The action uses only Node.js built-ins. Invalid JSON, malformed records, duplicate IDs, and broken links fail the check. Domain expiration and unlinked recurring costs appear as warnings and in the GitHub Step Summary.

```yaml
name: StackAtlas check
on:
  pull_request:
  workflow_dispatch:

jobs:
  workspace:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: brunnojob/stackatlas@main
        with:
          workspace: stackatlas-workspace.json
          warn-days: '30'
```

The action follows project-to-database links when checking whether a subscription serves a project. The same validator can run locally.

```sh
node bin/action.js --warn-days 30 stackatlas-workspace.json
```

</details>

## Development

```sh
npm ci
npm run dev
npm run typecheck
npm run build
npm pack --dry-run
```

The same relative build serves GitHub Pages and the npm CLI. [Pages workflow](.github/workflows/pages.yml)
