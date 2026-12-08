import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownToLine, ArrowUpRight, ArrowUpToLine, CalendarDays, Check, ChevronDown, ChevronRight, Database, FlaskConical, FolderKanban, HardDrive, Network, Plus, RotateCcw } from 'lucide-react'
import { deleteResource, readWorkspace, replaceWorkspace, saveResource } from './storage'
import { kindLabels, localDate, makeDemo, makeResource, resourceKinds, type Resource, type ResourceKind } from './model'
import { exportWorkspace, readBackup } from './files'
import { checkReminders } from './reminders'
import { Topology, type GraphMode } from './Topology'
import { DatabaseMap, ExecutionQueue, Renewals, TopologyStats, WorkspaceOverview } from './Screens'
import { ResourceDrawer } from './ResourceDrawer'
import { CloseButton, KindIcon, Modal } from './ui'

const views = {
  topology: { label: 'Topology', title: 'Infrastructure Topology', description: 'Map the relationships across your infrastructure.', icon: Network },
  renewals: { label: 'Domains & Subscriptions', title: 'Domains & Subscriptions', description: 'Track renewal dates, recurring costs, and billing reminders.', icon: CalendarDays },
  projects: { label: 'Execution Queue', title: 'Execution Queue', description: 'Track project status, dependencies, and next steps.', icon: FolderKanban },
  databases: { label: 'Database Map', title: 'Database Map', description: 'Inventory your database instances and the projects that depend on them.', icon: Database },
}
type View = keyof typeof views
const emptyResources: Resource[] = []

function getView(): View {
  const hash = window.location.hash.slice(1)
  return Object.hasOwn(views, hash) ? hash as View : 'topology'
}

function getGraphMode(): GraphMode {
  try {
    const saved = localStorage.getItem('infracanvas:graph-mode')
    if (saved === 'list' || saved === 'graph') return saved
  } catch {
    // Choose the default view when layout preferences are unavailable.
  }
  return window.matchMedia('(max-width: 560px)').matches ? 'list' : 'graph'
}

function notificationPermission() {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

function AddMenu({ create }: { create: (kind: ResourceKind) => void }) {
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) menu.current.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])
  return (
    <details className="add-menu" ref={menu} onKeyDown={(event) => {
      if (event.key === 'Escape' && menu.current?.open) {
        menu.current.open = false
        menu.current.querySelector('summary')?.focus()
      }
    }}>
      <summary className="button primary"><Plus size={17} />Add resource<ChevronDown size={14} /></summary>
      <div className="add-options">
        {resourceKinds.map((kind) => <button key={kind} type="button" onClick={() => { if (menu.current) menu.current.open = false; create(kind) }}><KindIcon kind={kind} />{kindLabels[kind].name}</button>)}
      </div>
    </details>
  )
}

