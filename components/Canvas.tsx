'use client';
import { memo, useEffect } from 'react';
import { ReactFlow, Background, BaseEdge, getBezierPath, Handle, Position, useNodesState, type NodeProps, type EdgeProps, type Node, type Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Users, Globe, Network, Server, Database, Zap, Cloud, Layers, Braces, Cpu, Activity, Building2, Hash, MemoryStick, HardDrive, Calculator, UserRound, ClipboardList, ListChecks, Boxes, Share2, Bell, ShieldCheck, Gauge, Ban, Fingerprint, Clock, KeyRound, Filter, PaintBucket, Link2, Globe2, Diamond, Table2, CircleDot,
  FileText, FileCode2, Sprout, Split, Shuffle, Bot, Image, Eye, Bug, MonitorPlay,
  Smartphone, Laptop, Flame, MessageSquareText, Mail, ScrollText, ChartColumn, Circle, LayoutTemplate, MessageSquare, Inbox, Radio, Compass,
  Archive, Snowflake, Folder, Lock, Blocks, Shrink, Tablet, History, Copy,
  CaseLower, Search, Map as MapIcon, Languages, TrendingUp, Monitor,
  Tv, Film, Clapperboard, Upload, Workflow, Stamp, GitMerge } from 'lucide-react';
import { RING_PX, type RingSpec, type RingTone } from '@/content/types';

const icons: Record<string, any> = { user:Users, dns:Globe, lb:Network, server:Server, db:Database, cache:Zap, cdn:Cloud, queue:Layers, nosql:Braces, worker:Cpu, tools:Activity, dc:Building2, hash:Hash, memory:MemoryStick, disk:HardDrive, calc:Calculator,
  person:UserRound, doc:ClipboardList, step:ListChecks, service:Boxes, graph:Share2, bell:Bell, shield:ShieldCheck, gauge:Gauge, drop:Ban, id:Fingerprint, clock:Clock, key:KeyRound, filter:Filter, bucket:PaintBucket,
  link:Link2, site:Globe2, decision:Diamond, table:Table2, start:CircleDot,
  page:FileText, parser:FileCode2, seed:Sprout, router:Split, selector:Shuffle, bot:Bot, image:Image, eye:Eye, trap:Bug, render:MonitorPlay,
  phone:Smartphone, laptop:Laptop, apns:Cloud, fcm:Flame, smsgw:MessageSquareText, mailgw:Mail, log:ScrollText, analytics:ChartColumn, state:Circle, template:LayoutTemplate,
  chat:MessageSquare, inbox:Inbox, presence:Radio, discovery:Compass,
  storage:Archive, cold:Snowflake, folder:Folder, lock:Lock, block:Blocks, compress:Shrink, tablet:Tablet, versions:History, dup:Copy,
  trie:CaseLower, query:Search, map:MapIcon, lang:Languages, trend:TrendingUp, browser:Monitor,
  tv:Tv, film:Film, video:Clapperboard, upload:Upload, scheduler:Workflow, stamp:Stamp, merge:GitMerge };
type D = { label:string; kind:string; dead:boolean; focus:boolean; hot:boolean; ring?:RingSpec };

