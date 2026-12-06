'use client';
import { useEffect } from 'react';
import { ReactFlow, Background, BaseEdge, getBezierPath, Handle, Position, useNodesState, type NodeProps, type EdgeProps, type Node, type Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Users, Globe, Network, Server, Database, Zap, Cloud, Layers, Braces, Cpu, Activity, Building2, Hash, MemoryStick, HardDrive, Calculator, UserRound, ClipboardList, ListChecks, Boxes, Share2, Bell, ShieldCheck, Gauge } from 'lucide-react';

const icons: Record<string, any> = { user:Users, dns:Globe, lb:Network, server:Server, db:Database, cache:Zap, cdn:Cloud, queue:Layers, nosql:Braces, worker:Cpu, tools:Activity, dc:Building2, hash:Hash, memory:MemoryStick, disk:HardDrive, calc:Calculator,
  person:UserRound, doc:ClipboardList, step:ListChecks, service:Boxes, graph:Share2, bell:Bell, shield:ShieldCheck, gauge:Gauge };
type D = { label:string; kind:string; dead:boolean; focus:boolean; hot:boolean };

function ArchNode({ data }: NodeProps) {
  const d = data as D; const Icon = icons[d.kind] ?? Server;
  const ring = d.hot ? 'border-bad ring-2 ring-bad/20' : d.focus ? 'border-accent ring-2 ring-accent/20' : 'border-line';
  return (
    <div className={`flex min-w-[120px] max-w-[170px] items-center gap-2 rounded-md border bg-white px-3 py-2 text-xs shadow-sm ${ring} ${d.dead ? 'border-dashed opacity-50' : ''}`}>
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <Icon size={18} className={d.dead ? 'text-bad' : d.hot ? 'text-bad' : 'text-accent'} />
      <div><div className="font-medium leading-tight">{d.label}</div>{d.dead && <div className="text-bad">offline</div>}</div>
      <Handle type="source" position={Position.Right} className="!opacity-0" />
    </div>
  );
}

function PulseEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, label, data }: EdgeProps) {
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  const d = data as { dead:boolean; load:number; hot:boolean };
  const count = d.dead ? 0 : Math.min(4, 1 + Math.floor(d.load / 2500));
  const dur = Math.max(0.9, 3.2 - d.load / 3000);
  const col = d.hot ? '#a0524a' : '#2f5d7c';
  return (<>
    <BaseEdge id={id} path={path} style={{ stroke: d.dead ? '#cfd5dc' : d.hot ? '#a0524a' : '#9fb0bf', strokeWidth:1.5, strokeDasharray: d.dead ? '4 4' : undefined }} />
    {Array.from({ length: count }).map((_, i) => (
      <circle key={i} r={3.5} fill={col}><animateMotion dur={`${dur}s`} begin={`-${((i * dur) / count).toFixed(2)}s`} repeatCount="indefinite" path={path} /></circle>
    ))}
    {label && <text x={lx} y={ly - 6} textAnchor="middle" fontSize={10} fill="#6b7785">{String(label)}</text>}
  </>);
}

const nodeTypes = { arch: ArchNode }; const edgeTypes = { pulse: PulseEdge };

export function Canvas({ nodes, edges, onNodeClick }: { nodes: Node[]; edges: Edge[]; onNodeClick?: (id: string) => void }) {
  const [rf, setRf, onChange] = useNodesState<Node>([]);
  useEffect(() => { setRf(prev => nodes.map(n => ({ ...n, position: prev.find(p => p.id === n.id)?.position ?? n.position }))); }, [nodes, setRf]);
  return (
    <ReactFlow nodes={rf} edges={edges} onNodesChange={onChange} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      onNodeClick={(_, n) => onNodeClick?.(n.id)} nodesConnectable={false} fitView fitViewOptions={{ padding: 0.2 }} minZoom={0.4} attributionPosition="bottom-right">
      <Background color="#dfe3e8" gap={22} />
    </ReactFlow>
  );
}
