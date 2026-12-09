import { memo, useMemo } from 'react'
import { Background, BackgroundVariant, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react'
import { ArrowUpRight, Crosshair, GitFork, List, Maximize, Minus, Network, Plus } from 'lucide-react'
import { getStatus, kindLabels, resourceKinds, type Resource, type ResourceKind, type Status } from './model'
import { Badge, EmptyState, KindIcon, kindIcons } from './ui'
import { displayChoice, type Translator } from './i18n'
import { usePreferences } from './preferences'

export type GraphMode = 'graph' | 'list'

type ResourceNode = Node<{ resource: Resource; status: Status; incoming: boolean; outgoing: boolean }, 'resource'>
function resourceSubtitle(resource: Resource, t: Translator) {
  switch (resource.kind) {
    case 'domain': return resource.registrar
    case 'project': return resource.stack || t('Project')
    case 'database': return `${displayChoice(resource.engine, t)} · ${t(resource.environment)}`
    case 'subscription': return `${resource.provider} · ${t(resource.cycle)}`
  }
}

const GraphNode = memo(function GraphNode({ data }: NodeProps<ResourceNode>) {
  const { t } = usePreferences()
  const { resource, status, incoming, outgoing } = data
  const subtitle = resourceSubtitle(resource, t)
  return (
    <div className="graph-node" data-kind={resource.kind}>
      {incoming && <Handle type="target" position={Position.Left} />}
      <div className="node-title">
        <KindIcon kind={resource.kind} />
        <div className="min-w-0">
          <div className="node-name mono" title={resource.name}>{resource.name}</div>
          <div className="node-subtitle" title={subtitle}>{subtitle}</div>
        </div>
      </div>
      <Badge status={status} />
      {outgoing && <Handle type="source" position={Position.Right} />}
    </div>
  )
})

const nodeTypes = { resource: GraphNode }

function buildTopology(resources: Resource[], today: string, t: Translator) {
  const edges: Edge[] = []
  const incoming = new Set<string>()
  const outgoing = new Set<string>()

  function connect(resource: Resource, target: string) {
    const color = `var(--${resource.kind}-edge)`
    incoming.add(target)
    outgoing.add(resource.id)
    edges.push({
      id: `${resource.id}:${target}`, source: resource.id, target, type: 'smoothstep',
      style: { stroke: color, strokeWidth: 1.5 },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 12, height: 12 },
    })
  }

  for (const resource of resources) {
    if (resource.kind === 'domain' && resource.projectId) connect(resource, resource.projectId)
    if (resource.kind === 'project') resource.databaseIds.forEach((id) => connect(resource, id))
    if (resource.kind === 'project' || resource.kind === 'database') {
      resource.subscriptionIds.forEach((id) => connect(resource, id))
    }
  }

  const nodes: ResourceNode[] = resourceKinds.flatMap((kind, column) => (
    resources.filter((resource) => resource.kind === kind).map((resource, row) => ({
      id: resource.id,
      type: 'resource',
      position: { x: column * 254, y: row * 110 },
      draggable: false,
      connectable: false,
      ariaLabel: t('Inspect {kind} {name}', { kind: t(kindLabels[kind].name).toLowerCase(), name: resource.name }),
      data: { resource, status: getStatus(resource, today), incoming: incoming.has(resource.id), outgoing: outgoing.has(resource.id) },
    }))
  ))
  return { nodes, edges }
}

function GraphControls() {
  const { t } = usePreferences()
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  return (
    <div className="graph-controls" aria-label={t('Graph controls')}>
      <button type="button" title={t('Zoom in')} aria-label={t('Zoom in')} onClick={() => void zoomIn({ duration: 160 })}><Plus size={17} /></button>
      <button type="button" title={t('Zoom out')} aria-label={t('Zoom out')} onClick={() => void zoomOut({ duration: 160 })}><Minus size={17} /></button>
      <button type="button" title={t('Fit view')} aria-label={t('Fit view')} onClick={() => void fitView({ padding: 0.12, duration: 200 })}><Maximize size={15} /></button>
    </div>
  )
}

