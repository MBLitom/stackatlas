import Dexie, { type Table } from 'dexie'
import { exportSchema, type Resource } from './model'

interface Workspace {
  id: 'workspace'
  resources: Resource[]
}

interface ReminderReceipt {
  key: string
  day: string
}

class CanvasDatabase extends Dexie {
  workspace!: Table<Workspace, Workspace['id']>
  reminders!: Table<ReminderReceipt, string>

  constructor() {
    super('infracanvas')
    this.version(1).stores({ workspace: 'id', reminders: 'key, day' })
  }
}

export const db = new CanvasDatabase()

export function readWorkspace() {
  return db.workspace.get('workspace')
}

function validatedResources(resources: Resource[]) {
  return exportSchema.parse({
    format: 'infracanvas',
    version: 1,
    exportedAt: new Date().toISOString(),
    resources,
  }).resources
}

export function replaceWorkspace(resources: Resource[]) {
  const validated = validatedResources(resources)
  return db.transaction('rw', db.workspace, db.reminders, async () => {
    await db.workspace.put({ id: 'workspace', resources: validated })
    await db.reminders.clear()
  })
}

export function saveResource(resource: Resource, existing: boolean) {
  return db.transaction('rw', db.workspace, async () => {
    const workspace = await readWorkspace()
    const resources = workspace?.resources ?? []
    const index = resources.findIndex(({ id }) => id === resource.id)
    if (existing) {
      if (index < 0 || resources[index].kind !== resource.kind) {
        throw new Error('This resource changed in another tab. Close the editor and open the resource again.')
      }
      resources[index] = resource
    } else {
      if (index >= 0) throw new Error('This resource ID already exists. Close the editor and try again.')
      resources.push(resource)
    }
    await db.workspace.put({ id: 'workspace', resources: validatedResources(resources) })
  })
}

export function deleteResource(id: string) {
  return db.transaction('rw', db.workspace, async () => {
    const workspace = await readWorkspace()
    if (!workspace) return

    const resources = workspace.resources.filter((resource) => resource.id !== id).map((resource) => {
      switch (resource.kind) {
        case 'domain': return resource.projectId === id ? { ...resource, projectId: null } : resource
        case 'project': return { ...resource, databaseIds: resource.databaseIds.filter((link) => link !== id), subscriptionIds: resource.subscriptionIds.filter((link) => link !== id) }
        case 'database': return { ...resource, subscriptionIds: resource.subscriptionIds.filter((link) => link !== id) }
        case 'subscription': return resource
      }
    })
    await db.workspace.put({ id: 'workspace', resources })
  })
}

export function claimReminder(key: string, today: string) {
  return db.transaction('rw', db.reminders, async () => {
    if (await db.reminders.get(key)) return false
    await db.reminders.where('day').below(today).delete()
    await db.reminders.add({ key, day: today })
    return true
  })
}
