import { cloneElement, useId, useState, type FormEvent, type ReactElement } from 'react'
import { ArrowUpRight, CalendarDays, Save, Trash2 } from 'lucide-react'
import { exportReminder } from './files'
import { displayChoice, displayError } from './i18n'
import { usePreferences } from './preferences'
import { cycles, databaseStatuses, engines, environments, getStatus, isRenewal, kindLabels, projectStatuses, resourceSchema, type Resource } from './model'
import { Badge, CloseButton, KindIcon, Modal } from './ui'

function Field({ label, children }: { label: string; children: ReactElement<{ 'aria-labelledby'?: string }> }) {
  const labelId = useId()
  return <label className="field"><span id={labelId}>{label}</span>{cloneElement(children, { 'aria-labelledby': labelId })}</label>
}

function Choices({ options, value, onChange, 'aria-labelledby': labelledBy }: { options: readonly string[]; value: string; onChange: (value: string) => void; 'aria-labelledby'?: string }) {
  const { t } = usePreferences()
  return <select value={value} aria-labelledby={labelledBy} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option} value={option}>{displayChoice(option, t)}</option>)}</select>
}

function Links({ title, options, selected, onChange }: {
  title: string
  options: Resource[]
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  const { t } = usePreferences()
  return (
    <fieldset className="link-field">
      <legend>{title}</legend>
      {options.length === 0 && <p className="empty-inline">{t('Add a resource to link it here.')}</p>}
      {options.map((option) => (
        <label key={option.id} className="checkbox-row">
          <input type="checkbox" checked={selected.includes(option.id)} onChange={(event) => onChange(event.target.checked ? [...selected, option.id] : selected.filter((id) => id !== option.id))} />
          <span className="mono">{option.name}</span>
        </label>
      ))}
    </fieldset>
  )
}

export function ResourceDrawer({ resource, existing, resources, today, close, save, remove }: {
  resource: Resource
  existing: boolean
  resources: Resource[]
  today: string
  close: () => void
  save: (resource: Resource) => Promise<void>
  remove: (id: string) => Promise<void>
}) {
  const { t, language } = usePreferences()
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
      setError(displayError(cause instanceof Error ? cause.message : '', 'The browser could not update this resource.', t))
    } finally {
      setWorking(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (working) return
    const result = resourceSchema.safeParse(draft.kind === 'domain' ? { ...draft, name: draft.name.trim().toLowerCase() } : draft)
    if (!result.success) {
      const issue = result.error.issues[0]
      const labels = {
        name: draft.kind === 'domain' ? 'Domain name' : 'Name',
        registrar: 'Registrar', expiresOn: 'Expiration date', annualCost: 'Annual cost (USD)',
        projectId: 'Linked project', status: 'Status', stack: 'Stack', repository: 'Repository URL',
        nextSteps: 'Next steps', databaseIds: 'Linked databases', subscriptionIds: 'Linked subscriptions',
        engine: 'Engine', environment: 'Environment', provider: 'Provider', cycle: 'Billing cycle',
        amount: 'Amount (USD)', billsOn: 'Next billing date', notes: 'Notes',
      } as const
      const field = labels[String(issue.path[0]) as keyof typeof labels] ?? 'Resource'
      setError(t('Invalid value at {field}. {detail}', {
        field: t(field),
        detail: displayError(issue.message, 'Check the value and try again.', t),
      }))
      return
    }
    void perform(() => save(result.data))
  }

  return (
    <Modal close={closeIfIdle} labelledBy="resource-heading" drawer>
      <header className="drawer-header">
        <KindIcon kind={draft.kind} />
        <div className="min-w-0">
          <div className="drawer-kind">{t(kindLabels[draft.kind].name)}</div>
          <h2 id="resource-heading">{existing ? resource.name : t(kindLabels[draft.kind].create)}</h2>
        </div>
        <CloseButton onClick={closeIfIdle} />
      </header>
      {existing && <div className="drawer-meta"><Badge status={getStatus(resource, today)} /><span className="mono" title={draft.id}>{draft.id}</span></div>}
      <form className="drawer-form" noValidate onSubmit={submit}>
        <div className="drawer-body">
          <fieldset className="form-fields" disabled={working}>
            <Field label={t(draft.kind === 'domain' ? 'Domain name' : 'Name')}><input required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder={draft.kind === 'domain' ? 'example.com' : undefined} /></Field>
            {draft.kind === 'domain' && <>
              <Field label={t('Registrar')}><input required maxLength={120} value={draft.registrar} onChange={(event) => setDraft({ ...draft, registrar: event.target.value })} /></Field>
              <div className="field-grid">
                <Field label={t('Expiration date')}><input required type="date" value={draft.expiresOn} onChange={(event) => setDraft({ ...draft, expiresOn: event.target.value })} /></Field>
                <Field label={t('Annual cost (USD)')}><input required type="number" min="0" max="999999999" step="0.01" value={Number.isNaN(draft.annualCost) ? '' : draft.annualCost} onChange={(event) => setDraft({ ...draft, annualCost: event.target.valueAsNumber })} /></Field>
              </div>
              <label className="checkbox-row"><input type="checkbox" checked={draft.autoRenew} onChange={(event) => setDraft({ ...draft, autoRenew: event.target.checked })} />{t('Auto-renew')}</label>
              <Field label={t('Linked project')}>
                <select value={draft.projectId ?? ''} onChange={(event) => setDraft({ ...draft, projectId: event.target.value || null })}>
                  <option value="">{t('Unlinked')}</option>
                  {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                </select>
              </Field>
            </>}
            {draft.kind === 'project' && <>
              <Field label={t('Status')}><Choices options={projectStatuses} value={draft.status} onChange={(value) => setDraft({ ...draft, status: value as typeof draft.status })} /></Field>
              <Field label={t('Stack')}><input maxLength={160} value={draft.stack} onChange={(event) => setDraft({ ...draft, stack: event.target.value })} placeholder="React · TypeScript" /></Field>
              <Field label={t('Repository URL')}><input type="url" maxLength={500} value={draft.repository} onChange={(event) => setDraft({ ...draft, repository: event.target.value })} placeholder="https://github.com/owner/repo" /></Field>
              <Field label={t('Next steps')}><textarea maxLength={3000} value={draft.nextSteps} onChange={(event) => setDraft({ ...draft, nextSteps: event.target.value })} rows={3} /></Field>
              <Links title={t('Linked databases')} options={databases} selected={draft.databaseIds} onChange={(databaseIds) => setDraft({ ...draft, databaseIds })} />
              <Links title={t('Linked subscriptions')} options={subscriptions} selected={draft.subscriptionIds} onChange={(subscriptionIds) => setDraft({ ...draft, subscriptionIds })} />
            </>}
            {draft.kind === 'database' && <>
              <div className="field-grid">
                <Field label={t('Engine')}><Choices options={engines} value={draft.engine} onChange={(value) => setDraft({ ...draft, engine: value as typeof draft.engine })} /></Field>
                <Field label={t('Environment')}><Choices options={environments} value={draft.environment} onChange={(value) => setDraft({ ...draft, environment: value as typeof draft.environment })} /></Field>
              </div>
              <Field label={t('Status')}><Choices options={databaseStatuses} value={draft.status} onChange={(value) => setDraft({ ...draft, status: value as typeof draft.status })} /></Field>
              <Links title={t('Linked subscriptions')} options={subscriptions} selected={draft.subscriptionIds} onChange={(subscriptionIds) => setDraft({ ...draft, subscriptionIds })} />
            </>}
            {draft.kind === 'subscription' && <>
              <Field label={t('Provider')}><input required maxLength={120} value={draft.provider} onChange={(event) => setDraft({ ...draft, provider: event.target.value })} /></Field>
              <div className="field-grid">
                <Field label={t('Billing cycle')}><Choices options={cycles} value={draft.cycle} onChange={(value) => setDraft({ ...draft, cycle: value as typeof draft.cycle })} /></Field>
                <Field label={t('Amount (USD)')}><input required type="number" min="0" max="999999999" step="0.01" value={Number.isNaN(draft.amount) ? '' : draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.valueAsNumber })} /></Field>
              </div>
              <Field label={t('Next billing date')}><input required type="date" value={draft.billsOn} onChange={(event) => setDraft({ ...draft, billsOn: event.target.value })} /></Field>
            </>}
            <Field label={t('Notes')}><textarea maxLength={3000} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} rows={3} placeholder={draft.kind === 'database' ? t('Organizational metadata only. Leave out credentials.') : undefined} /></Field>
          </fieldset>
          {(draft.kind === 'database' || draft.kind === 'subscription') && existing && (
            <section className="dependents">
              <h3>{t('Dependent projects')}</h3>
              {linkedProjects.length ? <ul>{linkedProjects.map((project) => <li key={project.id} className="mono">{project.name}</li>)}</ul> : <p className="empty-inline">{t('No direct dependents')}</p>}
            </section>
          )}
          {resource.kind === 'project' && resource.repository && <a className="text-link" href={resource.repository} target="_blank" rel="noreferrer">{t('Open repository')} <ArrowUpRight size={13} /></a>}
          {existing && isRenewal(resource) && <button type="button" className="button reminder-button" onClick={() => exportReminder(resource, t, language)}><CalendarDays size={15} />{t('Export .ics Reminder')}</button>}
          {error && <p role="alert" className="form-error">{error}</p>}
        </div>
        <footer className="drawer-footer">
          {confirmDelete ? <>
            <span className="delete-text">{t('Delete this resource and remove its links?')}</span>
            <button type="button" className="button" disabled={working} onClick={() => setConfirmDelete(false)}>{t('Cancel')}</button>
            <button type="button" className="button danger" disabled={working} onClick={() => void perform(() => remove(draft.id))}>{t('Delete')}</button>
          </> : <>
            {existing && <button type="button" className="button button-delete" onClick={() => setConfirmDelete(true)} disabled={working}><Trash2 size={15} />{t('Delete')}</button>}
            <button type="submit" className="button primary ml-auto" disabled={working}><Save size={15} />{t(working ? 'Saving…' : 'Save resource')}</button>
          </>}
        </footer>
      </form>
    </Modal>
  )
}
