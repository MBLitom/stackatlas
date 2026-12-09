# StackAtlas

Local-first infrastructure & dependency topology canvas for developers.

**[Live Demo](https://brunnojob.github.io/stackatlas/)** · [Quick Start](#quick-start) · [Core Capabilities](#core-capabilities) · [CLI Options](#cli-options) · [MIT License](LICENSE)

Map domains, projects, databases, and provider subscriptions in one workspace. New workspaces start empty. Add your own infrastructure or select **Load Demo Stack** in the top bar to explore example data. StackAtlas asks before replacing a workspace that already has records.

## Quick Start

Use Node.js 22.12 or later.

```sh
npx stackatlas
```

The CLI serves the bundled app on `http://localhost:4173` and opens your default browser. If the port is occupied, it tries the next available loopback port. You can also open the hosted app directly. [Live Demo](https://brunnojob.github.io/stackatlas/)

## Core Capabilities

- **Topology Graph** maps domains to projects, databases, and infrastructure subscriptions. Inspect and edit records from the graph or list view.
- **Domain & Expiry Tracking** records registrars, renewal dates, auto-renew status, and annual cost. Export an `.ics` reminder or enable browser reminders while the app is open.
- **Database Lineage** maps database instances to the projects that depend on them. Record the engine, environment, and linked provider subscriptions.
- **Cost & Subscription Ledger** records providers, billing cycles, and charges. Review recurring costs in monthly and annual USD equivalents.
- **JSON Backup/Restore** exports a versioned workspace file and validates records and relationships on import. Compatible version 1 backups can be imported across releases.

## Local-First Privacy

Workspace records and reminder history live in IndexedDB. Layout preferences live in `localStorage`. The app requires no account, database credentials, or backend. The CLI serves static files over loopback. Once cached, the app can reopen offline.

Browser storage is scoped to the origin, including the port. Use the same CLI port to reopen a workspace or move it with **Export JSON** and **Import JSON**. Clearing site data removes local records.

## CLI Options

| Option | Behavior |
| --- | --- |
| `--port <port>` | Choose the first port to try. Defaults to `4173`. |
| `--no-open` | Start the local server and print its URL. |
| `--help` | Print usage. |

```sh
npx stackatlas --port 4300 --no-open
```

## Build and Deploy

```sh
npm ci
npm run dev
```

`npm run build` type-checks the app and writes the production files to `dist/`. The npm package includes those files and the CLI. The GitHub Pages workflow deploys the same relative build from `main`. [Deployment workflow](.github/workflows/pages.yml)
