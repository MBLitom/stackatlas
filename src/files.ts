import { exportSchema, localDate, renewalDate, type Renewal, type Resource } from './model'

function download(content: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportWorkspace(resources: Resource[]) {
  const content = { format: 'infracanvas', version: 1, exportedAt: new Date().toISOString(), resources }
  download(JSON.stringify(content, null, 2), `infracanvas-${localDate()}.json`, 'application/json')
}

export async function readBackup(file: File) {
  const backup = exportSchema.safeParse(JSON.parse(await file.text()))
  if (!backup.success) {
    const issue = backup.error.issues[0]
    throw new Error(`${issue.path.join('.') || 'Backup'}: ${issue.message}`)
  }
  return backup.data.resources
}

function escapeCalendar(value: string) {
  return value.replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;')
}

function foldCalendar(line: string) {
  const encoder = new TextEncoder()
  const lines = ['']
  let bytes = 0
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > 75) {
      lines.push(' ')
      bytes = 1
    }
    lines[lines.length - 1] += char
    bytes += size
  }
  return lines.join('\r\n')
}

export function exportReminder(resource: Renewal) {
  const date = renewalDate(resource).replaceAll('-', '')
  const stamp = new Date().toISOString().replaceAll(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  const summary = escapeCalendar(`${resource.kind === 'domain' ? 'Domain renewal' : 'Subscription billing'}: ${resource.name}`)
  const calendar = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//InfraCanvas//Renewals//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${resource.id}-${date}@infracanvas.local`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${date}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${escapeCalendar(resource.notes || 'Renewal tracked in InfraCanvas.')}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-P7D',
    `DESCRIPTION:${summary}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(foldCalendar).join('\r\n')
  download(`${calendar}\r\n`, `infracanvas-${resource.id}.ics`, 'text/calendar;charset=utf-8')
}
