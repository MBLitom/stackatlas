import { z } from 'zod'

const dayMs = 86_400_000
const idSchema = z.string().trim().regex(/^[a-zA-Z0-9_-]{1,100}$/)
const nameSchema = z.string().trim().min(1).max(120)
const shortText = z.string().trim().max(160)
const notesSchema = z.string().trim().max(3000)
const moneySchema = z.number().min(0).max(999_999_999)
const dateSchema = z.iso.date()

export const projectStatuses = ['Synced', 'In progress', 'Paused', 'Critical'] as const
export const databaseStatuses = ['Healthy', 'Paused', 'Critical'] as const
export const engines = ['PostgreSQL', 'Supabase', 'SQLite', 'MongoDB', 'MySQL', 'Redis', 'MariaDB', 'Other'] as const
export const environments = ['Prod', 'Staging', 'Local'] as const
export const cycles = ['Monthly', 'Annual'] as const

const commonFields = { id: idSchema, name: nameSchema, notes: notesSchema }
const linkIds = z.array(idSchema)
const repositorySchema = z.string().trim().max(500).refine((value) => {
  if (!value) return true
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
  } catch {
    return false
  }
}, 'Use an HTTP or HTTPS repository URL without credentials, query parameters, or a fragment.')

const domainSchema = z.strictObject({
  ...commonFields,
  kind: z.literal('domain'),
  name: nameSchema.regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i, 'Enter a domain such as example.com.'),
  registrar: nameSchema,
  expiresOn: dateSchema,
  autoRenew: z.boolean(),
  annualCost: moneySchema,
  projectId: idSchema.nullable(),
})

const projectSchema = z.strictObject({
  ...commonFields,
  kind: z.literal('project'),
  status: z.enum(projectStatuses),
  stack: shortText,
  repository: repositorySchema,
  nextSteps: notesSchema,
  databaseIds: linkIds,
  subscriptionIds: linkIds,
})

const databaseSchema = z.strictObject({
  ...commonFields,
  kind: z.literal('database'),
  engine: z.enum(engines),
  environment: z.enum(environments),
  status: z.enum(databaseStatuses),
  subscriptionIds: linkIds,
})

const subscriptionSchema = z.strictObject({
  ...commonFields,
  kind: z.literal('subscription'),
  provider: nameSchema,
  cycle: z.enum(cycles),
  amount: moneySchema,
  billsOn: dateSchema,
})

export const resourceSchema = z.discriminatedUnion('kind', [domainSchema, projectSchema, databaseSchema, subscriptionSchema])
export type Resource = z.infer<typeof resourceSchema>
export type Domain = z.infer<typeof domainSchema>
export type Project = z.infer<typeof projectSchema>
export type Database = z.infer<typeof databaseSchema>
export type Subscription = z.infer<typeof subscriptionSchema>
export type Renewal = Domain | Subscription
export type ResourceKind = Resource['kind']
export type Status = Project['status'] | Database['status'] | 'Expiring soon'

export const resourceKinds = ['domain', 'project', 'database', 'subscription'] as const

export const kindLabels: Record<ResourceKind, { name: string; plural: string; graph: string }> = {
  domain: { name: 'Domain', plural: 'Domains', graph: 'Domains' },
  project: { name: 'Project', plural: 'Projects', graph: 'Projects' },
  database: { name: 'Database', plural: 'Databases', graph: 'Databases' },
  subscription: { name: 'Subscription', plural: 'Subscriptions', graph: 'Infra / Subscriptions' },
}

export const exportSchema = z.strictObject({
  // The producer name can change independently of the backup structure.
  format: z.string().regex(/^[a-z0-9-]{1,64}$/),
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  resources: z.array(resourceSchema),
}).superRefine(({ resources }, context) => {
  const byId = new Map(resources.map((resource) => [resource.id, resource]))
  if (byId.size !== resources.length) {
    context.addIssue({ code: 'custom', path: ['resources'], message: 'Resource IDs must be unique.' })
  }

  resources.forEach((resource, index) => {
    const checkLinks = (ids: string[], kind: ResourceKind, field: string) => {
      if (new Set(ids).size !== ids.length || ids.some((id) => byId.get(id)?.kind !== kind)) {
        context.addIssue({ code: 'custom', path: ['resources', index, field], message: `Links must reference unique ${kindLabels[kind].plural.toLowerCase()} in the file.` })
      }
    }

    if (resource.kind === 'domain' && resource.projectId) checkLinks([resource.projectId], 'project', 'projectId')
    if (resource.kind === 'project') checkLinks(resource.databaseIds, 'database', 'databaseIds')
    if (resource.kind === 'project' || resource.kind === 'database') {
      checkLinks(resource.subscriptionIds, 'subscription', 'subscriptionIds')
    }
  })
})

