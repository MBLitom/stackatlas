import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowUpRight, CalendarDays, Save, Trash2 } from 'lucide-react'
import { exportReminder } from './files'
import { cycles, databaseStatuses, engines, environments, getStatus, isRenewal, kindLabels, projectStatuses, resourceSchema, type Resource } from './model'
import { Badge, CloseButton, KindIcon, Modal } from './ui'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

function Choices({ options, value, onChange }: { options: readonly string[]; value: string; onChange: (value: string) => void }) {
  return <select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select>
}

function Links({ title, options, selected, onChange }: {
  title: string
  options: Resource[]
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  return (
    <fieldset className="link-field">
      <legend>{title}</legend>
      {options.length === 0 && <p className="empty-inline">Add a resource to link it here.</p>}
      {options.map((option) => (
        <label key={option.id} className="checkbox-row">
          <input type="checkbox" checked={selected.includes(option.id)} onChange={(event) => onChange(event.target.checked ? [...selected, option.id] : selected.filter((id) => id !== option.id))} />
          <span className="mono">{option.name}</span>
        </label>
      ))}
    </fieldset>
  )
}

export function ResourceDrawer({ resource, existing, preview, resources, today, close, save, remove, loadDemo }: {
  resource: Resource
  existing: boolean
  preview: boolean
  resources: Resource[]
  today: string
  close: () => void
  save: (resource: Resource) => Promise<void>
  remove: (id: string) => Promise<void>
  loadDemo: () => void
}) {
  const [draft, setDraft] = useState(resource)
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const projects = resources.filter((item) => item.kind === 'project')
  const databases = resources.filter((item) => item.kind === 'database')
  const subscriptions = resources.filter((item) => item.kind === 'subscription')
  const linkedProjects = projects.filter((project) => draft.kind === 'database' ? project.databaseIds.includes(draft.id) : project.subscriptionIds.includes(draft.id))
  const closeIfIdle = () => { if (!working) close() }

  async function perform(action: () => Promise<void>) {
    setError('')
    setWorking(true)
    try {
      await action()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The browser could not update this resource.')
    } finally {
      setWorking(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (working || preview) return
    const result = resourceSchema.safeParse(draft.kind === 'domain' ? { ...draft, name: draft.name.trim().toLowerCase() } : draft)
    if (!result.success) {
      const issue = result.error.issues[0]
      setError(`${String(issue.path[0] ?? 'Resource')}: ${issue.message}`)
      return
    }
    void perform(() => save(result.data))
  }

  return (
    <Modal close={closeIfIdle} labelledBy="resource-heading" drawer>
      <header className="drawer-header">
        <KindIcon kind={draft.kind} />
        <div className="min-w-0">
          <div className="drawer-kind">{kindLabels[draft.kind].name}</div>
          <h2 id="resource-heading">{existing ? resource.name : `New ${kindLabels[draft.kind].name.toLowerCase()}`}</h2>
        </div>
        <CloseButton onClick={closeIfIdle} />
      </header>
      {existing && <div className="drawer-meta"><Badge status={getStatus(resource, today)} /><span className="mono" title={draft.id}>{draft.id}</span></div>}
      <form className="drawer-form" onSubmit={submit}>
        <div className="drawer-body">
          {preview && <div className="notice">You’re viewing the sample stack. Load it to make changes.</div>}
          <fieldset className="form-fields" disabled={preview || working}>
            <Field label={draft.kind === 'domain' ? 'Domain name' : 'Name'}><input required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder={draft.kind === 'domain' ? 'example.com' : undefined} /></Field>
            {draft.kind === 'domain' && <>
              <Field label="Registrar"><input required maxLength={120} value={draft.registrar} onChange={(event) => setDraft({ ...draft, registrar: event.target.value })} /></Field>
              <div className="field-grid">
                <Field label="Expiration date"><input required type="date" value={draft.expiresOn} onChange={(event) => setDraft({ ...draft, expiresOn: event.target.value })} /></Field>
                <Field label="Annual cost (USD)"><input required type="number" min="0" max="999999999" step="0.01" value={Number.isNaN(draft.annualCost) ? '' : draft.annualCost} onChange={(event) => setDraft({ ...draft, annualCost: event.target.valueAsNumber })} /></Field>
              </div>
              <label className="checkbox-row"><input type="checkbox" checked={draft.autoRenew} onChange={(event) => setDraft({ ...draft, autoRenew: event.target.checked })} />Auto-renew</label>
              <Field label="Linked project">
                <select value={draft.projectId ?? ''} onChange={(event) => setDraft({ ...draft, projectId: event.target.value || null })}>
                  <option value="">Unlinked</option>
                  {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                </select>
              </Field>
            </>}
            {draft.kind === 'project' && <>
              <Field label="Status"><Choices options={projectStatuses} value={draft.status} onChange={(value) => setDraft({ ...draft, status: value as typeof draft.status })} /></Field>
              <Field label="Stack"><input maxLength={160} value={draft.stack} onChange={(event) => setDraft({ ...draft, stack: event.target.value })} placeholder="React · TypeScript" /></Field>
              <Field label="Repository URL"><input type="url" maxLength={500} value={draft.repository} onChange={(event) => setDraft({ ...draft, repository: event.target.value })} placeholder="https://github.com/owner/repo" /></Field>
              <Field label="Next steps"><textarea maxLength={3000} value={draft.nextSteps} onChange={(event) => setDraft({ ...draft, nextSteps: event.target.value })} rows={3} /></Field>
              <Links title="Linked databases" options={databases} selected={draft.databaseIds} onChange={(databaseIds) => setDraft({ ...draft, databaseIds })} />
              <Links title="Linked subscriptions" options={subscriptions} selected={draft.subscriptionIds} onChange={(subscriptionIds) => setDraft({ ...draft, subscriptionIds })} />
            </>}
            {draft.kind === 'database' && <>
              <div className="field-grid">
                <Field label="Engine"><Choices options={engines} value={draft.engine} onChange={(value) => setDraft({ ...draft, engine: value as typeof draft.engine })} /></Field>
                <Field label="Environment"><Choices options={environments} value={draft.environment} onChange={(value) => setDraft({ ...draft, environment: value as typeof draft.environment })} /></Field>
              </div>
              <Field label="Status"><Choices options={databaseStatuses} value={draft.status} onChange={(value) => setDraft({ ...draft, status: value as typeof draft.status })} /></Field>
              <Links title="Linked subscriptions" options={subscriptions} selected={draft.subscriptionIds} onChange={(subscriptionIds) => setDraft({ ...draft, subscriptionIds })} />
            </>}
            {draft.kind === 'subscription' && <>
              <Field label="Provider"><input required maxLength={120} value={draft.provider} onChange={(event) => setDraft({ ...draft, provider: event.target.value })} /></Field>
              <div className="field-grid">
                <Field label="Billing cycle"><Choices options={cycles} value={draft.cycle} onChange={(value) => setDraft({ ...draft, cycle: value as typeof draft.cycle })} /></Field>
                <Field label="Amount (USD)"><input required type="number" min="0" max="999999999" step="0.01" value={Number.isNaN(draft.amount) ? '' : draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.valueAsNumber })} /></Field>
              </div>
              <Field label="Next billing date"><input required type="date" value={draft.billsOn} onChange={(event) => setDraft({ ...draft, billsOn: event.target.value })} /></Field>
            </>}
            <Field label="Notes"><textarea maxLength={3000} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} rows={3} placeholder={draft.kind === 'database' ? 'Organizational metadata only. Leave out credentials.' : undefined} /></Field>
          </fieldset>
          {(draft.kind === 'database' || draft.kind === 'subscription') && existing && (
            <section className="dependents">
              <h3>Dependent projects</h3>
              {linkedProjects.length ? <ul>{linkedProjects.map((project) => <li key={project.id} className="mono">{project.name}</li>)}</ul> : <p className="empty-inline">No direct dependents</p>}
            </section>
          )}
          {resource.kind === 'project' && resource.repository && <a className="text-link" href={resource.repository} target="_blank" rel="noreferrer">Open repository <ArrowUpRight size={13} /></a>}
          {existing && isRenewal(resource) && <button type="button" className="button reminder-button" onClick={() => exportReminder(resource)}><CalendarDays size={15} />Export .ics Reminder</button>}
          {error && <p role="alert" className="form-error">{error}</p>}
        </div>
        <footer className="drawer-footer">
          {preview ? <button type="button" className="button primary" onClick={loadDemo}>Load Demo Stack</button> : confirmDelete ? <>
            <span className="delete-text">Delete this resource and remove its links?</span>
            <button type="button" className="button" disabled={working} onClick={() => setConfirmDelete(false)}>Cancel</button>
            <button type="button" className="button danger" disabled={working} onClick={() => void perform(() => remove(draft.id))}>Delete</button>
          </> : <>
            {existing && <button type="button" className="button button-delete" onClick={() => setConfirmDelete(true)} disabled={working}><Trash2 size={15} />Delete</button>}
            <button type="submit" className="button primary ml-auto" disabled={working}><Save size={15} />{working ? 'Saving…' : 'Save resource'}</button>
          </>}
        </footer>
      </form>
    </Modal>
  )
}
