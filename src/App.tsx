import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownToLine, ArrowUpRight, ArrowUpToLine, CalendarDays, Check, ChevronDown, ChevronRight, Database, FlaskConical, FolderKanban, HardDrive, Languages, Network, Plus, RotateCcw, SunMoon } from 'lucide-react'
import { deleteResource, readWorkspace, replaceWorkspace, saveResource } from './storage'
import { kindLabels, localDate, makeDemo, makeResource, resourceKinds, type Resource, type ResourceKind } from './model'
import { describeBackupError, exportWorkspace, readBackup } from './files'
import { checkReminders } from './reminders'
import type { Language, Message } from './i18n'
import { themes, usePreferences } from './preferences'
import { Topology, type GraphMode } from './Topology'
import { DatabaseMap, ExecutionQueue, Renewals, TopologyStats, WorkspaceOverview } from './Screens'
import { ResourceDrawer } from './ResourceDrawer'
import { CloseButton, KindIcon, Modal } from './ui'

const views = {
  topology: { label: 'Topology', title: 'Infrastructure Topology', description: 'Map the relationships across your infrastructure.', icon: Network },
  renewals: { label: 'Domains & Subscriptions', title: 'Domains & Subscriptions', description: 'Track renewal dates, recurring costs, and billing reminders.', icon: CalendarDays },
  projects: { label: 'Execution Queue', title: 'Execution Queue', description: 'Track project status, dependencies, and next steps.', icon: FolderKanban },
  databases: { label: 'Database Map', title: 'Database Map', description: 'Inventory your database instances and the projects that depend on them.', icon: Database },
} as const
type View = keyof typeof views
const themeLabels = { light: 'Light', matte: 'Matte', black: 'Black' } as const
const emptyResources: Resource[] = []

function getView(): View {
  const hash = window.location.hash.slice(1)
  return Object.hasOwn(views, hash) ? hash as View : 'topology'
}

function getGraphMode(): GraphMode {
  try {
    const saved = localStorage.getItem('stackatlas:graph-mode')
    if (saved === 'list' || saved === 'graph') return saved
  } catch {
    // Choose the default view when layout preferences are unavailable.
  }
  return window.matchMedia('(max-width: 560px)').matches ? 'list' : 'graph'
}

function notificationPermission(): NotificationPermission | 'unsupported' {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

function AddMenu({ create }: { create: (kind: ResourceKind) => void }) {
  const { t } = usePreferences()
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
      <summary className="button primary"><Plus size={17} />{t('Add resource')}<ChevronDown size={14} /></summary>
      <div className="add-options">
        {resourceKinds.map((kind) => <button key={kind} type="button" onClick={() => { if (menu.current) menu.current.open = false; create(kind) }}><KindIcon kind={kind} />{t(kindLabels[kind].name)}</button>)}
      </div>
    </details>
  )
}