export function localDate(date = new Date()) {
  const year = String(date.getFullYear())
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function daysUntil(date: string, today = localDate()) {
  return Math.round((Date.parse(date) - Date.parse(today)) / dayMs)
}

export function renewalDate(resource: Renewal) {
  return resource.kind === 'domain' ? resource.expiresOn : resource.billsOn
}

export function isRenewal(resource: Resource): resource is Renewal {
  return resource.kind === 'domain' || resource.kind === 'subscription'
}

export function getStatus(resource: Resource, today: string): Status {
  if (!isRenewal(resource)) return resource.status
  const days = daysUntil(renewalDate(resource), today)
  if (days <= 3) return 'Critical'
  if (days <= 14) return 'Expiring soon'
  return 'Healthy'
}

export function resourceSubtitle(resource: Resource) {
  switch (resource.kind) {
    case 'domain': return resource.registrar
    case 'project': return resource.stack || 'Project'
    case 'database': return `${resource.engine} · ${resource.environment}`
    case 'subscription': return `${resource.provider} · ${resource.cycle}`
  }
}

const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export function formatMoney(amount: number) {
  return moneyFormat.format(amount)
}

export function formatDate(date: string) {
  return dateFormat.format(new Date(date))
}

export function renewalTiming(days: number) {
  if (days === 0) return 'Due today'
  return days < 0 ? `${Math.abs(days)}d overdue` : `In ${days}d`
}

export function makeResource(kind: ResourceKind, today: string): Resource {
  const common = { id: crypto.randomUUID(), name: '', notes: '' }
  switch (kind) {
    case 'domain': return { ...common, kind, registrar: '', expiresOn: today, autoRenew: false, annualCost: 0, projectId: null }
    case 'project': return { ...common, kind, status: 'In progress', stack: '', repository: '', nextSteps: '', databaseIds: [], subscriptionIds: [] }
    case 'database': return { ...common, kind, engine: 'PostgreSQL', environment: 'Prod', status: 'Healthy', subscriptionIds: [] }
    case 'subscription': return { ...common, kind, provider: '', cycle: 'Monthly', amount: 0, billsOn: today }
  }
}

export function makeDemo(): Resource[] {
  function dateIn(days: number) {
    const date = new Date()
    date.setDate(date.getDate() + days)
    return localDate(date)
  }

  return [
    { kind: 'domain', id: 'domain-orbit', name: 'orbitkit.dev', registrar: 'Cloudflare', expiresOn: dateIn(70), annualCost: 18, autoRenew: true, projectId: 'project-orbit', notes: 'Public API and documentation domain.' },
    { kind: 'domain', id: 'domain-relay', name: 'pixelrelay.io', registrar: 'Porkbun', expiresOn: dateIn(9), annualCost: 35, autoRenew: false, projectId: 'project-relay', notes: 'Review the .io renewal before the next release.' },
    { kind: 'domain', id: 'domain-ship', name: 'shiplog.app', registrar: 'Namecheap', expiresOn: dateIn(110), annualCost: 17, autoRenew: true, projectId: 'project-ship', notes: 'Landing page and changelog.' },
    { kind: 'project', id: 'project-orbit', name: 'orbit-api', status: 'Synced', stack: 'Next.js · TypeScript', repository: 'https://github.com/example/orbit-api', databaseIds: ['database-orbit'], subscriptionIds: [], nextSteps: 'Review indexes before the next production rollout.', notes: 'Main API for the OrbitKit workspace.' },
    { kind: 'project', id: 'project-relay', name: 'pixelrelay-web', status: 'In progress', stack: 'React · Vite', repository: 'https://github.com/example/pixelrelay-web', databaseIds: ['database-relay'], subscriptionIds: [], nextSteps: 'Ship the staging preview and test webhook retries.', notes: 'Frontend for the image delivery pipeline.' },
    { kind: 'project', id: 'project-ship', name: 'shiplog-worker', status: 'Paused', stack: 'Node.js · TypeScript', repository: 'https://github.com/example/shiplog-worker', databaseIds: ['database-ship', 'database-relay'], subscriptionIds: [], nextSteps: 'Resume work after the export format is finalized.', notes: 'Background job for changelog snapshots.' },
    { kind: 'database', id: 'database-orbit', name: 'orbit-prod', engine: 'Supabase', environment: 'Prod', status: 'Healthy', subscriptionIds: ['sub-supabase'], notes: 'Primary PostgreSQL instance.' },
    { kind: 'database', id: 'database-relay', name: 'relay-cache', engine: 'Redis', environment: 'Staging', status: 'Healthy', subscriptionIds: ['sub-fly'], notes: 'Shared staging cache and job queue.' },
    { kind: 'database', id: 'database-ship', name: 'shiplog-local', engine: 'SQLite', environment: 'Local', status: 'Healthy', subscriptionIds: ['sub-backblaze'], notes: 'Local snapshots with an object-storage backup.' },
    { kind: 'subscription', id: 'sub-supabase', name: 'Supabase Pro', provider: 'Supabase', cycle: 'Monthly', amount: 25, billsOn: dateIn(18), notes: 'Managed database and daily backups.' },
    { kind: 'subscription', id: 'sub-fly', name: 'Fly.io', provider: 'Fly.io', cycle: 'Monthly', amount: 12, billsOn: dateIn(3), notes: 'Compute and Redis for staging.' },
    { kind: 'subscription', id: 'sub-backblaze', name: 'Backblaze B2', provider: 'Backblaze', cycle: 'Monthly', amount: 6, billsOn: dateIn(25), notes: 'Snapshot storage.' },
  ]
}
