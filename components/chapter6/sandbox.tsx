'use client';
// Chapter 6 sandbox widgets: design a key-value store. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts (CH6).
import type { ReactNode } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import type { Extra, E } from '@/content/types';
import { e } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import { TABLE_6_1, VC_STEPS, CONFLICT_STEPS, NODE_TASKS, SUMMARY_6, MERKLE_S1, RING_MAX, sIds, hashRingEdges, stages } from '@/content/chapter6';
import {
  MODEL, CH6, hash32, hashHex, buildRing, ringIndex, preferenceList, ringShares, ringCapacity, movedModN, movedRing,
  kvCapacity, quorum, staleReadProb, staleAfterMs, failBelow, ninesOf, minutesPerYear, partitionSeries, replicaFail, conflictProb,
  vcBump, vcMerge, vcCompare, vcText, vcBytes, allToAllMessages, gossipMessages, gossipRounds,
  merkle, merkleDiff, merkleSync, writePath, writeDiskSeries, bloomFp, bloomOptimalK, readPath6, readDiskSeries,
  singleServer, singleRamSeries, kvEstimate, KV_EST_DEFAULTS, multiDc, dcSeries, fmt, fmtInt, fmtBytes, fmtPct, roundMs,
  type KvEstInput, type VClock,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

export type W6 = {
  key:string; val:string; store:[string, string][]; out:string;
  est:KvEstInput;
  dataGB:number; compress:boolean; tiered:boolean;
  pick:string[]; mode:'CP'|'AP'; ver:number; n3ver:number;
  servers:number; vnodes:number; big:boolean; ringKey:string;
  n:number; w:number; r:number;
  model:'strong'|'eventual';
  cStep:number; vStep:number; va:number[]; vb:number[]; writers:number;
  hb:number[]; last:number[]; clock:number; fanout:number;
  sloppy:boolean; outageSec:number;
  s2:(string|null)[]; mKeysIx:number; mBucketsIx:number; mDiffsIx:number;
  dcs:number; sync:boolean; coord:string;
  inPlace:boolean; memMB:number; pairKB:number;
  bits:number; k:number; sst:number; memHit:number; bloom:boolean; probe:string; bloomSet:string[]; trace:'hit'|'miss';
};
export const W6_0: W6 = {
  key:'last_logged_in_at', val:'2026-12-07T09:00Z', store:TABLE_6_1, out:'',
  est:KV_EST_DEFAULTS,
  dataGB:128, compress:false, tiered:false,
  pick:['A','P'], mode:'AP', ver:1, n3ver:1,
  servers:CH6.ringServers, vnodes:CH6.vnodes, big:false, ringKey:'key0',
  n:CH6.n, w:CH6.w, r:CH6.r,
  model:'eventual',
  cStep:0, vStep:-1, va:[1, 1, 0], vb:[1, 2, 0], writers:4,
  hb:[...CH6.heartbeats], last:CH6.heartbeats.map(() => 0), clock:0, fanout:CH6.gossipFanout,
  sloppy:true, outageSec:600,
  s2:MERKLE_S1.map((v, k) => k === 7 ? null : v), mKeysIx:3, mBucketsIx:3, mDiffsIx:3,
  dcs:2, sync:false, coord:'n6',
  inPlace:false, memMB:CH6.memtableMB, pairKB:CH6.pairKB,
  bits:CH6.bloomBitsPerKey, k:CH6.bloomHashes, sst:CH6.sstables, memHit:90, bloom:true, probe:'150', bloomSet:TABLE_6_1.map(([k]) => k), trace:'miss',
};

type Set = <K extends keyof W6>(k:K, v:W6[K]) => void;
type Args = { extra:Extra; w:W6; set:Set; dead:string[]; load:number; setLoad:(v:number) => void; loadMax:number; jump:(x:Extra) => void };

// ---------- Small UI primitives, styled like the earlier chapters ----------

function Slider({ label, min, max, step = 1, value, onChange, show }: { label:string; min:number; max:number; step?:number; value:number; onChange:(v:number) => void; show:string }) {
  return <label className="flex items-center gap-3">{label} <input type="range" min={min} max={max} step={step} value={value} onChange={ev => onChange(+ev.target.value)} className="accent-[#2f5d7c]" /><span className="min-w-16 tabular-nums">{show}</span></label>;
}
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Bar1 = ({ pct, tone = 'accent' }: { pct:number; tone?:'accent'|'bad'|'good' }) =>
  <div className="h-1.5 w-full rounded bg-line"><div className={`h-1.5 rounded ${tone === 'bad' ? 'bg-bad' : tone === 'good' ? 'bg-good' : 'bg-accent'}`} style={{ width:`${Math.max(1, Math.min(100, pct))}%` }} /></div>;
const Btn = ({ children, onClick, on, tone, label }: { children:ReactNode; onClick:() => void; on?:boolean; tone?:'good'|'bad'; label?:string }) =>
  <button onClick={onClick} aria-pressed={on} aria-label={label} className={`rounded border px-2.5 py-1 text-xs ${on ? (tone === 'good' ? 'border-good bg-good/10 text-good' : tone === 'bad' ? 'border-bad bg-bad/10 text-bad' : 'border-accent bg-accent/10 text-accent') : 'border-line hover:border-accent'}`}>{children}</button>;
const Stat = ({ k, v, tone }: { k:string; v:ReactNode; tone?:'good'|'bad' }) =>
  <div><span className="text-muted">{k} </span><b className={`tabular-nums ${tone === 'good' ? 'text-good' : tone === 'bad' ? 'text-bad' : ''}`}>{v}</b></div>;
const Check = ({ label, value, onChange }: { label:string; value:boolean; onChange:(v:boolean) => void }) =>
  <label className="flex items-center gap-2"><input type="checkbox" checked={value} onChange={ev => onChange(ev.target.checked)} />{label}</label>;
const Txt = ({ label, value, onChange, width = 'w-36' }: { label:string; value:string; onChange:(v:string) => void; width?:string }) =>
  <label className="flex items-center gap-2">{label} <input value={value} onChange={ev => onChange(ev.target.value)} className={`${width} rounded border border-line px-2 py-1`} /></label>;
/** A slider over fixed stops (log-like ranges). */
const Stops = ({ label, stops, ix, onChange, show }: { label:string; stops:readonly number[]; ix:number; onChange:(ix:number) => void; show:(v:number) => string }) =>
  <Slider label={label} min={0} max={stops.length - 1} value={ix} onChange={onChange} show={show(stops[ix])} />;
const pct = (x:number, d = 0) => `${fmt(x * 100, d)}%`;
const ms = (x:number) => isFinite(x) ? `${roundMs(x)} ms` : 'fails';
const compact = (v:number) => v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : fmt(v, 2);

const KEY_STOPS = [0.1, 0.5, 1, 2, 5, 10, 20, 50, 100] as const;          // billions of keys
const RAM_STOPS = [64, 128, 256, 512, 1024] as const;
const DATA_STOPS = [64, 128, 256, 512, 1024, 2048, 4096] as const;       // GB
const VNODE_STOPS = [1, 2, 5, 10, 20, 50, 100, 200] as const;
const MKEYS = [1e6, 1e7, 1e8, 1e9, 1e10] as const;
const MBUCKETS = [1e3, 1e4, 1e5, 1e6, 1e7] as const;
const MDIFFS = [1, 10, 100, 1000, 1e4, 1e5, 1e6] as const;
const GOSSIP_SIZES = [5, 10, 20, 50, 100, 200, 500, 1000];
/** The stage's failure notes without the nodes a widget hides, so no Kill button points at a node that is not drawn. */
const killVisible = (x:Extra, hide:string[]) => Object.fromEntries(Object.entries(stages.find(st => st.extra === x)?.kill ?? {}).filter(([id]) => !hide.includes(id)));
const NOTE_Q = 'Quorum latency = 2 × CH6.dcRoundTripMs (book ch. 2) + the expected W-th or R-th fastest of N exponential replies (CH6.replicaMeanMs, assumption). Capacity = alive nodes × CH6.nodeOpsPerSec ÷ (reads × R + writes × N), CH6.readShare.';

export function chapter6Sandbox({ extra, w, set, dead, load, setLoad, loadMax, jump }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);
  const deadAmong = (ids:string[]) => ids.filter(id => dead.includes(id)).length;
  const clusterCap = (ids:string[], n = w.n, r = w.r) => kvCapacity(CH6.ringServers - deadAmong(ids), n, r);
  const toTraffic = (rps:number) => setLoad(Math.min(loadMax, Math.max(100, Math.ceil(rps / 100) * 100)));
  const setN = (v:number) => { set('n', v); if (w.w > v) set('w', v); if (w.r > v) set('r', v); };
  const writes = load * (1 - CH6.readShare);

  switch (extra) {
  case 'kv-pairs': {
    const up = alive('kv'); const key = w.key.trim(); const bytes = new TextEncoder().encode(w.val).length;
    const put = () => {
      if (!up) return set('out', 'The store is down, so the put failed. Restore it and try again.');
      if (!key) return set('out', 'Enter a key first: every value needs a unique key.');
      if (bytes > CH6.maxPairKB * 1000) return set('out', `The value is ${fmtInt(bytes)} bytes, over the ${CH6.maxPairKB} KB limit. Store a smaller value.`);
      const exists = w.store.some(([k]) => k === key);
      set('store', exists ? w.store.map(([k, v]) => k === key ? [k, w.val] : [k, v]) : [...w.store, [key, w.val]]);
      set('out', `put("${key}", "${w.val}"): ${exists ? 'the old value was replaced, because keys are unique' : 'stored'}.`);
    };
    const get = () => {
      if (!up) return set('out', 'The store is down, so the get failed. Restore it and try again.');
      const hit = w.store.find(([k]) => k === key);
      set('out', hit ? `get("${key}") returned "${hit[1]}".` : `get("${key}") found nothing: no value is stored under that key.`);
    };
    const series = [4, 8, 16, 24, 32, 48, 64].map(len => ({ len, plain:len, hashed:4 }));
    return {
      capRps: up ? CH6.nodeOpsPerSec : 0, baseMs: CH6.dcRoundTripMs + CH6.memRefMs,
      overrides:{ kv:{ label:`Key-value store · ${w.store.length} pairs` } },
      panel: <div className="space-y-3">
        <Row><Txt label="Key" value={w.key} onChange={v => set('key', v)} /><Txt label="Value" value={w.val} onChange={v => set('val', v)} />
          <Btn onClick={put}>put(key, value)</Btn><Btn onClick={get}>get(key)</Btn></Row>
        {w.out && <Line1 tone={/failed|nothing|over|first/.test(w.out) ? 'bad' : 'good'}>{w.out}</Line1>}
        <div className="grid max-w-2xl grid-cols-[1fr_1fr_110px] gap-x-3 text-xs">
          <span className="text-muted">Key (plain text)</span><span className="text-muted">Value (opaque)</span><span className="text-muted">Hashed key</span>
          {w.store.map(([k, v]) => <div key={k} className="contents"><span className="truncate">{k}</span><span className="truncate">{v}</span><span className="tabular-nums">{hashHex(k)}</span></div>)}
        </div>
        <Line1>Key “{key || '…'}” takes {new TextEncoder().encode(key).length} bytes as plain text; its hash, {hashHex(key)}, always takes 4.</Line1>
      </div>,
      chartTitle:'Key memory for one billion pairs (GB) against key length (characters)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="len" fontSize={11} /><YAxis fontSize={11} unit=" GB" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Plain-text keys (1 byte per character)" dataKey="plain" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Hashed keys (4 bytes)" dataKey="hashed" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Pairs stored', v:`${w.store.length}` }, { k:'Value size', v:`${fmtInt(bytes)} B`, tone: bytes > CH6.maxPairKB * 1000 ? 'bad' : undefined }],
      note:'One node serves CH6.nodeOpsPerSec (assumption); service = CH6.dcRoundTripMs + one memory reference (book ch. 2). Hash: 32-bit FNV-1a (hash32 in lib/model.ts). 1 ASCII character = 1 byte (book ch. 2).',
    };
  }

  case 'kv-size': {
    const x = w.est, est = kvEstimate(x); const setE = <K extends keyof KvEstInput>(k:K, v:KvEstInput[K]) => set('est', { ...x, [k]:v });
    const drawn = Math.min(12, est.nodes); const ids = Array.from({ length: 12 }, (_, k) => `kv${k + 1}`);
    const row = (k:string, v:ReactNode, how:string) => <div className="grid grid-cols-[170px_110px_1fr] gap-3 border-b border-line py-1 last:border-0"><span className="text-muted">{k}</span><b className="tabular-nums">{v}</b><span className="text-muted">{how}</span></div>;
    const series = KEY_STOPS.map(kb => { const r = kvEstimate({ ...x, keysB:kb }); return { keys:`${kb}B`, storage:r.byStorage, traffic:r.byOps, ram:r.byRam }; });
    return {
      capRps: kvCapacity(est.nodes - deadAmong(ids), x.n, est.r, est.readShare), baseMs: quorum({ n:x.n, w:est.r, r:est.r, answering:x.n, readShare:est.readShare }).baseMs,
      hide: ids.slice(drawn), kill: killVisible(extra, ids.slice(drawn)), overrides: est.nodes > 12 ? { kv12:{ label:`Node 12 (+${est.nodes - 12} more)` } } : undefined,
      panel: <div className="space-y-3">
        <Row>
          <Stops label="Keys" stops={KEY_STOPS} ix={Math.max(0, KEY_STOPS.indexOf(x.keysB as typeof KEY_STOPS[number]))} onChange={k => setE('keysB', KEY_STOPS[k])} show={v => `${v} billion`} />
          <Slider label="Average pair size" min={0.1} max={CH6.maxPairKB} step={0.1} value={x.pairKB} onChange={v => setE('pairKB', v)} show={`${fmt(x.pairKB)} KB`} />
          <Slider label="Replicas (N)" min={1} max={5} value={x.n} onChange={v => setE('n', v)} show={`${x.n}`} />
          <Slider label="Reads" min={1} max={200} value={x.readK} onChange={v => setE('readK', v)} show={`${x.readK}k/s`} />
          <Slider label="Writes" min={1} max={100} value={x.writeK} onChange={v => setE('writeK', v)} show={`${x.writeK}k/s`} />
          <Slider label="Disk per node" min={1} max={20} value={x.diskTB} onChange={v => setE('diskTB', v)} show={`${x.diskTB} TB`} />
          <Stops label="RAM per node" stops={RAM_STOPS} ix={Math.max(0, RAM_STOPS.indexOf(x.ramGB as typeof RAM_STOPS[number]))} onChange={k => setE('ramGB', RAM_STOPS[k])} show={v => `${v} GB`} />
        </Row>
        <div className="max-w-3xl text-xs">
          {row('Raw data', fmtBytes(est.raw), `${x.keysB} billion keys × ${fmt(x.pairKB)} KB`)}
          {row('With replicas', fmtBytes(est.replicated), `× N = ${x.n}`)}
          {row('Replica operations', `${fmtInt(est.replicaOpsPerSec)}/s`, `reads × R (${est.r}, a majority) + writes × N (${x.n})`)}
          {row('Nodes for storage', est.byStorage, `÷ (${x.diskTB} TB × ${MODEL.targetUtilization * 100}% full)`)}
          {row('Nodes for traffic', est.byOps, `÷ (${fmtInt(CH6.nodeOpsPerSec)} ops/s × ${MODEL.targetUtilization * 100}% busy)`)}
          {row('Nodes to hold it all in RAM', est.byRam, `÷ ${x.ramGB} GB: why only hot data stays in memory`)}
          {row('Write bandwidth', `${fmtBytes(est.writeBps)}/s`, 'all replicas together')}
        </div>
        <Row><Stat k="Cluster" v={`${est.nodes} nodes`} /><Stat k="Driven by" v={est.byOps >= est.byStorage ? 'traffic' : 'storage'} />
          <button onClick={() => toTraffic(est.clientQps)} className="rounded border border-line px-2.5 py-1 text-xs hover:border-accent">Send {fmtInt(est.clientQps)} req/s to the traffic slider</button></Row>
        {est.clientQps > loadMax && <Line1 tone="bad">The estimate exceeds the slider’s {fmtInt(loadMax)} req/s; the sandbox shows the top of the range.</Line1>}
      </div>,
      chartTitle:'Nodes needed against number of keys',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="keys" fontSize={11} /><YAxis fontSize={11} scale="log" domain={[1, 'auto']} allowDataOverflow /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={`${x.keysB}B`} stroke={C.accent} strokeDasharray="3 3" />
        <Line name="For storage (disk)" dataKey="storage" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="For traffic" dataKey="traffic" stroke={C.good} dot={false} isAnimationActive={false} />
        <Line name="All in RAM" dataKey="ram" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Nodes', v:`${est.nodes}` }, { k:'Data with replicas', v:fmtBytes(est.replicated) }],
      note:'Book p.2: pairs under 10 KB; book p.17: one billion keys. Assumptions: CH6.pairKB, nodeOpsPerSec, serverRamGB, MODEL.shardStorageTB, MODEL.targetUtilization, read and write rates.',
    };
  }

  case 'kv-single': {
    const ss = singleServer({ dataGB:w.dataGB, compress:w.compress, tiered:w.tiered }); const up = alive('srv');
    return {
      capRps: up && ss.fits ? ss.cap : 0, baseMs: ss.baseMs, outage: !ss.fits,
      overrides:{ mem:{ label:`Memory · ${fmt(ss.ramNeed, 0)} of ${CH6.serverRamGB} GB` } }, hot: ss.fits ? undefined : ['mem'],
      panel: <div className="space-y-3">
        <Row>
          <Stops label="Data" stops={DATA_STOPS} ix={Math.max(0, DATA_STOPS.indexOf(w.dataGB as typeof DATA_STOPS[number]))} onChange={k => set('dataGB', DATA_STOPS[k])} show={v => fmtBytes(v * 1e9)} />
          <Check label={`Compress data (${MODEL.compressionRatio}:1)`} value={w.compress} onChange={v => set('compress', v)} />
          <Check label={`Keep only hot data (${MODEL.cacheHotFraction * 100}%) in memory`} value={w.tiered} onChange={v => set('tiered', v)} />
        </Row>
        <div className="max-w-md space-y-1"><Bar1 pct={ss.ramNeed / CH6.serverRamGB * 100} tone={ss.fits ? 'accent' : 'bad'} />
          <Line1 tone={ss.fits ? undefined : 'bad'}>{ss.fits ? `${fmt(ss.ramNeed, 0)} GB of ${CH6.serverRamGB} GB memory used.` : `Out of memory: ${fmt(ss.ramNeed, 0)} GB does not fit in ${CH6.serverRamGB} GB. Compress, move cold data to disk, or spread the data over many servers.`}</Line1></div>
        <Row><Stat k="Reads from disk" v={pct(ss.diskShare)} tone={ss.diskShare > 0 ? 'bad' : undefined} /><Stat k="Average read" v={`${fmt(ss.baseMs - CH6.dcRoundTripMs, 3)} ms`} />
          {w.compress && <Stat k="Decompress per read" v={`${fmt(CH6.zippyMs * 1000, 0)} µs`} />}</Row>
      </div>,
      chartTitle:`Memory needed (GB) against data size; the line is one server’s ${CH6.serverRamGB} GB`,
      chart: <LineChart data={singleRamSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="data" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Everything in memory" dataKey="plain" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Compressed, hot data only" dataKey="both" stroke={C.good} dot={false} isAnimationActive={false} />
        <Line name="Server RAM" dataKey="ram" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Memory needed', v:`${fmt(ss.ramNeed, 0)} GB`, tone: ss.fits ? undefined : 'bad' }],
      note:'Memory reference 100 ns, disk seek 10 ms, Zippy 10 µs per KB: book ch. 2 Table 2-2. Assumptions: CH6.serverRamGB, hotReadShare, MODEL.cacheHotFraction, MODEL.compressionRatio. Capacity is bound by disk seeks once cold data lives on disk.',
    };
  }

  case 'kv-cap': {
    const pick = w.pick; const toggle = (c:string) => set('pick', pick.includes(c) ? pick.filter(x => x !== c) : [...pick, c].slice(-2));
    const kind = pick.length < 2 ? null : pick.includes('C') && pick.includes('A') ? 'CA' : pick.includes('C') ? 'CP' : 'AP';
    const cut = !alive('n3') || !alive('n1') || !alive('n2'); const up = ['n1','n2','n3'].filter(alive).length;
    const outage = cut && kind !== 'AP';
    const text = kind === null ? 'Pick two guarantees.' : kind === 'CA' ? 'CA: consistent and available, but only while the network never fails. A CA system cannot exist in the real world.'
      : kind === 'CP' ? 'CP: consistent and partition tolerant. During a partition it turns requests away instead of serving data that may disagree.'
      : 'AP: available and partition tolerant. During a partition it keeps answering, even if some answers are stale.';
    const during = !cut ? 'No partition yet: kill n3 to cut it off.' : kind === 'AP' ? 'Partition: n1 and n2 keep accepting reads and writes; n3’s data goes stale until the partition heals.'
      : kind === 'CP' ? 'Partition: writes are blocked so replicas cannot disagree. The system is unavailable until n3 is back.' : 'Partition: a CA system has no answer. It must give up consistency or availability, so it is not really CA.';
    return {
      capRps: outage ? 0 : kvCapacity(up, 3, 1), baseMs: quorum({ n:3, w:3, r:1, answering:3 }).baseMs, outage,
      focus: pick, hot: kind === 'CA' ? ['C','A'] : undefined,
      panel: <div className="space-y-3">
        <div className="flex items-center gap-2" role="group" aria-label="Pick two guarantees"><span>Pick two</span>
          {[['C','Consistency'],['A','Availability'],['P','Partition tolerance']].map(([c, t]) => <Btn key={c} on={pick.includes(c)} onClick={() => toggle(c)}>{t}</Btn>)}</div>
        <Line1 tone={kind === 'CA' ? 'bad' : undefined}>{text}</Line1>
        <Line1 tone={cut ? (outage ? 'bad' : 'good') : undefined}>{during}</Line1>
      </div>,
      metrics:[{ k:'System', v: kind ?? 'pick two', tone: kind === 'CA' ? 'bad' : undefined }],
      note:'Three replicas: a put goes to all three, a get reads one (CH6.nodeOpsPerSec each, assumption).',
    };
  }

  case 'kv-partition': {
    const ids = ['n1','n2','n3']; const down = ids.filter(id => !alive(id)); const cut = down.length > 0; const cp = w.mode === 'CP';
    const val = (id:string) => alive(id) ? w.ver : id === 'n3' ? w.n3ver : w.ver;
    const write = () => {
      if (cp && cut) return set('out', `Write rejected: ${down.join(', ')} cannot be reached, and a CP system will not let replicas disagree. Retry once the partition heals.`);
      if (down.length === 3) return set('out', 'Write failed: no replica is reachable.');
      set('ver', w.ver + 1); if (alive('n3')) set('n3ver', w.ver + 1);
      set('out', `Balance updated to version ${w.ver + 1}${cut ? `; ${down.join(', ')} will receive it when the partition heals` : ' on all three replicas'}.`);
    };
    const stale = !cp && cut ? down.length / 3 : 0;
    return {
      capRps: cp && cut ? 0 : kvCapacity(3 - down.length, 3, 1), baseMs: quorum({ n:3, w:3, r:1, answering:3 }).baseMs, outage: cp && cut,
      figure: !cut ? 'Figure 6-2: the ideal situation, every write copied to n1, n2 and n3' : down.length === 1 && down[0] === 'n3' ? 'Figure 6-3: n3 is down and cannot reach n1 or n2' : undefined,
      overrides: Object.fromEntries(ids.map(id => [id, { label:`${id} · balance v${val(id)}` }])), hot: !cp && cut && w.n3ver < w.ver ? ['n3'] : undefined,
      panel: <div className="space-y-3">
        <Row><div className="flex items-center gap-2" role="group" aria-label="Choose"><span>Choose</span>
          <Btn on={cp} onClick={() => set('mode', 'CP')}>Consistency (CP)</Btn><Btn on={!cp} onClick={() => set('mode', 'AP')}>Availability (AP)</Btn></div>
          <Btn onClick={write}>Write a new balance</Btn></Row>
        {w.out && <Line1 tone={/rejected|failed/.test(w.out) ? 'bad' : undefined}>{w.out}</Line1>}
        <Line1 tone={cut ? (cp ? 'bad' : undefined) : 'good'}>{!cut ? 'Ideal situation: every write reaches all three replicas. Kill n3 to partition it.'
          : cp ? 'CP, like a bank: the system returns errors until the partition is resolved. Nobody sees a wrong balance.'
          : `AP: n1 and n2 keep accepting writes. Clients still talking to n3 may read version ${w.n3ver}. Restore n3 and it syncs.`}</Line1>
      </div>,
      chartTitle:`A ${CH6.partitionTo - CH6.partitionFrom} s partition of one replica in three`,
      chart: <LineChart data={partitionSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit="s" /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="CP: writes accepted" dataKey="cp" stroke={C.bad} dot={false} type="stepAfter" isAnimationActive={false} /><Line name="AP: writes accepted" dataKey="ap" stroke={C.good} dot={false} type="stepAfter" isAnimationActive={false} />
        <Line name="AP: reads that may be stale" dataKey="stale" stroke={C.accent} strokeDasharray="4 4" dot={false} type="stepAfter" isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Writes accepted', v: cp && cut ? '0%' : '100%', tone: cp && cut ? 'bad' : 'good' }, { k:'Reads that may be stale', v:pct(stale), tone: stale > 0 ? 'bad' : 'good' }],
      note:'Stale share = reads from clients that reach only partitioned replicas, spread evenly over three (assumption). Timeline: CH6.partitionFrom, partitionTo.',
    };
  }

  case 'kv-ring': {
    const visible = sIds(w.servers), up = visible.filter(alive); const weight = (id:string) => w.big && id === 's0' ? 2 : 1;
    const ring = buildRing(up.map(id => ({ id, weight:weight(id) })), w.vnodes); const shares = ringShares(ring);
    const owner = ring.length ? ring[ringIndex(ring, hash32(w.ringKey))].server : null;
    const capOf = (id:string) => CH6.nodeOpsPerSec * weight(id); const cap = ring.length ? ringCapacity(shares, capOf) : 0;
    const busiest = Object.entries(shares).sort((a, b) => b[1] / capOf(b[0]) - a[1] / capOf(a[0]))[0];
    const totalW = up.reduce((a, id) => a + weight(id), 0); const ideal = (id:string) => weight(id) / Math.max(1, totalW);
    const next = `s${w.servers}`; const moved = w.servers < RING_MAX ? ringShares(buildRing([...up, next].map(id => ({ id, weight:weight(id) })), w.vnodes))[next] ?? 0 : null;
    const m = up.length; const hot = up.filter(id => load * (shares[id] ?? 0) > capOf(id));
    const series = Array.from({ length: 11 }, (_, k) => ({ m:k + 2, modN: +(movedModN(k + 2) * 100).toFixed(1), ring: +(movedRing(k + 2) * 100).toFixed(1) }));
    const edges:E[] = [...hashRingEdges(visible), ...(owner ? [e('key', owner, 'stored on')] : [])];
    return {
      capRps: cap, baseMs: CH6.dcRoundTripMs * 2 + CH6.replicaMeanMs, hide: sIds(RING_MAX).slice(w.servers), kill: killVisible(extra, sIds(RING_MAX).slice(w.servers)), edges, focus: owner ? [owner] : [], hot,
      figure: w.servers === CH6.ringServers && w.vnodes === 1 && !w.big && dead.length === 0 && w.ringKey === 'key0' && owner ? `Figure 6-4 on real hashes: eight servers, key0 stored on ${owner} (s1 in the book)` : undefined,
      overrides:{ key:{ label:`${w.ringKey || '(empty key)'} · ${hashHex(w.ringKey)}` }, ...(w.big ? { s0:{ label:'s0 (2× capacity)' } } : {}) },
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Servers" min={2} max={RING_MAX} value={w.servers} onChange={v => set('servers', v)} show={`${w.servers}`} />
          <Stops label="Virtual nodes per server" stops={VNODE_STOPS} ix={Math.max(0, VNODE_STOPS.indexOf(w.vnodes as typeof VNODE_STOPS[number]))} onChange={k => set('vnodes', VNODE_STOPS[k])} show={v => `${v}`} />
          <Check label="s0 has double capacity (twice the virtual nodes)" value={w.big} onChange={v => set('big', v)} />
          <Txt label="Key" value={w.ringKey} onChange={v => set('ringKey', v)} width="w-28" />
        </Row>
        <Line1>{owner ? `${w.ringKey} hashes to ${hashHex(w.ringKey)}; the first server clockwise is ${owner}.` : 'No server is on the ring: every key is unreachable.'}</Line1>
        <div className="grid max-w-3xl gap-x-6 gap-y-1 text-xs sm:grid-cols-2">{up.map(id => { const sh = shares[id] ?? 0;
          return <div key={id}><div className="flex justify-between"><span>{id}</span><span className="tabular-nums">{pct(sh, 1)} of keys · {fmtInt(load * sh)} of {fmtInt(capOf(id))} req/s</span></div>
            <Bar1 pct={sh / (2 * ideal(id)) * 100} tone={hot.includes(id) ? 'bad' : 'accent'} /></div>; })}</div>
        <p className="text-xs text-muted">Bars are full at twice a server’s fair share.</p>
        {moved !== null && <Line1>Adding {next} would move {pct(moved, 1)} of keys (ideal {pct(movedRing(m), 1)}). With hash mod n, {pct(movedModN(m), 0)} would move.</Line1>}
      </div>,
      chartTitle:'Keys moved when one server joins (%)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} label={{ value:'Servers before the join', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.min(12, Math.max(2, m))} stroke={C.accent} strokeDasharray="3 3" />
        <Line name="hash mod n" dataKey="modN" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Consistent hashing" dataKey="ring" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Busiest server', v: busiest ? `${busiest[0]} · ${pct(busiest[1], 1)}` : 'none', tone: hot.length ? 'bad' : undefined },
        { k:'Imbalance', v: busiest ? `${fmt(busiest[1] / ideal(busiest[0]), 2)}× fair share` : 'n/a', tone: busiest && busiest[1] / ideal(busiest[0]) > 1.5 ? 'bad' : 'good' }],
      note:'Ring shares are exact arc lengths from hash32 tokens (lib/model.ts). Capacity = min over servers of CH6.nodeOpsPerSec × weight ÷ share. No replication in this stage (N = 1). Moved keys: m/(m+1) for mod n, 1/(m+1) ideal for the ring.',
    };
  }

  case 'kv-replicas': {
    const visible = sIds(CH6.ringServers); const ring = buildRing(visible.map(id => ({ id })), w.vnodes);
    const pref = preferenceList(ring, hash32('key0'), w.n); const upRep = pref.servers.filter(alive);
    const dc = (id:string) => `DC ${(+id.slice(1) % 3) + 1}`; const dupes = w.n - new Set(pref.raw).size;
    const series = [1, 2, 3, 4, 5].map(k => ({ n:k, same: +ninesOf(replicaFail(k, false)).toFixed(1), spread: +ninesOf(replicaFail(k, true)).toFixed(1), writeCost:k }));
    return {
      capRps: clusterCap(visible, w.n, 1), baseMs: quorum({ n:w.n, w:1, r:1, answering:upRep.length || 1 }).baseMs,
      figure: w.n === 3 && w.vnodes === 1 && dead.length === 0 ? `Figure 6-5 on real hashes: N = 3, key0 replicated on ${pref.servers.join(', ')} (s1, s2, s3 in the book)` : undefined,
      hide: sIds(RING_MAX).slice(CH6.ringServers), kill: killVisible(extra, sIds(RING_MAX).slice(CH6.ringServers)), edges: [...hashRingEdges(visible), e('key', pref.servers[0], `N = ${w.n}`)], focus: pref.servers,
      hot: upRep.length === 0 ? pref.servers : undefined,
      overrides: Object.fromEntries(visible.map(id => [id, { label:`${id} · ${dc(id)}` }])),
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Replicas (N)" min={1} max={5} value={w.n} onChange={setN} show={`${w.n}`} />
          <Stops label="Virtual nodes per server" stops={VNODE_STOPS} ix={Math.max(0, VNODE_STOPS.indexOf(w.vnodes as typeof VNODE_STOPS[number]))} onChange={k => set('vnodes', VNODE_STOPS[k])} show={v => `${v}`} />
        </Row>
        <Line1>Walking clockwise from key0: replicas on {pref.servers.join(', ')} ({[...new Set(pref.servers.map(dc))].join(', ')}).</Line1>
        <Line1 tone={dupes > 0 ? 'bad' : undefined}>{dupes > 0 ? `The first ${w.n} virtual nodes belong to only ${w.n - dupes} physical servers (${pref.raw.join(', ')}). The walk skips repeats, so the copies still land on ${w.n} distinct servers.`
          : `The first ${w.n} positions are already distinct servers.${w.vnodes === 1 ? ' Add virtual nodes to see repeats.' : ''}`}</Line1>
        <Line1 tone={upRep.length ? 'good' : 'bad'}>{upRep.length ? `key0 is readable: ${upRep.length} of ${pref.servers.length} replicas are up.` : 'Every replica of key0 is down: reads of key0 fail until one returns.'}</Line1>
      </div>,
      chartTitle:'Nines of availability for one key against N, and write cost',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} label={{ value:'Replicas (N)', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis yAxisId="a" fontSize={11} /><YAxis yAxisId="b" orientation="right" fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="a" x={w.n} stroke={C.accent} strokeDasharray="3 3" />
        <Line yAxisId="a" name="Nines, replicas in one data center" dataKey="same" stroke={C.bad} dot={false} isAnimationActive={false} />
        <Line yAxisId="a" name="Nines, replicas in distinct data centers" dataKey="spread" stroke={C.good} dot={false} isAnimationActive={false} />
        <Line yAxisId="b" name="Copies written per put (right axis)" dataKey="writeCost" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Replicas of key0 up', v:`${upRep.length} of ${pref.servers.length}`, tone: upRep.length ? 'good' : 'bad' }, { k:'Storage', v:`${w.n}× raw data` }],
      note:`Node and data center availability: MODEL.slaAvailability (${MODEL.slaAvailability}, book ch. 2). Server-to-data-center mapping is illustrative. Reads use one replica in this stage. Capacity: CH6.nodeOpsPerSec per node, puts cost N.`,
    };
  }

  case 'kv-quorum': {
    const ids = sIds(w.n); const up = ids.filter(alive).length; const q = quorum({ n:w.n, w:w.w, r:w.r, answering:up });
    const preset = (n:number, wq:number, r:number) => { set('n', n); set('w', wq); set('r', r); };
    const series = Array.from({ length: w.n }, (_, k) => ({ W:k + 1, lat: +(quorum({ n:w.n, w:k + 1, r:w.r, answering:w.n }).writeMs).toFixed(2), stale: +(staleReadProb(w.n, k + 1, w.r) * 100).toFixed(1) }));
    const outage = !q.writeOk || !q.readOk;
    return {
      capRps: outage ? 0 : clusterCap(sIds(5), w.n, w.r), baseMs: q.baseMs, outage, hide: sIds(5).slice(w.n), kill: killVisible(extra, sIds(5).slice(w.n)),
      figure: w.n === 3 && up === 3 ? 'Figure 6-6: the coordinator sends put(key1, val1) to s0, s1 and s2 and counts ACKs' : undefined,
      edges: [e('c','co'), ...ids.map(id => e('co', id, alive(id) ? `put · ACK` : 'no ACK'))],
      panel: <div className="space-y-3">
        <Row>
          <Slider label="N" min={1} max={5} value={w.n} onChange={setN} show={`${w.n}`} />
          <Slider label="W" min={1} max={w.n} value={w.w} onChange={v => set('w', v)} show={`${w.w}`} />
          <Slider label="R" min={1} max={w.n} value={w.r} onChange={v => set('r', v)} show={`${w.r}`} />
        </Row>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Presets"><span>Presets</span>
          <Btn on={w.r === 1 && w.w === w.n} onClick={() => preset(w.n, w.n, 1)}>Fast read (R = 1, W = N)</Btn>
          <Btn on={w.w === 1 && w.r === w.n} onClick={() => preset(w.n, 1, w.n)}>Fast write (W = 1, R = N)</Btn>
          <Btn on={w.n === 3 && w.w === 2 && w.r === 2} onClick={() => preset(3, 2, 2)}>Strong (N = 3, W = R = 2)</Btn>
          <Btn on={w.w === 1 && w.r === 1} onClick={() => preset(w.n, 1, 1)}>Weak (W = R = 1)</Btn></div>
        <Line1 tone={q.strong ? 'good' : 'bad'}>W + R = {w.w + w.r} {q.strong ? '>' : '≤'} N = {w.n}: {q.strong ? 'strong consistency, because every read quorum overlaps every write quorum.' : `no guarantee. Right after a write, a read misses it ${pct(q.stale)} of the time.`}</Line1>
        {outage && <Line1 tone="bad">{up} of {w.n} replicas answer. {!q.writeOk ? `Writes need ${w.w} ACKs and fail.` : ''} {!q.readOk ? `Reads need ${w.r} responses and fail.` : ''} Lower W or R, or restore a replica.</Line1>}
      </div>,
      chartTitle:`Write latency against W (left) and stale-read chance (right), N = ${w.n}, R = ${w.r}`,
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="W" fontSize={11} /><YAxis yAxisId="a" fontSize={11} unit="ms" /><YAxis yAxisId="b" orientation="right" fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="a" x={w.w} stroke={C.accent} strokeDasharray="3 3" />
        <Line yAxisId="a" name="Write latency (unloaded)" dataKey="lat" stroke={C.bad} isAnimationActive={false} /><Line yAxisId="b" name="Chance a read is stale" dataKey="stale" stroke={C.good} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Write', v:ms(q.writeMs), tone: q.writeOk ? undefined : 'bad' }, { k:'Read', v:ms(q.readMs), tone: q.readOk ? undefined : 'bad' },
        { k:'Consistency', v: q.strong ? 'strong' : 'not guaranteed', tone: q.strong ? 'good' : 'bad' }],
      note:`${NOTE_Q} Stale chance = C(N−W, R) ÷ C(N, R), before asynchronous copies arrive. Book p.10 and Dynamo [4]: N = 3, W = R = 2.`,
    };
  }

  case 'kv-models': {
    const strong = w.model === 'strong'; const up = ['n1','n2','n3'].filter(alive).length;
    const q = strong ? quorum({ n:3, w:3, r:1, answering:up }) : quorum({ n:3, w:1, r:1, answering:up });
    const series = Array.from({ length: 11 }, (_, k) => { const t = k * 25; return { t, eventual: +((1 - staleAfterMs(t, 3, 1, 1)) * 100).toFixed(1), quorum: +((1 - staleAfterMs(t, 3, 2, 1)) * 100).toFixed(1), strong: 100 }; });
    const outage = !q.writeOk || !q.readOk;
    return {
      capRps: outage ? 0 : kvCapacity(up, 3, 1), baseMs: q.baseMs, outage,
      panel: <div className="space-y-3">
        <div className="flex items-center gap-2" role="group" aria-label="Consistency model"><span>Model</span>
          <Btn on={strong} onClick={() => set('model', 'strong')}>Strong (all replicas agree first)</Btn><Btn on={!strong} onClick={() => set('model', 'eventual')}>Eventual (Dynamo, Cassandra)</Btn></div>
        <Row><Stat k="Write" v={ms(q.writeMs)} tone={q.writeOk ? undefined : 'bad'} /><Stat k="Stale right after a write" v={pct(strong ? 0 : staleAfterMs(0, 3, 1, 1))} tone={strong ? 'good' : 'bad'} />
          <Stat k={`Stale after ${CH6.replicationLagMs * 3} ms`} v={pct(strong ? 0 : staleAfterMs(CH6.replicationLagMs * 3, 3, 1, 1), 1)} /></Row>
        <Line1 tone={outage ? 'bad' : undefined}>{strong ? (outage ? 'A replica is down, so it cannot agree: new writes are blocked. Strong consistency costs availability.' : 'Every write waits for all three replicas, so it is as slow as the slowest one.')
          : 'Writes return after one acknowledgement. Copies catch up in the background, and any conflicts are reconciled by the client on read.'}</Line1>
        <p className="text-xs text-muted">Weak consistency makes no promise at all; eventual consistency promises the replicas converge.</p>
      </div>,
      chartTitle:'Chance a read (R = 1) returns the latest write, against ms since the write',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit="ms" /><YAxis fontSize={11} unit="%" domain={[0, 100]} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Strong" dataKey="strong" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="Eventual, W = 1" dataKey="eventual" stroke={C.bad} dot={false} isAnimationActive={false} />
        <Line name="Eventual, W = 2" dataKey="quorum" stroke={C.accent} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Model', v: strong ? 'strong' : 'eventual' }],
      note:`Replicas that did not acknowledge receive the write after an exponential delay with mean CH6.replicationLagMs (${CH6.replicationLagMs} ms, assumption). ${NOTE_Q}`,
    };
  }

  case 'kv-conflict': {
    const st = CONFLICT_STEPS[w.cStep]; const n1 = alive('n1'), n2 = alive('n2');
    const t1 = n1 ? 'n1' : 'n2', t2 = n2 ? 'n2' : 'n1'; const verb = st.edges === 'put' ? 'put' : 'get';
    const edges:E[] = (n1 || n2) ? [e('sv1', t1, verb === 'put' ? 'put("name", "johnSanFrancisco")' : 'get("name")'), e('sv2', t2, verb === 'put' ? 'put("name", "johnNewYork")' : 'get("name")'),
      ...(n1 && n2 ? [e('n1', 'n2', w.cStep === 2 ? 'v1 ≠ v2' : 'replicate')] : [])] : [];
    const series = [1, 2, 5, 10, 20, 50, 100].map(r => ({ rate:r, fast: +(conflictProb(r, 10) * 100).toFixed(1), slow: +(conflictProb(r, 100) * 100).toFixed(1) }));
    return {
      capRps: n1 || n2 ? clusterCap(['n1','n2']) : 0, baseMs: quorum({ n:w.n, w:w.w, r:w.r, answering:w.n }).baseMs, outage: !n1 && !n2, edges,
      overrides:{ n1:{ label:`n1 · name: ${!n1 ? '…' : n2 ? st.n1 : w.cStep ? 'two versions' : st.n1}` }, n2:{ label:`n2 · name: ${!n2 ? '…' : n1 ? st.n2 : w.cStep ? 'two versions' : st.n2}` } },
      hot: w.cStep === 2 ? ['n1','n2'] : undefined, focus: w.cStep === 1 ? ['sv1','sv2'] : undefined,
      figure: !(n1 && n2) ? undefined : w.cStep === 0 ? 'Figure 6-7: both servers read name = john' : w.cStep === 1 ? 'Figure 6-8: two simultaneous puts' : 'Figure 6-8, after the puts: two conflicting versions, v1 and v2',
      panel: <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Steps"><span className="mr-1">Step</span>
          {CONFLICT_STEPS.map((_, k) => <Btn key={k} on={w.cStep === k} onClick={() => set('cStep', k)} label={`Step ${k + 1}`}>{k + 1}</Btn>)}</div>
        <Line1 tone={w.cStep === 2 ? 'bad' : undefined}>{st.label}</Line1>
      </div>,
      chartTitle:'Chance a second write to the same key lands inside the replication window (%)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="rate" fontSize={11} label={{ value:'Writes per second to one key', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="10 ms replication lag" dataKey="fast" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="100 ms replication lag" dataKey="slow" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Versions of "name"', v: w.cStep === 2 ? '2, conflicting' : '1', tone: w.cStep === 2 ? 'bad' : 'good' }],
      note:`Conflict chance = 1 − e^(−rate × lag) for Poisson writes (assumption; lags of 10 and 100 ms are illustrative). ${NOTE_Q}`,
    };
  }

  case 'kv-vclock': {
    const d1 = vcBump({}, 'Sx'), d2 = vcBump(d1, 'Sx'), d3 = vcBump(d2, 'Sy'), d4 = vcBump(d2, 'Sz'), d5 = vcBump(vcMerge(d3, d4), 'Sx');
    const clocks = [d1, d2, d3, d4, d5]; const k = w.vStep; const step = k >= 0 ? VC_STEPS[k] : null;
    const toClock = (a:number[]):VClock => ({ s0:a[0], s1:a[1], s2:a[2] }); const rel = vcCompare(toClock(w.va), toClock(w.vb));
    const relText = { equal:'The same version.', ancestor:'X is an ancestor of Y: no conflict, Y can overwrite X.', descendant:'Y is an ancestor of X: no conflict, X can overwrite Y.', conflict:'Siblings: each has a counter larger than the other’s. A conflict the client must resolve.' }[rel];
    const edit = (which:'va'|'vb', i:number, v:number) => set(which, w[which].map((x, j) => j === i ? Math.max(0, v) : x));
    const clockIn = (which:'va'|'vb', name:string) => <div className="flex items-center gap-1.5"><span className="w-4">{name}</span>D(
      {[0, 1, 2].map(i => <label key={i} className="flex items-center gap-1">[s{i}, <input type="number" min={0} aria-label={`${name} counter for s${i}`} value={w[which][i]} onChange={ev => edit(which, i, +ev.target.value || 0)} className="w-12 rounded border border-line px-1 py-0.5 tabular-nums" />]</label>)})</div>;
    const series = [1, 2, 5, 10, 15, 20, 30, 40].map(x => ({ writers:x, full:vcBytes(x), cut:vcBytes(x, CH6.vclockMaxPairs) }));
    return {
      capRps: clusterCap(['sx','sy','sz']), baseMs: quorum({ n:w.n, w:w.w, r:w.r, answering:w.n }).baseMs,
      focus: step ? [step.node, step.server] : undefined, hot: k === 3 ? ['d3','d4'] : undefined,
      panel: <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Figure 6-9 steps"><span className="mr-1">Figure 6-9</span>
          {VC_STEPS.map((_, j) => <Btn key={j} on={k === j} onClick={() => set('vStep', k === j ? -1 : j)} label={`Step ${j + 1}`}>{j + 1}</Btn>)}
          <button onClick={() => set('vStep', k + 1 >= VC_STEPS.length ? -1 : k + 1)} className="ml-1 rounded border border-line px-2.5 py-1 text-xs hover:border-accent">{k + 1 >= VC_STEPS.length ? 'Reset' : 'Next step'}</button></div>
        <Line1>{step ? <>{step.label} Computed by the rule: D{k + 1}({vcText(clocks[k])}).</> : 'Step through the five writes. Each clock is computed with the increment-or-create rule.'}</Line1>
        {k >= 3 && <Line1 tone={k === 3 ? 'bad' : 'good'}>{k === 3 ? `D3 against D4: ${vcCompare(d3, d4)}. Neither descends from the other.` : `D5 descends from both D3 (${vcCompare(d3, d5)}) and D4 (${vcCompare(d4, d5)}): the conflict is resolved.`}</Line1>}
        <div className="space-y-1 text-xs"><div className="text-muted">Compare two clocks</div>{clockIn('va', 'X')}{clockIn('vb', 'Y')}
          <div className="flex flex-wrap gap-2"><Btn onClick={() => { set('va', [1, 1, 0]); set('vb', [1, 2, 0]); }}>Book: ancestor</Btn><Btn onClick={() => { set('va', [1, 2, 0]); set('vb', [2, 1, 0]); }}>Book: conflict</Btn></div></div>
        <Line1 tone={rel === 'conflict' ? 'bad' : 'good'}>{relText}</Line1>
        <Row><Slider label="Servers that wrote this value" min={1} max={40} value={w.writers} onChange={v => set('writers', v)} show={`${w.writers}`} />
          <Stat k="Clock size" v={`${vcBytes(w.writers)} B`} /><Stat k="Truncated" v={`${vcBytes(w.writers, CH6.vclockMaxPairs)} B`} tone={w.writers > CH6.vclockMaxPairs ? 'bad' : undefined} /></Row>
        {w.writers > CH6.vclockMaxPairs && <Line1 tone="bad">{w.writers - CH6.vclockMaxPairs} oldest pairs dropped: ancestry for those writes can no longer be proven, so some versions look like conflicts.</Line1>}
      </div>,
      chartTitle:'Vector clock size (bytes) against servers that wrote the value',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="writers" fontSize={11} /><YAxis fontSize={11} unit=" B" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Unbounded" dataKey="full" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name={`Truncated at ${CH6.vclockMaxPairs} pairs`} dataKey="cut" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'X against Y', v:rel, tone: rel === 'conflict' ? 'bad' : 'good' }],
      note:'Rules from book pp.12–13 (vcBump, vcCompare in lib/model.ts). Threshold CH6.vclockMaxPairs from Dynamo [4]. Entry size CH6.vclockEntryBytes is an assumption.',
    };
  }

  case 'kv-gossip': {
    const ids = sIds(6); const viewer = ids.find(alive) ?? 's0';
    const advance = (dt:number) => { const t = w.clock + dt; set('clock', t); set('hb', w.hb.map((h, j) => alive(ids[j]) ? h + dt / CH6.gossipIntervalSec : h)); set('last', w.last.map((l, j) => alive(ids[j]) ? t : l)); };
    const reset = () => { set('clock', 0); set('hb', [...CH6.heartbeats]); set('last', CH6.heartbeats.map(() => 0)); };
    const status = (j:number) => { const age = w.clock - w.last[j];
      return age >= CH6.failTimeoutSec + CH6.gossipIntervalSec ? 'down' : age >= CH6.failTimeoutSec ? 'suspect' : 'alive'; };
    const clockStr = (s:number) => `12:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    const downs = ids.filter((_, j) => status(j) !== 'alive');
    const spread = gossipRounds(6, w.fanout) * CH6.gossipIntervalSec; const detect = CH6.failTimeoutSec + CH6.gossipIntervalSec + spread;
    const series = GOSSIP_SIZES.map(m => ({ m, all:allToAllMessages(m), gossip:gossipMessages(m, w.fanout) }));
    return {
      capRps: clusterCap(ids), baseMs: quorum({ n:w.n, w:w.w, r:w.r, answering:w.n }).baseMs, hot: downs,
      figure: viewer === 's0' ? 'Figure 6-11: s0 gossips heartbeats to random peers, which pass them on' : undefined,
      edges: [e(viewer, ids[(ids.indexOf(viewer) + 1) % 6]), e(viewer, 's3'), e('s3','s4'), e('s3','s5')].filter(x => x.source !== x.target),
      panel: <div className="space-y-3">
        <Row><Btn onClick={() => advance(1)}>Advance 1 s</Btn><Btn onClick={() => advance(5)}>Advance 5 s</Btn><Btn onClick={reset}>Reset clock</Btn>
          <Slider label="Gossip fanout" min={1} max={5} value={w.fanout} onChange={v => set('fanout', v)} show={`${w.fanout} peers`} /></Row>
        <div className="max-w-xl text-xs"><div className="mb-1 text-muted">{viewer}’s membership list at {clockStr(w.clock)}</div>
          <div className="grid grid-cols-[80px_120px_90px_1fr] gap-x-3 border-b border-line pb-1 text-muted"><span>Member ID</span><span>Heartbeat counter</span><span>Time</span><span>Status</span></div>
          {ids.map((id, j) => { const s = status(j); return <div key={id} className={`grid grid-cols-[80px_120px_90px_1fr] gap-x-3 py-0.5 ${s !== 'alive' ? 'text-bad' : ''}`}>
            <span>{j}</span><span className="tabular-nums">{fmtInt(w.hb[j])}</span><span className="tabular-nums">{clockStr(w.last[j])}</span>
            <span>{s === 'down' ? 'Marked down: a second node confirmed, news spreading' : s === 'suspect' ? `Suspected by ${viewer}: waiting for a second source` : 'Alive'}</span></div>; })}</div>
        <Line1>{dead.length ? `Counters of ${dead.join(', ')} are frozen. After ${CH6.failTimeoutSec} s without an increase they become suspect; one gossip round later another node confirms.` : 'Kill a node, then advance the clock.'}</Line1>
      </div>,
      chartTitle:'Heartbeat messages per round against cluster size (log scale)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} scale="log" domain={[1, 'auto']} tickFormatter={compact} allowDataOverflow /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="All-to-all multicast" dataKey="all" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name={`Gossip, ${w.fanout} peers`} dataKey="gossip" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Detected and spread in', v:`≈ ${detect} s` }, { k:'Messages per round (6 nodes)', v:`${gossipMessages(6, w.fanout)} vs ${allToAllMessages(6)}` }],
      note:'Book p.14 Figure 6-11 counters (member 5 assumed). Interval CH6.gossipIntervalSec from Dynamo [4]; CH6.failTimeoutSec and gossipFanout are assumptions. Spread ≈ log base (1 + fanout) of nodes rounds.',
    };
  }

  case 'kv-sloppy': {
    const reps = ['s0','s1','s2']; const n = 3, wq = Math.min(w.w, 3), r = Math.min(w.r, 3);
    const upRep = reps.filter(alive), downRep = reps.filter(id => !alive(id));
    const standIns = CH6.ringServers - n - (alive('s3') ? 0 : 1);
    const answering = w.sloppy ? Math.min(n, upRep.length + standIns) : upRep.length;
    const q = quorum({ n, w:wq, r, answering }); const outage = !q.writeOk || !q.readOk;
    const hints = w.sloppy ? writes * w.outageSec * downRep.length : 0; const handoff = hints / CH6.handoffPerSec;
    const series = [1, 2, 3].map(k => ({ W:k, strict: +ninesOf(failBelow(n, k, MODEL.slaAvailability)).toFixed(1), sloppy: +ninesOf(failBelow(CH6.ringServers, k, MODEL.slaAvailability)).toFixed(1) }));
    const helper = alive('s3') ? 's3' : null;
    const edges:E[] = [...reps.map(id => e('co', id, 'put(key1, val1)')), ...(w.sloppy && downRep.length && helper ? [e('co', helper, `put + hint for ${downRep.join(', ')}`), ...downRep.map(id => e(helper, id, 'hinted handoff on return'))] : [])];
    return {
      capRps: outage ? 0 : clusterCap(['s0','s1','s2','s3'], n, r), baseMs: q.baseMs, outage, edges,
      figure: dead.length === 1 && dead[0] === 's2' ? `Figure 6-12: s2 is unavailable${w.sloppy ? ', so s3 takes its writes' : ''}` : undefined, focus: w.sloppy && downRep.length && helper ? [helper] : undefined, hot: downRep,
      panel: <div className="space-y-3">
        <Row><div className="flex items-center gap-2" role="group" aria-label="Quorum"><span>Quorum</span>
          <Btn on={!w.sloppy} onClick={() => set('sloppy', false)}>Strict</Btn><Btn on={w.sloppy} onClick={() => set('sloppy', true)}>Sloppy + hinted handoff</Btn></div>
          <Slider label="W" min={1} max={3} value={wq} onChange={v => set('w', v)} show={`${wq}`} /><Slider label="R" min={1} max={3} value={r} onChange={v => set('r', v)} show={`${r}`} />
          <Slider label="Outage length" min={60} max={3600} step={60} value={w.outageSec} onChange={v => set('outageSec', v)} show={`${w.outageSec / 60} min`} /></Row>
        <Line1 tone={outage ? 'bad' : downRep.length ? 'good' : undefined}>{!downRep.length ? 'All three replicas are up. Kill s2 to reproduce Figure 6-12.'
          : outage ? `Strict quorum: only ${upRep.length} of 3 replicas answer, fewer than ${!q.writeOk ? `W = ${wq}` : `R = ${r}`}. Requests are blocked. Switch to sloppy, or lower W and R.`
          : w.sloppy ? `${helper ?? 'Another healthy node'} stands in for ${downRep.join(', ')}. Over ${w.outageSec / 60} min it collects ${fmtInt(hints)} hinted writes and hands them back in about ${fmt(handoff, 0)} s when ${downRep.join(', ')} return${downRep.length > 1 ? '' : 's'}.`
          : `Strict quorum still met by ${upRep.length} replicas.`}</Line1>
        {w.sloppy && downRep.length > 0 && !q.strong && <Line1 tone="bad">Reads may be stale: a read quorum can miss the stand-in that holds the latest write.</Line1>}
      </div>,
      chartTitle:'Nines of write availability against W (N = 3, node availability 99.9%)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="W" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={wq} stroke={C.accent} strokeDasharray="3 3" />
        <Line name="Strict quorum (only the N replicas)" dataKey="strict" stroke={C.bad} isAnimationActive={false} /><Line name={`Sloppy quorum (any healthy node of ${CH6.ringServers})`} dataKey="sloppy" stroke={C.good} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Writes', v: q.writeOk ? 'accepted' : 'blocked', tone: q.writeOk ? 'good' : 'bad' }, { k:'Hinted writes', v:fmtInt(hints) },
        { k:'Strict downtime at this W', v:`${fmt(minutesPerYear(failBelow(3, wq, MODEL.slaAvailability)), 1)} min/yr` }],
      note:`Node availability MODEL.slaAvailability (book ch. 2). Hinted writes = put rate × outage × replicas down; replay at CH6.handoffPerSec (assumption). Sloppy quorum and hinted handoff: Dynamo [4]. ${NOTE_Q}`,
    };
  }

  case 'kv-merkle': {
    const s2 = alive('srvB') ? w.s2 : MERKLE_S1.map(() => null);
    const t1 = merkle(MERKLE_S1, CH6.merkleBuckets), t2 = merkle(s2, CH6.merkleBuckets); const d = merkleDiff(t1.levels, t2.levels);
    const cycle = (k:number) => { const base = MERKLE_S1[k], cur = w.s2[k]; const order:(string|null)[] = base === null ? [null, `v${k + 1}`] : [base, null, `${base}'`];
      const nextV = order[(order.indexOf(cur) + 1) % order.length]; set('s2', w.s2.map((v, j) => j === k ? nextV : v)); };
    const per = MERKLE_S1.length / CH6.merkleBuckets; const keysIn = (b:number) => `keys ${b * per + 1}–${b * per + per}`;
    const labels:Record<string, { label:string }> = {};
    (['A', 'B'] as const).forEach(sd => { const t = sd === 'A' ? t1 : t2;
      labels[`root${sd}`] = { label:`Root ${t.levels[0][0]}` }; [0, 1].forEach(i => { labels[`m${sd}${i}`] = { label:`Hash ${t.levels[1][i]}` }; });
      [0, 1, 2, 3].forEach(b => { labels[`b${sd}${b}`] = { label:`${keysIn(b)} · ${t.levels[2][b]}` }; }); });
    const hot = [...(d.bad[0].length ? ['rootA','rootB'] : []), ...d.bad[1].flatMap(i => [`mA${i}`, `mB${i}`]), ...d.bad[2].flatMap(b => [`bA${b}`, `bB${b}`])];
    const keys = MKEYS[w.mKeysIx], buckets = MBUCKETS[w.mBucketsIx], diffs = MDIFFS[w.mDiffsIx]; const sync = merkleSync(keys, Math.min(buckets, keys), diffs, CH6.pairKB * 1000);
    const series = MDIFFS.map(x => { const r = merkleSync(keys, Math.min(buckets, keys), x, CH6.pairKB * 1000); return { diffs:compact(x), merkle: Math.max(1e-6, r.bytes / 1e9), full: r.fullBytes / 1e9 }; });
    return {
      capRps: clusterCap(['srvA','srvB']), baseMs: quorum({ n:w.n, w:w.w, r:w.r, answering:w.n }).baseMs, overrides: labels, hot,
      figure: alive('srvB') ? 'Figure 6-16: both servers’ Merkle trees, hashed live (mismatches in brick)' : undefined,
      panel: <div className="space-y-3">
        <div><div className="mb-1">Server 2’s keys (click to cycle: same → missing → changed)</div>
          <div className="flex flex-wrap gap-1.5">{MERKLE_S1.map((base, k) => { const v = s2[k]; const same = v === base;
            return <Btn key={k} on={!same} tone="bad" onClick={() => cycle(k)} label={`Key ${k + 1}: ${v === null ? 'missing' : same ? 'same' : 'changed'}`}>{k + 1}{v === null ? (base === null ? ' ·' : ' ✕') : same ? '' : ' ′'}</Btn>; })}</div></div>
        <Line1 tone={d.buckets.length ? 'bad' : 'good'}>{d.buckets.length ? `Roots differ, so the trees were walked down: ${d.compares} hash comparisons found ${d.buckets.length} out-of-sync bucket${d.buckets.length > 1 ? 's' : ''} (${d.buckets.map(b => keysIn(b)).join(', ')}). Only those ${d.buckets.length * per} keys are sent.`
          : `Root hashes match (${t1.levels[0][0]}): both servers hold the same data. One comparison, nothing to send.`}</Line1>
        <Row>
          <Stops label="Keys" stops={MKEYS} ix={w.mKeysIx} onChange={k => set('mKeysIx', k)} show={compact} />
          <Stops label="Buckets" stops={MBUCKETS} ix={w.mBucketsIx} onChange={k => set('mBucketsIx', k)} show={compact} />
          <Stops label="Keys that differ" stops={MDIFFS} ix={w.mDiffsIx} onChange={k => set('mDiffsIx', k)} show={compact} />
        </Row>
        <Row><Stat k="Keys per bucket" v={compact(sync.perBucket)} /><Stat k="Buckets to sync" v={compact(Math.round(sync.touched))} /><Stat k="Data sent" v={fmtBytes(sync.bytes)} tone="good" /><Stat k="Full copy" v={fmtBytes(sync.fullBytes)} tone="bad" /><Stat k="Tree depth" v={sync.depth} /></Row>
      </div>,
      chartTitle:`Data to transfer (GB, log) against keys that differ, ${compact(keys)} keys`,
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="diffs" fontSize={11} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={compact} allowDataOverflow /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Compare everything, copy everything" dataKey="full" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Merkle tree: differing buckets only" dataKey="merkle" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Out-of-sync buckets', v:`${d.buckets.length} of ${CH6.merkleBuckets}`, tone: d.buckets.length ? 'bad' : 'good' }, { k:'Comparisons', v:`${d.compares}` }],
      note:'Hashes are 4-digit cuts of hash32 (the book’s figure values are illustrations). Buckets touched = B × (1 − (1 − 1/B)^d); each sent whole at CH6.pairKB per key (assumption). Book p.17: 1M buckets per 1B keys. Merkle tree [7].',
    };
  }

  case 'kv-multidc': {
    const ids = ['dc1','dc2','dc3'].slice(0, w.dcs); const up = ids.filter(alive).length; const r = Math.floor(w.n / 2) + 1;
    const m = multiDc({ dcs:w.dcs, aliveDcs:up, n:w.n, r, sync:w.sync });
    return {
      capRps: m.cap, baseMs: m.baseMs, hide: ['dc1','dc2','dc3'].slice(w.dcs), kill: killVisible(extra, ['dc1','dc2','dc3'].slice(w.dcs)),
      panel: <div className="space-y-3">
        <Row><Slider label="Data centers" min={1} max={3} value={w.dcs} onChange={v => set('dcs', v)} show={`${w.dcs}`} />
          <div className="flex items-center gap-2" role="group" aria-label="Cross-data center replication"><span>Replicate</span>
            <Btn on={!w.sync} onClick={() => set('sync', false)}>Asynchronously</Btn><Btn on={w.sync} onClick={() => set('sync', true)}>Synchronously</Btn></div></Row>
        <Row><Stat k="Availability" v={fmtPct(1 - m.fail)} tone={w.dcs > 1 ? 'good' : 'bad'} /><Stat k="Downtime" v={`${fmt(minutesPerYear(m.fail), 2)} min/yr`} />
          <Stat k="Write" v={ms(m.writeMs)} tone={w.sync && w.dcs > 1 ? 'bad' : undefined} /><Stat k="Other data centers lag" v={m.lagMs ? `≈ ${m.lagMs} ms` : 'none'} /></Row>
        <Line1 tone={up === 0 ? 'bad' : up < w.dcs ? 'good' : undefined}>{up === 0 ? 'Every data center is offline: no copy is reachable.' : up < w.dcs ? `${w.dcs - up} data center offline: users are served from the other ${up}.` : w.dcs === 1 ? 'One data center: a power outage there takes the whole store down. Add a second.' : 'Kill a data center to see users fail over.'}</Line1>
      </div>,
      chartTitle:'Nines of availability (left) and write latency in ms (right) against data centers',
      chart: <LineChart data={dcSeries(w.n)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="dcs" fontSize={11} /><YAxis yAxisId="a" fontSize={11} /><YAxis yAxisId="b" orientation="right" fontSize={11} unit="ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="a" x={w.dcs} stroke={C.accent} strokeDasharray="3 3" />
        <Line yAxisId="a" name="Nines" dataKey="nines" stroke={C.good} isAnimationActive={false} /><Line yAxisId="b" name="Write, synchronous" dataKey="syncMs" stroke={C.bad} isAnimationActive={false} />
        <Line yAxisId="b" name="Write, asynchronous" dataKey="asyncMs" stroke={C.accent} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Data centers up', v:`${up} of ${w.dcs}`, tone: up ? 'good' : 'bad' }],
      note:'Cross-data center round trip CH6.crossDcMs = 150 ms (book ch. 2, CA → Netherlands → CA). Data center availability MODEL.slaAvailability. Each data center runs CH6.ringServers nodes; every put lands N copies in each.',
    };
  }

  case 'kv-nodes': case 'kv-summary': {
    const ring = sIds(8, 'n'); const reps = ['n0','n1','n2']; const start = ring.indexOf(w.coord);
    const coord = ring.map((_, k) => ring[(start + k) % 8]).find(alive) ?? null;
    const up = reps.filter(alive).length; const q = quorum({ n:3, w:Math.min(w.w, 3), r:Math.min(w.r, 3), answering:up }); const outage = !coord || !q.writeOk || !q.readOk;
    const edges:E[] = coord ? [e('c', coord, extra === 'kv-summary' ? 'get / put' : 'read / write'), ...reps.filter(id => id !== coord).map(id => e(coord, id))] : [];
    const common = { capRps: outage ? 0 : clusterCap(ring, 3, Math.min(w.r, 3)), baseMs: q.baseMs, outage, edges,
      figure: !coord || up < 3 ? undefined : coord === 'n6' ? 'Figure 6-17: client → coordinator n6 → replicas n0, n1, n2' : `Figure 6-17 with ${coord} as coordinator instead of n6`,
      metrics:[{ k:'Coordinator', v: coord ?? 'none', tone: coord ? undefined : 'bad' as const }, { k:'Replicas up', v:`${up} of 3`, tone: q.writeOk && q.readOk ? 'good' as const : 'bad' as const }] };
    if (extra === 'kv-summary') return { ...common, focus: coord ? [coord] : [],
      panel: <div className="space-y-2">
        <div className="grid max-w-3xl grid-cols-[1fr_1fr] gap-x-4 text-xs"><span className="text-muted">Goal or problem</span><span className="text-muted">Technique</span>
          {SUMMARY_6.map(row => <button key={row.goal} onClick={() => jump(row.extra)} className="contents text-left"><span className="border-t border-line py-1 hover:text-accent">{row.goal}</span><span className="border-t border-line py-1 hover:text-accent">{row.technique} →</span></button>)}</div>
        <Line1>Defaults: N = {CH6.n}, W = {CH6.w}, R = {CH6.r} on {CH6.ringServers} nodes. {fmtInt(kvCapacity(CH6.ringServers, CH6.n, CH6.r))} req/s, {ms(quorum({ n:3, w:2, r:2, answering:3 }).baseMs)} unloaded, strong consistency.</Line1>
      </div>,
      note:`Table 6-2, book p.22. ${NOTE_Q}` };
    return { ...common, focus: coord ? [coord, ...reps] : reps,
      panel: <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Coordinator"><span className="mr-1">Coordinator</span>
          {ring.map(id => <Btn key={id} on={w.coord === id} onClick={() => set('coord', id)}>{id}</Btn>)}</div>
        <Line1 tone={!coord || outage ? 'bad' : undefined}>{!coord ? 'Every node is down.' : coord !== w.coord ? `${w.coord} is down, so the client sends to ${coord} instead: any node can coordinate.` : outage ? `Only ${up} of the key’s 3 replicas are up: the quorum fails.` : `${coord} forwards the request to the key’s replicas: n0, n1 and n2.`}</Line1>
        <div><div className="mb-1 text-muted">Every node, {coord ?? w.coord} included, runs (Figure 6-18):</div>
          <div className="grid max-w-xl grid-cols-3 gap-1.5 text-xs">{NODE_TASKS.map(t => <div key={t} className="rounded border border-line px-2 py-1">{t}</div>)}<div className="rounded border border-line px-2 py-1 text-muted">…</div></div></div>
      </div>,
      note:`W and R from the quorum stage. ${NOTE_Q}` };
  }

  case 'kv-write': {
    const wp = writePath({ writesPerSec:load, pairKB:w.pairKB, memtableMB:w.memMB }); const up = alive('srv') && alive('log');
    const diskMs = w.inPlace ? wp.inPlaceDiskMs : wp.lsmDiskMs; const busy = load * diskMs / 1000;
    return {
      capRps: up ? (w.inPlace ? wp.inPlaceCap : wp.cap) : 0, baseMs: w.inPlace ? CH6.dcRoundTripMs + wp.inPlaceDiskMs : wp.baseMs, hot: busy > 1 ? ['log'] : undefined,
      figure: w.inPlace ? undefined : 'Figure 6-19: 1 append to the commit log, 2 save in the memory cache, 3 flush to SSTables',
      overrides:{ mem:{ label:`Memory cache · flush every ${isFinite(wp.flushSec) ? `${fmt(wp.flushSec, 1)} s` : '—'}` }, log:{ label: w.inPlace ? 'Disk (update in place)' : 'Commit log (append)' } },
      panel: <div className="space-y-3">
        <Row><div className="flex items-center gap-2" role="group" aria-label="Disk writes"><span>Disk writes</span>
          <Btn on={!w.inPlace} onClick={() => set('inPlace', false)}>Append (commit log + SSTables)</Btn><Btn on={w.inPlace} onClick={() => set('inPlace', true)}>Update in place</Btn></div>
          <Slider label="Memory cache threshold" min={16} max={512} step={16} value={w.memMB} onChange={v => set('memMB', v)} show={`${w.memMB} MB`} />
          <Slider label="Pair size" min={0.1} max={CH6.maxPairKB} step={0.1} value={w.pairKB} onChange={v => set('pairKB', v)} show={`${fmt(w.pairKB)} KB`} /></Row>
        <Row><Stat k="Disk time per write" v={`${fmt(diskMs, 3)} ms`} tone={w.inPlace ? 'bad' : 'good'} /><Stat k="Disk busy" v={pct(busy)} tone={busy > 1 ? 'bad' : undefined} />
          <Stat k="New SSTables" v={`${fmt(wp.sstablesPerHour, 1)}/hour`} /></Row>
        <Line1 tone={w.inPlace ? 'bad' : undefined}>{w.inPlace ? `Each update seeks first (${CH6.diskSeekMs} ms), so one disk handles about ${fmtInt(wp.inPlaceCap)} writes/s.` : `Appends never seek: each write costs ${fmt(wp.lsmDiskMs * 1000, 0)} µs of sequential disk time (log + flush). The node’s ${fmtInt(CH6.nodeOpsPerSec)} ops/s limit is reached first.`}</Line1>
      </div>,
      chartTitle:'Disk busy (%) against writes per second',
      chart: <LineChart data={writeDiskSeries(w.pairKB)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="rate" fontSize={11} /><YAxis fontSize={11} unit="%" domain={[0, 300]} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={100} stroke={C.muted} strokeDasharray="4 4" />
        <Line name="Update in place (seek per write)" dataKey="inPlace" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Commit log + SSTable flush" dataKey="lsm" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Memory cache fills in', v: isFinite(wp.flushSec) ? `${fmt(wp.flushSec, 1)} s` : 'never' }],
      note:'Disk seek 10 ms and 30 ms per sequential MB: book ch. 2 Table 2-2 (2010). Append path writes each pair twice, both sequentially. Assumptions: CH6.memtableMB, pairKB. Write path after Cassandra [8]; SSTables [9]. Chart capped at 300%.',
    };
  }

  case 'kv-read': {
    const bloomOn = w.bloom && alive('bf'); const rp = readPath6({ sstables:w.sst, bloom:bloomOn, bits:w.bits, k:w.k, memHitPct: alive('mem') ? w.memHit : 0 });
    const up = alive('srv') && alive('sst'); const M = 32, K = 3;
    const bitsOf = (key:string) => Array.from({ length: K }, (_, i) => hash32(`${key}#${i}`) % M);
    const set32 = new Set(w.bloomSet.flatMap(bitsOf)); const probeBits = bitsOf(w.probe.trim());
    const maybe = probeBits.every(b => set32.has(b)); const really = w.bloomSet.includes(w.probe.trim());
    const verdict = !w.probe.trim() ? 'Type a key to test.' : !maybe ? 'Definitely not in this SSTable: at least one bit is 0. No disk read.' : really ? 'Maybe, and it is there: one disk read finds it.' : 'Maybe, but it is not there: a false positive. One wasted disk read.';
    return {
      capRps: up ? rp.cap : 0, baseMs: rp.baseMs, hot: rp.cap < load ? ['sst'] : undefined,
      figure: w.trace === 'hit' ? 'Figure 6-20: the data is in the memory cache' : 'Figure 6-21: the data is not in memory',
      edges: w.trace === 'hit' ? [e('c','srv','read request'), e('srv','mem','1 · check'), e('mem','c','return result')] : undefined,
      focus: w.trace === 'hit' ? ['mem'] : undefined,
      overrides:{ bf:{ label:`Bloom filter · ${bloomOn ? `${fmt(rp.fp! * 100, 2)}% false +` : 'off'}` }, sst:{ label:`SSTables · ${w.sst}` } },
      panel: <div className="space-y-3">
        <div className="flex items-center gap-2" role="group" aria-label="Trace one read"><span>Trace one read</span>
          <Btn on={w.trace === 'hit'} onClick={() => set('trace', 'hit')}>In memory (Figure 6-20)</Btn><Btn on={w.trace === 'miss'} onClick={() => set('trace', 'miss')}>Not in memory (Figure 6-21)</Btn></div>
        <Row>
          <Slider label="Memory cache hits" min={0} max={99} value={w.memHit} onChange={v => set('memHit', v)} show={`${w.memHit}%`} />
          <Slider label="SSTables" min={1} max={12} value={w.sst} onChange={v => set('sst', v)} show={`${w.sst}`} />
          <Check label="Use a Bloom filter" value={w.bloom} onChange={v => set('bloom', v)} />
          <Slider label="Bits per key" min={1} max={20} value={w.bits} onChange={v => set('bits', v)} show={`${w.bits}`} />
          <Slider label="Hash functions" min={1} max={12} value={w.k} onChange={v => set('k', v)} show={`${w.k}`} />
          <Btn onClick={() => set('k', bloomOptimalK(w.bits))}>Use the best count ({bloomOptimalK(w.bits)})</Btn>
        </Row>
        <Row><Stat k="Disk reads per miss" v={fmt(rp.reads, 2)} tone={bloomOn ? 'good' : 'bad'} /><Stat k="False positives" v={bloomOn ? `${fmt(rp.fp! * 100, 2)}%` : 'n/a'} />
          <Stat k="Filter memory, 1B keys" v={fmtBytes(w.bits * CH6.realKeys / 8)} /></Row>
        <div className="space-y-1"><Row><Txt label="Test a key" value={w.probe} onChange={v => set('probe', v)} width="w-24" />
          <Btn onClick={() => w.probe.trim() && !really && set('bloomSet', [...w.bloomSet, w.probe.trim()])}>Add it to the SSTable</Btn>
          <Btn onClick={() => set('bloomSet', TABLE_6_1.map(([k]) => k))}>Reset to Table 6-1 keys</Btn></Row>
          <div className="flex flex-wrap gap-0.5" aria-label={`Bloom filter bits, ${K} hash functions`}>{Array.from({ length: M }, (_, b) =>
            <div key={b} className={`h-4 w-4 rounded-sm border ${probeBits.includes(b) ? 'border-ink' : 'border-line'} ${set32.has(b) ? 'bg-accent/70' : 'bg-white'}`} title={`bit ${b}`} />)}</div>
          <Line1 tone={!maybe ? 'good' : really ? undefined : 'bad'}>{verdict} <span className="text-muted">({M}-bit demo filter holding {w.bloomSet.join(', ')}.)</span></Line1></div>
      </div>,
      chartTitle:`Disk reads to find a key against SSTables (${w.bits} bits per key, ${w.k} hashes)`,
      chart: <LineChart data={readDiskSeries(w.bits, w.k)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="s" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.sst} stroke={C.accent} strokeDasharray="3 3" />
        <Line name="Without a Bloom filter" dataKey="without" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="With a Bloom filter" dataKey="with" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Disk time per read', v:`${fmt(rp.diskMs, 2)} ms` }],
      note:'False positives (1 − e^(−k/b))^k and best k = b·ln 2: Bloom filter [10]. Disk seek 10 ms: book ch. 2. Capacity is disk-bound: 1,000 ÷ disk ms per read, up to CH6.nodeOpsPerSec. Read path after Cassandra [8] and BigTable [6].',
    };
  }

  default: return null;
  }
}
