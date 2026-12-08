# InfraCanvas

**[Live Demo](https://brunnojob.github.io/infracanvas/)** · [MIT License](LICENSE)

**Argo CD-inspired Local-First Control Plane for Domains, Subscriptions, Databases & Active Projects — Zero Login, Zero Backend, 100% Browser-Native**

Click **Load Demo Stack** to save a sample workspace and start editing. You can inspect the sample before saving it, or add your own first resource to start from scratch.

InfraCanvas models the infrastructure behind independent projects. Use the graph to see which domain points to a project, which databases the project uses, and which subscriptions cover that infrastructure.

## What you can do

- **Topology Graph** · Pan, zoom, fit, or switch to a list. Select any graph node to inspect or edit it.
- **Domains & Subscriptions** · Record registrars, expiration, auto-renew, billing cadence and cost. See monthly and annual equivalents in USD and export an all-day `.ics` event with a seven-day alarm.
- **Execution Queue** · Organize projects by status and keep the stack, repository, linked databases and next steps together.
- **Database Map** · Record database type, environment, status and dependent projects. The app does not connect to a database or ask for credentials.
- **Workspace controls** · Export or import a versioned JSON backup. Imports validate record types and relationships before replacing the workspace. Reset clears workspace records and reminder history.

## Run locally

In a checkout of this repository, run one command with Node.js 22.12+ and npm.

```sh
npm ci && npm run dev
```

Open the URL Vite prints. `npm run build` type-checks the project and produces `dist/`. Run `npm run preview` to serve that build.

## Storage and reminders

Workspace records and reminder history live in IndexedDB. The graph view preference lives in `localStorage`. The deployed app ships its own fonts and caches static assets for offline use after the initial load. Clearing site data removes the workspace. Use the JSON export to move or retain a copy.

Enable **Browser reminders** under **Domains & Subscriptions**. InfraCanvas checks saved renewals for the next seven days while the app is open and shows up to one notification per renewal per day. Use the exported calendar event for reminders when the app is closed. Health and sync badges reflect the dates or statuses you record.

## Build and deploy

React, TypeScript, Vite, Tailwind CSS, React Flow, Dexie and Zod. CI runs the production build on pushes and pull requests. GitHub Pages deploys `dist/` on pushes to `main` via GitHub Actions. For a fork, enable **GitHub Actions** under **Settings → Pages** and adjust the Vite base path to match the repository name.

Issues and pull requests are welcome. This project is inspired by Argo CD’s operational graph and is independently maintained.