export default function App() {
  const { t, theme, setTheme, language, setLanguage } = usePreferences()
  const query = useLiveQuery(async () => {
    try {
      return { workspace: await readWorkspace(), error: false }
    } catch {
      return { workspace: undefined, error: true }
    }
  })
  const [view, setView] = useState(getView)
  const [graphMode, setGraphMode] = useState(getGraphMode)
  const [today, setToday] = useState(localDate)
  const [permission, setPermission] = useState(notificationPermission)
  const [selection, setSelection] = useState<{ resource: Resource; existing: boolean } | null>(null)
  const [confirmation, setConfirmation] = useState<{ title: Message; detail: Message; label: Message; resources: Resource[]; message: Message; count?: number; destructive?: boolean } | null>(null)
  const [toast, setToast] = useState<{ message: Message; error?: boolean; backupError?: unknown } | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const resources = query?.workspace?.resources ?? emptyResources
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
    void checkReminders(resources, today, language).catch((error: unknown) => {
      console.warn('StackAtlas could not display a renewal reminder.', error)
    })
  }, [permission, resources, today, language])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 5200)
    return () => window.clearTimeout(timer)
  }, [toast])

  function changeMode(mode: GraphMode) {
    setGraphMode(mode)
    try {
      localStorage.setItem('stackatlas:graph-mode', mode)
    } catch {
      // The view remains usable when the browser blocks layout preferences.
    }
  }

  async function replace(resourcesToSave: Resource[], message: Message) {
    setBusy(true)
    try {
      await replaceWorkspace(resourcesToSave)
      setSelection(null)
      setConfirmation(null)
      setToast({ message })
    } catch {
      setToast({ message: 'The browser could not update this workspace.', error: true })
    } finally {
      setBusy(false)
    }
  }

  function loadDemo() {
    if (!ready || busy) return
    const demo = makeDemo(t)
    if (resources.length) {
      setConfirmation({ title: 'Load the demo stack?', detail: 'This replaces all saved resources with the example stack. Export JSON first to keep a backup.', label: 'Replace workspace', resources: demo, message: 'Demo stack loaded' })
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
      if (resources.length) {
        setConfirmation({ title: 'Import this backup?', detail: 'This backup will replace your saved workspace ({count} resources).', count: imported.length, label: 'Import JSON', resources: imported, message: 'Workspace imported' })
      } else {
        await replace(imported, 'Workspace imported')
      }
    } catch (error) {
      setToast({ message: 'Import failed. {detail}', error: true, backupError: error })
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
      <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>{t('Skip to content')}</a>
      <aside className="sidebar">
        <a href="#topology" className="brand">
          <img src={`${import.meta.env.BASE_URL}mark.svg`} alt="" width="36" height="36" />
          <div><span>StackAtlas</span><small>{t('Local control plane')}</small></div>
        </a>
        <nav aria-label={t('Workspace')} className="workspace-nav">
          <div className="nav-label">{t('Workspace')}</div>
          {(Object.keys(views) as View[]).map((key) => {
            const { label, icon: Icon } = views[key]
            return <a key={key} href={`#${key}`} aria-current={view === key ? 'page' : undefined}><Icon size={17} strokeWidth={1.7} /><span>{t(label)}</span>{view === key && <ChevronRight className="nav-chevron" size={15} />}</a>
          })}
        </nav>
        <div className="sidebar-footer">
          <a className="source-link" href="https://github.com/brunnojob/stackatlas" target="_blank" rel="noreferrer">{t('View on GitHub')} <ArrowUpRight size={14} /></a>
          <div className="local-card"><HardDrive size={16} /><div><strong>{t('Browser storage')}</strong><small>IndexedDB <span className="local-dot" /></small></div></div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>{t('Workspace')}</span><ChevronRight size={13} /><strong>{t(active.label)}</strong></div>
          <div className="top-actions">
            <div className="preferences">
              <label className="preference"><SunMoon size={15} aria-hidden />
                <select value={theme} aria-label={t('Theme')} onChange={(event) => setTheme(event.target.value as typeof theme)}>
                  {themes.map((value) => <option key={value} value={value}>{t(themeLabels[value])}</option>)}
                </select>
              </label>
              <label className="preference"><Languages size={15} aria-hidden />
                <select value={language} aria-label={t('Language')} onChange={(event) => setLanguage(event.target.value as Language)}>
                  <option value="en" lang="en">EN</option>
                  <option value="pt-BR" lang="pt-BR">PT-BR</option>
                </select>
              </label>
            </div>
            <button className="button demo-button" type="button" disabled={!ready || busy} onClick={loadDemo}><FlaskConical size={15} />{t('Load Demo Stack')}</button>
            <button className="button" type="button" disabled={!ready || busy} onClick={() => { exportWorkspace(resources); setToast({ message: 'Workspace exported' }) }}><ArrowDownToLine size={15} />{t('Export JSON')}</button>
            <button className="button" type="button" disabled={!ready || busy} onClick={() => input.current?.click()}><ArrowUpToLine size={15} />{t('Import JSON')}</button>
            <input ref={input} className="hidden" type="file" accept=".json,application/json" aria-label={t('Choose JSON backup')} onChange={(event) => void importFile(event)} />
            <button className="button reset-button" type="button" disabled={!ready || busy} onClick={() => setConfirmation({ title: 'Reset the workspace?', detail: 'This clears all resources and reminder history in this browser. Export JSON first to keep a backup.', label: 'Reset workspace', resources: [], message: 'Workspace reset', destructive: true })}><RotateCcw size={14} />{t('Reset')}</button>
          </div>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}>
          <header className="page-header">
            <div>
              <h1>{t(active.title)}</h1>
              <p>{t(active.description)}</p>
            </div>
            {ready && (view === 'projects' || view === 'databases'
              ? <button type="button" className="button primary" onClick={() => create(view === 'projects' ? 'project' : 'database')}><Plus size={17} />{t(view === 'projects' ? 'Add project' : 'Add database')}</button>
              : <AddMenu create={create} />)}
          </header>
          {!query && <div className="panel notice" role="status">{t('Opening browser storage…')}</div>}
          {query?.error && <div className="panel notice" role="alert">{t('IndexedDB could not open. Check your browser’s site storage settings and reload.')}</div>}
          {ready && view === 'topology' && <>
            <TopologyStats resources={resources} today={today} />
            <Topology {...screenProps} mode={graphMode} setMode={changeMode} create={create} />
            <WorkspaceOverview {...screenProps} />
          </>}
          {ready && view === 'renewals' && <Renewals {...screenProps} create={create} notifications={permission} enableNotifications={() => void enableNotifications()} />}
          {ready && view === 'projects' && <ExecutionQueue {...screenProps} />}
          {ready && view === 'databases' && <DatabaseMap {...screenProps} create={create} />}
        </main>
      </div>
      {selection && <ResourceDrawer key={selection.resource.id} {...selection} resources={resources} today={today}
        close={() => setSelection(null)}
        save={async (resource) => { await saveResource(resource, selection.existing); setSelection(null); setToast({ message: 'Resource saved' }) }}
        remove={async (id) => { await deleteResource(id); setSelection(null); setToast({ message: 'Resource deleted' }) }} />}
      {confirmation && <Modal close={() => { if (!busy) setConfirmation(null) }} labelledBy="confirm-heading">
        <header><h2 id="confirm-heading">{t(confirmation.title)}</h2><CloseButton onClick={() => { if (!busy) setConfirmation(null) }} /></header>
        <p>{t(confirmation.detail, { count: confirmation.count ?? 0 })}</p>
        <div className="confirm-actions"><button type="button" className="button" autoFocus disabled={busy} onClick={() => setConfirmation(null)}>{t('Cancel')}</button><button type="button" className={confirmation.destructive ? 'button danger' : 'button primary'} disabled={busy} onClick={() => void replace(confirmation.resources, confirmation.message)}>{t(confirmation.label)}</button></div>
      </Modal>}
      {toast && <div className="toast" role={toast.error ? 'alert' : 'status'}>{!toast.error && <Check size={17} />}<span>{t(toast.message, { detail: describeBackupError(toast.backupError, t) })}</span><CloseButton onClick={() => setToast(null)} /></div>}
    </div>
  )
}