export function Topology({ resources, today, mode, setMode, inspect, create }: {
  resources: Resource[]
  today: string
  mode: GraphMode
  setMode: (mode: GraphMode) => void
  inspect: (resource: Resource) => void
  create: (kind: ResourceKind) => void
}) {
  const { t, theme } = usePreferences()
  const { nodes, edges } = useMemo(() => buildTopology(resources, today, t), [resources, today, t])
  return (
    <section className="panel topology-panel" aria-labelledby="dependency-heading">
      <header className="panel-header topology-header">
        <div className="panel-heading"><Network size={17} aria-hidden /><h2 id="dependency-heading">{t('Dependency graph')}</h2><span className="panel-count mono">{t('{count} nodes', { count: nodes.length })} <span>·</span> {t('{count} links', { count: edges.length })}</span></div>
        <div className="segmented" aria-label={t('Topology view')}>
          <button type="button" aria-pressed={mode === 'graph'} onClick={() => setMode('graph')}><GitFork size={14} />{t('Graph')}</button>
          <button type="button" aria-pressed={mode === 'list'} onClick={() => setMode('list')}><List size={15} />{t('List')}</button>
        </div>
      </header>
      <div className="graph-legend" data-view={mode}>
        {resourceKinds.map((kind) => {
          const Icon = kindIcons[kind]
          return <div key={kind} data-kind={kind}><Icon size={15} aria-hidden /><span>{t(kindLabels[kind].graph)}</span><span className="legend-count mono">{resources.filter((item) => item.kind === kind).length}</span></div>
        })}
      </div>
      {nodes.length === 0 && (
        <div className="graph-empty">
          <EmptyState icon={<Network size={25} />} title={t('Your topology starts here')}>
            <p>{t('Add a resource to begin mapping your infrastructure.')}</p>
            <button type="button" className="button primary" onClick={() => create('domain')}><Plus size={15} />{t('Add a domain')}</button>
          </EmptyState>
        </div>
      )}
      {nodes.length > 0 && mode === 'graph' && (
        <div className="graph-viewport">
          <ReactFlowProvider>
            <ReactFlow<ResourceNode> key={nodes.map((node) => node.id).join(':')} nodes={nodes} edges={edges} nodeTypes={nodeTypes}
              onNodeClick={(_, node) => inspect(node.data.resource)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return
                const element = event.target as HTMLElement
                const selected = nodes.find((node) => node.id === element.closest<HTMLElement>('.react-flow__node')?.dataset.id)
                if (selected) { event.preventDefault(); inspect(selected.data.resource) }
              }}
              fitView fitViewOptions={{ padding: 0.115, maxZoom: 1.06 }} minZoom={0.1} maxZoom={2}
              nodesDraggable={false} nodesConnectable={false} edgesFocusable={false}
              panOnDrag zoomOnDoubleClick={false} colorMode={theme === 'light' ? 'light' : 'dark'}
              ariaLabelConfig={{
                'node.a11yDescription.default': t('Press Enter or Space to inspect a resource.'),
                'node.a11yDescription.keyboardDisabled': t('Press Enter or Space to inspect a resource.'),
                'edge.a11yDescription.default': t('Press Enter or Space to select a connection. Press Escape to clear the selection.'),
              }} proOptions={{ hideAttribution: true }}>
              <Background variant={BackgroundVariant.Dots} color="var(--grid-dot)" gap={19} size={1} />
              <GraphControls />
            </ReactFlow>
          </ReactFlowProvider>
          <div className="canvas-hint mono"><Crosshair size={12} /> {t('Drag to pan · Scroll to zoom')}</div>
        </div>
      )}
      {nodes.length > 0 && mode === 'list' && (
        <div className="topology-list">
          {resourceKinds.map((kind) => <TopologyListColumn key={kind} kind={kind} resources={resources} today={today} inspect={inspect} />)}
        </div>
      )}
    </section>
  )
}

function TopologyListColumn({ kind, resources, today, inspect }: {
  kind: ResourceKind
  resources: Resource[]
  today: string
  inspect: (resource: Resource) => void
}) {
  const { t } = usePreferences()
  const items = resources.filter((resource) => resource.kind === kind)
  return (
    <div className="topology-list-column" aria-label={t(kindLabels[kind].graph)}>
      <div className="mobile-category" data-kind={kind}>{t(kindLabels[kind].graph)}</div>
      {items.length === 0 && <p className="empty-inline">{t('No resources')}</p>}
      {items.map((resource) => (
        <button key={resource.id} className="topology-list-item" type="button" onClick={() => inspect(resource)}>
          <span className="mono">{resource.name}</span><ArrowUpRight size={14} /><Badge status={getStatus(resource, today)} />
        </button>
      ))}
    </div>
  )
}
