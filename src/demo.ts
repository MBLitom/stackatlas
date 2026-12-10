import { makeTranslator, type Message, type Translator } from './i18n'
import { localDate, type Resource } from './model'

const demoContext = {
  'project-relay': {
    nextSteps: 'Publish the staging preview and test webhook retries.',
    summary: 'Moved image jobs to the staging worker and verified the first delivery.',
    notes: 'Image delivery dashboard and upload pipeline.',
  },
  'project-ship': {
    nextSteps: 'Replay ten exports against the approved fixtures.',
    summary: 'Saved failed exports as fixtures and isolated a timestamp mismatch.',
    pauseReason: 'Waiting for the export contract review. Resume after the schema is approved.',
    notes: 'Background exports for changelog snapshots.',
  },
  'project-orbit': {
    nextSteps: 'Compare Postgres query plans before the next production rollout.',
    summary: 'Shipped pagination and captured a baseline for the slow query.',
    notes: 'Production API for the OrbitKit workspace.',
  },
} as const satisfies Record<string, Record<string, Message>>

const pt = makeTranslator('pt-BR')

export function demoText(id: string, text: string, t: Translator) {
  if (!Object.hasOwn(demoContext, id)) return text
  const messages = Object.values(demoContext[id as keyof typeof demoContext])
  const original = messages.find((message) => message === text || pt(message) === text)
  return original ? t(original) : text
}

export function makeDemo(t: Translator): Resource[] {
  const now = Date.now()
  const hoursAgo = (hours: number) => new Date(now - hours * 3_600_000).toISOString()
  const dateIn = (days: number) => {
    const date = new Date(now)
    date.setDate(date.getDate() + days)
    return localDate(date)
  }
  const context = (id: keyof typeof demoContext, hours: number) => {
    const entry = demoContext[id]
    const at = hoursAgo(hours)
    return { updatedAt: at, nextSteps: t(entry.nextSteps), notes: t(entry.notes), activity: [{ at, summary: t(entry.summary) }] }
  }

  return [
    { kind: 'project', id: 'project-relay', name: 'pixelrelay-web', status: 'In progress', stack: 'React · Vite', repository: 'https://github.com/example/pixelrelay-web', databaseIds: ['database-relay'], serviceIds: ['cache-relay', 'worker-relay'], subscriptionIds: [], ...context('project-relay', 2) },
    { kind: 'project', id: 'project-ship', name: 'shiplog-worker', status: 'Paused', stack: 'Node.js · TypeScript', repository: 'https://github.com/example/shiplog-worker', databaseIds: ['database-ship'], serviceIds: ['cache-relay'], subscriptionIds: ['sub-storage'], pauseReason: t(demoContext['project-ship'].pauseReason), ...context('project-ship', 27) },
    { kind: 'project', id: 'project-orbit', name: 'orbit-api', status: 'Synced', stack: 'Fastify · TypeScript', repository: 'https://github.com/example/orbit-api', databaseIds: ['database-orbit'], serviceIds: ['api-orbit'], subscriptionIds: ['sub-neon'], ...context('project-orbit', 19) },
    { kind: 'domain', id: 'domain-relay', name: 'pixelrelay.example', registrar: 'Porkbun', expiresOn: dateIn(72), annualCost: 12, autoRenew: true, projectId: 'project-relay', notes: '' },
    { kind: 'domain', id: 'domain-ship', name: 'shiplog.example', registrar: 'Namecheap', expiresOn: dateIn(110), annualCost: 15, autoRenew: true, projectId: 'project-ship', notes: '' },
    { kind: 'domain', id: 'domain-orbit', name: 'orbitkit.example', registrar: 'Cloudflare', expiresOn: dateIn(88), annualCost: 18, autoRenew: true, projectId: 'project-orbit', notes: '' },
    { kind: 'database', id: 'database-relay', name: 'relay-staging', engine: 'PostgreSQL', environment: 'Staging', status: 'Healthy', subscriptionIds: ['sub-neon'], notes: '' },
    { kind: 'database', id: 'database-ship', name: 'shiplog-fixtures', engine: 'SQLite', environment: 'Local', status: 'Healthy', subscriptionIds: [], notes: '' },
    { kind: 'database', id: 'database-orbit', name: 'orbit-prod', engine: 'PostgreSQL', environment: 'Prod', status: 'Healthy', subscriptionIds: ['sub-neon'], notes: '' },
    { kind: 'service', id: 'cache-relay', name: 'relay-cache', serviceType: 'Cache', environment: 'Staging', status: 'Healthy', subscriptionIds: ['sub-cache'], notes: '' },
    { kind: 'service', id: 'worker-relay', name: 'relay-image-worker', serviceType: 'Worker', environment: 'Staging', status: 'Healthy', subscriptionIds: ['sub-fly'], notes: '' },
    { kind: 'service', id: 'api-orbit', name: 'orbit-public-api', serviceType: 'API', environment: 'Prod', status: 'Healthy', subscriptionIds: ['sub-fly'], notes: '' },
    { kind: 'subscription', id: 'sub-neon', name: 'Neon Postgres', provider: 'Neon', cycle: 'Monthly', amount: 19, billsOn: dateIn(18), notes: '' },
    { kind: 'subscription', id: 'sub-cache', name: 'Managed Redis', provider: 'Upstash', cycle: 'Monthly', amount: 6, billsOn: dateIn(22), notes: '' },
    { kind: 'subscription', id: 'sub-fly', name: 'Fly.io Compute', provider: 'Fly.io', cycle: 'Monthly', amount: 12, billsOn: dateIn(27), notes: '' },
    { kind: 'subscription', id: 'sub-storage', name: 'Snapshot storage', provider: 'Backblaze B2', cycle: 'Monthly', amount: 6, billsOn: dateIn(25), notes: '' },
  ]
}
