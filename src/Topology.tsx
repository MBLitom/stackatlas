import { memo, useMemo } from 'react'
import { Background, BackgroundVariant, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react'
import { ArrowUpRight, Crosshair, GitFork, List, Maximize, Minus, Network, Plus } from 'lucide-react'
import { getStatus, kindLabels, resourceKinds, resourceSubtitle, type Resource, type ResourceKind, type Status } from './model'
import { Badge, EmptyState, KindIcon, kindIcons } from './ui'

export type GraphMode = 'graph' | 'list'

type ResourceNode = Node<{ resource: Resource; status: Status; incoming: boolean; outgoing: boolean }, 'resource'>
const categoryColors = { domain: '#4f9d95', project: '#8476a9', database: '#577fbe', subscription: '#9f8055' }

const GraphNode = memo(function GraphNode({ data }: NodeProps<ResourceNode>) {
  const { resource, status, incoming, outgoing } = data
  return (
    <div className="graph-node" data-kind={resource.kind}>
      {incoming && <Handle type="target" position={Position.Left} />}
      <div className="node-title">
        <KindIcon kind={resource.kind} />
        <div className="min-w-0">
          <div className="node-name mono" title={resource.name}>{resource.name}</div>
          <div className="node-subtitle" title={resourceSubtitle(resource)}>{resourceSubtitle(resource)}</div>
        </div>
      </div>
      <Badge status={status} />
      {outgoing && <Handle type="source" position={Position.Right} />}
    </div>
  )
})

const nodeTypes = { resource: GraphNode }

function buildTopology(resources: Resource[], today: string) {
  const edges: Edge[] = []
  const incoming = new Set<string>()
  const outgoing = new Set<string>()

  function connect(resource: Resource, target: string) {
    const color = categoryColors[resource.kind]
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
      ariaLabel: `Inspect ${kindLabels[kind].name.toLowerCase()} ${resource.name}`,
      data: { resource, status: getStatus(resource, today), incoming: incoming.has(resource.id), outgoing: outgoing.has(resource.id) },
    }))
  ))
  return { nodes, edges }
}

function GraphControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  return (
    <div className="graph-controls" aria-label="Graph controls">
      <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => void zoomIn({ duration: 160 })}><Plus size={17} /></button>
      <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => void zoomOut({ duration: 160 })}><Minus size={17} /></button>
      <button type="button" title="Fit view" aria-label="Fit view" onClick={() => void fitView({ padding: 0.12, duration: 200 })}><Maximize size={15} /></button>
    </div>
  )
}

export function Topology({ resources, today, mode, setMode, inspect, loadDemo, create }: {
  resources: Resource[]
  today: string
  mode: GraphMode
  setMode: (mode: GraphMode) => void
  inspect: (resource: Resource) => void
  loadDemo: () => void
  create: (kind: ResourceKind) => void
}) {
  const { nodes, edges } = useMemo(() => buildTopology(resources, today), [resources, today])
  return (
    <section className="panel topology-panel" aria-labelledby="dependency-heading">
      <header className="panel-header topology-header">
        <div className="panel-heading"><Network size={17} aria-hidden /><h2 id="dependency-heading">Dependency graph</h2><span className="panel-count mono">{nodes.length} nodes <span>·</span> {edges.length} links</span></div>
        <div className="segmented" aria-label="Topology view">
          <button type="button" aria-pressed={mode === 'graph'} onClick={() => setMode('graph')}><GitFork size={14} />Graph</button>
          <button type="button" aria-pressed={mode === 'list'} onClick={() => setMode('list')}><List size={15} />List</button>
        </div>
      </header>
      <div className="graph-legend" data-view={mode}>
        {resourceKinds.map((kind) => {
          const Icon = kindIcons[kind]
          return <div key={kind} data-kind={kind}><Icon size={15} aria-hidden /><span>{kindLabels[kind].graph}</span><span className="legend-count mono">{resources.filter((item) => item.kind === kind).length}</span></div>
        })}
      </div>
      {nodes.length === 0 && (
        <div className="graph-empty">
          <EmptyState icon={<Network size={25} />} title="Your topology starts here">
            <p>Add a resource to begin mapping your infrastructure.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className="button primary" onClick={() => create('domain')}><Plus size={15} />Add a domain</button>
              <button type="button" className="button" onClick={loadDemo}>Load Demo Stack</button>
            </div>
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
              panOnDrag zoomOnDoubleClick={false} colorMode="dark" proOptions={{ hideAttribution: true }}>
              <Background variant={BackgroundVariant.Dots} color="#344454" gap={19} size={1} />
              <GraphControls />
            </ReactFlow>
          </ReactFlowProvider>
          <div className="canvas-hint mono"><Crosshair size={12} /> Drag to pan · Scroll to zoom</div>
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
  const items = resources.filter((resource) => resource.kind === kind)
  return (
    <div className="topology-list-column" aria-label={kindLabels[kind].graph}>
      <div className="mobile-category" data-kind={kind}>{kindLabels[kind].graph}</div>
      {items.length === 0 && <p className="empty-inline">No resources</p>}
      {items.map((resource) => (
        <button key={resource.id} className="topology-list-item" type="button" onClick={() => inspect(resource)}>
          <span className="mono">{resource.name}</span><ArrowUpRight size={14} /><Badge status={getStatus(resource, today)} />
        </button>
      ))}
    </div>
  )
}
