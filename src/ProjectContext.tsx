import { useId, useState, type FormEvent } from 'react'
import { Check, Clock3, Pencil, Zap } from 'lucide-react'
import { demoText } from './demo'
import { displayError } from './i18n'
import { contextLimit, engines, localDate, makeResource, serviceTypes, type Database, type Project, type Resource } from './model'
import { usePreferences } from './preferences'
import { updateProject, type ProjectChange } from './storage'
import { CloseButton, Modal } from './ui'

export function LastTouched({ project, now }: { project: Project; now: number }) {
  const { t, language } = usePreferences()
  if (!project.updatedAt) return <span className="touch-time"><Clock3 size={13} />{t('No activity recorded')}</span>
  const timestamp = Date.parse(project.updatedAt)
  const hours = Math.max(0, Math.floor((now - timestamp) / 3_600_000))
  const formatter = new Intl.RelativeTimeFormat(language, { style: 'short' })
  const relative = hours === 0 ? t('Just now') : hours < 24 ? formatter.format(-hours, 'hour') : formatter.format(-Math.floor(hours / 24), 'day')
  return <time className="touch-time" dateTime={project.updatedAt} title={new Date(timestamp).toLocaleString(language)}><Clock3 size={13} />{t('Last touched: {time}', { time: relative })}</time>
}

export function InlineContext({ project, field }: { project: Project; field: 'nextSteps' | 'pauseReason' }) {
  const { t } = usePreferences()
  const id = useId()
  const [editor, setEditor] = useState<{ original: Project; value: string; complete: boolean } | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const next = field === 'nextSteps'
  const label = t(next ? 'Next step' : 'Pause reason')
  const value = demoText(project.id, project[field] ?? '', t)

  function start(complete = false) {
    setError('')
    setEditor({ original: project, value: complete ? '' : value, complete })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!editor || working) return
    const text = editor.value.trim()
    if (editor.complete && !text) {
      setError(t('Write the next step before completing this one.'))
      return
    }
    setWorking(true)
    setError('')
    try {
      if (text !== demoText(editor.original.id, editor.original[field] ?? '', t) || editor.complete) {
        await updateProject(editor.original, {
          [field]: text,
          ...(editor.complete ? { activity: { summary: '', completedStep: editor.original.nextSteps } } : {}),
        })
      }
      setEditor(null)
    } catch (cause) {
      setError(displayError(cause instanceof Error ? cause.message : '', 'The browser could not update this resource.', t))
    } finally {
      setWorking(false)
    }
  }

  return <div className={next ? 'context-field' : 'context-field blocker-field'}>
    {editor ? (
      <form className="inline-context" onSubmit={(event) => void submit(event)}>
        <label htmlFor={id}>{editor.complete ? t('What comes next?') : label}</label>
        <textarea id={id} autoFocus rows={3} maxLength={contextLimit} disabled={working}
          value={editor.value} onChange={(event) => setEditor({ ...editor, value: event.target.value })}
          onKeyDown={(event) => { if (event.key === 'Escape' && !working) setEditor(null) }} />
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="context-actions">
          <button className="button" type="button" disabled={working} onClick={() => setEditor(null)}>{t('Cancel')}</button>
          <button className="button primary" type="submit" disabled={working}>{t(working ? 'Saving…' : editor.complete ? 'Complete and save' : 'Save')}</button>
        </div>
      </form>
    ) : <>
      <button type="button" className="context-edit" aria-label={t(next ? 'Edit next step' : 'Edit pause reason')} onClick={() => start()}>
        <span><strong>{label}</strong><span>{value || t(next ? 'Add a concrete next step' : 'Add what needs to happen before resuming')}</span></span>
        <Pencil size={14} aria-hidden />
      </button>
      {next && value && <button className="text-link complete-step" type="button" onClick={() => start(true)}><Check size={14} />{t('Mark step done')}</button>}
    </>}
  </div>
}

const dependencyKinds = ['Domain', 'Database', ...serviceTypes] as const
type DependencyKind = typeof dependencyKinds[number]

function matchesDependency(resource: Resource, kind: DependencyKind, project: Project) {
  if (kind === 'Domain') return resource.kind === 'domain' && resource.projectId === null
  if (resource.kind === 'database') {
    return (kind === 'Database' || (kind === 'Cache' && resource.engine === 'Redis')) && !project.databaseIds.includes(resource.id)
  }
  return resource.kind === 'service' && resource.serviceType === kind && !project.serviceIds?.includes(resource.id)
}