// ---------- Chapter 5: the hash ring, drawn like the book's figures ----------
const TONE: Record<RingTone, string> = { accent:'#2f5d7c', ink:'#1f2a37', soft:'#9fb0bf', good:'#4f7f6b', bad:'#a0524a' };
const C0 = RING_PX / 2, R = 128;
/** Point at fraction `at` of the ring, clockwise from the top (x0). */
const pt = (at:number, r:number) => [C0 + r * Math.sin(2 * Math.PI * at), C0 - r * Math.cos(2 * Math.PI * at)];
const span = (from:number, to:number) => ((to - from) % 1 + 1) % 1;
function arcPath(from:number, to:number, r:number) {
  const sp = span(from, to);
  if (sp === 0) { const [x, y] = pt(from, r); const [x2, y2] = pt(from + 0.5, r); return `M${x},${y} A${r},${r} 0 1 1 ${x2},${y2} A${r},${r} 0 1 1 ${x},${y}`; }
  const [x1, y1] = pt(from, r), [x2, y2] = pt(from + sp, r);
  return `M${x1},${y1} A${r},${r} 0 ${sp > 0.5 ? 1 : 0} 1 ${x2},${y2}`;
}
const RingFigure = memo(function RingFigure({ spec }: { spec:RingSpec }) {
  return (
    <svg width={RING_PX} height={RING_PX} viewBox={`0 0 ${RING_PX} ${RING_PX}`} role="img" aria-label="Hash ring" className="overflow-visible">
      <defs>{(Object.keys(TONE) as RingTone[]).map(t => <marker key={t} id={`ring-arrow-${t}`} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill={TONE[t]} /></marker>)}</defs>
      <circle cx={C0} cy={C0} r={R} fill="none" stroke="#6b7785" strokeWidth={2} />
      {spec.ends && <g fontSize={11} fill="#1f2a37"><line x1={C0} y1={C0 - R - 12} x2={C0} y2={C0 - R + 12} stroke="#1f2a37" strokeWidth={2} />
        <text x={C0 - 6} y={C0 - R - 16} textAnchor="end">xn</text><text x={C0 + 6} y={C0 - R - 16}>x0</text></g>}
      {spec.ticks?.map((t, i) => { const [x1, y1] = pt(t.at, R - 7), [x2, y2] = pt(t.at, R + 7); return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={TONE[t.tone]} strokeWidth={1.2} />; })}
      {spec.arcs?.map((a, i) => {
        const band = a.kind === 'band', r = band ? R + 15 : R - 24, sp = span(a.from, a.to);
        const pad = band || sp < 0.04 ? 0 : 0.012;
        const [lx, ly] = pt(a.from + sp / 2, band ? R + 32 : R - 40);
        return <g key={i}>
          <path d={arcPath(a.from + pad, a.to - pad, r)} fill="none" stroke={TONE[a.tone]} strokeWidth={band ? 7 : 2} strokeOpacity={band ? 0.55 : 1}
            strokeDasharray={a.dashed ? '5 4' : undefined} markerEnd={band ? undefined : `url(#ring-arrow-${a.tone})`} />
          {a.label && <text x={lx} y={ly} fontSize={10} fill={TONE[a.tone]} textAnchor="middle" dominantBaseline="middle">{a.label}</text>}
        </g>; })}
      {spec.dots?.map(d => { const [x, y] = pt(d.at, R); const long = d.label.length > 2; const r = long ? 15 : 12; const c = TONE[d.tone ?? 'accent'];
        return <g key={d.label + d.at}>
          {d.kind === 'key'
            ? <circle cx={x} cy={y} r={r} fill="#fff" stroke={c === TONE.accent ? '#1f2a37' : c} strokeWidth={2.5} />
            : <circle cx={x} cy={y} r={r} fill={d.dead ? '#fff' : c} stroke={d.dead ? '#a0524a' : c} strokeWidth={1.5} strokeDasharray={d.dead ? '3 2' : undefined} />}
          <text x={x} y={y} fontSize={long ? 7.5 : 9} textAnchor="middle" dominantBaseline="central" fill={d.kind === 'key' || d.dead ? '#1f2a37' : '#fff'}>{d.label}</text>
        </g>; })}
    </svg>);
});

function ArchNode({ data }: NodeProps) {
  const d = data as D; const Icon = icons[d.kind] ?? Server;
  if (d.kind === 'ring') return (
    <div style={{ width:RING_PX, height:RING_PX }}>
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <RingFigure spec={d.ring ?? {}} />
      <Handle type="source" position={Position.Right} className="!opacity-0" />
    </div>);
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
