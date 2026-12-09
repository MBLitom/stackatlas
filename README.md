# InfraCanvas

**[Live Demo](https://brunnojob.github.io/infracanvas/)** · [Run with npm](#run-with-npm) · [Run locally](#run-locally) · [Storage and reminders](#storage-and-reminders) · [Deploy](#build-and-deploy) · [MIT License](LICENSE)

**Argo CD-inspired Local-First Control Plane for Domains, Subscriptions, Databases & Active Projects — Zero Login, Zero Backend, 100% Browser-Native**

InfraCanvas maps the infrastructure behind independent projects. Follow a domain to its project, then see which databases it uses and which subscriptions cover that infrastructure.

## Try the demo

New workspaces start empty. Use **Add resource** to enter your own infrastructure, or follow the demo walkthrough below.

1. Open [Topology](https://brunnojob.github.io/infracanvas/#topology) and click **Load Demo Stack** in the top bar to save the sample workspace in your browser.
2. Select any graph node to inspect or edit it. Follow a project from its public domain to its backing database and subscription.
3. Visit [Domains & Subscriptions](https://brunnojob.github.io/infracanvas/#renewals) and export an `.ics` reminder. Use **Export JSON** to download a backup of the sample workspace.

InfraCanvas asks for confirmation before replacing an existing workspace with the sample.

<details>
<summary>Explore the workspace views</summary>

| View | What you can do |
| --- | --- |
| [Topology Graph](https://brunnojob.github.io/infracanvas/#topology) | Pan, zoom, fit the graph, or switch to a list. Select any node to inspect or edit it. |
| [Domains & Subscriptions](https://brunnojob.github.io/infracanvas/#renewals) | Track registrar, expiration, auto-renew, billing cadence, and cost. See monthly and annual equivalents in USD and export an all-day calendar event with a seven-day alarm. |
| [Execution Queue](https://brunnojob.github.io/infracanvas/#projects) | Organize projects by status and track their stack, repository, linked databases, and next steps. |
| [Database Map](https://brunnojob.github.io/infracanvas/#databases) | Record database type, environment, status, and dependent projects. InfraCanvas stores organizational metadata without connecting to your databases. |

</details>

## Run with npm

Once the package is published, launch the bundled app with Node.js 22.12+.

```sh
npx infracanvas
```

The CLI serves the app on `http://localhost:4173` and opens your default browser. If that port is busy, it tries the next available port. Use `--port` to pick a starting port and `--no-open` to keep the browser closed.

```sh
npx infracanvas --port 4300 --no-open
```

Each port has its own browser storage. Use the same port across sessions to reopen the same IndexedDB workspace.

## Run locally

In a checkout of this repository, run one command with Node.js 22.12+ and npm.

```sh
npm ci && npm run dev
```

Open the URL Vite prints. `npm run build` type-checks the project and produces `dist/`. Run `npm run preview` to serve that build.

## Storage and reminders

Workspace records and reminder history live in IndexedDB. The graph view preference lives in `localStorage`. The deployed app ships its own fonts and caches static assets for offline use after the initial load.

<details>
<summary>Back up or reset a workspace</summary>

**Export JSON** downloads a versioned backup. **Import JSON** validates record types and relationships before replacing workspace records. **Reset** clears records and reminder history. Export a backup before clearing site data or moving to a different browser.

</details>

<details>
<summary>Enable renewal reminders</summary>

Enable **Browser reminders** under **Domains & Subscriptions**. InfraCanvas checks saved renewals for the next seven days while the app is open and shows up to one notification per renewal per day. Use the exported calendar event for reminders when the app is closed. Health and sync badges reflect the dates or statuses you record.

</details>

## Build and deploy

React, TypeScript, Vite, Tailwind CSS, React Flow, Dexie, and Zod. [CI](.github/workflows/ci.yml) runs the production build on pushes and pull requests. [Deploy GitHub Pages](.github/workflows/pages.yml) publishes `dist/` on pushes to `main`.

<details>
<summary>Set up GitHub Pages for a fork</summary>

1. Under **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
2. Set `base` in [`vite.config.ts`](vite.config.ts) to the repository path. InfraCanvas uses `/infracanvas/`.
3. Push to `main` or run **Deploy GitHub Pages** from the **Actions** tab. Open the deployment URL after the **Deploy** job succeeds.

</details>

Issues and pull requests are welcome. This project is inspired by Argo CD’s operational graph and is independently maintained.