export function QuickContext({ project, resources, close, saved }: {
  project: Project
  resources: Resource[]
  close: () => void
  saved: (project: Project) => void
}) {
  const { t } = usePreferences()
  const [summary, setSummary] = useState('')
  const [nextSteps, setNextSteps] = useState(() => demoText(project.id, project.nextSteps, t))
  const [kind, setKind] = useState<DependencyKind | ''>('')
  const [choice, setChoice] = useState('')
  const [name, setName] = useState('')
  const [registrar, setRegistrar] = useState('')
  const [expiresOn, setExpiresOn] = useState('')
  const [engine, setEngine] = useState<Database['engine']>('PostgreSQL')
  const [resume, setResume] = useState(false)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const options = kind ? resources.filter((resource) => matchesDependency(resource, kind, project)) : []

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (working) return
    if (!summary.trim() || !nextSteps.trim()) {
      setError(t(!summary.trim() ? 'Write what you just finished.' : 'Write the next step.'))
      return
    }
    const next = nextSteps.trim()
    const change: ProjectChange = { activity: { summary: summary.trim() } }
    if (next !== demoText(project.id, project.nextSteps, t)) change.nextSteps = next
    if (resume) change.status = 'In progress'
    if (kind && choice === 'new') {
      const base = makeResource(kind === 'Domain' ? 'domain' : kind === 'Database' ? 'database' : 'service', localDate())
      if (base.kind === 'domain') {
        change.dependency = { create: { ...base, name: name.trim().toLowerCase(), registrar, expiresOn } }
      } else if (base.kind === 'database') {
        change.dependency = { create: { ...base, name, engine, environment: 'Staging' } }
      } else if (base.kind === 'service' && kind !== 'Domain' && kind !== 'Database') {
        change.dependency = { create: { ...base, name, serviceType: kind } }
      }
    } else if (kind) {
      change.dependency = { existingId: choice.replace(/^id:/, '') }
    }
    setWorking(true)
    setError('')
    try {
      saved(await updateProject(project, change))
    } catch (cause) {
      setError(displayError(cause instanceof Error ? cause.message : '', 'Check the resource details and try again.', t))
    } finally {
      setWorking(false)
    }
  }

  return <Modal labelledBy="quick-context-heading" close={() => { if (!working) close() }}>
    <header><div><h2 id="quick-context-heading"><Zap size={18} />{t('Quick log context')}</h2><p className="mono">{project.name}</p></div><CloseButton onClick={() => { if (!working) close() }} /></header>
    <form className="quick-context" onSubmit={(event) => void submit(event)} onInvalidCapture={(event) => {
      if (event.target instanceof HTMLElement) event.target.closest('details')?.setAttribute('open', '')
    }}>
      <fieldset className="form-fields" disabled={working}>
        <label className="field"><span>{t('What did you just finish?')}</span><textarea autoFocus required rows={2} maxLength={contextLimit} value={summary} onChange={(event) => setSummary(event.target.value)} placeholder={t('Verified staging webhook retries.')} /></label>
        <label className="field"><span>{t('Next step')}</span><textarea required rows={2} maxLength={contextLimit} value={nextSteps} onChange={(event) => setNextSteps(event.target.value)} /></label>
        <details className="dependency-options">
          <summary>{t('Link a dependency')}</summary>
          <label className="field"><span>{t('Dependency type')}</span><select value={kind} onChange={(event) => { setKind(event.target.value as typeof kind); setChoice(''); setName('') }}>
            <option value="">{t('No dependency')}</option>
            {dependencyKinds.map((option) => <option key={option} value={option}>{t(option)}</option>)}
          </select></label>
          {kind && <label className="field"><span>{t('Dependency')}</span><select required value={choice} onChange={(event) => setChoice(event.target.value)}>
            <option value="">{t('Choose a resource')}</option><option value="new">{t('Create a resource')}</option>
            {options.map((resource) => <option value={`id:${resource.id}`} key={resource.id}>{resource.name}</option>)}
          </select></label>}
          {kind && choice === 'new' && <>
            <label className="field"><span>{t(kind === 'Domain' ? 'Domain name' : 'Name')}</span><input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
            {kind === 'Domain' && <div className="field-grid">
              <label className="field"><span>{t('Registrar')}</span><input required maxLength={120} value={registrar} onChange={(event) => setRegistrar(event.target.value)} /></label>
              <label className="field"><span>{t('Expiration date')}</span><input required type="date" value={expiresOn} onChange={(event) => setExpiresOn(event.target.value)} /></label>
            </div>}
            {kind === 'Database' && <label className="field"><span>{t('Engine')}</span><select value={engine} onChange={(event) => setEngine(event.target.value as typeof engine)}>
              {engines.map((option) => <option key={option}>{option}</option>)}
            </select></label>}
          </>}
        </details>
        {project.status !== 'In progress' && <label className="checkbox-row"><input type="checkbox" checked={resume} onChange={(event) => setResume(event.target.checked)} />{t('Move to In progress')}</label>}
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="confirm-actions"><button type="button" className="button" disabled={working} onClick={close}>{t('Cancel')}</button><button type="submit" className="button primary" disabled={working}>{t(working ? 'Saving…' : 'Save context')}</button></div>
    </form>
  </Modal>
}