export default function App() {
  const query = useLiveQuery(async () => {
    try {
      return { workspace: await readWorkspace(), error: false }
    } catch {
      return { workspace: undefined, error: true }
    }
  })
  const [demo] = useState(makeDemo)
  const [view, setView] = useState(getView)
  const [graphMode, setGraphMode] = useState(getGraphMode)
  const [today, setToday] = useState(localDate)
  const [permission, setPermission] = useState(notificationPermission)
  const [selection, setSelection] = useState<{ resource: Resource; existing: boolean } | null>(null)
  const [confirmation, setConfirmation] = useState<{ title: string; detail: string; label: string; resources: Resource[]; message: string; destructive?: boolean } | null>(null)
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const isDemo = Boolean(query && !query.error && !query.workspace)
  const savedResources = query?.workspace?.resources ?? emptyResources
  const resources = isDemo ? demo : savedResources
  const ready = Boolean(query && !query.error)
  const active = views[view]

  useEffect(() => {
    const syncView = () => { setView(getView()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', syncView)
    return () => window.removeEventListener('hashchange', syncView)
  }, [])

  useEffect(() => {
    const updateContext = () => { setToday(localDate()); setPermission(notificationPermission()) }
    const timer = window.setInterval(updateContext, 60_000)
    window.addEventListener('focus', updateContext)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', updateContext) }
  }, [])

  useEffect(() => {
    if (permission !== 'granted') return
    void checkReminders(savedResources, today).catch((error: unknown) => {
      console.warn('InfraCanvas could not display a renewal reminder.', error)
    })
  }, [permission, savedResources, today])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 5200)
    return () => window.clearTimeout(timer)
  }, [toast])

  function changeMode(mode: GraphMode) {
    setGraphMode(mode)
    try {
      localStorage.setItem('infracanvas:graph-mode', mode)
    } catch {
      // The view remains usable when the browser blocks layout preferences.
    }
  }

  async function replace(resourcesToSave: Resource[], message: string) {
    setBusy(true)
    try {
      await replaceWorkspace(resourcesToSave)
      setSelection(null)
      setConfirmation(null)
      setToast({ message })
    } catch (error) {
      setToast({ message: error instanceof Error ? error.message : 'The browser could not update this workspace.', error: true })
    } finally {
      setBusy(false)
    }
  }

  function loadDemo() {
    if (!ready || busy) return
    if (savedResources.length) {
      setConfirmation({ title: 'Load the demo stack?', detail: 'This replaces all saved resources with the example stack. Export JSON first to keep a backup.', label: 'Load Demo Stack', resources: demo, message: 'Demo stack loaded' })
    } else {
      void replace(demo, 'Demo stack loaded')
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const imported = await readBackup(file)
      if (savedResources.length) {
        setConfirmation({ title: 'Import this backup?', detail: `The ${imported.length} resources in this file will replace your saved workspace.`, label: 'Import JSON', resources: imported, message: 'Workspace imported' })
      } else {
        await replace(imported, 'Workspace imported')
      }
    } catch (error) {
      setToast({ message: error instanceof Error ? `Import failed. ${error.message}` : 'Import failed. Check the JSON file.', error: true })
    }
  }

  async function enableNotifications() {
    if (typeof Notification === 'undefined') return
    try {
      setPermission(await Notification.requestPermission())
    } catch {
      setToast({ message: 'The browser could not enable notifications.', error: true })
    }
  }

  const create = (kind: ResourceKind) => { if (ready) setSelection({ resource: makeResource(kind, today), existing: false }) }
  const inspect = (resource: Resource) => setSelection({ resource, existing: true })
  const screenProps = { resources, today, inspect }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to content</a>
      <aside className="sidebar">
        <a href="#topology" className="brand">
          <img src={`${import.meta.env.BASE_URL}mark.svg`} alt="" width="36" height="36" />
          <div><span>InfraCanvas</span><small>LOCAL CONTROL PLANE</small></div>
        </a>
        <nav aria-label="Workspace" className="workspace-nav">
          <div className="nav-label">Workspace</div>
          {(Object.keys(views) as View[]).map((key) => {
            const { label, icon: Icon } = views[key]
            return <a key={key} href={`#${key}`} aria-current={view === key ? 'page' : undefined}><Icon size={17} strokeWidth={1.7} /><span>{label}</span>{view === key && <ChevronRight className="nav-chevron" size={15} />}</a>
          })}
        </nav>
        <div className="sidebar-footer">
          <a className="source-link" href="https://github.com/brunnojob/infracanvas" target="_blank" rel="noreferrer">View on GitHub <ArrowUpRight size={14} /></a>
          <div className="local-card"><HardDrive size={16} /><div><strong>Browser storage</strong><small>IndexedDB <span className="local-dot" /></small></div></div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={13} /><strong>{active.label}</strong></div>
          <div className="top-actions">
            <button className="button demo-button" type="button" disabled={!ready || busy} onClick={loadDemo}><FlaskConical size={15} />Load Demo Stack</button>
            <button className="button" type="button" disabled={!ready || busy} onClick={() => { exportWorkspace(resources); setToast({ message: isDemo ? 'Demo stack exported' : 'Workspace exported' }) }}><ArrowDownToLine size={15} />Export JSON</button>
            <button className="button" type="button" disabled={!ready || busy} onClick={() => input.current?.click()}><ArrowUpToLine size={15} />Import JSON</button>
            <input ref={input} className="hidden" type="file" accept=".json,application/json" aria-label="Choose JSON backup" onChange={(event) => void importFile(event)} />
            <button className="button reset-button" type="button" disabled={!ready || busy} onClick={() => setConfirmation({ title: 'Reset the workspace?', detail: 'This clears all resources and reminder history in this browser. Export JSON first to keep a backup.', label: 'Reset workspace', resources: [], message: 'Workspace reset', destructive: true })}><RotateCcw size={14} />Reset</button>
          </div>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}>
          <header className="page-header">
            <div>
              <div className="page-heading"><h1>{active.title}</h1>{isDemo && <span className="sample-badge"><span />Demo preview</span>}</div>
              <p>{active.description}</p>
            </div>
            {ready && (view === 'projects' || view === 'databases'
              ? <button type="button" className="button primary" onClick={() => create(view === 'projects' ? 'project' : 'database')}><Plus size={17} />{view === 'projects' ? 'Add project' : 'Add database'}</button>
              : <AddMenu create={create} />)}
          </header>
          {!query && <div className="panel notice" role="status">Opening browser storage…</div>}
          {query?.error && <div className="panel notice" role="alert">IndexedDB could not open. Check your browser’s site storage settings and reload.</div>}
          {ready && view === 'topology' && <>
            <TopologyStats resources={resources} today={today} />
            <Topology {...screenProps} mode={graphMode} setMode={changeMode} loadDemo={loadDemo} create={create} />
            <WorkspaceOverview {...screenProps} />
          </>}
          {ready && view === 'renewals' && <Renewals {...screenProps} create={create} notifications={permission} enableNotifications={() => void enableNotifications()} />}
          {ready && view === 'projects' && <ExecutionQueue {...screenProps} />}
          {ready && view === 'databases' && <DatabaseMap {...screenProps} create={create} />}
        </main>
      </div>
      {selection && <ResourceDrawer key={selection.resource.id} {...selection} preview={isDemo && selection.existing} resources={selection.existing ? resources : savedResources} today={today}
        close={() => setSelection(null)}
        save={async (resource) => { await saveResource(resource, selection.existing); setSelection(null); setToast({ message: 'Resource saved' }) }}
        remove={async (id) => { await deleteResource(id); setSelection(null); setToast({ message: 'Resource deleted' }) }}
        loadDemo={loadDemo} />}
      {confirmation && <Modal close={() => { if (!busy) setConfirmation(null) }} labelledBy="confirm-heading">
        <header><h2 id="confirm-heading">{confirmation.title}</h2><CloseButton onClick={() => { if (!busy) setConfirmation(null) }} /></header>
        <p>{confirmation.detail}</p>
        <div className="confirm-actions"><button type="button" className="button" autoFocus disabled={busy} onClick={() => setConfirmation(null)}>Cancel</button><button type="button" className={confirmation.destructive ? 'button danger' : 'button primary'} disabled={busy} onClick={() => void replace(confirmation.resources, confirmation.message)}>{confirmation.label}</button></div>
      </Modal>}
      {toast && <div className="toast" role={toast.error ? 'alert' : 'status'}>{!toast.error && <Check size={17} />}<span>{toast.message}</span><CloseButton onClick={() => setToast(null)} /></div>}
    </div>
  )
}
