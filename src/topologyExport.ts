import { Position, getSmoothStepPath } from '@xyflow/react'
import type { ResourceKind } from './model'

export type ExportNode = {
  id: string
  x: number
  y: number
  kind: ResourceKind
  name: string
  subtitle: string
  status: string
}
type ExportEdge = { source: string; target: string }
type Palette = {
  canvas: string
  surface: string
  border: string
  text: string
  muted: string
  kinds: Record<ResourceKind, { tone: string; edge: string }>
}

const nodeWidth = 195
const nodeHeight = 80
const padding = 28
const textEntities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }

function escapeXml(text: string) {
  return text.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/[&<>"']/g, (char) => textEntities[char])
}

export function makeTopologySvg(nodes: ExportNode[], edges: ExportEdge[], palette: Palette) {
  if (!nodes.length) return null
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  const byId = new Map<string, ExportNode>()
  for (const node of nodes) {
    left = Math.min(left, node.x)
    top = Math.min(top, node.y)
    right = Math.max(right, node.x + nodeWidth)
    bottom = Math.max(bottom, node.y + nodeHeight)
    byId.set(node.id, node)
  }
  const width = Math.ceil(right - left + padding * 2)
  const height = Math.ceil(bottom - top + padding * 2)
  const originX = left - padding, originY = top - padding
  const colors = Object.entries(palette.kinds)
  const markers = colors.map(([kind, { edge }]) =>
    `<marker id="arrow-${kind}" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 Z" fill="${escapeXml(edge)}"/></marker>`).join('')
  const connections = edges.map(({ source, target }) => {
    const from = byId.get(source), to = byId.get(target)
    if (!from || !to) return ''
    const [path] = getSmoothStepPath({
      sourceX: from.x + nodeWidth, sourceY: from.y + nodeHeight / 2, sourcePosition: Position.Right,
      targetX: to.x, targetY: to.y + nodeHeight / 2, targetPosition: Position.Left,
    })
    return `<path d="${path}" fill="none" stroke="${escapeXml(palette.kinds[from.kind].edge)}" stroke-width="1.5" marker-end="url(#arrow-${from.kind})"/>`
  }).join('')
  const cards = nodes.map(({ x, y, kind, name, subtitle, status }) => {
    const tone = escapeXml(palette.kinds[kind].tone)
    return `<g transform="translate(${x} ${y})"><title>${escapeXml(name)}</title>
<rect width="${nodeWidth}" height="${nodeHeight}" rx="7" fill="${escapeXml(palette.surface)}" stroke="${escapeXml(palette.border)}"/>
<rect x="1" y="6" width="2" height="68" rx="1" fill="${tone}"/>
<g clip-path="url(#node-text)">
<text x="12" y="25" font-size="14" font-weight="600" fill="${escapeXml(palette.text)}">${escapeXml(name)}</text>
<text x="12" y="46" font-size="12" fill="${escapeXml(palette.muted)}">${escapeXml(subtitle)}</text>
<text x="12" y="65" font-size="11" fill="${tone}">${escapeXml(status)}</text>
</g></g>`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${originX} ${originY} ${width} ${height}" font-family="system-ui, sans-serif">
<title>StackAtlas</title><defs><clipPath id="node-text"><rect x="10" width="173" height="80"/></clipPath>${markers}</defs>
<rect x="${originX}" y="${originY}" width="${width}" height="${height}" fill="${escapeXml(palette.canvas)}"/>${connections}${cards}</svg>`
  return { svg, width, height }
}

export function canExportPng(width: number, height: number) {
  return width * 2 <= 8192 && height * 2 <= 8192 && width * height * 4 <= 16_000_000
}

export async function makeTopologyPng(svg: Blob, width: number, height: number) {
  const url = URL.createObjectURL(svg)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = width * 2
    canvas.height = height * 2
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas unavailable')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('PNG encoding failed')), 'image/png')
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
