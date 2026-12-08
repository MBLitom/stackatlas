import { ArrowRight, ArrowUpRight, Bell, CalendarDays, CircleDollarSign, Clock3, Database, GitBranch, Layers3, Plus } from 'lucide-react'
import { daysUntil, formatDate, formatMoney, getStatus, isRenewal, kindLabels, projectStatuses, renewalDate, renewalTiming, resourceKinds, type Renewal, type Resource, type ResourceKind } from './model'
import { exportReminder } from './files'
import { Badge, EmptyState, KindIcon, kindIcons } from './ui'

type ScreenProps = { resources: Resource[]; today: string; inspect: (resource: Resource) => void }

export function TopologyStats({ resources, today }: Pick<ScreenProps, 'resources' | 'today'>) {
  const domains = resources.filter((resource) => resource.kind === 'domain')
  const projects = resources.filter((resource) => resource.kind === 'project')
  const databases = resources.filter((resource) => resource.kind === 'database')
  const subscriptions = resources.filter((resource) => resource.kind === 'subscription')
  const approaching = domains.filter((domain) => daysUntil(domain.expiresOn, today) <= 14).length
  const active = projects.filter((project) => project.status === 'Synced' || project.status === 'In progress').length
  const connected = new Set(projects.flatMap((project) => project.databaseIds)).size
  const monthly = subscriptions.reduce((sum, subscription) => sum + subscription.amount / (subscription.cycle === 'Annual' ? 12 : 1), 0)
  const details = {
    domain: { count: domains.length, caption: approaching ? `${approaching} need attention` : 'No upcoming expirations', warning: approaching > 0 },
    project: { count: projects.length, caption: `${active} active`, warning: false },
    database: { count: databases.length, caption: `${connected} connected to projects`, warning: false },
    subscription: { count: subscriptions.length, caption: `${formatMoney(monthly)} / month`, warning: false },
  }

  return (
    <div className="stats-grid">
      {resourceKinds.map((kind) => {
        const { count, caption, warning } = details[kind]
        return <div className="panel stat" key={kind}>
          <div className="stat-label"><KindIcon kind={kind} />{kindLabels[kind].plural}</div>
          <div className="stat-value mono">{count}</div>
          <div className={warning ? 'stat-caption warning-text' : 'stat-caption'}>{warning && <span className="small-dot" />}{caption}</div>
        </div>
      })}
    </div>
  )
}

function upcoming(resources: Resource[]) {
  return resources.filter(isRenewal).sort((a, b) => renewalDate(a).localeCompare(renewalDate(b)))
}

export function WorkspaceOverview({ resources, today, inspect }: ScreenProps) {
  const renewals = upcoming(resources).slice(0, 3)
  const projects = resources.filter((item) => item.kind === 'project').slice(0, 3)

  return (
    <div className="overview-grid">
      <section className="panel overview-card">
        <header className="panel-header"><div className="panel-heading"><CalendarDays size={17} /><h2>Upcoming renewals</h2></div><a href="#renewals" className="text-link">View renewals <ArrowRight size={14} /></a></header>
        {renewals.length === 0 && <p className="empty-inline">No renewals scheduled.</p>}
        {renewals.map((resource) => <button key={resource.id} type="button" className="overview-row" onClick={() => inspect(resource)}>
          <KindIcon kind={resource.kind} />
          <span className="overview-identity"><span className="mono">{resource.name}</span><span>{formatDate(renewalDate(resource))}</span></span>
          <span className="overview-value mono" data-tone={getStatus(resource, today)}>{renewalTiming(daysUntil(renewalDate(resource), today))}</span>
        </button>)}
      </section>
      <section className="panel overview-card">
        <header className="panel-header"><div className="panel-heading"><Layers3 size={17} /><h2>Execution queue</h2></div><a href="#projects" className="text-link">View projects <ArrowRight size={14} /></a></header>
        {projects.length === 0 && <p className="empty-inline">No projects in the queue.</p>}
        {projects.map((project) => <button key={project.id} type="button" className="overview-row" onClick={() => inspect(project)}>
          <KindIcon kind={project.kind} />
          <span className="overview-identity"><span className="mono">{project.name}</span><span>{project.stack || 'Project'}</span></span>
          <Badge status={project.status} />
        </button>)}
      </section>
    </div>
  )
}

export function Renewals({ resources, today, inspect, create, notifications, enableNotifications }: ScreenProps & {
  create: (kind: ResourceKind) => void
  notifications: string
  enableNotifications: () => void
}) {
  const entries = upcoming(resources)
  const annual = entries.reduce((sum, resource) => sum + (resource.kind === 'domain' ? resource.annualCost : resource.amount * (resource.cycle === 'Monthly' ? 12 : 1)), 0)
  const due = entries.filter((resource) => daysUntil(renewalDate(resource), today) <= 14)
  const note = {
    granted: 'On · checks while InfraCanvas is open',
    denied: 'Blocked in browser settings',
    unsupported: 'Unavailable in this browser',
    default: 'Alerts for the next 7 days while the app is open',
  }[notifications]

  return (
    <>
      <div className="renewal-stats">
        <div className="panel compact-stat"><span className="stat-symbol"><CircleDollarSign size={20} /></span><div><span>Monthly equivalent</span><strong className="mono">{formatMoney(annual / 12)}</strong></div></div>
        <div className="panel compact-stat"><span className="stat-symbol"><CalendarDays size={19} /></span><div><span>Annual total</span><strong className="mono">{formatMoney(annual)}</strong></div></div>
        <div className="panel compact-stat"><span className="stat-symbol amber"><Clock3 size={19} /></span><div><span>Due in 14 days or overdue</span><strong className="mono">{due.length}</strong></div></div>
      </div>
      <div className="panel notifications-row">
        <span className="stat-symbol"><Bell size={18} /></span><div><h2>Browser reminders</h2><p>{note}</p></div>
        {notifications === 'default' && <button type="button" className="button" onClick={enableNotifications}><Bell size={15} />Enable notifications</button>}
      </div>
      {(['domain', 'subscription'] as const).map((kind) => <RenewalTable key={kind} kind={kind} entries={entries.filter((item) => item.kind === kind)} today={today} inspect={inspect} create={create} />)}
    </>
  )
}

