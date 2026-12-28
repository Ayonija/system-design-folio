'use client';
// Chapter 16 sandbox widgets: decisions around databases. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts (CH16).
import type { ReactNode } from 'react';
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine, Cell } from 'recharts';
import type { Extra, E } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import {
  CH16, headroom, HEADROOM_BASE, runwayMonths, runwaySeries,
  type Cand, CH16_CRITS, CH16_CANDS, CH16_WEIGHTS, candScore, candCap, candCapSeries, CH16_SHINY_MAX_NODES,
  CH16_BENCH, CH16_BENCH_NODES, benchCap, benchStats, benchHistogram, benchSeries,
  type Lsm, LSM0, LSM_KEYS, lsmWrite, lsmFlush, lsmCompact, lsmGet, lsmLevelCap, lsmReadSeries,
  type Compaction, lsmAmp, lsmLevels, btreeWriteCap, lsmWriteCap, engineSeries, compactionBudget, compactionSeries, bloomFp,
  type Store16, type Mux, storeNs, redisInstance, REDIS_DEFAULT, CONN_STOPS, muxSeries, storeSeries16, coresSeries, usl,
  type Ds, dsSteps, dsCap, dsBaseMs, N_STOPS, dsSeries, skipSearch, bplusBuild, bplusSearch, invertedIndex, suffixTree, suffixFind, type SNode,
  rtree, rtreeQuery, type Pt16, hashHex,
  type ShopQ, type ShopIdx, type ShopJoin, type ShopStep, SHOPQ0, SHOPQ_BEST, SHOP_SINCE, SHOP_ORDERS, SHOP_CUSTOMERS, shopPlan, SQL_ROW_STOPS, CUSTOMERS, ORDERS, type Cell16,
  type Iso, ISO_NAMES, type Anomaly, ISO_ALLOWS, isoFactor, isoSeries, type Durab, commitMs,
  indexCost, indexSeries, fmt, fmtInt,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf', ink:'#1f2a37', line:'#dfe3e8', faint:'#cfd5dc', paper:'#f7f8fa' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

type V1 = 'headroom'|'fineprint'|'shootout'|'plan';
type V2 = 'path'|'engines'|'compact';
type V3 = 'memory'|'loop'|'cores'|'structs';
type V6 = 'atomic'|'consistent'|'isolation'|'durable';
type V7 = 'joins'|'constraints'|'aggregate'|'indexes'|'languages'|'checklist';
type Product = { id:number; name:string; price:number; stock:number };
type Msg = { ok:boolean; text:string } | null;
export type W16 = {
  v1:V1; buffer:boolean; compaction:boolean; gc:boolean; cache:boolean; hitPct:number; replicas:number; shards:number; wsGB:number; readPct:number;
  posture:'startup'|'bank'; cand:Cand; limits:boolean; nodes:number; patterns:number; bench:'a'|'b'; ready:number[];
  v2:V2; lsm:Lsm; key:string; getKey:string|null; memLimit:number; summary:boolean; bloom:boolean; ver:number; engine:'btree'|Compaction; strategy:Compaction; budget:number;
  v3:V3; store:Store16; dataGB:number; ramGB:number; connStop:number; mux:Mux; slowMs:number; instances:number;
  ds:Ds; nStop:number; skipT:number; hashKey:string; sstKey:string; bT:number; words:string; sufWord:string; sufPat:string; rx:number; ry:number; rs:number;
  q:ShopQ; step:number; rowsStop:number; aliasTry:boolean;
  v6:V6; aStep:number; failMid:boolean; noUndo:boolean; withdraw:number; iso:Iso; anomaly:Anomaly; contention:number; durab:Durab; repD:number; committed:number; crashed:boolean;
  v7:V7; join:'inner'|'left'|'right'|'full'; products:Product[]; pId:number; pName:string; pPrice:number; pStock:string; oPid:number; orders7:number[]; cMsg:Msg;
  having:number; rowsStop7:number; idxCount:number; read7:number; done:number[];
};
export const W16_0:W16 = {
  v1:'headroom', buffer:false, compaction:false, gc:false, cache:false, hitPct:80, replicas:0, shards:1, wsGB:CH16.wsGB, readPct:CH16.readPct,
  posture:'startup', cand:'nosql', limits:false, nodes:3, patterns:3, bench:'a', ready:[],
  v2:'path', lsm:LSM0, key:'apple', getKey:null, memLimit:3, summary:false, bloom:false, ver:1, engine:'leveled', strategy:'leveled', budget:90,
  v3:'memory', store:'mem', dataGB:CH16.redisDataGB, ramGB:CH16.redisRamGB, connStop:CONN_STOPS.indexOf(REDIS_DEFAULT.conns), mux:'epoll', slowMs:0, instances:1,
  ds:'hash', nStop:N_STOPS.indexOf(1e6), skipT:44, hashKey:'carol', sstKey:'lime', bT:55, words:'lsm tree', sufWord:'banana', sufPat:'ana', rx:40, ry:40, rs:30,
  q:SHOPQ0, step:0, rowsStop:SQL_ROW_STOPS.indexOf(100_000), aliasTry:false,
  v6:'atomic', aStep:0, failMid:false, noUndo:false, withdraw:100, iso:'rc', anomaly:'dirty', contention:CH16.contentionPct, durab:'replicated', repD:2, committed:0, crashed:false,
  v7:'joins', join:'inner', products:[{ id:1, name:'Keyboard', price:49, stock:12 }, { id:2, name:'Mouse', price:19, stock:0 }], pId:3, pName:'Monitor', pPrice:199, pStock:'', oPid:1, orders7:[], cMsg:null,
  having:10, rowsStop7:2, idxCount:1, read7:80, done:[],
};
type Setter = <K extends keyof W16>(k:K, v:W16[K]) => void;
type Args = { extra:Extra; w:W16; set:Setter; dead:string[]; load:number; jump:(x:Extra) => void };

// ---------- Small UI primitives, styled like the earlier chapters ----------

function Slider({ label, min, max, step = 1, value, onChange, show }: { label:string; min:number; max:number; step?:number; value:number; onChange:(v:number) => void; show:string }) {
  return <label className="flex items-center gap-3">{label} <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} className="accent-[#2f5d7c]" /><span className="min-w-16 tabular-nums">{show}</span></label>;
}
function Seg<T extends string|number>({ label, value, options, onChange }: { label:string; value:T; options:{ v:T; t:string }[]; onChange:(v:T) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}><span>{label}</span>
      {options.map(o => <button key={String(o.v)} aria-pressed={value === o.v} onClick={() => onChange(o.v)}
        className={`rounded border px-2.5 py-1 text-xs ${value === o.v ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{o.t}</button>)}
    </div>);
}
const Check = ({ label, value, onChange }: { label:string; value:boolean; onChange:(v:boolean) => void }) =>
  <label className="flex items-center gap-2"><input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} />{label}</label>;
const Text = ({ label, value, onChange, w = 'w-40' }: { label:string; value:string; onChange:(v:string) => void; w?:string }) =>
  <label className="flex min-w-0 items-center gap-2">{label} <input value={value} onChange={e => onChange(e.target.value)} spellCheck={false} className={`${w} rounded border border-line px-2 py-1 font-mono text-xs`} /></label>;
const Num = ({ label, value, onChange }: { label:string; value:number; onChange:(v:number) => void }) =>
  <label className="flex items-center gap-2">{label} <input type="number" value={value} onChange={e => onChange(+e.target.value || 0)} className="w-20 rounded border border-line px-2 py-1 text-xs" /></label>;
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Btn = ({ children, onClick, on, disabled }: { children:ReactNode; onClick:() => void; on?:boolean; disabled?:boolean }) =>
  <button onClick={onClick} aria-pressed={on} disabled={disabled} className={`rounded border px-2.5 py-1 text-xs disabled:opacity-30 ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{children}</button>;
const Tbl = ({ caption, head, rows, hi }: { caption?:string; head:string[]; rows:ReactNode[][]; hi?:(i:number) => 'good'|'bad'|'accent'|undefined }) =>
  <table className="w-full max-w-3xl border border-line text-left text-xs">{caption && <caption className="pb-1 text-left text-muted">{caption}</caption>}
    <thead><tr className="border-b border-line text-muted">{head.map(h => <th key={h} className="px-2 py-1 font-normal">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => { const t = hi?.(i); return <tr key={i} className={`border-b border-line last:border-0 ${t === 'good' ? 'bg-good/10' : t === 'bad' ? 'bg-bad/10' : t === 'accent' ? 'bg-accent/10' : ''}`}>{r.map((c, j) => <td key={j} className={`px-2 py-1 ${j > 0 ? 'tabular-nums' : ''}`}>{c}</td>)}</tr>; })}</tbody></table>;
const Code = ({ children }: { children:ReactNode }) => <pre className="max-w-3xl overflow-x-auto whitespace-pre-wrap rounded border border-line bg-paper px-3 py-2 font-mono text-xs leading-relaxed">{children}</pre>;
const Views = <T extends string>({ value, options, onChange }: { value:T; options:{ v:T; t:string }[]; onChange:(v:T) => void }) =>
  <div className="border-b border-line pb-3"><Seg label="View" value={value} options={options} onChange={onChange} /></div>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const kfmt = (v:number) => v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : `${fmt(v, 2)}`;
const ms = (v:number) => v >= 100 ? `${fmtInt(v)} ms` : `${fmt(v, 1)} ms`;
const qps = (v:number) => `${fmtInt(v)}/s`;
const cell = (v:Cell16) => v === null ? <span className="text-muted">NULL</span> : String(v);
/** Every node id of a stage, so a view can hide the ones it does not draw. */
const hideAllBut = (all:string[], show:string[]) => all.filter(id => !show.includes(id));
const edge = (s:string, t:string, label?:string):E => ({ id:`${s}-${t}`, source:s, target:t, label });

// ---------- Stage node lists (must match content/chapter16.ts) ----------
const ALL1 = ['app','cache','primary','rep1','rep2','rep3','sh2','sh3','sh4','rel','nosql','shiny','prod','ca','cb','q1','f1','f2','f3','f4','f5','f6','f7'];
const ALL2 = ['client','mem','l0','l1','l2','summary','bloom','compact','btree'];
const ALL3 = ['clients','epoll','loop','ram','disk','hash','skip','list', ...Array.from({ length:16 }, (_, k) => `r${k + 1}`)];
const ALL6 = ['app','tm','rules','locks','wal','primary','rep1','rep2'];

// =====================================================================================
// Stage 1 data
const READY = [
  { t:'The current database cannot be fixed by reading the manual and tuning knobs', node:'f1' },
  { t:'Cache, read replicas and sharding are tried or ruled out', node:'f2' },
  { t:'Shortlist: boring, battle-tested options with a market of experienced people', node:'f3' },
  { t:'Read the Limits page, the FAQ, the chat room and the GitHub issues', node:'f4' },
  { t:'Benchmarked with our own data and real access patterns', node:'f5' },
  { t:'Measured the p99 of everything, then pushed load until it broke', node:'f5' },
  { t:'Failed over a node, partitioned the network, re-sharded', node:'f5' },
  { t:'Wrote a detailed step-by-step migration plan', node:'f6' },
  { t:'Peers reviewed the plan thoroughly', node:'f6' },
  { t:'Migrated a small service first and learned from it', node:'f7' },
];

// Stage 4 data
const SKIP_KEYS = [3, 7, 12, 19, 25, 31, 38, 44, 52, 60, 67, 75];
const HASH_KEYS = ['alice', 'bob', 'carol', 'dave', 'erin', 'frank', 'grace', 'heidi', 'ivan'];
const BUCKETS = 8;
const SST_KEYS = ['apple', 'apricot', 'banana', 'cherry', 'date', 'fig', 'grape', 'guava', 'kiwi', 'lemon', 'lime', 'mango', 'melon', 'olive', 'peach', 'plum'];
const BKEYS = Array.from({ length:18 }, (_, k) => (k + 1) * 5);
const DOCS = ['Redis is fast because data lives in memory', 'Cassandra stores data in an LSM tree', 'Postgres and MySQL use a B tree', 'An LSM tree is fast for writes'];
const POIS:Pt16[] = [
  { name:'Cafe', x:12, y:18 }, { name:'Bakery', x:22, y:30 }, { name:'Park', x:8, y:44 }, { name:'Library', x:30, y:12 },
  { name:'Museum', x:18, y:70 }, { name:'School', x:34, y:62 }, { name:'Gym', x:10, y:86 }, { name:'Pool', x:40, y:80 },
  { name:'Station', x:58, y:20 }, { name:'Hotel', x:66, y:34 }, { name:'Bank', x:74, y:10 }, { name:'Clinic', x:88, y:28 },
  { name:'Market', x:60, y:64 }, { name:'Cinema', x:72, y:76 }, { name:'Stadium', x:86, y:58 }, { name:'Harbor', x:92, y:88 },
];
const DS_LIST:{ v:Ds; t:string; node:string; dbs:string[] }[] = [
  { v:'skip', t:'Skip list', node:'skip', dbs:['redis'] }, { v:'hash', t:'Hash index', node:'hash', dbs:['redis', 'all'] },
  { v:'sstable', t:'SSTable', node:'sstable', dbs:['cass'] }, { v:'lsm', t:'LSM tree', node:'lsmt', dbs:['cass'] },
  { v:'btree', t:'B+ tree', node:'btree', dbs:['mysql'] }, { v:'inverted', t:'Inverted index', node:'inverted', dbs:['es'] },
  { v:'suffix', t:'Suffix tree', node:'suffix', dbs:['text'] }, { v:'rtree', t:'R-tree', node:'rtree', dbs:['geo', 'es'] },
];
const DB_NAMES:Record<string, string> = { redis:'Redis', all:'Most databases', cass:'Cassandra, RocksDB, LevelDB', mysql:'MySQL, Postgres, Oracle', es:'Elasticsearch', text:'Text search engines', geo:'PostGIS, MongoDB' };

// Stage 7 data: orders per customer for the aggregate example ([7] 3:05: customers with more than 10 orders).
const AGG_COUNTS:[string, number][] = [['Alice', 14], ['Bob', 9], ['Chen', 21], ['Dana', 11], ['Emeka', 4], ['Farah', 0]];
const AGG = AGG_COUNTS.map(([name, n], ci) => { const amts = Array.from({ length:n }, (_, k) => 20 + ((ci * 53 + k * 37) % 180));
  return { name, n, sum:amts.reduce((a, b) => a + b, 0), min:n ? Math.min(...amts) : null, max:n ? Math.max(...amts) : null, avg:n ? amts.reduce((a, b) => a + b, 0) / n : null }; });
const TAKEAWAYS = [
  'Prove the current database cannot be saved: read the manual, tune knobs, add a cache, replicas or shards.',
  'Prefer boring, battle-tested databases with a hiring market; read the Limits page, not the brochure.',
  'NoSQL scale costs transactions, cross-entity queries and normalized data: know the price.',
  'Benchmark with your own data; judge by p99, push to breaking point, and test failover, partitions and re-sharding.',
  'Plan the migration in writing, get it reviewed, and migrate a small service first.',
  'LSM trees turn writes into sequential appends; compaction, summary tables and Bloom filters keep reads in check.',
  'Tune compaction above all: too little piles up SSTables, too much starves user writes.',
  'Redis is fast because it is in memory, single-threaded with epoll, and uses simple data structures.',
  'Run several Redis instances per server to use all cores, and avoid slow commands that block the loop.',
  'Match the structure to the query: hash for point lookups, B+ tree and skip list for ranges, inverted index for text, R-tree for space.',
  'SQL runs FROM, JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT: write sargable filters, index join columns, use covering indexes, sort small sets.',
  'ACID: atomicity rolls back, consistency enforces rules, isolation levels trade safety for speed, durability logs and replicates.',
  'Learn SQL by doing: keys and constraints, joins, aggregates, types, indexes and the four sublanguages.',
];
const REFS = [
  ['[1] How to choose the right database', 'https://youtu.be/kkeFE6iRfMM'], ['[2] The secret sauce behind NoSQL: LSM tree', 'https://youtu.be/I6jB0nM9SKU'],
  ['[3] Why is single-threaded Redis so fast?', 'https://youtu.be/5TRFpFBccQM'], ['[4] 8 key data structures that power modern databases', 'https://youtu.be/W_v05d_2RTo'],
  ['[5] Secret to optimizing SQL queries: understand the SQL execution order', 'https://youtu.be/BHwzDmr6d7s'], ['[6] ACID properties in databases with examples', 'https://youtu.be/GAe5oB742dw'],
  ['[7] Roadmap for learning SQL', 'https://youtu.be/yMqldbY2AAg'],
];

// =====================================================================================
// Drawings

/** Skip list: express lanes over a sorted linked list; the search path in accent. */
function SkipFig({ target }: { target:number }) {
  const r = skipSearch(SKIP_KEYS, target), colW = 56, rowH = 30, W = 40 + (SKIP_KEYS.length + 1) * colW, H = 30 + r.top * rowH;
  const x = (i:number) => 24 + (i + 1) * colW, y = (l:number) => 18 + (r.top - l) * rowH;
  const onPath = (l:number, i:number) => r.path.some(([pl, pi]) => pl === l && pi === i);
  return (
    <figure className="max-w-3xl">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Skip list search for ${target}`}>
        {Array.from({ length:r.top }, (_, k) => k + 1).map(l => { const cols = [-1, ...SKIP_KEYS.map((_, i) => i).filter(i => r.heights[i] >= l)];
          return <g key={l}>{cols.slice(1).map((c, j) => <line key={c} x1={x(cols[j]) + 18} x2={x(c) - 18} y1={y(l) + 10} y2={y(l) + 10} stroke={onPath(l, c) && onPath(l, cols[j]) ? C.accent : C.soft} strokeWidth={onPath(l, c) && onPath(l, cols[j]) ? 2.2 : 1} />)}
            {cols.map(c => <g key={c}><rect x={x(c) - 18} y={y(l)} width={36} height={20} rx={3} fill={onPath(l, c) ? '#e6edf2' : '#fff'} stroke={onPath(l, c) ? C.accent : C.line} />
              <text x={x(c)} y={y(l) + 14} textAnchor="middle" fontSize={10} fill={C.ink}>{c < 0 ? 'head' : SKIP_KEYS[c]}</text></g>)}
            <text x={6} y={y(l) + 14} fontSize={9} fill={C.muted}>L{l}</text></g>; })}
      </svg>
      <figcaption className="text-xs text-muted">Skip list search for {target}: {r.cmp} comparisons along the express lanes, against {r.linear} by walking the bottom list. {r.found ? 'Found.' : 'Not in the list: the search stops at the largest key below it.'}</figcaption>
    </figure>);
}

/** B+ tree: keys only inside, data in linked leaves; the root-to-leaf path in accent. */
function BplusFig({ target }: { target:number }) {
  const lv = bplusBuild(BKEYS), { path, found } = bplusSearch(lv, target), leafN = lv[lv.length - 1].length, slot = 112, W = leafN * slot + 20, H = lv.length * 70 + 10;
  const xs:number[][] = lv.map(() => []); xs[lv.length - 1] = lv[lv.length - 1].map((_, i) => 10 + slot / 2 + i * slot);
  for (let l = lv.length - 2; l >= 0; l--) xs[l] = lv[l].map(nd => nd.kids.reduce((a, k) => a + xs[l + 1][k], 0) / nd.kids.length);
  const bw = (k:number) => Math.max(36, k * 26 + 10);
  return (
    <figure className="max-w-3xl">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`B+ tree search for ${target}`}>
        {lv.map((nodes, l) => nodes.map((nd, i) => nd.kids.map(k => <line key={`${l}-${i}-${k}`} x1={xs[l][i]} y1={l * 70 + 34} x2={xs[l + 1][k]} y2={(l + 1) * 70 + 10} stroke={path[l] === i && path[l + 1] === k ? C.accent : C.soft} strokeWidth={path[l] === i && path[l + 1] === k ? 2.2 : 1} />)))}
        {lv[lv.length - 1].slice(1).map((_, i) => <line key={`ll${i}`} x1={xs[lv.length - 1][i] + bw(3) / 2} x2={xs[lv.length - 1][i + 1] - bw(3) / 2} y1={(lv.length - 1) * 70 + 22} y2={(lv.length - 1) * 70 + 22} stroke={C.muted} strokeDasharray="3 3" />)}
        {lv.map((nodes, l) => nodes.map((nd, i) => { const on = path[l] === i, leaf = l === lv.length - 1, w = bw(nd.keys.length || 1);
          return <g key={`${l}-${i}`}><rect x={xs[l][i] - w / 2} y={l * 70 + 10} width={w} height={24} rx={3} fill={on ? '#e6edf2' : leaf ? C.paper : '#fff'} stroke={on ? C.accent : C.line} />
            <text x={xs[l][i]} y={l * 70 + 26} textAnchor="middle" fontSize={10} fill={C.ink}>{nd.keys.map(k => leaf && on && k === target ? `[${k}]` : k).join('  ')}</text></g>; }))}
      </svg>
      <figcaption className="text-xs text-muted">B+ tree with {BKEYS.length} keys: internal nodes hold keys only, leaves hold the data and link to the next leaf for range scans. Search for {target} visits {path.length} nodes. {found ? 'Found in the leaf.' : 'Not present: the leaf shows where it would go.'}</figcaption>
    </figure>);
}

/** Suffix tree of word$: edges carry substrings, leaves carry the suffix start. Matched path in accent. */
function SuffixFig({ word, pat }: { word:string; pat:string }) {
  const root = suffixTree(word), r = suffixFind(root, pat);
  const pos = new Map<SNode, { x:number; y:number }>(); let leaf = 0, depth = 0;
  const lay = (nd:SNode, d:number):number => { depth = Math.max(depth, d); if (!nd.kids.length) { const x = 30 + leaf++ * 54; pos.set(nd, { x, y:20 + d * 56 }); return x; }
    const xs = nd.kids.map(k => lay(k, d + 1)); const x = (xs[0] + xs[xs.length - 1]) / 2; pos.set(nd, { x, y:20 + d * 56 }); return x; };
  lay(root, 0); const W = Math.max(200, leaf * 54 + 20), H = depth * 56 + 50; const on = new Set(r.ok ? r.path : []);
  const lines:ReactNode[] = []; const nodes:ReactNode[] = [];
  const walk = (nd:SNode) => { const p = pos.get(nd)!; nd.kids.forEach((k, i) => { const q = pos.get(k)!, hot = on.has(k);
    lines.push(<g key={`${p.x}-${q.x}-${i}-${k.edge}`}><line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={hot ? C.accent : C.soft} strokeWidth={hot ? 2.2 : 1} />
      <text x={p.x + (q.x - p.x) * 0.62 + 5} y={p.y + (q.y - p.y) * 0.62} fontSize={10} fill={hot ? C.accent : C.muted} fontFamily="monospace">{k.edge}</text></g>); walk(k); });
    nodes.push(<g key={`n${p.x}-${p.y}`}>{nd.leaf !== undefined
      ? <><rect x={p.x - 11} y={p.y - 9} width={22} height={18} rx={3} fill={r.hits.includes(nd.leaf) ? C.good : '#fff'} stroke={r.hits.includes(nd.leaf) ? C.good : C.line} /><text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={10} fill={r.hits.includes(nd.leaf) ? '#fff' : C.ink}>{nd.leaf}</text></>
      : <circle cx={p.x} cy={p.y} r={5} fill={on.has(nd) || nd === root ? C.accent : '#fff'} stroke={C.accent} />}</g>); };
  walk(root);
  return (
    <figure className="max-w-3xl overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth:Math.min(W, 760) }} className="w-full" role="img" aria-label={`Suffix tree of ${word}`}>{lines}{nodes}</svg>
      <figcaption className="text-xs text-muted">Suffix tree of “{word}$”: every suffix is a root-to-leaf path; a leaf’s number is where that suffix starts. “{pat}” {r.ok && pat ? `walks ${r.path.length - 1} edge${r.path.length === 2 ? '' : 's'} and occurs at position${r.hits.length === 1 ? '' : 's'} ${r.hits.join(', ')}` : 'does not occur'}.</figcaption>
    </figure>);
}

/** R-tree over points of interest: parent and leaf rectangles; the query window prunes what it does not touch. */
function RtreeFig({ x, y, s }: { x:number; y:number; s:number }) {
  const t = rtree(POIS), win = { x0:x, y0:y, x1:Math.min(100, x + s), y1:Math.min(100, y + s) }, q = rtreeQuery(t, win), k = 3;
  const vis = (b:{ x0:number; y0:number; x1:number; y1:number }) => q.visited.some(v => v === b);
  return (
    <figure className="max-w-md">
      <svg viewBox="-6 -6 312 312" className="w-full" role="img" aria-label="R-tree with a query window">
        <rect x={0} y={0} width={300} height={300} fill={C.paper} stroke={C.line} />
        {t.map((p, i) => <g key={i}><rect x={p.box.x0 * k - 6} y={p.box.y0 * k - 6} width={(p.box.x1 - p.box.x0) * k + 12} height={(p.box.y1 - p.box.y0) * k + 12} fill="none" stroke={vis(p.box) ? C.accent : C.faint} strokeWidth={1.6} strokeDasharray="6 3" />
          {p.leaves.map((l, j) => <rect key={j} x={l.box.x0 * k - 3} y={l.box.y0 * k - 3} width={(l.box.x1 - l.box.x0) * k + 6} height={(l.box.y1 - l.box.y0) * k + 6} fill={vis(l.box) ? '#e6edf2' : 'none'} stroke={vis(l.box) ? C.accent : C.soft} />)}</g>)}
        <rect x={win.x0 * k} y={win.y0 * k} width={(win.x1 - win.x0) * k} height={(win.y1 - win.y0) * k} fill="rgba(79,127,107,0.12)" stroke={C.good} strokeWidth={2} />
        {POIS.map(p => { const hit = q.hits.includes(p.name); return <g key={p.name}><circle cx={p.x * k} cy={p.y * k} r={4} fill={hit ? C.good : C.ink} /><text x={p.x * k + 6} y={p.y * k + 3} fontSize={9} fill={hit ? C.good : C.muted}>{p.name}</text></g>; })}
      </svg>
      <figcaption className="text-xs text-muted">Dashed: the two parent rectangles; solid: four leaf rectangles; green: the query window. Rectangles it misses are skipped with everything inside.</figcaption>
    </figure>);
}

/** Written order against execution order of the example query ([5]). */
function OrderFig({ current }: { current:string }) {
  const written = ['SELECT', 'FROM', 'JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT'];
  const exec = ['FROM', 'JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'SELECT', 'ORDER BY', 'LIMIT'];
  const y = (i:number) => 30 + i * 24;
  return (
    <figure className="w-72">
      <svg viewBox="0 0 300 226" className="w-full" role="img" aria-label="Written order against execution order">
        <text x={50} y={14} fontSize={11} textAnchor="middle" fill={C.muted}>As written</text><text x={250} y={14} fontSize={11} textAnchor="middle" fill={C.muted}>As executed</text>
        {written.map((c, i) => { const j = exec.indexOf(c), on = c === current;
          return <g key={c}><line x1={92} y1={y(i) - 4} x2={208} y2={y(j) - 4} stroke={on ? C.accent : C.faint} strokeWidth={on ? 2.2 : 1} />
            <rect x={8} y={y(i) - 16} width={84} height={20} rx={3} fill={on ? '#e6edf2' : '#fff'} stroke={on ? C.accent : C.line} /><text x={50} y={y(i) - 2} fontSize={10} textAnchor="middle" fill={C.ink} fontFamily="monospace">{c}</text></g>; })}
        {exec.map((c, j) => { const on = c === current; return <g key={c}><rect x={208} y={y(j) - 16} width={84} height={20} rx={3} fill={on ? C.accent : '#fff'} stroke={on ? C.accent : C.line} />
          <text x={250} y={y(j) - 2} fontSize={10} textAnchor="middle" fill={on ? '#fff' : C.ink} fontFamily="monospace">{j + 1}. {c}</text></g>; })}
      </svg>
    </figure>);
}

/** Two transactions on a timeline (dirty, non-repeatable and phantom reads, [6] 2:20–3:39). */
function IsoFig({ steps }: { steps:{ t:1|2; text:string; tone?:'good'|'bad' }[] }) {
  const W = 760, colW = (W - 60) / steps.length;
  return (
    <figure className="max-w-3xl">
      <svg viewBox={`0 0 ${W} 120`} className="w-full" role="img" aria-label="Two transactions over time">
        <text x={4} y={38} fontSize={11} fill={C.ink}>T1</text><text x={4} y={94} fontSize={11} fill={C.ink}>T2</text>
        <line x1={40} x2={W - 4} y1={34} y2={34} stroke={C.line} /><line x1={40} x2={W - 4} y1={90} y2={90} stroke={C.line} />
        {steps.map((s, i) => { const x = 44 + i * colW, yy = s.t === 1 ? 14 : 70, col = s.tone === 'bad' ? C.bad : s.tone === 'good' ? C.good : C.accent;
          return <g key={i}><rect x={x} y={yy} width={colW - 8} height={40} rx={4} fill="#fff" stroke={col} strokeWidth={s.tone ? 2 : 1} />
            {s.text.split('\n').map((ln, k) => <text key={k} x={x + (colW - 8) / 2} y={yy + 17 + k * 13} fontSize={10} textAnchor="middle" fill={col === C.accent ? C.ink : col}>{ln}</text>)}</g>; })}
        <text x={W - 6} y={116} fontSize={10} textAnchor="end" fill={C.muted}>time →</text>
      </svg>
    </figure>);
}

/** Venn diagram of the four join types ([7] 1:36). */
function JoinVenn({ kind }: { kind:'inner'|'left'|'right'|'full' }) {
  const fillL = kind === 'left' || kind === 'full', fillR = kind === 'right' || kind === 'full';
  return (
    <svg viewBox="0 0 220 120" className="w-48" role="img" aria-label={`${kind} join`}>
      <defs><clipPath id="vennL"><circle cx={80} cy={60} r={48} /></clipPath></defs>
      <circle cx={80} cy={60} r={48} fill={fillL ? 'rgba(47,93,124,0.25)' : 'none'} stroke={C.accent} />
      <circle cx={140} cy={60} r={48} fill={fillR ? 'rgba(47,93,124,0.25)' : 'none'} stroke={C.accent} />
      <circle cx={140} cy={60} r={48} clipPath="url(#vennL)" fill={fillL && fillR ? 'rgba(47,93,124,0.0)' : 'rgba(47,93,124,0.35)'} />
      <text x={50} y={64} fontSize={10} fill={C.ink}>customers</text><text x={150} y={64} fontSize={10} fill={C.ink}>orders</text>
    </svg>);
}

/** Redis event loop: sockets, the multiplexer, one thread and its timeline ([3] 1:39–2:25). */
function LoopFig({ mux, slowMs }: { mux:Mux; slowMs:number }) {
  const ready = [1, 4, 6], socks = 8;
  return (
    <figure className="max-w-3xl">
      <svg viewBox="0 0 760 190" className="w-full" role="img" aria-label="Event loop">
        {Array.from({ length:socks }, (_, i) => { const r = ready.includes(i), y = 10 + i * 21, scanned = mux !== 'epoll' || r;
          return <g key={i}><rect x={10} y={y} width={70} height={16} rx={3} fill={r ? '#e6edf2' : '#fff'} stroke={r ? C.accent : C.line} /><text x={45} y={y + 12} fontSize={9} textAnchor="middle" fill={C.ink}>socket {i + 1}{r ? ' · ready' : ''}</text>
            <line x1={80} y1={y + 8} x2={170} y2={95} stroke={scanned ? (r ? C.accent : C.bad) : C.faint} strokeWidth={r ? 1.6 : 1} strokeDasharray={scanned && !r ? '3 3' : undefined} /></g>; })}
        <rect x={170} y={75} width={110} height={40} rx={5} fill="#fff" stroke={C.accent} /><text x={225} y={92} fontSize={11} textAnchor="middle" fill={C.ink}>{mux}</text>
        <text x={225} y={106} fontSize={9} textAnchor="middle" fill={C.muted}>{mux === 'epoll' ? 'returns only ready sockets' : `checks all ${socks} every wakeup`}</text>
        <line x1={280} y1={95} x2={320} y2={95} stroke={C.accent} /><rect x={320} y={75} width={90} height={40} rx={5} fill="#fff" stroke={C.accent} /><text x={365} y={99} fontSize={11} textAnchor="middle" fill={C.ink}>one thread</text>
        <line x1={410} y1={95} x2={430} y2={95} stroke={C.accent} />
        {(() => { const out:ReactNode[] = []; let x = 430; for (let i = 0; i < 12; i++) { const slow = slowMs > 0 && i === 3, w = slow ? Math.min(150, 40 + slowMs * 1.2) : 22, waiting = slowMs > 0 && i > 3 && i < 7;
          out.push(<g key={i}><rect x={x} y={80} width={w - 2} height={30} rx={2} fill={slow ? C.bad : waiting ? '#f3e7e5' : '#e6edf2'} stroke={slow ? C.bad : C.line} />
            {slow && <text x={x + w / 2} y={99} fontSize={9} textAnchor="middle" fill="#fff">slow: {slowMs} ms</text>}</g>); x += w; if (x > 740) break; } return out; })()}
        <text x={430} y={130} fontSize={10} fill={C.muted}>Commands run one at a time, each in microseconds.{slowMs > 0 ? ' Everything queued behind the slow one waits.' : ''}</text>
      </svg>
    </figure>);
}

/** Toy LSM: memtable and levels, with the tables the last read touched. */
function LsmFig({ t, memLimit, read }: { t:Lsm; memLimit:number; read:ReturnType<typeof lsmGet> | null }) {
  const touched = (where:string) => read?.steps.find(s => s.where === where);
  const tbl = (title:string, rows:[string, string|null][], tone?:'read'|'skip'|'hit') => (
    <div className={`min-w-[96px] rounded border text-[11px] ${tone === 'hit' ? 'border-good ring-2 ring-good/20' : tone === 'read' ? 'border-accent ring-2 ring-accent/20' : tone === 'skip' ? 'border-dashed border-line opacity-60' : 'border-line'}`}>
      <div className="border-b border-line bg-paper px-2 py-0.5 text-muted">{title}</div>
      <ul className="px-2 py-1 font-mono">{rows.length ? rows.map(([k, v]) => <li key={k}>{k} <span className={v === null ? 'text-bad' : 'text-muted'}>{v === null ? 'tombstone' : v}</span></li>) : <li className="text-muted">empty</li>}</ul>
    </div>);
  const tone = (where:string) => { const s = touched(where); return !s ? undefined : s.outcome === 'found' || s.outcome === 'tombstone' ? 'hit' as const : s.blocks > 0 ? 'read' as const : 'skip' as const; };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start gap-3"><span className="w-20 pt-1 text-xs text-muted">Memory</span>{tbl(`Memtable (${t.mem.length}/${memLimit})`, t.mem, tone('Memtable'))}</div>
      {t.levels.map((lvl, i) => <div key={i} className="flex flex-wrap items-start gap-3"><span className="w-20 pt-1 text-xs text-muted">Level {i}{i > 0 ? ` (≤ ${lsmLevelCap(i, memLimit)} keys)` : ''}</span>
        {lvl.length ? lvl.map(s => <div key={s.id}>{tbl(`SSTable ${s.id}`, s.rows, tone(`L${i} · SSTable ${s.id}`))}</div>) : <span className="pt-1 text-xs text-muted">empty</span>}</div>)}
    </div>);
}

// =====================================================================================

export function chapter16Sandbox(a: Args): Sandbox | null {
  const box = render16(a);
  if (!box) return null;
  const w = a.w, view = a.extra === 'db-choose' ? w.v1 : a.extra === 'db-lsm' ? w.v2 : a.extra === 'db-redis' ? `${w.v3}${w.v3 === 'cores' ? Math.ceil(w.instances / 4) : ''}` : a.extra === 'db-acid' ? w.v6 : '';
  return { ...box, canvasKey:view };
}

function render16({ extra, w, set, dead, load, jump }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);

  switch (extra) {
  // ---------------------------------------------------------------- Stage 1
  case 'db-choose': {
    const repAlive = Array.from({ length:w.replicas }, (_, k) => `rep${k + 1}`).filter(alive).length;
    const cacheOn = w.cache && alive('cache');
    const h = headroom({ load, readPct:w.readPct, ramGB:CH16.ramGB, wsGB:w.wsGB, buffer:w.buffer, compaction:w.compaction, gc:w.gc, cache:cacheOn, hitPct:w.hitPct, replicas:repAlive, shards:w.shards });
    const h0 = headroom({ ...HEADROOM_BASE(load), wsGB:w.wsGB, readPct:w.readPct });
    const views = <Views value={w.v1} onChange={v => set('v1', v)} options={[{ v:'headroom', t:'1. Headroom first' }, { v:'fineprint', t:'2. Read the fine print' }, { v:'shootout', t:'3. Shoot-out' }, { v:'plan', t:'4. Plan the migration' }]} />;

    if (w.v1 === 'headroom') {
      const show = ['app', 'primary', ...(w.cache ? ['cache'] : []), ...Array.from({ length:w.replicas }, (_, k) => `rep${k + 1}`), ...Array.from({ length:w.shards - 1 }, (_, k) => `sh${k + 2}`)];
      const before = runwayMonths(load, h0.cap), after = runwayMonths(load, h.cap);
      const kill:Record<string, [boolean, string]> = { primary:[true, 'The primary is down: every write fails. Promote a read replica to primary (add one first if there is none), then repoint the application.'] };
      if (w.cache) kill.cache = [false, 'Every read now reaches the database: capacity falls back to what the database alone can carry. Restore it, or the runway shrinks at once.'];
      for (let k = 1; k <= w.replicas; k++) kill[`rep${k}`] = [false, `Replica ${k} is gone: its reads move to the primary and the other replicas. Capacity drops; add a replica back before the peak.`];
      const edges = [edge('app', w.cache ? 'cache' : 'primary', w.cache ? 'reads' : 'reads + writes'), ...(w.cache ? [edge('cache', 'primary', 'misses'), edge('app', 'primary', 'writes')] : []),
        ...Array.from({ length:w.replicas }, (_, k) => edge('primary', `rep${k + 1}`, 'replicate')), ...Array.from({ length:w.shards - 1 }, (_, k) => edge('app', `sh${k + 2}`, 'by key'))];
      return {
        panel:<div className="space-y-3">{views}
          <Row><Slider label="Working set" min={16} max={96} step={4} value={w.wsGB} onChange={v => set('wsGB', v)} show={`${w.wsGB} GB`} /><span className="text-muted">RAM {CH16.ramGB} GB, buffer pool {fmt(h.pool, 0)} GB</span>
            <Slider label="Reads" min={50} max={95} step={5} value={w.readPct} onChange={v => set('readPct', v)} show={`${w.readPct}%`} /></Row>
          <Row><span className="text-muted">Knobs from the manual:</span><Check label="Working set memory 50% → 75% of RAM" value={w.buffer} onChange={v => set('buffer', v)} />
            <Check label="Better compaction strategy" value={w.compaction} onChange={v => set('compaction', v)} /><Check label="Tune garbage collection" value={w.gc} onChange={v => set('gc', v)} /></Row>
          <Row><span className="text-muted">Application fixes:</span><Check label="Cache in front" value={w.cache} onChange={v => set('cache', v)} />
            {w.cache && <Slider label="Hit rate" min={0} max={95} step={5} value={w.hitPct} onChange={v => set('hitPct', v)} show={`${w.hitPct}%`} />}
            <Slider label="Read replicas" min={0} max={3} value={w.replicas} onChange={v => set('replicas', v)} show={`${w.replicas}`} />
            <Slider label="Shards" min={1} max={4} value={w.shards} onChange={v => set('shards', v)} show={`${w.shards}`} /></Row>
          <Line1 tone={h.memHit < 1 - CH16.p95Miss ? 'bad' : 'good'}>{fmt(h.memHit * 100, 0)}% of the working set fits in memory. {h.memHit < 1 - CH16.p95Miss
            ? `More than ${CH16.p95Miss * 100}% of queries go to disk, so the p95 is disk time: ${ms(h.p95Ms)}. This is “breaking at the seams”.` : `The p95 stays at memory speed: ${ms(h.p95Ms)}.`}</Line1>
          <Line1 tone={after > before ? 'good' : undefined}>Runway at {CH16.growthPct}% growth a month: {before > 0 ? `${fmt(before)} months` : 'none, already over capacity'} as it stands, {after > 0 ? `${fmt(after)} months` : 'none'} with these changes. Migrating usually takes longer than we think, so every month counts.</Line1>
        </div>,
        chartTitle:`Traffic growing ${CH16.growthPct}% a month against capacity (queries/s)`,
        chart:<LineChart data={runwaySeries(load, h0.cap, h.cap)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} label={{ value:'Months', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
          <Line name="Traffic" dataKey="traffic" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Capacity untuned" dataKey="before" stroke={C.bad} strokeDasharray="5 4" dot={false} isAnimationActive={false} /><Line name="With fixes" dataKey="after" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
        metrics:[{ k:'In memory', v:`${fmt(h.memHit * 100, 0)}%`, tone:h.memHit >= 1 - CH16.p95Miss ? 'good' : 'bad' }, { k:'p95', v:ms(h.p95Ms), tone:h.p95Ms > 3 * CH16.memQueryMs * CH16.diskPenalty ? 'bad' : undefined },
          { k:'Runway', v:after > 0 ? `${fmt(after)} months` : 'none', tone:after >= 12 ? 'good' : 'bad' }],
        capRps:h.cap, baseMs:h.baseMs, hide:hideAllBut(ALL1, show), edges, kill, focus:['primary'], hot:load > h.cap ? ['primary'] : [],
        overrides:{ primary:{ label:w.shards > 1 ? 'Primary (shard 1)' : 'Current database (primary)' } },
        figure:'Diagram: buy headroom before migrating [1]',
        note:`Capacity: CH16.dbQps (${fmtInt(CH16.dbQps)} q/s) ÷ (memory share + disk share × CH16.diskPenalty ${CH16.diskPenalty}) × knob gains (compaction +${CH16.compactionGain * 100}%, GC +${CH16.gcGain * 100}%, assumptions); writes go to every replica, cache misses split across primary and replicas, shards divide both. Base latency: CH16.memQueryMs × that cost.`,
      };
    }

    if (w.v1 === 'fineprint') {
      const r = w.readPct / 100, raw = candCap(w.cand, w.nodes, w.limits, w.readPct);
      const cap = w.cand === 'nosql' ? raw / (r + (1 - r) * w.patterns) : raw;
      const d = CH16_CANDS[w.cand];
      return {
        panel:<div className="space-y-3">{views}
          <Row><Seg label="Industry" value={w.posture} options={[{ v:'startup' as const, t:'Fast-growing startup' }, { v:'bank' as const, t:'Banking and finance' }]} onChange={v => set('posture', v)} />
            <Check label="Read the Limits page, FAQ and GitHub issues" value={w.limits} onChange={v => set('limits', v)} /></Row>
          <Tbl caption={`Illustrative scores, 0–5, weighted for ${w.posture === 'bank' ? 'a conservative bank' : 'a startup'}`} head={['Criterion (weight)', ...(['rel', 'nosql', 'shiny'] as Cand[]).map(c => CH16_CANDS[c].name)]}
            rows={[...CH16_CRITS.map(k => [`${k.name} (×${CH16_WEIGHTS[w.posture][k.id]})`, ...(['rel', 'nosql', 'shiny'] as Cand[]).map(c => { const s = k.id === 'scale' && w.limits ? CH16_CANDS[c].scaleFine : CH16_CANDS[c].scores[k.id];
              return <span key={c} className={k.id === 'scale' && w.limits && s < CH16_CANDS[c].scores.scale ? 'text-bad' : ''}>{s}{k.id === 'scale' && w.limits && s < CH16_CANDS[c].scores.scale ? ` (claimed ${CH16_CANDS[c].scores.scale})` : ''}</span>; })]),
              ['Weighted score', ...(['rel', 'nosql', 'shiny'] as Cand[]).map(c => <b key={c}>{candScore(c, w.posture, w.limits)}/100</b>)]]} />
          <Row><Seg label="Benchmark" value={w.cand} options={(['rel', 'nosql', 'shiny'] as Cand[]).map(c => ({ v:c, t:CH16_CANDS[c].name }))} onChange={v => set('cand', v)} />
            <Slider label="Nodes" min={1} max={12} value={w.nodes} onChange={v => set('nodes', v)} show={`${w.nodes}`} />
            {w.cand === 'nosql' && <Slider label="Access patterns" min={1} max={6} value={w.patterns} onChange={v => set('patterns', v)} show={`${w.patterns}`} />}</Row>
          <Line1>Brochure: “{d.claim}”</Line1>
          {w.limits ? <ul className="space-y-1">{d.fine.map(f => <li key={f} className="border-l-2 border-bad pl-3">{f}</li>)}</ul> : <Line1 tone="bad">The fine print is hidden until you read the Limits page. The fancier the claim, the longer the disclaimers.</Line1>}
          {w.cand === 'nosql' && <Line1 tone={w.patterns > 1 ? 'bad' : undefined}>Denormalized: each record is stored in {w.patterns} collection{w.patterns > 1 ? 's' : ''}, one per access pattern, so every update is {w.patterns} writes and the data takes {w.patterns}× the space. A relational design stores it once and joins.</Line1>}
        </div>,
        chartTitle:'Capacity against nodes (queries/s)',
        chart:<LineChart data={candCapSeries(w.limits)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="nodes" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
          <Line name="Relational (reads scale out)" dataKey="rel" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Mature NoSQL" dataKey="nosql" stroke={C.good} dot={false} isAnimationActive={false} />
          <Line name={w.limits ? `New and shiny (capped at ${CH16_SHINY_MAX_NODES} nodes)` : 'New and shiny (brochure)'} dataKey="shiny" stroke={C.bad} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          <ReferenceLine y={load} stroke={C.muted} strokeDasharray="3 3" /></LineChart>,
        metrics:[{ k:'Score', v:`${candScore(w.cand, w.posture, w.limits)}/100` }, ...(w.cand === 'nosql' ? [{ k:'Writes per update', v:`${w.patterns}`, tone:w.patterns > 1 ? 'bad' as const : undefined }] : [])],
        capRps:cap, baseMs:CH16.memQueryMs, hide:hideAllBut(ALL1, ['app', 'rel', 'nosql', 'shiny']), edges:[edge('app', w.cand, 'benchmark')], focus:[w.cand], hot:load > cap ? [w.cand] : [], kill:{},
        figure:'Diagram: three candidates, one shortlist [1]',
        note:`Scores and weights are illustrative (CH16_CANDS, CH16_WEIGHTS). Relational: one write primary, reads spread on replicas (CH16.dbQps per node); NoSQL: 90% scaling efficiency, then divided by the writes per update; the new database is capped at ${CH16_SHINY_MAX_NODES} nodes by its Limits page (illustrative).`,
      };
    }

    if (w.v1 === 'shootout') {
      const deadA = dead.includes('ca') ? 1 : 0, deadB = dead.includes('cb') ? 1 : 0;
      const a = benchStats('a', load, deadA), b = benchStats('b', load, deadB), sel = w.bench === 'a' ? a : b, a0 = benchStats('a', 0), b0 = benchStats('b', 0);
      const statRow = (k:string, f:(s:typeof a) => number) => [k, ms(f(a)), ms(f(b))];
      return {
        panel:<div className="space-y-3">{views}
          <Row><Seg label="Traffic goes to" value={w.bench} options={[{ v:'a' as const, t:CH16_BENCH.a.name }, { v:'b' as const, t:CH16_BENCH.b.name }]} onChange={v => set('bench', v)} />
            <span className="text-muted">Use “Fail a component” to fail over a node mid-test.</span></Row>
          <div className="flex flex-wrap items-start gap-6">
            <Tbl caption={`At ${fmtInt(load)} queries/s, our own access pattern`} head={['', CH16_BENCH.a.name, CH16_BENCH.b.name]}
              rows={[statRow('Average', s => s.avg), statRow('p50', s => s.p50), statRow('p95', s => s.p95), statRow('p99', s => s.p99), statRow('Worst', s => s.max),
                ['Capacity', qps(a.cap), qps(b.cap)]]} hi={i => i === 3 ? 'accent' : undefined} />
            <div className="h-40 w-80"><div className="text-xs text-muted">Latency histogram, unloaded (count per 2 ms)</div><ResponsiveContainer width="100%" height="100%">
              <BarChart data={benchHistogram()}><XAxis dataKey="ms" fontSize={10} /><YAxis fontSize={10} scale="log" domain={[1, 'auto']} allowDataOverflow /><Tooltip {...tip} />
                <Bar dataKey="a" name={CH16_BENCH.a.name} fill={C.accent} isAnimationActive={false} /><Bar dataKey="b" name={CH16_BENCH.b.name} fill={C.bad} isAnimationActive={false} /></BarChart></ResponsiveContainer></div>
          </div>
          <Line1 tone="bad">By average, {CH16_BENCH.b.name} looks faster ({ms(b0.avg)} against {ms(a0.avg)}). By p99 it is worse ({ms(b0.p99)} against {ms(a0.p99)}): {CH16_BENCH.b.tailPct}% of its requests stall. The average hides the users who wait.</Line1>
          <Line1>Push the traffic slider toward each capacity: {CH16_BENCH.a.name} breaks first ({qps(benchCap('a'))}), {CH16_BENCH.b.name} later ({qps(benchCap('b'))}). Both facts matter: decide which one hurts us more.</Line1>
        </div>,
        chartTitle:'p99 latency against load (ms)',
        chart:<LineChart data={benchSeries(20_000)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="load" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={[1, 'auto']} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
          <Line name={CH16_BENCH.a.name} dataKey="a" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name={CH16_BENCH.b.name} dataKey="b" stroke={C.bad} dot={false} isAnimationActive={false} />
          <ReferenceLine x={Math.round(load / (20_000 / 12)) * (20_000 / 12)} stroke={C.muted} strokeDasharray="3 3" /></LineChart>,
        metrics:[{ k:'p99', v:ms(sel.p99), tone:sel.p99 > 20 ? 'bad' : 'good' }, { k:'Average', v:ms(sel.avg) }],
        capRps:sel.cap, baseMs:benchStats(w.bench, 0).avg, outage:sel.cap === 0,
        hide:hideAllBut(ALL1, ['prod', 'app', 'ca', 'cb']), overrides:{ app:{ label:'Test bench: our access patterns' } }, focus:[w.bench === 'a' ? 'ca' : 'cb'], hot:load > sel.cap ? [w.bench === 'a' ? 'ca' : 'cb'] : [],
        edges:[edge('prod', 'app', 'replay'), edge('app', w.bench === 'a' ? 'ca' : 'cb', 'our workload')],
        kill:{ ca:[false, `${CH16_BENCH.a.name} fails over one of ${CH16_BENCH_NODES} nodes: capacity drops by a third and latency rises. Check that no acknowledged write was lost.`],
          cb:[false, `${CH16_BENCH.b.name} fails over one of ${CH16_BENCH_NODES} nodes: capacity drops by a third and latency rises. Check that no acknowledged write was lost.`] },
        figure:'Diagram: a shoot-out on our own data [1]',
        note:`${CH16.benchSamples} simulated requests per candidate (seeded): log-normal around CH16_BENCH medians, plus tail stalls (illustrative). Every sample is stretched by 1 ÷ (1 − utilization); ${CH16_BENCH_NODES} nodes per candidate.`,
      };
    }

    // plan
    const nextIdx = READY.findIndex((_, i) => !w.ready.includes(i));
    return {
      panel:<div className="space-y-3">{views}
        <ul className="space-y-1.5">{READY.map((r, i) => <li key={i}><Check label={r.t} value={w.ready.includes(i)} onChange={() => set('ready', flip(w.ready, i))} /></li>)}</ul>
        <Line1 tone={nextIdx < 0 ? 'good' : undefined}>{nextIdx < 0 ? 'Every check is done: migrate the next service, one at a time. At high scale the whole migration can take years.' : `Next: ${READY[nextIdx].t.toLowerCase()}.`}</Line1>
        <Row><Btn onClick={() => set('ready', READY.map((_, i) => i))}>Tick all</Btn><Btn onClick={() => set('ready', [])}>Clear</Btn></Row>
      </div>,
      metrics:[{ k:'Ready', v:`${w.ready.length}/${READY.length}`, tone:w.ready.length === READY.length ? 'good' : undefined }],
      capRps:h.cap, baseMs:h.baseMs, hide:hideAllBut(ALL1, ['app', 'q1', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7']), overrides:{ app:{ label:'Current system' } },
      focus:nextIdx < 0 ? ['f7'] : [READY[nextIdx].node], kill:{},
      figure:'Diagram: the decision flow, from “is it breaking?” to the first migrated service [1]',
      note:'The strip shows the current database as configured in “Headroom first”: it keeps serving while the plan is prepared.',
    };
  }

  // ---------------------------------------------------------------- Stage 2
  case 'db-lsm': {
    const views = <Views value={w.v2} onChange={v => set('v2', v)} options={[{ v:'path', t:'Write and read path' }, { v:'engines', t:'B-tree against LSM' }, { v:'compact', t:'Compaction' }]} />;
    const L = lsmLevels(), fp = bloomFp(CH16.bloomBits, CH16.bloomK);
    if (w.v2 === 'path') {
      const read = w.getKey ? lsmGet(w.lsm, w.getKey, { summary:w.summary, bloom:w.bloom }) : null;
      const onDisk = w.lsm.levels.flat().reduce((a, s) => a + s.rows.length, 0);
      const live = new Set<string>(); const seen = new Set<string>();
      [{ rows:w.lsm.mem }, ...w.lsm.levels.flat()].forEach(s => s.rows.forEach(([k, v]) => { if (!seen.has(k)) { seen.add(k); if (v !== null) live.add(k); } }));
      const cb = compactionBudget('leveled', alive('compact') ? w.budget : 0, load);
      const write = (v:string|null) => { set('lsm', lsmWrite(w.lsm, w.key, v, w.memLimit)); set('ver', w.ver + 1); set('getKey', null); };
      const outcome = (o:string) => ({ found:'found', tombstone:'tombstone: deleted', miss:'not here', range:'skipped: outside min/max', bloom:'skipped: Bloom filter says no', fp:'Bloom false positive: read for nothing' } as Record<string, string>)[o];
      return {
        panel:<div className="space-y-3">{views}
          <Row><label className="flex items-center gap-2">Key <select value={w.key} onChange={e => set('key', e.target.value)} className="rounded border border-line px-2 py-1 text-xs">{LSM_KEYS.map(k => <option key={k}>{k}</option>)}</select></label>
            <Btn onClick={() => write(`v${w.ver}`)}>Put {w.key} = v{w.ver}</Btn><Btn onClick={() => write(null)}>Delete {w.key}</Btn><Btn onClick={() => set('getKey', w.key)}>Get {w.key}</Btn>
            <Btn onClick={() => { let t = w.lsm; for (let i = 0; i < 4; i++) t = lsmWrite(t, LSM_KEYS[(w.ver * 5 + i * 7) % LSM_KEYS.length], `v${w.ver + i}`, w.memLimit); set('lsm', t); set('ver', w.ver + 4); set('getKey', null); }}>Write 4 keys</Btn></Row>
          <Row><Btn onClick={() => { set('lsm', lsmFlush(w.lsm)); set('getKey', null); }}>Flush memtable</Btn><Btn onClick={() => { set('lsm', lsmCompact(w.lsm, w.memLimit)); set('getKey', null); }}>Run compaction</Btn>
            <Btn onClick={() => { set('lsm', LSM0); set('ver', 1); set('getKey', null); }}>Reset</Btn>
            <Slider label="Memtable size" min={2} max={6} value={w.memLimit} onChange={v => set('memLimit', v)} show={`${w.memLimit} keys`} />
            <Check label="Summary table (min/max)" value={w.summary} onChange={v => set('summary', v)} /><Check label="Bloom filters" value={w.bloom} onChange={v => set('bloom', v)} /></Row>
          <LsmFig t={w.lsm} memLimit={w.memLimit} read={read} />
          {read && <Tbl caption={`Get ${w.getKey}: ${read.value === undefined ? 'not found' : read.value === null ? 'deleted (tombstone)' : `= ${read.value}`}, ${read.blocks} disk block${read.blocks === 1 ? '' : 's'} read`} head={['Searched', 'Result', 'Blocks read']}
            rows={read.steps.map(s => [s.where, outcome(s.outcome), s.blocks])} hi={i => ['found', 'tombstone'].includes(read.steps[i].outcome) ? 'good' : read.steps[i].outcome === 'fp' ? 'bad' : undefined} />}
          {w.lsm.log.length > 0 && <ul className="space-y-0.5 text-xs text-muted">{w.lsm.log.map((l, i) => <li key={i} className={i === 0 ? 'text-ink' : ''}>{l}</li>)}</ul>}
        </div>,
        chartTitle:'Disk blocks read to look up a missing key, against SSTables searched',
        chart:<LineChart data={lsmReadSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="s" fontSize={11} /><YAxis fontSize={11} scale="log" domain={[0.001, 1000]} allowDataOverflow tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
          <Line name="Binary search on disk" dataKey="none" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Summary table" dataKey="summary" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Bloom filter" dataKey="bloom" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
        metrics:[{ k:'SSTables', v:`${w.lsm.levels.flat().length}` }, { k:'Entries on disk', v:`${onDisk}` }, { k:'Live keys', v:`${live.size}` }, ...(read ? [{ k:'Last read', v:`${read.blocks} blocks`, tone:read.blocks === 0 ? 'good' as const : undefined }] : [])],
        capRps:cb.cap, baseMs:CH16.memQueryMs, hide:hideAllBut(ALL2, ['client', 'mem', 'l0', 'l1', 'l2', 'compact', ...(w.summary ? ['summary'] : []), ...(w.bloom ? ['bloom'] : [])]),
        focus:read ? ['mem', 'l0'] : ['mem'], hot:load > cb.cap ? ['mem'] : [],
        kill:{ compact:[false, `Compaction stops: SSTables pile up in level 0 and every read searches more of them. Writes stop at ${CH16.l0Stop} level-0 files (LevelDB default). Restore it soon.`],
          mem:[true, 'The node holding the memtable crashed: writes are refused, and without a write-ahead log the unflushed keys are lost. Restart the node and replay its log.'] },
        figure:'Diagram: the LSM tree write and read path [2]',
        note:`Toy engine: level i holds ≤ memtable × ${CH16.demoFanout}^i keys; tombstones are purged only in the last level holding data. Without the summary table an SSTable costs ⌈log2(keys)⌉ block reads; the Bloom filter has ${CH16.bloomBits} bits per key (≈ ${fmt(fp * 100, 2)}% false positives). Capacity: the leveled engine at the compaction budget set in the Compaction view.`,
      };
    }
    if (w.v2 === 'engines') {
      const caps = { btree:btreeWriteCap(), leveled:lsmWriteCap('leveled'), tiered:lsmWriteCap('tiered') }, cap = caps[w.engine];
      const strip = (kind:'btree'|'lsm') => { const cells = Array.from({ length:32 }, (_, i) => i); const writes = kind === 'btree' ? [3, 17, 9, 28, 12, 22, 5, 30].map((p, i) => [p, i]) : Array.from({ length:8 }, (_, i) => [20 + i, i]);
        return <div className="flex gap-px">{cells.map(c => { const wr = writes.find(x => x[0] === c); return <div key={c} title={wr ? `write ${wr[1] + 1}` : undefined} className={`h-5 w-3 ${wr ? kind === 'btree' ? 'bg-bad' : 'bg-good' : 'bg-line'}`} />; })}</div>; };
      return {
        panel:<div className="space-y-3">{views}
          <Seg label="Storage engine" value={w.engine} options={[{ v:'btree' as const, t:'B-tree' }, { v:'leveled' as const, t:'LSM, leveled' }, { v:'tiered' as const, t:'LSM, size-tiered' }]} onChange={v => set('engine', v)} />
          <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
            <div><div className="mb-1 text-xs text-muted">B-tree: 8 inserts land on scattered pages (random IO)</div>{strip('btree')}</div>
            <div><div className="mb-1 text-xs text-muted">LSM: the same 8 inserts, flushed as one sorted run (sequential IO)</div>{strip('lsm')}</div>
          </div>
          <Tbl head={['', 'B-tree', 'LSM, leveled', 'LSM, size-tiered']} hi={() => undefined} rows={[
            ['Write IO', `${CH16.btreePagesPerWrite} random ${CH16.pageBytes / 1024} KB pages per insert`, `sequential; each byte rewritten ≈ ${fmt(lsmAmp('leveled').wa, 0)}×`, `sequential; each byte rewritten ≈ ${fmt(lsmAmp('tiered').wa, 0)}×`],
            ['Writes/s, one node', qps(caps.btree), qps(caps.leveled), qps(caps.tiered)],
            ['Disk reads for a key', '≈ 1 (upper levels cached)', `1 + ${L} levels × ${fmt(fp * 100, 1)}% false positives`, `1 + ${CH16.tierRuns * L} tables × ${fmt(fp * 100, 1)}%`],
            ['Optimized for', 'reads', 'reads among LSM strategies', 'write throughput'],
          ]} />
          <Line1 tone={load > cap ? 'bad' : 'good'}>At {fmtInt(load)} writes/s the {w.engine === 'btree' ? 'B-tree' : `LSM (${w.engine})`} is {load > cap ? `overloaded: it tops out at ${qps(cap)}` : `fine: ${fmt(load / cap * 100, 0)}% of ${qps(cap)}`}. This is why write-heavy NoSQL databases use LSM trees.</Line1>
        </div>,
        chartTitle:'Write capacity of one node against record size (writes/s)',
        chart:<LineChart data={engineSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="size" fontSize={11} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
          <Line name="B-tree" dataKey="btree" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="LSM, leveled" dataKey="leveled" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="LSM, size-tiered" dataKey="tiered" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
        metrics:[{ k:'Engine capacity', v:qps(cap) }],
        capRps:cap, baseMs:CH16.memQueryMs, hide:hideAllBut(ALL2, ['client', 'mem', 'l0', 'l1', 'l2', 'compact', 'btree']),
        focus:[w.engine === 'btree' ? 'btree' : 'mem'], hot:load > cap ? [w.engine === 'btree' ? 'btree' : 'mem'] : [],
        edges:w.engine === 'btree' ? [edge('client', 'btree', 'put / get')] : [edge('client', 'mem', 'put / get'), edge('mem', 'l0', 'flush'), edge('l0', 'compact'), edge('compact', 'l1', 'merge'), edge('l1', 'l2', 'merge')],
        kill:{},
        figure:'Diagram: a B-tree engine beside an LSM engine [2]',
        note:`B-tree: CH16.ssdIops (${fmtInt(CH16.ssdIops)}) ÷ CH16.btreePagesPerWrite (${CH16.btreePagesPerWrite}). LSM: CH16.seqMBps (${CH16.seqMBps} MB/s) ÷ (record × write amplification); ${L} levels for CH16.dataGB = ${CH16.dataGB} GB at fanout ${CH16.fanout}. Assumptions, not benchmarks.`,
      };
    }
    // compact
    const cb = compactionBudget(w.strategy, alive('compact') ? w.budget : 0, load), other = lsmAmp(w.strategy === 'leveled' ? 'tiered' : 'leveled');
    return {
      panel:<div className="space-y-3">{views}
        <Row><Seg label="Strategy" value={w.strategy} options={[{ v:'tiered' as Compaction, t:'Size-tiered' }, { v:'leveled' as Compaction, t:'Leveled' }]} onChange={v => set('strategy', v)} />
          <Slider label="Disk bandwidth for compaction" min={5} max={95} step={5} value={w.budget} onChange={v => set('budget', v)} show={`${w.budget}%`} /></Row>
        <Tbl head={['', 'Size-tiered', 'Leveled']} hi={() => undefined} rows={[
          ['Write amplification (bytes written per byte)', fmt(lsmAmp('tiered').wa, 1), fmt(lsmAmp('leveled').wa, 1)],
          ['Tables a lookup may check (no Bloom filter)', `${lsmAmp('tiered').ra}`, `${lsmAmp('leveled').ra}`],
          ['Space amplification', `${lsmAmp('tiered').sa}× during merges`, `${fmt(lsmAmp('leveled').sa, 2)}×`],
          ['Optimized for', 'write throughput', 'reads'],
        ]} />
        <Line1 tone={load > cb.cap ? 'bad' : 'good'}>{cb.bound === 'compaction'
          ? `Compaction is the limit: it keeps up with ${qps(cb.compCap)} of user writes.${cb.tablesPerMin > 0 ? ` At ${fmtInt(load)}/s, ${fmt(cb.tablesPerMin, 1)} SSTables pile up in level 0 each minute; reads slow down and writes stop after about ${fmt(cb.minToStall, 1)} minutes (at ${CH16.l0Stop} files). Give compaction more bandwidth.` : ''}`
          : `User writes are the limit: compaction takes so much IO that only ${qps(cb.fgCap)} of writes get through. Give compaction less bandwidth.`}</Line1>
        <Line1>The best budget balances the two lines in the chart. The {w.strategy === 'leveled' ? 'size-tiered' : 'leveled'} alternative rewrites each byte {fmt(other.wa, 0)}× and checks up to {other.ra} tables per lookup.</Line1>
      </div>,
      chartTitle:'User writes/s against the compaction budget',
      chart:<LineChart data={compactionSeries(w.strategy)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="p" fontSize={11} unit="%" /><YAxis fontSize={11} tickFormatter={kfmt} domain={[0, 'auto']} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Disk left for user writes" dataKey="fg" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Writes compaction keeps up with" dataKey="comp" stroke={C.accent} dot={false} isAnimationActive={false} />
        <Line name="Sustainable" dataKey="cap" stroke={C.good} strokeWidth={2} dot={false} isAnimationActive={false} /><ReferenceLine x={w.budget} stroke={C.muted} strokeDasharray="3 3" /></LineChart>,
      metrics:[{ k:'Write amplification', v:`${fmt(cb.wa, 1)}×` }, { k:'Level-0 growth', v:cb.tablesPerMin > 0 ? `${fmt(cb.tablesPerMin, 1)} tables/min` : 'none', tone:cb.tablesPerMin > 0 ? 'bad' : 'good' }],
      capRps:cb.cap, baseMs:CH16.memQueryMs, hide:hideAllBut(ALL2, ['client', 'mem', 'l0', 'l1', 'l2', 'compact']),
      focus:['compact'], hot:load > cb.cap ? ['compact', 'l0'] : [],
      kill:{ compact:[false, 'Compaction stops: level 0 grows with every flush, reads search ever more tables, and writes stall when it reaches the stop limit.'] },
      figure:'Diagram: compaction merging levels [2]',
      note:`Disk: CH16.seqMBps = ${CH16.seqMBps} MB/s, CH16.recordBytes = ${CH16.recordBytes} B. Leveled write amplification ≈ 1 + levels × fanout/2; size-tiered ≈ 1 + levels, ${CH16.tierRuns} tables per tier (Cassandra default), up to 2× space. Writes stop at CH16.l0Stop = ${CH16.l0Stop} level-0 files (LevelDB default).`,
    };
  }

  // ---------------------------------------------------------------- Stage 3
  case 'db-redis': {
    const views = <Views value={w.v3} onChange={v => set('v3', v)} options={[{ v:'memory', t:'1. In memory' }, { v:'loop', t:'2. One thread, epoll' }, { v:'cores', t:'Using all cores' }, { v:'structs', t:'3. Data structures' }]} />;
    const conns = CONN_STOPS[w.connStop];
    const inst = redisInstance({ store:w.v3 === 'memory' ? w.store : 'mem', conns:w.v3 === 'loop' ? conns : REDIS_DEFAULT.conns, mux:w.v3 === 'loop' ? w.mux : 'epoll', slowMs:w.v3 === 'loop' ? w.slowMs : 0, slowPerSec:REDIS_DEFAULT.slowPerSec });
    const loopKill:Record<string, [boolean, string]> = { loop:[true, 'The Redis process is down: every client gets connection errors. Restart it; with persistence or a replica, data comes back.'] };
    if (w.v3 === 'memory') {
      const over = w.store === 'mem' && w.dataGB > w.ramGB;
      return {
        panel:<div className="space-y-3">{views}
          <Row><Seg label="Data lives in" value={w.store} options={[{ v:'mem' as Store16, t:'Memory' }, { v:'ssd' as Store16, t:'SSD (random read)' }, { v:'hdd' as Store16, t:'Spinning disk (seek)' }]} onChange={v => set('store', v)} /></Row>
          <Row><Slider label="Dataset" min={4} max={64} step={2} value={w.dataGB} onChange={v => set('dataGB', v)} show={`${w.dataGB} GB`} /><Slider label="RAM" min={8} max={64} step={8} value={w.ramGB} onChange={v => set('ramGB', v)} show={`${w.ramGB} GB`} /></Row>
          <Line1 tone={w.store === 'mem' ? 'good' : 'bad'}>One data access: {fmt(storeNs(w.store), 0)} ns. A command costs ≈ {fmt(inst.opUs, 1)} µs, so one thread serves about {qps(inst.cap)}.{w.store !== 'mem' ? ` That is ${fmt(storeSeries16()[0].ops / inst.cap, 0)}× fewer than from memory.` : ''}</Line1>
          {w.store === 'mem' && <Line1 tone={over ? 'bad' : 'good'}>{over ? `The dataset (${w.dataGB} GB) is larger than memory (${w.ramGB} GB): Redis evicts keys if an eviction policy is set, otherwise refuses writes. Letting the OS swap to disk destroys the speed. Add RAM or shard across instances.` : `The dataset fits: ${w.ramGB - w.dataGB} GB to spare. This is the trade-off: the dataset cannot be larger than memory.`}</Line1>}
          <Line1>Simpler code is a bonus: in-memory structures need no on-disk layout, page management or crash-safe updates, which keeps Redis rock solid.</Line1>
        </div>,
        chartTitle:'Time for one data access (ns, log scale)',
        chart:<BarChart data={storeSeries16().map(s => ({ k:s.s === 'mem' ? 'Memory' : s.s === 'ssd' ? 'SSD read' : 'Disk seek', ns:s.ns }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} scale="log" domain={[10, 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} />
          <Bar dataKey="ns" name="ns" isAnimationActive={false}>{storeSeries16().map(s => <Cell key={s.s} fill={s.s === w.store ? C.accent : C.soft} />)}</Bar></BarChart>,
        metrics:[{ k:'Per command', v:`${fmt(inst.opUs, 1)} µs` }, { k:'Fits in memory', v:w.store !== 'mem' ? 'n/a' : over ? 'No' : 'Yes', tone:w.store !== 'mem' ? undefined : over ? 'bad' : 'good' }],
        capRps:inst.cap, baseMs:inst.baseMs, hide:hideAllBut(ALL3, ['clients', 'epoll', 'loop', w.store === 'mem' ? 'ram' : 'disk']),
        focus:[w.store === 'mem' ? 'ram' : 'disk'], hot:[...(over ? ['ram'] : []), ...(load > inst.cap ? ['loop'] : [])], kill:loopKill,
        overrides:{ disk:{ label:w.store === 'ssd' ? 'Data on SSD' : 'Data on spinning disk' } },
        figure:'Diagram: one thread serving data from memory [3]',
        note:`Access times: book ch. 2 latency numbers (2020): memory ${fmt(storeNs('mem'), 0)} ns, SSD random read ${fmtInt(storeNs('ssd'))} ns, disk seek ${fmtInt(storeNs('hdd'))} ns. One command: CH16.redisCmdUs (${CH16.redisCmdUs} µs, assumption) + one access. Base latency adds a ${CH16.dcRttMs} ms data-center round trip.`,
      };
    }
    if (w.v3 === 'loop') {
      return {
        panel:<div className="space-y-3">{views}
          <Row><Seg label="Multiplexer" value={w.mux} options={[{ v:'select' as Mux, t:'select' }, { v:'poll' as Mux, t:'poll' }, { v:'epoll' as Mux, t:'epoll (Linux)' }]} onChange={v => set('mux', v)} />
            <Slider label="Connections" min={0} max={CONN_STOPS.length - 1} value={w.connStop} onChange={v => set('connStop', v)} show={fmtInt(conns)} /></Row>
          <Row><Slider label="One slow command a second, lasting" min={0} max={100} step={5} value={w.slowMs} onChange={v => set('slowMs', v)} show={`${w.slowMs} ms`} /></Row>
          <LoopFig mux={w.mux} slowMs={w.slowMs} />
          <Line1 tone={w.mux === 'epoll' ? 'good' : 'bad'}>{w.mux === 'epoll' ? `epoll hands the thread only the ready sockets: ${fmt(inst.opUs - CH16.redisCmdUs - storeNs('mem') / 1000, 3)} µs of overhead per request, whatever the connection count.`
            : `${w.mux} checks all ${fmtInt(conns)} sockets on every wakeup: ${fmt(inst.opUs - CH16.redisCmdUs - storeNs('mem') / 1000, 1)} µs of overhead per request.`}{inst.refused > 0 ? ` select also cannot watch more than ${fmtInt(CH16.selectMaxFds)} sockets: ${fmtInt(inst.refused)} connections are refused.` : ''}</Line1>
          {w.slowMs > 0 && <Line1 tone="bad">The single thread is blocked {fmt(inst.blocked * 100, 1)}% of the time. Every client queued behind the slow command waits up to {w.slowMs} ms. Avoid slow commands such as scanning every key on a large dataset.</Line1>}
          <Line1>No locks: one thread owns all the data, so there is nothing to synchronize and the code path is easy to reason about.</Line1>
        </div>,
        chartTitle:'Event-loop overhead per request against connections (µs, log scale)',
        chart:<LineChart data={muxSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="conns" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={[0.01, 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
          <Line name="select / poll" dataKey="poll" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="epoll" dataKey="epoll" stroke={C.good} dot={false} isAnimationActive={false} /><ReferenceLine x={conns} stroke={C.muted} strokeDasharray="3 3" /></LineChart>,
        metrics:[{ k:'Overhead', v:`${fmt(inst.opUs - CH16.redisCmdUs - storeNs('mem') / 1000, 2)} µs` }, ...(inst.refused > 0 ? [{ k:'Refused', v:fmtInt(inst.refused), tone:'bad' as const }] : []), ...(w.slowMs > 0 ? [{ k:'Loop blocked', v:`${fmt(inst.blocked * 100, 1)}%`, tone:'bad' as const }] : [])],
        capRps:inst.cap, baseMs:inst.baseMs, hide:hideAllBut(ALL3, ['clients', 'epoll', 'loop', 'ram']), overrides:{ epoll:{ label:`${w.mux} (I/O multiplexing)` }, clients:{ label:`${fmtInt(conns)} clients` } },
        focus:['epoll', 'loop'], hot:load > inst.cap ? ['loop'] : [], kill:loopKill,
        figure:'Diagram: I/O multiplexing into one event loop [3]',
        note:`select/poll: connections × CH16.fdScanNs (${CH16.fdScanNs} ns) ÷ CH16.readyPerWake (${CH16.readyPerWake}) per request; epoll: constant. FD_SETSIZE = ${CH16.selectMaxFds}. Assumptions.`,
      };
    }
    if (w.v3 === 'cores') {
      const ids = Array.from({ length:w.instances }, (_, k) => `r${k + 1}`), up = ids.filter(alive).length, cap = up * inst.cap;
      const kill:Record<string, [boolean, string]> = {}; ids.forEach((id, k) => { kill[id] = [false, `Instance ${k + 1} is down: the keys it holds are unavailable until it restarts or its replica takes over. The other ${w.instances - 1} keep serving.`]; });
      return {
        panel:<div className="space-y-3">{views}
          <Row><Slider label="Redis instances on one server" min={1} max={CH16.cores} value={w.instances} onChange={v => set('instances', v)} show={`${w.instances} of ${CH16.cores} cores`} /></Row>
          <Line1 tone={w.instances > 1 ? 'good' : 'bad'}>{w.instances === 1 ? `One instance uses one core; ${CH16.cores - 1} sit idle. Run more instances, each owning a share of the keys.` : `${w.instances} single-threaded instances share nothing, so throughput grows almost linearly: ${qps(cap)}.`}</Line1>
          <Line1>A multi-threaded design with locks would reach {fmt(usl(w.instances), 1)}× one thread at {w.instances} threads, not {w.instances}×: locks and shared data cost throughput, and bugs cost stability.</Line1>
        </div>,
        chartTitle:'Throughput against cores used (× one thread)',
        chart:<LineChart data={coresSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
          <Line name="One instance" dataKey="single" stroke={C.muted} dot={false} isAnimationActive={false} /><Line name="Threads with locks (modeled)" dataKey="threads" stroke={C.bad} dot={false} isAnimationActive={false} />
          <Line name="Several instances" dataKey="instances" stroke={C.good} dot={false} isAnimationActive={false} /><ReferenceLine x={w.instances} stroke={C.muted} strokeDasharray="3 3" /></LineChart>,
        metrics:[{ k:'Instances up', v:`${up}/${w.instances}` }, { k:'Cores idle', v:`${CH16.cores - w.instances}`, tone:CH16.cores - w.instances > 0 ? 'bad' : 'good' }],
        capRps:cap, baseMs:inst.baseMs, outage:up === 0, hide:hideAllBut(ALL3, ['clients', ...ids]), focus:ids, hot:load > cap ? ids.filter(alive) : [], kill,
        figure:'Diagram: one Redis instance per core [3]',
        note:`Each instance: 1 ÷ (CH16.redisCmdUs + memory access) ≈ ${qps(inst.cap)}. Threads with locks: Universal Scalability Law with σ = CH16.uslSigma (${CH16.uslSigma}) and κ = CH16.uslKappa (${CH16.uslKappa}), assumptions.`,
      };
    }
    // structs
    return {
      panel:<div className="space-y-3">{views}
        <Tbl caption="Redis types and the low-level structures behind them" head={['Redis type', 'Structure', 'Why it suits memory']} rows={[
          ['Keyspace, Hash, Set', 'Hash table', 'One step to any key; pointers are cheap in RAM'],
          ['Sorted Set', 'Skip list (plus a hash table)', 'Ordered ranges in log time without page layouts'],
          ['List', 'Linked list', 'Push and pop at either end in one step'],
        ]} />
        <Line1>Because nothing has to be laid out on disk pages, Redis can pick the structure that is simplest and fastest in memory.</Line1>
        <Row><Btn onClick={() => { set('ds', 'skip'); jump('db-structs'); }}>See the skip list in stage 4</Btn><Btn onClick={() => { set('ds', 'hash'); jump('db-structs'); }}>See the hash index in stage 4</Btn></Row>
        <Line1>Verdict: Redis-compatible servers try to squeeze more from one machine, but for ease of use, stability and performance together, Redis remains a strong trade-off.</Line1>
      </div>,
      metrics:[{ k:'Per command', v:`${fmt(inst.opUs, 1)} µs` }],
      capRps:inst.cap, baseMs:inst.baseMs, hide:hideAllBut(ALL3, ['clients', 'epoll', 'loop', 'hash', 'skip', 'list']), focus:['hash', 'skip', 'list'], hot:load > inst.cap ? ['loop'] : [], kill:loopKill,
      edges:[edge('clients', 'epoll', 'sockets'), edge('epoll', 'loop', 'ready events'), edge('loop', 'hash', 'GET key'), edge('hash', 'skip', 'ZRANGE'), edge('hash', 'list', 'LPUSH')],
      figure:'Diagram: the keyspace and its structures [3]',
      note:`One instance at CH16.redisCmdUs = ${CH16.redisCmdUs} µs per command, epoll, data in memory.`,
    };
  }

  // ---------------------------------------------------------------- Stage 4
  case 'db-structs': {
    const n = N_STOPS[w.nStop], d = DS_LIST.find(x => x.v === w.ds)!, steps = dsSteps(w.ds, n);
    const dbsUp = d.dbs.filter(alive); const out = dbsUp.length === 0;
    // Lookups are spread over the databases that use this structure; a dead one takes its share of capacity with it.
    const cap = dsCap(w.ds, n) * dbsUp.length / d.dbs.length;
    const kill:Record<string, [boolean, string]> = {}; Object.entries(DB_NAMES).forEach(([id, name]) => { kill[id] = [false, `${name} is down: its share of lookups fails over to the others that use the same structure, if any. Restore it or fail over to a replica.`]; });
    let demo:ReactNode = null;
    if (w.ds === 'skip') demo = <><Slider label="Search for" min={0} max={80} value={w.skipT} onChange={v => set('skipT', v)} show={`${w.skipT}`} /><SkipFig target={w.skipT} /></>;
    if (w.ds === 'hash') {
      const keys = [...new Set([...HASH_KEYS, w.hashKey.trim().toLowerCase()].filter(Boolean))], b = (k:string) => parseInt(hashHex(k), 16) % BUCKETS, tb = w.hashKey ? b(w.hashKey.trim().toLowerCase()) : -1;
      demo = <><Text label="Key" value={w.hashKey} onChange={v => set('hashKey', v)} />
        <Line1>hash(“{w.hashKey}”) = 0x{hashHex(w.hashKey.trim().toLowerCase())}, mod {BUCKETS} = bucket <b>{tb}</b>. One step to the bucket, then a short chain. {HASH_KEYS.includes(w.hashKey.trim().toLowerCase()) ? 'Found.' : 'New key: it would be added to this bucket.'}</Line1>
        <div className="flex flex-wrap gap-1.5">{Array.from({ length:BUCKETS }, (_, i) => <div key={i} className={`w-24 rounded border px-2 py-1 text-xs ${i === tb ? 'border-accent bg-accent/10' : 'border-line'}`}><div className="text-muted">bucket {i}</div>
          {keys.filter(k => b(k) === i).map(k => <div key={k} className={`font-mono ${k === w.hashKey.trim().toLowerCase() ? 'text-accent' : ''}`}>{k}{HASH_KEYS.includes(k) ? '' : ' (new)'}</div>)}</div>)}</div>
        <Line1 tone="bad">No order: “all keys from bob to erin” means checking every bucket. Use a sorted structure for ranges.</Line1></>;
    }
    if (w.ds === 'sstable') {
      const k = w.sstKey.trim().toLowerCase(), blocks = Array.from({ length:4 }, (_, i) => SST_KEYS.slice(i * 4, i * 4 + 4)), bi = Math.max(0, blocks.filter(bl => bl[0] <= k).length - 1);
      demo = <><Text label="Key" value={w.sstKey} onChange={v => set('sstKey', v)} />
        <Line1>The sparse index in memory holds the first key of each block: {blocks.map(bl => bl[0]).join(', ')}. “{k}” falls in block {bi}, so exactly one block is read from disk. {SST_KEYS.includes(k) ? 'Found.' : 'Not in this table.'}</Line1>
        <div className="flex flex-wrap gap-1.5">{blocks.map((bl, i) => <div key={i} className={`w-28 rounded border px-2 py-1 font-mono text-xs ${i === bi ? 'border-accent bg-accent/10' : 'border-line opacity-60'}`}><div className="font-sans text-muted">block {i}</div>{bl.map(x => <div key={x} className={x === k ? 'text-good' : ''}>{x}</div>)}</div>)}</div>
        <Line1>Sorted, immutable and compressed: SSTables merge efficiently and store large data compactly.</Line1></>;
    }
    if (w.ds === 'lsm') demo = <><Line1>An LSM tree = a memtable for recent writes + SSTables on disk, merged by compaction. It powers Apache Cassandra, RocksDB and LevelDB.</Line1><Btn onClick={() => jump('db-lsm')}>Open stage 2: the LSM tree, step by step</Btn></>;
    if (w.ds === 'btree') demo = <><Slider label="Search for" min={0} max={95} value={w.bT} onChange={v => set('bT', v)} show={`${w.bT}`} /><BplusFig target={w.bT} /></>;
    if (w.ds === 'inverted') {
      const idx = invertedIndex(DOCS), words = w.words.toLowerCase().split(/[^a-z0-9+]+/).filter(Boolean);
      const lists = words.map(x => idx.get(x) ?? []), hits = lists.length ? lists.reduce((a, l) => a.filter(x => l.includes(x))) : [];
      demo = <><Text label="Search" value={w.words} onChange={v => set('words', v)} w="w-56" />
        <Tbl caption="Postings: word → documents" head={['Word', 'Documents']} rows={words.map((x, i) => [x, lists[i].length ? lists[i].map(j => `D${j + 1}`).join(', ') : <span key={x} className="text-muted">none</span>])} />
        <ul className="max-w-3xl space-y-0.5 text-xs">{DOCS.map((doc, i) => <li key={i} className={`border-l-2 pl-2 ${hits.includes(i) ? 'border-good text-ink' : 'border-line text-muted'}`}>D{i + 1}: {doc}</li>)}</ul>
        <Line1 tone={hits.length ? 'good' : undefined}>{words.length ? `${hits.length} document${hits.length === 1 ? '' : 's'} contain${hits.length === 1 ? 's' : ''} every word: found by intersecting ${words.length} posting list${words.length === 1 ? '' : 's'}, without reading any document.` : 'Type words to search.'}</Line1></>;
    }
    if (w.ds === 'suffix') demo = <><Row><Text label="Text" value={w.sufWord} onChange={v => set('sufWord', v.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12))} w="w-32" /><Text label="Find" value={w.sufPat} onChange={v => set('sufPat', v.toLowerCase().replace(/[^a-z]/g, '').slice(0, 8))} w="w-24" /></Row>
      {w.sufWord ? <SuffixFig word={w.sufWord} pat={w.sufPat} /> : <Line1>Type a word.</Line1>}</>;
    if (w.ds === 'rtree') { const q = rtreeQuery(rtree(POIS), { x0:w.rx, y0:w.ry, x1:Math.min(100, w.rx + w.rs), y1:Math.min(100, w.ry + w.rs) });
      demo = <><Row><Slider label="Window x" min={0} max={90} value={w.rx} onChange={v => set('rx', v)} show={`${w.rx}`} /><Slider label="y" min={0} max={90} value={w.ry} onChange={v => set('ry', v)} show={`${w.ry}`} /><Slider label="Size" min={5} max={60} value={w.rs} onChange={v => set('rs', v)} show={`${w.rs}`} /></Row>
        <div className="flex flex-wrap items-start gap-6"><RtreeFig x={w.rx} y={w.ry} s={w.rs} />
          <div className="space-y-2"><Line1 tone="good">Found: {q.hits.length ? q.hits.join(', ') : 'nothing'}.</Line1><Line1>Checked {q.nodes} rectangles and {q.checks} points, against {POIS.length} points for a full scan.</Line1></div></div></>; }
    return {
      panel:<div className="space-y-3">
        <Seg label="Structure" value={w.ds} options={DS_LIST.map(x => ({ v:x.v, t:x.t }))} onChange={v => set('ds', v)} />
        <Slider label="Items" min={0} max={N_STOPS.length - 1} value={w.nStop} onChange={v => set('nStop', v)} show={kfmt(n)} />
        <div className="space-y-3 border-t border-line pt-3">{demo}</div>
        <Line1>At {kfmt(n)} items: {fmt(steps, 1)} steps per lookup for the {d.t.toLowerCase()}, against {kfmt(n)} for a linear scan. Used by: {d.dbs.map(x => DB_NAMES[x]).join('; ')}.</Line1>
      </div>,
      chartTitle:'Steps per lookup against items (log scale)',
      chart:<LineChart data={dsSeries(w.ds)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={[1, 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Linear scan" dataKey="scan" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name={d.t} dataKey="ds" stroke={C.good} dot={false} isAnimationActive={false} /><ReferenceLine x={n} stroke={C.muted} strokeDasharray="3 3" /></LineChart>,
      metrics:[{ k:'Steps per lookup', v:fmt(steps, 1) }, { k:'Linear scan would allow', v:qps(dsCap('scan', n)), tone:'bad' }],
      capRps:out ? 0 : cap, baseMs:dsBaseMs(w.ds, n), outage:out, focus:[d.node, ...d.dbs], hot:!out && load > cap ? dbsUp : [], kill,
      note:`One step = one main memory reference, CH16.stepNs = ${CH16.stepNs} ns (book ch. 2); plus CH16.queryOverheadSteps = ${CH16.queryOverheadSteps} per query. Skip list 2·log2 n; B+ tree log${CH16.btreeFanout} n pages; R-tree 2·log${CH16.rtreeFanout} n; inverted index returns CH16.postingShare = ${CH16.postingShare * 100}% of documents; suffix tree walks a ${CH16.patternLen}-character pattern. Assumptions.`,
    };
  }

  // ---------------------------------------------------------------- Stage 5
  case 'db-order': {
    const rows = SQL_ROW_STOPS[w.rowsStop];
    const q:ShopQ = { ...w.q, idx:alive('index') ? w.q.idx : 'none', join:w.q.join === 'index' && !alive('jidx') ? 'nested' : w.q.join };
    const now = shopPlan(q, rows), best = shopPlan(SHOPQ_BEST, rows), st = now.steps[w.step], scanFull = shopPlan({ ...q, idx:'none' }, rows);
    const setQ = <K extends keyof ShopQ>(k:K, v:ShopQ[K]) => set('q', { ...w.q, [k]:v });
    const EXEC = ['FROM', 'JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'SELECT', 'ORDER BY', 'LIMIT'];
    const lines:{ k:ShopStep['key']; t:string }[] = [{ k:'select', t:now.steps[5].clause }, { k:'from', t:'FROM customers c' }, { k:'join', t:now.steps[1].clause },
      { k:'where', t:now.steps[2].clause }, { k:'group', t:'GROUP BY c.id' }, { k:'having', t:now.steps[4].clause }, { k:'order', t:'ORDER BY total_spent DESC' }, { k:'limit', t:now.steps[7].clause }];
    const ord = Object.fromEntries(now.steps.map((s, i) => [s.key, i + 1]));
    const shown = st.rows.slice(0, 12);
    const planBar = (p:ReturnType<typeof shopPlan>) => Object.fromEntries(p.plan.map(o => [o.op.startsWith('Full scan of orders') || o.op.startsWith('Index range') || o.op.startsWith('Index-only') ? 'scan' : o.op.includes('join') ? 'join' : o.op.startsWith('Full scan of customers') || o.op.startsWith('Index lookups') ? 'cust' : o.op.startsWith('Hash aggregate') ? 'group' : o.op.startsWith('Filter') ? 'having' : o.op.startsWith('Sort') ? 'sort' : 'limit', o.cost]));
    const a = planBar(now), b = planBar(best);
    const bars = [['scan', 'Scan orders'], ['cust', 'Customers'], ['join', 'Join'], ['group', 'GROUP BY'], ['having', 'HAVING'], ['sort', 'Sort'], ['limit', 'LIMIT']].map(([k, t]) => ({ k:t, now:Math.round(a[k]) || null, best:Math.round(b[k]) || null }));
    const idxLabel = q.idx === 'covering' ? 'Covering index (order_date, customer_id, amount)' : 'Index on orders.order_date';
    return {
      panel:<div className="space-y-3">
        <Row><Seg label="WHERE written as" value={w.q.sargable ? 'yes' : 'no'} options={[{ v:'yes', t:`o.order_date >= '${SHOP_SINCE}' (sargable)` }, { v:'no', t:'YEAR(o.order_date) >= 2023 (not sargable)' }]} onChange={v => setQ('sargable', v === 'yes')} /></Row>
        <Row><Seg label="Index on orders" value={w.q.idx} options={[{ v:'none' as ShopIdx, t:'none' }, { v:'plain' as ShopIdx, t:'B-tree on order_date' }, { v:'covering' as ShopIdx, t:'covering (order_date, customer_id, amount)' }]} onChange={v => setQ('idx', v)} /></Row>
        <Row><Seg label="Join" value={w.q.join} options={[{ v:'nested' as ShopJoin, t:'no index: nested loop' }, { v:'hash' as ShopJoin, t:'hash join' }, { v:'index' as ShopJoin, t:'index on o.customer_id' }]} onChange={v => setQ('join', v)} /></Row>
        <Row><Slider label="HAVING SUM ≥" min={500} max={2000} step={250} value={w.q.minSpent} onChange={v => setQ('minSpent', v)} show={`$${fmtInt(w.q.minSpent)}`} />
          <Slider label="LIMIT" min={1} max={10} value={w.q.limit} onChange={v => setQ('limit', v)} show={`${w.q.limit}`} />
          <Check label="Try WHERE total_spent >= 1000" value={w.aliasTry} onChange={v => set('aliasTry', v)} />
          <Slider label="Orders table" min={0} max={SQL_ROW_STOPS.length - 1} value={w.rowsStop} onChange={v => set('rowsStop', v)} show={`${kfmt(rows)} rows`} /></Row>
        <div className="flex flex-wrap items-start gap-6">
          <Code>{lines.map(l => <div key={l.k} className={l.k === st.key ? 'bg-accent/10 text-accent' : ''}><span className="mr-2 inline-block w-5 text-right text-muted">{ord[l.k]}</span>{l.t}{l.k === 'where' && w.aliasTry ? <span className="text-bad"> AND total_spent &gt;= 1000</span> : ''}</div>)}</Code>
          <OrderFig current={EXEC[w.step]} />
        </div>
        {w.aliasTry && <Line1 tone="bad">ERROR: column “total_spent” does not exist. WHERE runs third and SELECT sixth, so the alias is not defined yet, and WHERE cannot filter on an aggregate anyway. That condition belongs in HAVING SUM(o.amount) &gt;= 1000, as the query already does.</Line1>}
        <Row><Btn onClick={() => set('step', Math.max(0, w.step - 1))} disabled={w.step === 0}>Previous step</Btn><Btn onClick={() => set('step', Math.min(7, w.step + 1))} disabled={w.step === 7}>Next step</Btn>
          <span className="text-muted">Step {w.step + 1} of 8: <b className="text-ink">{st.clause}</b></span></Row>
        <Line1>{st.note}</Line1>
        <Tbl caption={`${st.rows.length} row${st.rows.length === 1 ? '' : 's'} after this step${st.rows.length > shown.length ? `, first ${shown.length} shown` : ''} (sample of ${SHOP_ORDERS.length} orders)`} head={st.head} rows={shown.map(r => r.map(cell))} />
        <div><div className="mb-1 text-xs text-muted">Execution plan, read bottom-up, with estimated cost in rows touched ({kfmt(rows)}-row orders table)</div>
          <Code>{now.plan.map((o, i) => <div key={i} className={o.bad ? 'text-bad' : ''}>{'  '.repeat(o.depth)}{o.depth ? '└ ' : ''}{o.op} <span className="text-muted">· {o.detail}</span><span className="float-right tabular-nums">{kfmt(o.cost)}</span></div>)}
            <div className="mt-1 border-t border-line pt-1">Total estimated cost <span className="float-right tabular-nums">{kfmt(now.cost)}</span></div></Code></div>
        {!w.q.sargable && <Line1 tone="bad">Not sargable: YEAR() runs on every row{w.q.idx !== 'none' ? ', so the index on order_date sits unused' : ''}. To write sargable queries: (1) no functions or calculations on indexed columns in WHERE; (2) compare the column directly; (3) if a function is unavoidable, use a computed column or a function-based index.</Line1>}
        {now.useIdx && q.idx === 'plain' && now.cost > scanFull.cost && <Line1 tone="bad">This B-tree index costs more than the full scan here: {fmt(now.M / now.S * 100, 0)}% of orders match, and each match needs a table lookup. A covering index removes the lookups; plain indexes pay off on selective filters.</Line1>}
        {now.useIdx && q.idx === 'covering' && <Line1 tone="good">Index-only scan: order_date, customer_id and amount all come from the index, so no table row is read. Fewer I/O operations, less overhead.</Line1>}
        {q.join === 'nested' && <Line1 tone="bad">Nested loop without an index: {kfmt(now.M)} orders × {kfmt(SHOP_CUSTOMERS.length * rows / SHOP_ORDERS.length)} customers. Index the join column (or let the database hash-join) for faster execution.</Line1>}
        <Line1>Index types matter too: a B-tree suits ranges and high-cardinality columns like order_date; a bitmap index suits low-cardinality columns (a status flag) in analytic queries. The best choice depends on data distribution and query types.</Line1>
        <Line1>ORDER BY and LIMIT: sort a small, filtered set and paginate. Sorting a whole large table costs memory and time; an index in the sort order can skip the sort.</Line1>
      </div>,
      chartTitle:`Estimated cost per plan step (rows touched, log scale), ${kfmt(rows)}-row table`,
      chart:<BarChart data={bars}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={10} /><YAxis fontSize={11} scale="log" domain={[1, 'auto']} allowDataOverflow tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar dataKey="now" name="As configured" fill={C.accent} isAnimationActive={false} /><Bar dataKey="best" name="Sargable, covering index, indexed join" fill={C.good} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Plan cost', v:kfmt(now.cost), tone:now.cost <= best.cost * 1.01 ? 'good' : now.cost > best.cost * 10 ? 'bad' : undefined }, { k:'Index used', v:now.useIdx ? 'Yes' : 'No', tone:now.useIdx ? 'good' : 'bad' },
        { k:'Result rows', v:`${now.steps[7].rows.length}` }],
      capRps:now.cap, baseMs:CH16.memQueryMs + 1000 / Math.max(now.cap, 1e-6), outage:!alive('storage') || !alive('executor'),
      hide:[...(q.idx === 'none' ? ['index'] : []), ...(w.q.join === 'index' ? [] : ['jidx'])], overrides:{ index:{ label:idxLabel } },
      focus:w.step <= 2 ? ['storage', ...(now.useIdx ? ['index'] : []), ...(q.join === 'index' ? ['jidx'] : [])] : ['executor'], hot:load > now.cap ? ['executor'] : [],
      kill:{ storage:[true, 'The storage engine is down: no table can be read, so every query fails. Restart it or fail over to a replica.'], executor:[true, 'The executor crashed: plans are made but none run. Restart the database process.'],
        ...(w.q.idx !== 'none' ? { index:[false, 'The order_date index is unusable: the optimizer falls back to a full scan of orders. Same result, more rows read. Rebuild the index.'] as [boolean, string] } : {}),
        ...(w.q.join === 'index' ? { jidx:[false, 'The join index is unusable: the plan falls back to a nested loop over every customer. Rebuild it, or allow a hash join.'] as [boolean, string] } : {}) },
      figure:'Diagram: the optimizer’s plan and the executor [5]',
      note:`Costs in row-equivalents: a scanned row = 1, a B-tree descent = CH16.btreeSeekRows (${CH16.btreeSeekRows}), a table lookup = CH16.lookupRows (${CH16.lookupRows}), a function call = CH16.fnRows (${CH16.fnRows}); the ${SHOP_ORDERS.length}-order sample is scaled to the table size. Capacity = CH16.rowsPerSec (${kfmt(CH16.rowsPerSec)}/s) ÷ cost. Assumptions, not benchmarks.`,
    };
  }

  // ---------------------------------------------------------------- Stage 6
  case 'db-acid': {
    const views = <Views value={w.v6} onChange={v => set('v6', v)} options={[{ v:'atomic', t:'Atomicity' }, { v:'consistent', t:'Consistency' }, { v:'isolation', t:'Isolation' }, { v:'durable', t:'Durability' }]} />;
    const factor = isoFactor(w.iso, w.contention), cap = CH16.dbQps * factor;
    const repIds = Array.from({ length:w.repD }, (_, k) => `rep${k + 1}`), primUp = alive('primary'), repsUp = repIds.filter(alive).length;
    const base = { capRps:cap, baseMs:commitMs(w.durab) };
    const copies = (primUp ? 1 : 0) + (w.durab === 'replicated' ? repsUp : 0);
    const show = (extra:string[]) => hideAllBut(ALL6, ['app', 'tm', 'primary', ...(w.durab !== 'memory' ? ['wal'] : []), ...repIds, ...extra]);
    const primKill:[boolean, string] = w.durab === 'replicated' && repsUp > 0 ? [false, 'The primary is gone. A replica already holds every committed transaction and is promoted: no commit is lost, writes pause briefly.']
      : [true, w.durab === 'memory' ? 'The primary is gone and nothing was logged: committed transactions are lost. Turn on the write-ahead log.' : 'The primary is gone. Its log survives on disk, so commits come back when it restarts; until then nothing runs. Add a replica to fail over instead.'];
    const kill:Record<string, [boolean, string]> = { primary:primKill }; repIds.forEach((id, k) => { kill[id] = [false, `Replica ${k + 1} is down: commits still succeed on the others. Bring it back to keep the same protection.`]; });
    if (w.v6 === 'atomic') {
      const A0 = 300, B0 = 200, failed = w.failMid && w.aStep >= 2, debit = w.aStep >= 1, credit = !w.failMid && w.aStep >= 2;
      const alice = failed ? (w.noUndo ? A0 - 100 : A0) : debit ? A0 - 100 : A0, bob = credit ? B0 + 100 : B0;
      const log = [...(debit ? ['undo: alice.balance = 300'] : []), ...(credit ? ['undo: bob.balance = 200'] : []), ...(failed ? [w.noUndo ? 'crash: no undo log, the debit stays' : 'ROLLBACK: restore alice.balance = 300'] : []), ...(w.aStep >= 3 && !w.failMid ? ['COMMIT'] : [])];
      const stepsTxt = ['BEGIN', "UPDATE accounts SET balance = balance - 100 WHERE name = 'alice'", w.failMid ? 'crash: the server fails here' : "UPDATE accounts SET balance = balance + 100 WHERE name = 'bob'", w.failMid ? '(never reached)' : 'COMMIT'];
      return {
        panel:<div className="space-y-3">{views}
          <Row><Check label="Fail after Alice is debited" value={w.failMid} onChange={v => { set('failMid', v); set('aStep', 0); }} /><Check label="No undo log (atomicity off)" value={w.noUndo} onChange={v => set('noUndo', v)} />
            <Btn onClick={() => set('aStep', Math.min(3, w.aStep + 1))} disabled={w.aStep >= 3}>Next step</Btn><Btn onClick={() => set('aStep', 0)}>Reset</Btn></Row>
          <Code>{stepsTxt.map((t, i) => <div key={i} className={i < w.aStep + 1 && i <= w.aStep ? (i === 2 && w.failMid ? 'text-bad' : 'text-ink') : 'text-muted'}>{i <= w.aStep ? '▸ ' : '  '}{t}</div>)}</Code>
          <Tbl head={['Account', 'Balance']} rows={[['Alice', `$${alice}`], ['Bob', `$${bob}`], ['Total', <b key="t" className={alice + bob === A0 + B0 ? 'text-good' : 'text-bad'}>${alice + bob}</b>]]} />
          <Tbl caption="Transaction log" head={['Entry']} rows={log.length ? log.map(l => [l]) : [['(empty)']]} />
          <Line1 tone={alice + bob === A0 + B0 ? 'good' : 'bad'}>{alice + bob === A0 + B0 ? (failed ? 'The failure rolled back the debit using the log: as if the transfer never happened.' : 'Money is conserved: both updates happen, or neither.') : '$100 vanished: the debit happened without the credit. This is what atomicity prevents.'}</Line1>
        </div>,
        metrics:[{ k:'Total money', v:`$${alice + bob}`, tone:alice + bob === A0 + B0 ? 'good' : 'bad' }],
        ...base, hide:show(['wal']), focus:['tm', 'wal'], hot:load > cap ? ['primary'] : [], kill, overrides:{ wal:{ label:'Transaction log (undo)' } },
        figure:'Diagram: a transfer inside one transaction [6]', note:`Capacity: CH16.dbQps (${fmtInt(CH16.dbQps)}) × the isolation factor set in the Isolation view. Base latency: commit time for the durability mode set in the Durability view.`,
      };
    }
    if (w.v6 === 'consistent') {
      const bal = 300, ok = w.withdraw <= bal;
      return {
        panel:<div className="space-y-3">{views}
          <Code>{'CREATE TABLE accounts (\n  name    VARCHAR(40) PRIMARY KEY,\n  balance DECIMAL CHECK (balance >= 0)\n);'}</Code>
          <Slider label="Alice withdraws" min={0} max={500} step={25} value={w.withdraw} onChange={v => set('withdraw', v)} show={`$${w.withdraw}`} />
          <Line1 tone={ok ? 'good' : 'bad'}>{ok ? `Committed: Alice’s balance is $${bal - w.withdraw}. Every rule still holds.` : `Cancelled: the new balance would be $${bal - w.withdraw}, which violates CHECK (balance >= 0). The database detected it and rolled the transaction back; the balance stays $${bal}.`}</Line1>
          <Line1>The database enforces constraints, triggers and other rules itself, on every transaction, so no application bug can write invalid data around them.</Line1>
        </div>,
        metrics:[{ k:'Alice’s balance', v:`$${ok ? bal - w.withdraw : bal}`, tone:ok ? undefined : 'bad' }],
        ...base, hide:show(['rules']), focus:['rules'], hot:[...(!ok ? ['rules'] : []), ...(load > cap ? ['primary'] : [])], kill,
        figure:'Diagram: constraints checked inside the transaction [6]', note:`Capacity: CH16.dbQps × the isolation factor; constraint checks are assumed free here.`,
      };
    }
    if (w.v6 === 'isolation') {
      const allows = ISO_ALLOWS[w.iso][w.anomaly];
      const scen:Record<Anomaly, { steps:{ t:1|2; text:string; tone?:'good'|'bad' }[]; out:string }> = {
        dirty:{ steps:[{ t:1, text:'BEGIN\nbalance $100' }, { t:1, text:'withdraw $20\n(not committed)' }, { t:2, text:`SELECT balance\n→ $${allows ? 80 : 100}`, tone:allows ? 'bad' : 'good' }, { t:1, text:'ROLLBACK\nback to $100' }],
          out:allows ? 'T2 read $80, a balance that never existed: a dirty read.' : 'T2 sees only committed data: $100.' },
        nonrepeat:{ steps:[{ t:1, text:'SELECT balance\n→ $100' }, { t:2, text:'withdraw $20\nCOMMIT' }, { t:1, text:`SELECT balance\n→ $${allows ? 80 : 100}`, tone:allows ? 'bad' : 'good' }, { t:1, text:'COMMIT' }],
          out:allows ? 'Same row, same transaction, two answers ($100 then $80): a non-repeatable read.' : 'T1 reads from a consistent snapshot: $100 both times.' },
        phantom:{ steps:[{ t:1, text:'transfers < $100\n→ 2 rows' }, { t:2, text:'INSERT $50 transfer\nCOMMIT' }, { t:1, text:`transfers < $100\n→ ${allows ? 3 : 2} rows`, tone:allows ? 'bad' : 'good' }, { t:1, text:'COMMIT' }],
          out:allows ? 'The rerun shows a $50 transfer that was not there before: a phantom read.' + (w.iso === 'rr' ? ' (The SQL standard allows this at repeatable read; some databases, such as PostgreSQL, prevent it there.)' : '') : 'Serializable: the rerun returns the same 2 rows.' },
      };
      const sc = scen[w.anomaly];
      return {
        panel:<div className="space-y-3">{views}
          <Row><Seg label="Isolation level" value={w.iso} options={(Object.keys(ISO_NAMES) as Iso[]).map(l => ({ v:l, t:ISO_NAMES[l] }))} onChange={v => set('iso', v)} /></Row>
          <Row><Seg label="Scenario" value={w.anomaly} options={[{ v:'dirty' as Anomaly, t:'Dirty read' }, { v:'nonrepeat' as Anomaly, t:'Non-repeatable read' }, { v:'phantom' as Anomaly, t:'Phantom read' }]} onChange={v => set('anomaly', v)} />
            <Slider label="Contention" min={0} max={50} step={5} value={w.contention} onChange={v => set('contention', v)} show={`${w.contention}%`} /></Row>
          <IsoFig steps={sc.steps} />
          <Line1 tone={allows ? 'bad' : 'good'}>{sc.out}</Line1>
          <Tbl caption="What each level allows" head={['Level', 'Dirty read', 'Non-repeatable read', 'Phantom read', 'Throughput']} hi={i => (Object.keys(ISO_NAMES) as Iso[])[i] === w.iso ? 'accent' : undefined}
            rows={(Object.keys(ISO_NAMES) as Iso[]).map(l => [ISO_NAMES[l], ...(['dirty', 'nonrepeat', 'phantom'] as Anomaly[]).map(a => <span key={a} className={ISO_ALLOWS[l][a] ? 'text-bad' : 'text-good'}>{ISO_ALLOWS[l][a] ? 'possible' : 'prevented'}</span>), qps(CH16.dbQps * isoFactor(l, w.contention))])} />
        </div>,
        chartTitle:`Transactions/s by isolation level at ${w.contention}% contention`,
        chart:<BarChart data={isoSeries(w.contention)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="l" fontSize={10} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} />
          <Bar dataKey="tps" name="tx/s" isAnimationActive={false}>{(Object.keys(ISO_NAMES) as Iso[]).map(l => <Cell key={l} fill={l === w.iso ? C.accent : C.soft} />)}</Bar><ReferenceLine y={load} stroke={C.bad} strokeDasharray="3 3" /></BarChart>,
        metrics:[{ k:'Isolation factor', v:`${fmt(factor * 100, 0)}%` }, { k:'Anomaly', v:allows ? 'possible' : 'prevented', tone:allows ? 'bad' : 'good' }],
        ...base, hide:show(['locks']), focus:['locks'], hot:load > cap ? ['primary'] : [], kill,
        figure:'Diagram: concurrent transactions behind locks and snapshots [6]',
        note:`Throughput = CH16.dbQps ÷ (1 + contention × share that waits (CH16.isoBlock: ${Object.values(CH16.isoBlock).join(', ')}) × CH16.blockCost ${CH16.blockCost}). Assumptions; anomaly table per the SQL standard.`,
      };
    }
    // durable
    const lost = w.crashed ? (w.durab === 'memory' ? w.committed : 0) : 0;
    return {
      panel:<div className="space-y-3">{views}
        <Row><Seg label="On COMMIT" value={w.durab} options={[{ v:'memory' as Durab, t:'Write to memory only' }, { v:'wal' as Durab, t:'Write-ahead log, fsync' }, { v:'replicated' as Durab, t:'Log + replicate' }]} onChange={v => { set('durab', v); set('crashed', false); }} />
          {w.durab === 'replicated' && <Slider label="Replicas" min={1} max={2} value={w.repD} onChange={v => set('repD', v)} show={`${w.repD}`} />}</Row>
        <Row><Btn onClick={() => { set('committed', w.committed + 1); set('crashed', false); }}>Commit a transfer</Btn><Btn onClick={() => set('crashed', true)} disabled={w.committed === 0}>Pull the power</Btn>
          <Btn onClick={() => { set('committed', 0); set('crashed', false); }}>Reset</Btn></Row>
        <Line1 tone={w.crashed ? (lost ? 'bad' : 'good') : undefined}>{!w.crashed ? `${w.committed} transfer${w.committed === 1 ? '' : 's'} committed. Commit time: ${ms(commitMs(w.durab))}.`
          : lost ? `Power lost: all ${lost} committed transfer${lost === 1 ? '' : 's'} vanished, because they were only in memory. Durability failed.`
          : w.durab === 'wal' ? `Power lost, then restarted: the write-ahead log on disk is replayed and all ${w.committed} transfer${w.committed === 1 ? '' : 's'} are back.`
          : `Power lost on the primary: ${w.repD} replica${w.repD > 1 ? 's' : ''} already hold all ${w.committed} transfers, so one takes over at once.`}</Line1>
        <Line1>Durability costs latency: the fsync waits for the disk (CH16.fsyncMs), and synchronous replication waits a data-center round trip.</Line1>
      </div>,
      chartTitle:'Commit latency by durability mode (ms)',
      chart:<BarChart data={(['memory', 'wal', 'replicated'] as Durab[]).map(d => ({ k:d === 'memory' ? 'Memory only' : d === 'wal' ? 'Log + fsync' : 'Log + replicate', ms:commitMs(d), d }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} />
        <Bar dataKey="ms" name="ms" isAnimationActive={false}>{(['memory', 'wal', 'replicated'] as Durab[]).map(d => <Cell key={d} fill={d === w.durab ? C.accent : C.soft} />)}</Bar></BarChart>,
      metrics:[{ k:'Committed', v:`${w.committed}` }, { k:'Lost in crash', v:`${lost}`, tone:lost ? 'bad' : 'good' }, { k:'Live copies of each commit', v:`${copies}`, tone:copies > 1 ? 'good' : 'bad' }],
      ...base, hide:show(w.durab === 'replicated' ? [] : []), focus:['wal', 'primary'], hot:load > cap && primUp ? ['primary'] : [], kill, outage:!primUp && primKill[0],
      edges:[edge('app', 'tm', 'BEGIN … COMMIT'), ...(w.durab !== 'memory' ? [edge('tm', 'wal', 'log first'), edge('wal', 'primary', 'apply')] : [edge('tm', 'primary', 'in memory')]), ...repIds.map(id => edge('primary', id, 'replicate'))],
      figure:'Diagram: write-ahead log and replicas [6]',
      note:`Commit time = CH16.memQueryMs (${CH16.memQueryMs}) + CH16.fsyncMs (${CH16.fsyncMs}, assumption) + CH16.dcRttMs (${CH16.dcRttMs} ms, book ch. 2) when replicated.`,
    };
  }

  // ---------------------------------------------------------------- Stage 7
  case 'db-roadmap': {
    const views = <Views value={w.v7} onChange={v => set('v7', v)} options={[{ v:'joins', t:'Joins' }, { v:'constraints', t:'Keys and constraints' }, { v:'aggregate', t:'Aggregates' }, { v:'indexes', t:'Indexes' }, { v:'languages', t:'Types and sublanguages' }, { v:'checklist', t:'Chapter checklist' }]} />;
    const rows7 = [1e3, 1e4, 1e5, 1e6, 1e7, 1e8][w.rowsStop7], ic = indexCost(rows7, w.idxCount, w.read7), dbUp = alive('db');
    const common = { capRps:ic.cap, baseMs:CH16.memQueryMs + ic.avg / CH16.rowsPerSec * 1000, outage:!dbUp, kill:{ db:[true, 'The database server is down: every query fails. Restart it or fail over to a replica.'] as [boolean, string] }, hot:dbUp && load > ic.cap ? ['db'] : [] };
    const idxNote = `Capacity: CH16.rowsPerSec (${kfmt(CH16.rowsPerSec)}) ÷ rows touched per query, from the Indexes view (${kfmt(rows7)} rows, ${w.idxCount} index${w.idxCount === 1 ? '' : 'es'}, ${w.read7}% reads). An index page visit costs CH16.indexTouchRows = ${CH16.indexTouchRows} row-equivalents.`;
    if (w.v7 === 'joins') {
      const L = w.join === 'left' || w.join === 'full', R = w.join === 'right' || w.join === 'full';
      const res:Cell16[][] = [];
      CUSTOMERS.forEach(c => { const os = ORDERS.filter(o => o.customer_id === c.id); if (os.length) os.forEach(o => res.push([c.name, o.id, o.amount])); else if (L) res.push([c.name, null, null]); });
      if (R) ORDERS.filter(o => !CUSTOMERS.some(c => c.id === o.customer_id)).forEach(o => res.push([null, o.id, o.amount]));
      return {
        panel:<div className="space-y-3">{views}
          <Seg label="Join" value={w.join} options={[{ v:'inner' as const, t:'INNER' }, { v:'left' as const, t:'LEFT' }, { v:'right' as const, t:'RIGHT' }, { v:'full' as const, t:'FULL OUTER' }]} onChange={v => set('join', v)} />
          <div className="flex flex-wrap items-start gap-6"><JoinVenn kind={w.join} />
            <Code>{`SELECT c.name, o.id, o.amount\nFROM customers c\n${w.join === 'full' ? 'FULL OUTER' : w.join.toUpperCase()} JOIN orders o\n  ON o.customer_id = c.id;`}</Code></div>
          <Tbl caption={`${res.length} rows`} head={['c.name', 'o.id', 'o.amount']} rows={res.map(r => r.map(cell))} hi={i => res[i].includes(null) ? 'bad' : undefined} />
          <Line1>{w.join === 'inner' ? 'INNER: customers with their orders. Farah (no orders) and guest order 112 (no customer) are excluded.' : w.join === 'left' ? 'LEFT: every customer; Farah appears with NULLs because she has no orders.'
            : w.join === 'right' ? 'RIGHT: every order; guest order 112 appears with a NULL customer.' : 'FULL OUTER: everything from both sides, NULLs where there is no match.'}</Line1>
        </div>,
        metrics:[{ k:'Rows returned', v:`${res.length}` }], ...common, focus:['select'], figure:'Diagram: the SQL learning roadmap [7]', note:idxNote,
      };
    }
    if (w.v7 === 'constraints') {
      const insertP = () => {
        const name = w.pName.trim(), stock = w.pStock.trim() === '' ? 0 : +w.pStock;
        const err = w.products.some(p => p.id === w.pId) ? `PRIMARY KEY violated: product_id ${w.pId} already exists.` : !name ? 'NOT NULL violated: name is required.'
          : w.products.some(p => p.name.toLowerCase() === name.toLowerCase()) ? `UNIQUE violated: a product named “${name}” already exists.` : !(w.pPrice > 0) ? `CHECK violated: price must be greater than 0 (got ${w.pPrice}).` : null;
        if (err) { set('cMsg', { ok:false, text:err }); return; }
        set('products', [...w.products, { id:w.pId, name, price:w.pPrice, stock }]); set('pId', w.pId + 1);
        set('cMsg', { ok:true, text:`Inserted product ${w.pId}.${w.pStock.trim() === '' ? ' stock took its DEFAULT of 0.' : ''}` });
      };
      const insertO = () => { if (!w.products.some(p => p.id === w.oPid)) { set('cMsg', { ok:false, text:`FOREIGN KEY violated: no product with product_id ${w.oPid}. The order would point at nothing.` }); return; }
        set('orders7', [...w.orders7, w.oPid]); set('cMsg', { ok:true, text:`Inserted an order for product ${w.oPid}.` }); };
      return {
        panel:<div className="space-y-3">{views}
          <Code>{'CREATE TABLE products (\n  product_id INT PRIMARY KEY,\n  name       VARCHAR(80) NOT NULL UNIQUE,\n  price      DECIMAL CHECK (price > 0),\n  stock      INT DEFAULT 0\n);\nCREATE TABLE orders (\n  order_id   INT PRIMARY KEY,\n  product_id INT REFERENCES products(product_id)\n);'}</Code>
          <Row><Num label="product_id" value={w.pId} onChange={v => set('pId', v)} /><Text label="name" value={w.pName} onChange={v => set('pName', v)} w="w-28" /><Num label="price" value={w.pPrice} onChange={v => set('pPrice', v)} />
            <Text label="stock (blank = DEFAULT)" value={w.pStock} onChange={v => set('pStock', v.replace(/[^0-9]/g, ''))} w="w-16" /><Btn onClick={insertP}>INSERT product</Btn></Row>
          <Row><Num label="Order for product_id" value={w.oPid} onChange={v => set('oPid', v)} /><Btn onClick={insertO}>INSERT order</Btn></Row>
          {w.cMsg && <Line1 tone={w.cMsg.ok ? 'good' : 'bad'}>{w.cMsg.text}</Line1>}
          <div className="flex flex-wrap gap-6"><Tbl caption="products" head={['product_id', 'name', 'price', 'stock']} rows={w.products.map(p => [p.id, p.name, p.price, p.stock])} />
            <Tbl caption="orders" head={['order_id', 'product_id']} rows={w.orders7.length ? w.orders7.map((p, i) => [i + 1, p]) : [['(none)', '']]} /></div>
          <Line1>Try a duplicate id, an existing name, a price of 0, or an order for a product that does not exist. Normalization keeps each fact in one table; keys link them.</Line1>
        </div>,
        metrics:[{ k:'Products', v:`${w.products.length}` }, { k:'Orders', v:`${w.orders7.length}` }], ...common, focus:['keys', 'norm'], figure:'Diagram: the SQL learning roadmap [7]', note:idxNote,
      };
    }
    if (w.v7 === 'aggregate') {
      const kept = AGG.filter(a => a.n > w.having);
      return {
        panel:<div className="space-y-3">{views}
          <Slider label="HAVING COUNT(*) >" min={0} max={20} value={w.having} onChange={v => set('having', v)} show={`${w.having}`} />
          <Code>{`SELECT customer, COUNT(*) AS orders, SUM(amount), ROUND(AVG(amount), 2), MIN(amount), MAX(amount)\nFROM orders\nGROUP BY customer\nHAVING COUNT(*) > ${w.having};`}</Code>
          <Tbl caption={`${kept.length} customer${kept.length === 1 ? '' : 's'} with more than ${w.having} orders`} head={['customer', 'COUNT', 'SUM', 'ROUND(AVG, 2)', 'MIN', 'MAX']}
            rows={AGG.map(a => [a.name, a.n, a.sum, a.avg === null ? cell(null) : fmt(a.avg, 2), cell(a.min), cell(a.max)])} hi={i => AGG[i].n > w.having ? 'good' : undefined} />
          <Line1>GROUP BY makes one row per customer; aggregates summarize each group; HAVING filters groups by an aggregate. Farah has no orders, so a plain GROUP BY over orders never sees her.</Line1>
        </div>,
        chartTitle:'Orders per customer and the HAVING threshold',
        chart:<BarChart data={AGG.map(a => ({ k:a.name, n:a.n }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} />
          <Bar dataKey="n" name="orders" isAnimationActive={false}>{AGG.map(a => <Cell key={a.name} fill={a.n > w.having ? C.good : C.soft} />)}</Bar><ReferenceLine y={w.having} stroke={C.bad} strokeDasharray="4 3" /></BarChart>,
        metrics:[{ k:'Groups kept', v:`${kept.length}/${AGG.length}` }], ...common, focus:['agg', 'ops'], figure:'Diagram: the SQL learning roadmap [7]', note:idxNote,
      };
    }
    if (w.v7 === 'indexes') {
      const noIdx = indexCost(rows7, 0, w.read7);
      return {
        panel:<div className="space-y-3">{views}
          <Row><Slider label="Table rows" min={0} max={5} value={w.rowsStop7} onChange={v => set('rowsStop7', v)} show={kfmt(rows7)} /><Slider label="Indexes" min={0} max={5} value={w.idxCount} onChange={v => set('idxCount', v)} show={`${w.idxCount}`} />
            <Slider label="Reads" min={0} max={100} step={5} value={w.read7} onChange={v => set('read7', v)} show={`${w.read7}%`} /></Row>
          <Tbl head={['', 'Lookup (rows touched)', 'Insert (rows touched)', 'Queries/s']} hi={i => i === (w.idxCount ? 1 : 0) ? 'accent' : undefined} rows={[
            ['No index: full scan', kfmt(noIdx.read), kfmt(noIdx.write), qps(noIdx.cap)],
            [`${Math.max(1, w.idxCount)} B-tree index${w.idxCount > 1 ? 'es' : ''}, depth ${ic.d}`, kfmt(indexCost(rows7, Math.max(1, w.idxCount), w.read7).read), kfmt(indexCost(rows7, Math.max(1, w.idxCount), w.read7).write), qps(indexCost(rows7, Math.max(1, w.idxCount), w.read7).cap)],
          ]} />
          <Line1 tone={w.idxCount ? 'good' : 'bad'}>{w.idxCount ? `Like a book’s index: a lookup visits ${ic.d} page${ic.d > 1 ? 's' : ''} instead of reading ${kfmt(rows7)} rows. Each insert, update or delete must also update ${w.idxCount} index${w.idxCount > 1 ? 'es' : ''}.` : `Without an index every lookup reads all ${kfmt(rows7)} rows.`}</Line1>
          {w.read7 < 50 && w.idxCount > 2 && <Line1 tone="bad">Write-heavy with {w.idxCount} indexes: the index upkeep now dominates. Keep only the indexes your queries use.</Line1>}
        </div>,
        chartTitle:'Rows touched against table size (log scale)',
        chart:<LineChart data={indexSeries(w.idxCount)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={[1, 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
          <Line name="Lookup, full scan" dataKey="scan" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Lookup, with index" dataKey="lookup" stroke={C.good} dot={false} isAnimationActive={false} />
          <Line name={`Insert, ${w.idxCount} index${w.idxCount === 1 ? '' : 'es'}`} dataKey="insert" stroke={C.accent} strokeDasharray="5 4" dot={false} isAnimationActive={false} /><ReferenceLine x={rows7} stroke={C.muted} strokeDasharray="3 3" /></LineChart>,
        metrics:[{ k:'Index depth', v:`${ic.d}` }, { k:'Avg rows touched', v:kfmt(ic.avg) }], ...common, focus:['idx'], figure:'Diagram: the SQL learning roadmap [7]', note:idxNote,
      };
    }
    if (w.v7 === 'languages') {
      return {
        panel:<div className="space-y-3">{views}
          <Tbl caption="Data types" head={['Kind', 'Types', 'Example column']} rows={[['Numeric', 'INT, DECIMAL', 'quantity INT, price DECIMAL(10,2)'], ['String', 'VARCHAR, TEXT', 'name VARCHAR(80), review TEXT'], ['Date and time', 'DATE, TIMESTAMP', 'shipped_on DATE, created_at TIMESTAMP'], ['Boolean', 'BIT', 'is_active BIT']]} />
          <Tbl caption="SQL sublanguages" head={['Sublanguage', 'Purpose', 'Statements']} rows={[
            ['DDL: data definition', 'Table structure', 'CREATE TABLE, ALTER TABLE'], ['DML: data manipulation', 'Rows', 'SELECT, INSERT, UPDATE, DELETE'],
            ['DCL: data control', 'Access permissions', 'GRANT, REVOKE'], ['TCL: transaction control', 'Transactions, ACID (stage 6)', 'COMMIT, ROLLBACK, SAVEPOINT']]} />
          <Tbl caption="Functions and operators" head={['Kind', 'Examples']} rows={[['Logical', 'AND, OR, NOT'], ['Numeric', 'SUM, AVG, ROUND, + − × ÷'], ['String', 'CONCAT, SUBSTRING, LIKE pattern matching'], ['Date and time', 'GETDATE, DATEADD'], ['Aggregate', 'COUNT, MIN, MAX (with GROUP BY, HAVING)']]} />
          <Code>{"-- A subquery inside an UPDATE\nUPDATE products SET price = price * 0.9\nWHERE product_id IN (SELECT product_id FROM orders GROUP BY product_id HAVING COUNT(*) < 5);"}</Code>
        </div>,
        metrics:[], ...common, focus:['types', 'lang', 'dml'], figure:'Diagram: the SQL learning roadmap [7]', note:idxNote,
      };
    }
    // checklist
    return {
      panel:<div className="space-y-3">{views}
        <ul className="space-y-1.5">{TAKEAWAYS.map((t, i) => <li key={i}><Check label={t} value={w.done.includes(i)} onChange={() => set('done', flip(w.done, i))} /></li>)}</ul>
        <Line1 tone={w.done.length === TAKEAWAYS.length ? 'good' : undefined}>{w.done.length}/{TAKEAWAYS.length} takeaways ticked.</Line1>
        <div><div className="mb-1 text-xs text-muted">References</div><ol className="space-y-0.5 text-xs">{REFS.map(([t, h]) => <li key={h}><a href={h} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">{t}</a></li>)}</ol></div>
      </div>,
      metrics:[{ k:'Takeaways', v:`${w.done.length}/${TAKEAWAYS.length}`, tone:w.done.length === TAKEAWAYS.length ? 'good' : undefined }], ...common, focus:['next'], figure:'Diagram: the SQL learning roadmap [7]', note:idxNote,
    };
  }

  default: return null;
  }
}