function RenewalTable({ kind, entries, today, inspect, create }: {
  kind: Renewal['kind']
  entries: Renewal[]
  today: string
  inspect: (resource: Resource) => void
  create: (kind: ResourceKind) => void
}) {
  const Icon = kindIcons[kind]
  return (
    <section className="panel inventory-panel">
      <header className="panel-header">
        <div className="panel-heading"><Icon size={17} /><h2>{kindLabels[kind].plural}</h2><span className="panel-count mono">{entries.length}</span></div>
        <button type="button" className="button" onClick={() => create(kind)}><Plus size={15} />Add {kindLabels[kind].name.toLowerCase()}</button>
      </header>
      {entries.length === 0 ? <EmptyState icon={<Icon size={23} />} title={`No ${kindLabels[kind].plural.toLowerCase()} yet`} /> : (
        <div className="table-scroll">
          <table>
            <thead><tr><th scope="col">Name</th><th scope="col">{kind === 'domain' ? 'Registrar' : 'Provider'}</th><th scope="col">Next renewal</th><th scope="col">Status</th><th scope="col">Cost</th><th scope="col"><span className="sr-only">Reminder</span></th></tr></thead>
            <tbody>{entries.map((item) => (
              <tr key={item.id}>
                <th scope="row"><button type="button" className="resource-link mono" onClick={() => inspect(item)}>{item.name}</button></th>
                <td>{item.kind === 'domain' ? item.registrar : item.provider}<span className="table-secondary">{item.kind === 'domain' ? item.autoRenew ? 'Auto-renew on' : 'Auto-renew off' : item.cycle}</span></td>
                <td className="mono">{formatDate(renewalDate(item))}<span className="table-secondary">{renewalTiming(daysUntil(renewalDate(item), today))}</span></td>
                <td><Badge status={getStatus(item, today)} /></td>
                <td className="mono">{formatMoney(item.kind === 'domain' ? item.annualCost : item.amount)} <span className="table-secondary inline">/ {item.kind === 'domain' || item.cycle === 'Annual' ? 'yr' : 'mo'}</span></td>
                <td><button type="button" className="icon-button" title="Export .ics Reminder" aria-label={`Export .ics Reminder for ${item.name}`} onClick={() => exportReminder(item)}><CalendarDays size={17} /></button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function ExecutionQueue({ resources, inspect }: ScreenProps) {
  const projects = resources.filter((resource) => resource.kind === 'project')
  const names = new Map(resources.map(({ id, name }) => [id, name]))

  return (
    <div className="kanban">
      {projectStatuses.map((status) => {
        const items = projects.filter((project) => project.status === status)
        return <section className="panel kanban-column" key={status}>
          <header className="panel-header"><h2><Badge status={status} /></h2><span className="panel-count mono">{items.length}</span></header>
          <div className="kanban-cards">
            {items.length === 0 && <p className="empty-inline">No projects</p>}
            {items.map((project) => (
              <article key={project.id} className="inventory-card">
                <div className="inventory-card-title"><KindIcon kind="project" /><button type="button" className="resource-link mono" onClick={() => inspect(project)}>{project.name}</button></div>
                {project.stack && <p>{project.stack}</p>}
                {project.repository && <a className="text-link" href={project.repository} target="_blank" rel="noreferrer"><GitBranch size={13} />Repository <ArrowUpRight size={12} /></a>}
                <div className="tag-row">{project.databaseIds.map((id) => <span key={id} className="node-tag mono"><Database size={12} />{names.get(id)}</span>)}</div>
                {project.nextSteps && <div className="next-steps"><strong>Next steps</strong><p>{project.nextSteps}</p></div>}
              </article>
            ))}
          </div>
        </section>
      })}
    </div>
  )
}

export function DatabaseMap({ resources, today, inspect, create }: ScreenProps & { create: (kind: ResourceKind) => void }) {
  const databases = resources.filter((resource) => resource.kind === 'database')
  const projects = resources.filter((resource) => resource.kind === 'project')

  if (databases.length === 0) return <section className="panel"><EmptyState icon={<Database size={25} />} title="No databases yet"><p>Add an instance to see which projects depend on it.</p><button type="button" className="button primary" onClick={() => create('database')}><Plus size={15} />Add database</button></EmptyState></section>

  return (
    <div className="database-grid">
      {databases.map((database) => {
        const dependents = projects.filter((project) => project.databaseIds.includes(database.id))
        return <article key={database.id} className="panel inventory-card database-card">
          <div className="inventory-card-title">
            <KindIcon kind="database" /><div className="min-w-0"><button type="button" className="resource-link mono" onClick={() => inspect(database)}>{database.name}</button><p>{database.engine}</p></div><Badge status={getStatus(database, today)} />
          </div>
          <div className="tag-row"><span className="node-tag mono">{database.environment}</span></div>
          <div className="next-steps"><strong>Dependent projects</strong>
            {dependents.length === 0 ? <p>No dependent projects</p> : <div className="tag-row">{dependents.map((project) => <button type="button" key={project.id} className="node-tag mono" onClick={() => inspect(project)}>{project.name}</button>)}</div>}
          </div>
        </article>
      })}
    </div>
  )
}
