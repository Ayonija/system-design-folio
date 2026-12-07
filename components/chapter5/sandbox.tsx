'use client';
// Chapter 5 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import { e, type Extra, type E, type RingSpec, type RingTone } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import { FIG_BASIC, FIG_SKEW, FIG_VNODES, S4, REFERENCES, SYSTEMS, killNote, serverLabel, keyName, list, type FigKey } from '@/content/chapter5';
import {
  MODEL, CH5, REBALANCE_DEFAULTS, sha32, ringPos, sortRing, hashedRing, ownerOf, ownerIndex, ringArcs, arcShares, effectiveCapacity,
  serverName, searchSteps, sampleMoved, changedArcs, moduloServer, moduloMoved, ringMoved, remapSeries, dbAfterRemap, sampleKeys,
  balance, balanceSeries, rebalance, rebalanceSeries, hotspot, fmt, fmtInt, fmtBytes, type RingPoint, type RebalanceInput,
} from '@/lib/model';
import { sha1 } from '@/lib/sha1';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', ink:'#1f2a37' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

export type W5 = {
  row:number; text:string; real:boolean; keyAt:number; added:boolean; vn:number; vIx:number; pick:number;
  est:RebalanceInput; celeb:number; hn:number; hvIx:number; rep:boolean; ticks:string[];
};
export const W5_0: W5 = {
  row:0, text:'key0', real:false, keyAt:60 / 360, added:false, vn:3, vIx:CH5.vnodeSteps.indexOf(CH5.defaultVnodes), pick:0,
  est:REBALANCE_DEFAULTS, celeb:30, hn:4, hvIx:CH5.vnodeSteps.indexOf(CH5.defaultVnodes), rep:false, ticks:[],
};

type Set = <K extends keyof W5>(k:K, v:W5[K]) => void;
type Args = { extra:Extra; w:W5; set:Set; dead:string[]; hit:number; setHit:(v:number) => void; load:number };

// ---------- Small UI primitives, styled like the other chapters' controls ----------

function Slider({ label, min, max, step = 1, value, onChange, show }: { label:string; min:number; max:number; step?:number; value:number; onChange:(v:number) => void; show:string }) {
  return <label className="flex items-center gap-3">{label} <input type="range" min={min} max={max} step={step} value={value} onChange={ev => onChange(+ev.target.value)} className="accent-[#2f5d7c]" /><span className="min-w-16 tabular-nums">{show}</span></label>;
}
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Btn = ({ children, onClick, on }: { children:ReactNode; onClick:() => void; on?:boolean }) =>
  <button onClick={onClick} aria-pressed={on} className={`rounded border px-2.5 py-1 text-xs ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{children}</button>;
const Text = ({ label, value, onChange }: { label:string; value:string; onChange:(v:string) => void }) =>
  <label className="flex items-center gap-2">{label} <input type="text" value={value} onChange={ev => onChange(ev.target.value)} className="w-40 rounded border border-line px-2 py-1" /></label>;
const Bar1 = ({ pct, tone = 'accent' }: { pct:number; tone?:'accent'|'bad' }) =>
  <div className="h-1.5 w-full rounded bg-line"><div className={`h-1.5 rounded ${tone === 'bad' ? 'bg-bad' : 'bg-accent'}`} style={{ width:`${Math.max(1, Math.min(100, pct))}%` }} /></div>;
const pct = (x:number, d = 0) => `${(x * 100).toFixed(d)}%`;
const degOf = (at:number) => `${fmt(at * 360, 1)}°`;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const sIds = (k:number) => Array.from({ length: k }, (_, i) => `s${i}`);
const hex8 = (h:number) => `0x${h.toString(16).padStart(8, '0')}`;

// ---------- The shared ring view: one function builds the canvas ring, edges, capacity and failure notes ----------

type RingView = { live:RingPoint[]; shares:Record<string, number>; owner:Record<string, string|undefined>; moved:string[]; hot:string[]; capRps:number };
type RingOpts = {
  points:RingPoint[]; ids:string[]; dead:string[]; load:number;
  keys?:FigKey[]; before?:RingPoint[]; arrows?:boolean; bands?:boolean; bandLabel?:'share'|'server';
  tone?:(server:string) => RingTone; ticks?:boolean; extraDots?:RingSpec['dots']; extraArcs?:RingSpec['arcs']; ends?:boolean;
  notes?:'keys'|'sample'; edgeLabel?:(id:string, v:RingView) => string;
};
const ringServerTone = ():RingTone => 'accent';

function ringBox(o:RingOpts) {
  const live = o.points.filter(p => !o.dead.includes(p.server));
  const shares = live.length ? arcShares(live) : {};
  const capRps = effectiveCapacity(shares);
  const keys = o.keys ?? [];
  const before = o.before ?? o.points;
  const owner = Object.fromEntries(keys.map(k => [k.label, ownerOf(live, k.at)]));
  const moved = keys.filter(k => ownerOf(before, k.at) !== owner[k.label]).map(k => k.label);
  const hot = o.ids.filter(id => !o.dead.includes(id) && o.load * (shares[id] ?? 0) > MODEL.rpsPerServer);
  const view:RingView = { live, shares, owner, moved, hot, capRps };
  const tone = o.tone ?? ringServerTone;

  const arcs:NonNullable<RingSpec['arcs']> = [];
  if (o.bands && live.length) ringArcs(live).forEach(a => arcs.push({ from:a.from, to:a.at, kind:'band', tone:tone(a.server),
    label: o.bandLabel === 'server' ? a.server : live.length <= 8 ? pct(((a.at - a.from) % 1 + 1) % 1 || 1) : undefined }));
  if (o.arrows) keys.forEach(k => {
    const now = live[ownerIndex(live, k.at)];
    if (moved.includes(k.label)) { const was = before[ownerIndex(before, k.at)]; if (was) arcs.push({ from:k.at, to:was.at, kind:'arrow', tone:'bad', dashed:true }); }
    if (now) arcs.push({ from:k.at, to:now.at, kind:'arrow', tone: moved.includes(k.label) ? 'accent' : 'ink' });
  });
  arcs.push(...(o.extraArcs ?? []));
  const pointsDrawn = o.points.filter(p => o.ids.includes(p.server));
  const spec:RingSpec = { ends:o.ends,
    dots:[...(o.ticks ? [] : pointsDrawn.map(p => ({ at:p.at, label:p.label, kind:'server' as const, tone:tone(p.server), dead:o.dead.includes(p.server) }))),
      ...keys.map(k => ({ at:k.at, label:k.label, kind:'key' as const, tone: moved.includes(k.label) ? 'bad' as const : undefined })), ...(o.extraDots ?? [])],
    ticks: o.ticks ? live.map(p => ({ at:p.at, tone:tone(p.server) })) : undefined, arcs };

  const label = o.edgeLabel ?? ((id:string) => { const ks = keys.filter(k => owner[k.label] === id).map(k => keyName(k.label));
    return `${pct(shares[id] ?? 0)}${ks.length ? ` · ${ks.join(', ')}` : ''}`; });
  const edges:E[] = [e('u', 'ring', 'hash(key)'), ...o.ids.map(id => e('ring', id, o.dead.includes(id) ? undefined : label(id, view)))];
  // Failure notes for the current ring: each server is judged against the ring as it stands with it on.
  const kill = Object.fromEntries(o.ids.map(id => {
    const withIt = sortRing([...live, ...o.points.filter(p => p.server === id && o.dead.includes(id))]);
    return [id, killNote(withIt, id, o.notes === 'sample' ? null : keys)];
  })) as Record<string, [boolean, string]>;
  return { view, spec, edges, kill, capRps, hot };
}
/** Bars: modeled load per server against MODEL.rpsPerServer. */
function loadBars(ids:string[], shares:Record<string, number>, load:number, dead:string[]) {
  const data = ids.map(id => ({ server:serverLabel(id), load: dead.includes(id) ? 0 : Math.round(load * (shares[id] ?? 0)) }));
  return <BarChart data={data}><CartesianGrid stroke={C.grid} /><XAxis dataKey="server" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} />
    <ReferenceLine y={MODEL.rpsPerServer} stroke={C.muted} strokeDasharray="4 4" label={{ value:'Capacity per server', fontSize:10, fill:C.muted, position:'insideTopLeft' }} />
    <Bar dataKey="load" name="Load (req/s)" isAnimationActive={false}>{data.map(d => <Cell key={d.server} fill={d.load > MODEL.rpsPerServer ? C.bad : C.accent} />)}</Bar></BarChart>;
}
const busiest = (shares:Record<string, number>) => Object.entries(shares).reduce((a, b) => b[1] > a[1] ? b : a, ['', 0] as [string, number]);
const capNote = 'Capacity = min over servers of MODEL.rpsPerServer ÷ share of the ring (effectiveCapacity): the busiest server overloads first. Latency is that server’s.';
function remapChart(change:'add'|'remove', at:number) {
  return <LineChart data={remapSeries(change)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} label={{ value:'Servers before the change', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
    <ReferenceLine x={at} stroke={C.accent} strokeDasharray="3 3" />
    <Line name="Modulo" dataKey="modulo" stroke={C.bad} dot={false} isAnimationActive={false} />
    <Line name="Consistent hashing" dataKey="ring" stroke={C.good} dot={false} isAnimationActive={false} />
    <Line name="k/n" dataKey="ideal" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>;
}
const remapNote = `Remap chart: ${fmtInt(CH5.sampleKeys)} sampled keys (key0 … key${CH5.sampleKeys - 1}) hashed with SHA-1 (CH5.sampleKeys, CH5.defaultVnodes); removal takes out server 1, as in the book.`;

const balanceSpecCache = new Map<string, RingSpec>();

// ---------- The widgets ----------

export function chapter5Sandbox({ extra, w, set, dead, hit, setHit, load }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);
  // Canvas captions name a book figure only when the canvas draws it; otherwise they say how the drawing differs.
  const names = list(dead.map(id => serverLabel(id).toLowerCase()));
  const without = dead.length ? `, with ${names} removed` : '';
  const only = (id:string) => dead.length === 1 && dead[0] === id;

  switch (extra) {
  case 'ch-modulo': {
    const H = CH5.bookHashes; const N = CH5.bookServers;
    const custom = w.row < 0; const h = custom ? sha32(w.text) : H[w.row]; const idx = h % N; const sid = `s${idx}`;
    const failing = sIds(N).filter(id => !alive(id)).length / N;
    return { focus:['h', sid], hot: alive(sid) ? undefined : [sid],
      figure: dead.length ? `Like Figure 5-1, with ${names} offline: N is still 4, so ${dead.length === 1 ? 'its' : 'their'} keys fail` : undefined,
      edges:[e('u','h'), ...sIds(N).map(id => e('h', id, H.map((x, i) => x % N === +id.slice(1) ? `key${i}` : '').filter(Boolean).join(', ')))],
      panel: <div className="space-y-3">
        <table className="text-xs tabular-nums"><caption className="mb-1 text-left text-muted">Table 5-1. Pick a key to follow its request.</caption>
          <thead><tr className="text-left text-muted"><th className="pr-6 font-normal">key</th><th className="pr-6 font-normal">hash</th><th className="pr-6 font-normal">hash % 4</th></tr></thead>
          <tbody>{H.map((x, i) => <tr key={i} className={w.row === i ? 'text-accent' : ''}>
            <td className="pr-6"><button onClick={() => set('row', i)} aria-pressed={w.row === i} className="underline-offset-2 hover:underline">key{i}</button></td><td className="pr-6">{fmtInt(x)}</td><td className="pr-6">{x % N}</td></tr>)}</tbody></table>
        <Row><Text label="Or hash your own key" value={w.text} onChange={v => { set('text', v); set('row', -1); }} />
          {custom && <span className="text-xs">SHA-1 first 32 bits = <b className="tabular-nums">{fmtInt(h)}</b>, % 4 = <b>{idx}</b></span>}</Row>
        <Line1 tone={alive(sid) ? undefined : 'bad'}>{custom ? `“${w.text}”` : `key${w.row}`} → hash % 4 = {idx} → {alive(sid) ? `server ${idx}.` : `server ${idx}, which is offline: the request fails.`}</Line1>
      </div>,
      metrics:[{ k:'Lookup', v:`server ${idx}`, tone: alive(sid) ? undefined : 'bad' }, { k:'Requests failing', v:pct(failing), tone: failing ? 'bad' : 'good' }],
      note:'Hash values and the 4-server pool: book Table 5-1 (CH5.bookHashes, CH5.bookServers). Your own key uses the first 32 bits of SHA-1.',
    };
  }

  case 'ch-rehash': {
    const H = CH5.bookHashes; const N = CH5.bookServers; const rest = Array.from({ length: N }, (_, i) => i).filter(i => alive(`s${i}`));
    const changed = rest.length < N; const now = H.map(h => moduloServer(h, rest)); const movedKeys = H.map((h, i) => now[i] !== h % N ? i : -1).filter(i => i >= 0);
    const sample = sampleKeys().map(k => k.h);
    const modAtScale = changed ? moduloMoved(sample, N, rest) : 0;
    const ringAtScale = changed ? ringMoved(N, CH5.defaultVnodes, sIds(N).filter(id => !alive(id))) : 0;
    const steady = dbAfterRemap(load, hit, 0), db = dbAfterRemap(load, hit, modAtScale), dbRing = dbAfterRemap(load, hit, ringAtScale);
    const effHit = hit * (1 - modAtScale);
    return { hot: db > MODEL.dbQpsPerNode ? ['db'] : undefined,
      figure: !changed ? undefined : only('s1') ? 'Figure 5-2: server 1 offline, so hash % 3 moves 5 of 8 keys'
        : `Like Figure 5-2, with ${names} offline: hash % ${rest.length} moves ${movedKeys.length} of 8 keys`,
      edges:[e('u','h'), ...sIds(N).map(id => e('h', id, H.map((_, i) => now[i] === +id.slice(1) ? `key${i}` : '').filter(Boolean).join(', '))), ...sIds(N).map(id => e(id, 'db'))],
      overrides:{ h:{ label:`hash(key) % ${rest.length}` } },
      kill:Object.fromEntries(sIds(N).map(id => { const r2 = rest.filter(i => `s${i}` !== id); const m = H.filter(h => moduloServer(h, r2) !== h % N).length;
        return [id, [rest.length <= 1 && alive(id), r2.length === 0 ? 'No server is left: every request fails. Restore a server.' :
          `${serverLabel(id)} is offline and the pool shrinks to ${r2.length}: hash % ${r2.length} sends ${m} of 8 keys to a different server. Each of them misses and falls through to the database.`]]; })) as Record<string, [boolean, string]>,
      panel: <div className="space-y-3">
        <Row><Slider label="Cache hit rate before the change" min={0} max={99} value={hit} onChange={setHit} show={`${hit}%`} /></Row>
        <table className="text-xs tabular-nums"><caption className="mb-1 text-left text-muted">{changed ? `Table 5-2 with ${rest.length} servers left. Moved keys in brick.` : 'Kill server 1 to reproduce Table 5-2.'}</caption>
          <thead><tr className="text-left text-muted"><th className="pr-6 font-normal">key</th><th className="pr-6 font-normal">hash</th><th className="pr-6 font-normal">hash % 4 → server</th>{changed && <th className="pr-6 font-normal">hash % {rest.length} → server</th>}</tr></thead>
          <tbody>{H.map((h, i) => { const mv = movedKeys.includes(i);
            return <tr key={i} className={mv ? 'text-bad' : ''}><td className="pr-6">key{i}</td><td className="pr-6">{fmtInt(h)}</td><td className="pr-6">{h % N} → server {h % N}</td>
              {changed && <td className="pr-6">{rest.length ? `${h % rest.length} → server ${now[i]}${mv ? ' (moved)' : ''}` : 'no server'}</td>}</tr>; })}</tbody></table>
        {changed && <Line1 tone="bad">{movedKeys.length} of 8 keys moved, not just server 1’s two. Across {fmtInt(CH5.sampleKeys)} keys, {pct(modAtScale)} move; consistent hashing would move {pct(ringAtScale)}.</Line1>}
      </div>,
      chartTitle:'Keys remapped when one server is removed (%)', chart:remapChart('remove', N),
      metrics:[{ k:'Keys remapped', v: changed ? `${movedKeys.length} of 8` : '0 of 8', tone: movedKeys.length ? 'bad' : 'good' },
        { k:'Cache hit rate now', v:`${fmt(effHit, 0)}%`, tone: effHit < hit ? 'bad' : undefined },
        { k:'Database load', v:`${fmtInt(db)} req/s`, tone: db > steady * 1.5 || db > MODEL.dbQpsPerNode ? 'bad' : undefined },
        ...(changed ? [{ k:'With consistent hashing', v:`${fmtInt(dbRing)} req/s`, tone:'good' as const }] : [])],
      note:`Table values: book Tables 5-1 and 5-2. Database load = traffic × (1 − hit rate × (1 − share remapped)) (dbAfterRemap), with the share remapped across ${fmtInt(CH5.sampleKeys)} sampled keys. Database capacity MODEL.dbQpsPerNode (assumption). ${remapNote}`,
    };
  }

  case 'ch-ring': {
    const ids = sIds(4); const points = w.real ? hashedRing(ids, 1, serverName) : FIG_BASIC.points;
    const hx = sha1(w.text), h = sha32(w.text), at = ringPos(w.text);
    const r = ringBox({ points, ids, dead, load, bands:true, ends:true, notes:'sample', extraDots:[{ at, label:'k', kind:'key' }] });
    const [bid, bshare] = busiest(r.view.shares); const own = ownerOf(r.view.live, at);
    return { ring:r.spec, edges:r.edges, kill:r.kill, capRps:r.capRps, hot:r.hot, focus: own ? [own] : undefined,
      figure: w.real ? `Like Figure 5-5, with servers placed by SHA-1 of their names${without}` : dead.length ? `Like Figure 5-5${without}` : undefined,
      panel: <div className="space-y-3">
        <Row>
          <Text label="Hash any text" value={w.text} onChange={v => set('text', v)} />
          <div className="flex items-center gap-2" role="group" aria-label="Server positions"><span>Server positions</span>
            <Btn on={!w.real} onClick={() => set('real', false)}>Book’s figure</Btn><Btn on={w.real} onClick={() => set('real', true)}>SHA-1 of “server 0” …</Btn></div>
        </Row>
        <div className="max-w-2xl text-xs">
          <div className="mb-1 break-all"><span className="text-muted">SHA-1: </span><span className="font-mono">{hx}</span> <span className="text-muted">(160 bits)</span></div>
          <div className="mb-2"><span className="text-muted">Ring position: first 32 bits {hex8(h)} ÷ 2^32 = </span><b className="tabular-nums">{fmt(at, 4)}</b> <span className="text-muted">of the way round ({degOf(at)})</span></div>
          <div className="mb-1 text-muted">Figure 5-3: the hash space as a line</div>
          <div className="relative h-5 rounded border border-line bg-paper" aria-label={`Hash space from 0 to 2^160 − 1, marker at ${fmt(at * 100, 1)}%`}>
            <div className="absolute top-0 h-full w-0.5 bg-accent" style={{ left:`${at * 100}%` }} /></div>
          <div className="mt-0.5 flex justify-between text-muted"><span>x0 = 0</span><span>xn = 2^160 − 1 ≈ 1.46 × 10^48</span></div>
        </div>
        <Line1 tone={w.real && bshare > 0.35 ? 'bad' : undefined}>{w.real ? `Hashed names: the largest partition (${serverLabel(bid)}) is ${pct(bshare)} of the ring, not 25%.` : 'Book positions: four equal partitions of 25%.'} The same text always lands at the same point.</Line1>
      </div>,
      metrics:[{ k:'Largest partition', v:`${pct(bshare)} (${serverLabel(bid)})`, tone: bshare > 0.35 ? 'bad' : undefined }],
      note:`SHA-1 output space: book p.5 (CH5.hashBits). Positions use the first CH5.ringBits bits. ${capNote}`,
    };
  }

  case 'ch-lookup': {
    const ids = sIds(4); const r = ringBox({ points:FIG_BASIC.points, ids, dead, load, keys:FIG_BASIC.keys, arrows:true, ends:true,
      extraDots:[{ at:w.keyAt, label:'k', kind:'key', tone:'accent' }] });
    const live = r.view.live; const i = ownerIndex(live, w.keyAt); const own = live[i];
    if (own) r.spec.arcs?.push({ from:w.keyAt, to:own.at, kind:'arrow', tone:'accent' });
    const wraps = own && own.at < w.keyAt;
    return { ring:r.spec, edges:r.edges, kill:r.kill, capRps:r.capRps, hot:r.hot, focus: own ? [own.server] : undefined,
      figure: dead.length ? `Like Figure 5-7${without}` : undefined,
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Your key’s position" min={0} max={359} value={Math.round(w.keyAt * 360) % 360} onChange={v => set('keyAt', v / 360)} show={degOf(w.keyAt)} />
          <Text label="Or hash a key name" value={w.text} onChange={v => { set('text', v); set('keyAt', ringPos(v)); }} />
        </Row>
        <div className="max-w-2xl text-xs">
          <div className="text-muted">Sorted ring: {live.map(p => `${p.label} ${degOf(p.at)}`).join(' · ') || 'empty'}</div>
          <Line1>{own ? <>First server at or after {degOf(w.keyAt)}: <b>{own.label}</b>{wraps ? ', after wrapping past x0' : ''} → {serverLabel(own.server)}. Binary search: {searchSteps(live.length)} steps.</> : 'No server on the ring: the lookup fails.'}</Line1>
        </div>
        <Line1>Figure 5-7: {FIG_BASIC.keys.map(k => `${keyName(k.label)} → ${r.view.owner[k.label] ? serverLabel(r.view.owner[k.label]!).toLowerCase() : 'none'}`).join(', ')}.</Line1>
      </div>,
      metrics:[{ k:'Your key', v: own ? serverLabel(own.server) : 'no server', tone: own ? undefined : 'bad' }, { k:'Search steps', v:`${searchSteps(live.length)}` }],
      note:`Lookup = binary search for the first position ≥ the key, wrapping to the first (ownerIndex, as in [2]). ${capNote}`,
    };
  }

  case 'ch-add':
  case 'ch-remove': {
    const add = extra === 'ch-add'; const on = add && w.added;
    const ids = add ? sIds(5) : sIds(4); const points = on ? sortRing([...FIG_BASIC.points, S4]) : FIG_BASIC.points;
    const r = ringBox({ points, ids: on || !add ? ids : sIds(4), dead, load, keys:FIG_BASIC.keys, arrows:true, before:FIG_BASIC.points });
    const atScale = sampleMoved(FIG_BASIC.points, r.view.live);
    const series = remapSeries(add ? 'add' : 'remove').find(x => x.n === 4)!;
    const changed = on || dead.length > 0;
    return { ring:r.spec, edges:r.edges, kill:r.kill, capRps:r.capRps, hot:r.hot, hide: add && !w.added ? ['s4'] : undefined,
      focus: add && on ? ['s4'] : undefined,
      figure: add ? (on ? (dead.length ? `Like Figure 5-8${without}` : 'Figure 5-8: server 4 added, so only key0 moves (dashed: its old route)') : dead.length ? `Like Figure 5-7${without}` : undefined)
        : only('s1') ? 'Figure 5-9: server 1 removed, so only key1 moves, to server 2' : dead.length ? `Like Figure 5-9, with ${names} removed` : undefined,
      panel: <div className="space-y-3">
        {add ? <Row><Btn on={w.added} onClick={() => set('added', !w.added)}>{w.added ? 'Remove server 4' : 'Add server 4'}</Btn></Row>
          : <Line1>Use “Kill Server 1” below, or click it on the canvas.</Line1>}
        <Line1 tone={changed ? 'good' : undefined}>{changed ? <>Moved: <b>{r.view.moved.map(keyName).join(', ') || 'no shown key'}</b>{r.view.moved.length ? ` (dashed brick: before; solid: now)` : ''}. Every other key stays put. Across {fmtInt(CH5.sampleKeys)} sampled keys, {pct(atScale, 1)} move.</>
          : add ? 'Add server 4 to see which keys move.' : 'Kill a server to see which keys move.'}</Line1>
      </div>,
      chartTitle: add ? 'Keys remapped when one server is added (%)' : 'Keys remapped when one server is removed (%)', chart:remapChart(add ? 'add' : 'remove', 4),
      metrics:[{ k:'Keys moved', v:`${r.view.moved.length} of ${FIG_BASIC.keys.length}`, tone: r.view.moved.length ? undefined : 'good' },
        { k:`At scale, 4 → ${add ? 5 : 3} servers`, v:`${series.ring}% (modulo ${series.modulo}%)` }],
      note:`${remapNote} ${capNote}`,
    };
  }

  case 'ch-partitions':
  case 'ch-skew': {
    const fig = extra === 'ch-skew' ? FIG_SKEW : FIG_BASIC; const ids = sIds(4);
    const r = ringBox({ points:fig.points, ids, dead, load, keys: extra === 'ch-skew' ? fig.keys : [], arrows: extra === 'ch-skew', bands:true });
    const [bid, bshare] = busiest(r.view.shares); const nominal = ids.filter(alive).length * MODEL.rpsPerServer;
    const counts = ids.map(id => `${id} ${fig.keys.filter(k => r.view.owner[k.label] === id).length}`).join(' · ');
    return { ring:r.spec, edges:r.edges, kill:r.kill, capRps:r.capRps, hot:r.hot, focus: bid ? [bid] : undefined,
      figure: extra === 'ch-skew' ? (dead.length ? `Like Figure 5-11${without}` : undefined)
        : only('s1') ? 'Figure 5-10: server 1 removed, so server 2’s partition is twice the others' : dead.length ? `Partitions with ${names} removed (not a book figure)` : undefined,
      panel: <div className="space-y-3">
        <div className="grid max-w-2xl gap-2 text-xs sm:grid-cols-2">{ids.map(id => { const sh = r.view.shares[id] ?? 0, l = load * sh;
          return <div key={id}><div className="mb-1 flex justify-between"><span>{serverLabel(id)}{!alive(id) && ' · offline'}</span><span className="tabular-nums">{pct(sh)} of ring · {fmtInt(l)} req/s</span></div>
            <Bar1 pct={l / MODEL.rpsPerServer * 100} tone={l > MODEL.rpsPerServer ? 'bad' : 'accent'} /></div>; })}</div>
        <Line1 tone={r.capRps < nominal * 0.8 ? 'bad' : undefined}>{serverLabel(bid)} owns {pct(bshare)} of the ring, so the cluster saturates at {fmtInt(r.capRps)} req/s although its servers add up to {fmtInt(nominal)}.
          {extra === 'ch-partitions' && alive('s1') ? ' Kill server 1 to reproduce Figure 5-10.' : ''}</Line1>
      </div>,
      chartTitle:'Modeled load per server (req/s)', chart:loadBars(ids, r.view.shares, load, dead),
      metrics:[{ k:'Busiest server', v:`${serverLabel(bid)}, ${pct(bshare)}`, tone: bshare > 1 / ids.filter(alive).length * 1.3 ? 'bad' : undefined },
        { k:'Servers add up to', v:`${fmtInt(nominal)} req/s` }, ...(extra === 'ch-skew' ? [{ k:'Keys per server', v:counts }] : [])],
      note:`Positions follow book Figure ${extra === 'ch-skew' ? '5-11' : '5-10'}. ${capNote}`,
    };
  }

  case 'ch-vnodes':
  case 'ch-vlookup': {
    const ids = sIds(2); const real = extra === 'ch-vnodes' && w.real;
    const points = real ? hashedRing(ids, w.vn, serverName) : FIG_VNODES.points;
    const many = points.length > 24;
    const keys = extra === 'ch-vlookup' ? FIG_VNODES.keys : [];
    const tone = (s:string):RingTone => s === 's0' ? 'ink' : 'accent';
    const r = ringBox({ points, ids, dead, load, keys, arrows: extra === 'ch-vlookup', bands: !many, bandLabel:'server', tone, ticks:many,
      extraDots: extra === 'ch-vlookup' ? [{ at:w.keyAt, label:'k', kind:'key', tone:'accent' }] : undefined });
    const live = r.view.live; const k0 = live[ownerIndex(live, FIG_VNODES.keys[0].at)]; const mine = live[ownerIndex(live, w.keyAt)];
    if (extra === 'ch-vlookup' && mine) r.spec.arcs?.push({ from:w.keyAt, to:mine.at, kind:'arrow', tone:'accent' });
    const sh = ids.map(id => r.view.shares[id] ?? 0);
    return { ring:r.spec, edges:r.edges, kill:r.kill, capRps:r.capRps, hot:r.hot,
      focus: extra === 'ch-vlookup' && k0 ? [k0.server] : undefined,
      figure: extra === 'ch-vnodes'
        ? (real ? `Like Figure 5-12, with ${w.vn} virtual node${w.vn === 1 ? '' : 's'} per server placed by SHA-1${without}` : dead.length ? `Like Figure 5-12${without}` : undefined)
        : !dead.length ? undefined : k0 ? `Like Figure 5-13${without}: k0 now walks to ${k0.label}, which is ${serverLabel(k0.server).toLowerCase()}` : `Like Figure 5-13${without}: no virtual node is left`,
      panel: extra === 'ch-vnodes' ? <div className="space-y-3">
        <Row>
          <div className="flex items-center gap-2" role="group" aria-label="Virtual node positions"><span>Positions</span>
            <Btn on={!w.real} onClick={() => set('real', false)}>Book’s Figure 5-12</Btn><Btn on={w.real} onClick={() => set('real', true)}>SHA-1 of “server 0#i”</Btn></div>
          {w.real && <Slider label="Virtual nodes per server" min={1} max={200} value={w.vn} onChange={v => set('vn', v)} show={`${w.vn}`} />}
        </Row>
        <div className="grid max-w-xl gap-2 text-xs sm:grid-cols-2">{ids.map((id, j) => <div key={id}>
          <div className="mb-1 flex justify-between"><span>{serverLabel(id)} ({id === 's0' ? 'dark' : 'blue'}, {points.filter(p => p.server === id).length} virtual nodes)</span><span className="tabular-nums">{pct(sh[j], 1)}</span></div>
          <Bar1 pct={sh[j] * 100} /></div>)}</div>
        <Line1>{live.length ? `The two shares differ by ${fmt(Math.abs(sh[0] - sh[1]) * 100, 1)} points. Each server’s share is a sum of ${real ? w.vn : 3} partitions, so the gaps average out as the count grows.` : 'No server is left on the ring.'}</Line1>
      </div> : <div className="space-y-3">
        <Row><Slider label="Your key’s position" min={0} max={359} value={Math.round(w.keyAt * 360) % 360} onChange={v => set('keyAt', v / 360)} show={degOf(w.keyAt)} /></Row>
        <Line1>{k0 ? <>k0 at {degOf(FIG_VNODES.keys[0].at)} → first virtual node clockwise: <b>{k0.label}</b> → {serverLabel(k0.server)}.</> : 'No virtual node is left: the lookup fails.'}</Line1>
        <Line1>{mine ? <>Your key at {degOf(w.keyAt)} → <b>{mine.label}</b> → {serverLabel(mine.server)}. Binary search over {live.length} virtual nodes: {searchSteps(live.length)} steps.</> : 'No virtual node is left.'}</Line1>
      </div>,
      chartTitle:'Modeled load per server (req/s)', chart:loadBars(ids, r.view.shares, load, dead),
      metrics:[{ k:'Ring entries', v:`${live.length}` }, { k:'Shares', v: sh.map(x => pct(x)).join(' / ') }],
      note:`Book Figures 5-12 and 5-13. ${capNote}`,
    };
  }

  case 'ch-balance': {
    const n = CH5.sampleServers, ids = sIds(n), v = CH5.vnodeSteps[w.vIx], pick = `s${w.pick}`;
    const b = balance(n, v, dead);
    const key = `${v}|${dead.join()}|${pick}`;
    let spec = balanceSpecCache.get(key);
    if (!spec) { spec = { ticks:b.ring.map(p => ({ at:p.at, tone: p.server === pick ? 'accent' as const : 'soft' as const })) }; balanceSpecCache.set(key, spec); }
    const series = balanceSeries(n, dead);
    const hot = ids.filter(id => alive(id) && load * (b.shares[id] ?? 0) > MODEL.rpsPerServer);
    return { ring:spec, capRps:b.effCap, hot, focus:[pick],
      edges:[e('u','ring','hash(key)'), ...ids.map(id => e('ring', id))],
      kill:Object.fromEntries(ids.map(id => [id, killNote(alive(id) ? b.ring : sortRing([...b.ring, ...hashedRing([id], v, serverName)]), id, null)])) as Record<string, [boolean, string]>,
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Virtual nodes per server" min={0} max={CH5.vnodeSteps.length - 1} value={w.vIx} onChange={x => set('vIx', x)} show={`${v}`} />
          <Slider label="Highlight server" min={0} max={n - 1} value={w.pick} onChange={x => set('pick', x)} show={serverLabel(pick)} />
        </Row>
        <div className="grid max-w-3xl grid-cols-5 gap-x-4 gap-y-2 text-xs">{b.ids.map(id => { const c = b.counts[id] ?? 0;
          return <div key={id}><div className="mb-0.5 flex justify-between"><span className={id === pick ? 'text-accent' : ''}>{id}</span><span className="tabular-nums">{fmtInt(c)}</span></div>
            <Bar1 pct={c / (b.mean * 2) * 100} tone={c > b.mean * 1.2 ? 'bad' : 'accent'} /></div>; })}</div>
        <Line1 tone={b.sdPct <= 10 ? 'good' : 'bad'}>{v} virtual node{v === 1 ? '' : 's'} per server: keys per server spread {fmt(b.sdPct, 1)}% around the mean of {fmtInt(b.mean)} on this ring; the busiest has {fmt(b.maxOverMean, 2)}× the mean. The ring holds {fmtInt(b.ring.length)} entries ({fmtBytes(b.memBytes)}).</Line1>
      </div>,
      chartTitle:'Spread of keys per server (% of mean) and ring memory (KB)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="v" fontSize={11} label={{ value:'Virtual nodes per server', fontSize:11, position:'insideBottom', offset:-2 }} />
        <YAxis yAxisId="sd" fontSize={11} unit="%" /><YAxis yAxisId="mem" orientation="right" fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="sd" x={String(v)} stroke={C.accent} strokeDasharray="3 3" />
        <Line yAxisId="sd" name="Simulated" dataKey="sd" stroke={C.good} dot={false} isAnimationActive={false} />
        <Line yAxisId="sd" name="Theory" dataKey="theory" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
        <Line yAxisId="sd" name="Book [2]" dataKey="book" stroke="none" dot={{ r:4, fill:C.ink }} isAnimationActive={false} />
        <Line yAxisId="mem" name="Ring KB" dataKey="memKB" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Spread', v:`${fmt(b.sdPct, 1)}% of mean`, tone: b.sdPct <= 10 ? 'good' : 'bad' }, { k:'Ring memory', v:fmtBytes(b.memBytes) }, { k:'Search steps', v:`${searchSteps(b.ring.length)}` }],
      note:`Chart: mean of CH5.balanceTrials rings; metrics: the ring drawn. Experiment from [2]: CH5.sampleServers servers, CH5.sampleKeys keys, SHA-1. Theory = 100 × √((n − 1)/(n·v + 1) + (n − 1)/k) (theorySdPct). Ring memory: CH5.ringEntryBytes per entry (assumption). ${capNote}`,
    };
  }

  case 'ch-affected': {
    const ids = sIds(5); const points = w.added ? sortRing([...FIG_BASIC.points, S4]) : FIG_BASIC.points;
    const live = points.filter(p => alive(p.server));
    const ranges = changedArcs(FIG_BASIC.points, live);
    const r = ringBox({ points, ids: w.added ? ids : sIds(4), dead, load, keys:FIG_BASIC.keys, arrows:true, before:FIG_BASIC.points,
      extraArcs:ranges.map(a => ({ from:a.from, to:a.to, kind:'band' as const, tone:'bad' as const, label:`→ ${a.now}` })) });
    const name = (at:number) => [...FIG_BASIC.points, S4].find(p => p.at === at)?.label ?? degOf(at);
    const moved = sampleMoved(FIG_BASIC.points, live);
    return { ring:r.spec, edges:r.edges, kill:r.kill, capRps:r.capRps, hot:r.hot, hide: w.added ? undefined : ['s4'],
      focus:ranges.map(a => a.now),
      figure: (() => { const s4on = w.added && alive('s4'), s1off = !alive('s1'), other = dead.some(d => d !== 's1' && d !== 's4');
        if (other) return 'Affected ranges for this change (not a book figure)';
        return s4on && s1off ? 'Figures 5-14 and 5-15 together: two ranges move' : s4on ? 'Figure 5-14: server 4 added, so keys between s3 and s4 move to s4'
          : s1off ? 'Figure 5-15: server 1 removed, so keys between s0 and s1 move to s2' : undefined; })(),
      panel: <div className="space-y-3">
        <Row><Btn on={w.added} onClick={() => set('added', !w.added)}>{w.added ? 'Remove server 4' : 'Add server 4'}</Btn>
          <span className="text-xs text-muted">Kill server 1 below for Figure 5-15.</span></Row>
        {ranges.length ? ranges.map(a => <Line1 key={`${a.from}`} tone="bad">Keys between {name(a.from)} and {name(a.to)} move from {serverLabel(a.was).toLowerCase()} to {serverLabel(a.now).toLowerCase()}: {fmtInt(sampleKeys().filter(k => a.from < a.to ? k.at > a.from && k.at <= a.to : k.at > a.from || k.at <= a.to).length)} of {fmtInt(CH5.sampleKeys)} sampled keys.</Line1>)
          : <Line1>Nothing has changed yet, so no range is affected.</Line1>}
      </div>,
      chartTitle:'Modeled load per server (req/s)', chart:loadBars(w.added ? ids : sIds(4), r.view.shares, load, dead),
      metrics:[{ k:'Affected ranges', v:`${ranges.length}` }, { k:'Sampled keys to move', v:`${fmtInt(moved * CH5.sampleKeys)} (${pct(moved, 1)})` }],
      note:`Affected range = arcs whose owner changed (changedArcs), as in book Figures 5-14 and 5-15. ${capNote}`,
    };
  }

  case 'ch-estimate': {
    const p = w.est; const x = rebalance(p); const setP = <K extends keyof RebalanceInput>(k:K, v:RebalanceInput[K]) => set('est', { ...p, [k]:v });
    const dbRing = dbAfterRemap(load, hit, 1 / (p.servers + 1)), dbMod = dbAfterRemap(load, hit, p.servers / (p.servers + 1)), steady = dbAfterRemap(load, hit, 0);
    const row = (k:string, a:ReactNode, b:ReactNode, how:string) => <div className="grid grid-cols-[150px_130px_130px_1fr] gap-3 border-b border-line py-1 last:border-0"><span className="text-muted">{k}</span><b className="tabular-nums text-good">{a}</b><b className="tabular-nums text-bad">{b}</b><span className="text-muted">{how}</span></div>;
    return { overrides:{ srv:{ cap:p.servers * MODEL.rpsPerServer, label:`Cache servers ×${p.servers}` }, ring:{ label:`Hash ring (${fmtInt(p.servers * p.vnodes)} entries)` } },
      hot: dbMod > MODEL.dbQpsPerNode && alive('srv') ? ['db'] : undefined,
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Keys" min={1} max={1000} value={p.keysM} onChange={v => setP('keysM', v)} show={`${fmtInt(p.keysM)}M`} />
          <Slider label="Value size" min={1} max={100} value={p.valueKB} onChange={v => setP('valueKB', v)} show={`${p.valueKB} KB`} />
          <Slider label="Servers" min={2} max={50} value={p.servers} onChange={v => setP('servers', v)} show={`${p.servers}`} />
          <Slider label="Virtual nodes per server" min={1} max={500} value={p.vnodes} onChange={v => setP('vnodes', v)} show={`${p.vnodes}`} />
          <Slider label="Copy rate into one server" min={10} max={1000} step={10} value={p.linkMBps} onChange={v => setP('linkMBps', v)} show={`${p.linkMBps} MB/s`} />
          <Slider label="Cache hit rate" min={0} max={99} value={hit} onChange={setHit} show={`${hit}%`} />
        </Row>
        <div className="max-w-4xl text-xs">
          <div className="grid grid-cols-[150px_130px_130px_1fr] gap-3 pb-1 text-muted"><span>Add one server</span><span>Consistent hashing</span><span>Modulo hashing</span><span>How</span></div>
          {row('Keys moved', `${fmtInt(x.ringAdd)}`, `${fmtInt(x.modAdd)}`, `k ÷ (n + 1) against k × n ÷ (n + 1)`)}
          {row('Data moved', fmtBytes(x.ringAddBytes), fmtBytes(x.modAddBytes), `keys moved × ${p.valueKB} KB`)}
          {row('Copy time', `${fmt(x.ringAddSec, 0)} s`, `${fmt(x.modAddSec, 0)} s`, 'new server fills through its own link; with modulo every server receives in parallel, so time is similar but traffic is n× larger')}
          {row('Database load', `${fmtInt(dbRing)} req/s`, `${fmtInt(dbMod)} req/s`, `while moved keys are cold; steady state ${fmtInt(steady)} req/s`)}
          {row('Remove one server', `${fmtInt(x.ringRemove)} keys`, `${fmtInt(x.modRemove)} keys`, 'k ÷ n against k × (n − 1) ÷ n')}
        </div>
        <div className="max-w-4xl text-xs">
          <Row><span><span className="text-muted">Data per server </span><b className="tabular-nums">{fmtBytes(x.perServerBytes)}</b></span>
            <span><span className="text-muted">Ring memory </span><b className="tabular-nums">{fmtBytes(x.ringBytes)}</b></span>
            <span><span className="text-muted">Lookup </span><b className="tabular-nums">{x.lookupSteps} steps</b></span>
            <span><span className="text-muted">Expected spread </span><b className="tabular-nums">{fmt(x.expSdPct, 1)}% of mean</b></span></Row>
        </div>
      </div>,
      chartTitle:'Keys moved when one server is added (millions)',
      chart: <LineChart data={rebalanceSeries(p)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" type="number" domain={[2, 50]} ticks={[2, 10, 20, 30, 40, 50]} fontSize={11} label={{ value:'Servers before the change', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={p.servers} stroke={C.accent} strokeDasharray="3 3" />
        <Line name="Modulo" dataKey="modulo" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Consistent hashing" dataKey="ring" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Keys moved', v:`${fmtInt(x.ringAdd)} vs ${fmtInt(x.modAdd)}` }, { k:'Database load during the change', v:`${fmtInt(dbRing)} vs ${fmtInt(dbMod)} req/s`, tone: dbMod > MODEL.dbQpsPerNode ? 'bad' : undefined }],
      note:'k/n from book p.5 (quoting Wikipedia). Assumptions: CH5.estKeysM, estValueKB, linkMBps, ringEntryBytes; database capacity MODEL.dbQpsPerNode. Spread = theorySdPct.',
    };
  }

  case 'ch-hotspot': {
    const n = w.hn, v = CH5.vnodeSteps[w.hvIx], allIds = sIds(CH5.sampleServers), ids = sIds(n);
    const hs = hotspot(n, v, w.celeb, w.rep, dead);
    const short = (name:string) => name.split(' ').map(x => x[0]).join('');
    const spec:RingSpec = { ticks: v > 3 ? hs.ring.map(p => ({ at:p.at, tone:'soft' as const })) : undefined,
      dots:[...(v > 3 ? [] : hs.ring.map(p => ({ at:p.at, label:p.label, kind:'server' as const }))), ...hs.celebs.map(c => ({ at:c.at, label:short(c.name), kind:'key' as const, tone:'bad' as const }))],
      arcs:hs.celebs.flatMap(c => { const o = hs.ring[ownerIndex(hs.ring, c.at)]; return o ? [{ from:c.at, to:o.at, kind:'arrow' as const, tone:'bad' as const }] : []; }) };
    const hot = ids.filter(id => alive(id) && load * (hs.frac[id] ?? 0) > MODEL.rpsPerServer);
    const data = ids.map(id => ({ server:serverLabel(id), regular: Math.round(load * (hs.base[id] ?? 0)), celeb: Math.round(load * ((hs.frac[id] ?? 0) - (hs.base[id] ?? 0))) }));
    const [bid, bf] = busiest(hs.frac);
    return { ring:spec, capRps:hs.effCap, hot, hide:allIds.slice(n),
      edges:[e('u','ring','hash(key)'), ...ids.map(id => e('ring', id))],
      kill:Object.fromEntries(ids.map(id => [id, killNote(alive(id) ? hs.ring : sortRing([...hs.ring, ...hashedRing([id], v, serverName)]), id, null)])) as Record<string, [boolean, string]>,
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Traffic to the three celebrities" min={0} max={60} value={w.celeb} onChange={x => set('celeb', x)} show={`${w.celeb}%`} />
          <Slider label="Servers" min={3} max={CH5.sampleServers} value={n} onChange={x => set('hn', x)} show={`${n}`} />
          <Slider label="Virtual nodes" min={0} max={CH5.vnodeSteps.length - 1} value={w.hvIx} onChange={x => set('hvIx', x)} show={`${v}`} />
          <label className="flex items-center gap-2"><input type="checkbox" checked={w.rep} onChange={ev => set('rep', ev.target.checked)} />Read hot keys from {CH5.replicas} replicas [3]</label>
        </Row>
        <Line1 tone={hot.length ? 'bad' : undefined}>{hs.celebs.map(c => `${c.name} → ${list(c.owners.map(o => serverLabel(o).toLowerCase()))}`).join('; ')}.{' '}
          {new Set(hs.celebs.map(c => c.owners[0])).size < hs.celebs.length ? 'Two or more share a server.' : 'Each lands on a different server.'}{' '}
          {serverLabel(bid)} carries {pct(bf)} of all traffic.</Line1>
      </div>,
      chartTitle:'Modeled load per server (req/s)',
      chart: <BarChart data={data}><CartesianGrid stroke={C.grid} /><XAxis dataKey="server" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={MODEL.rpsPerServer} stroke={C.muted} strokeDasharray="4 4" />
        <Bar dataKey="regular" name="Regular keys" stackId="a" fill={C.accent} isAnimationActive={false} /><Bar dataKey="celeb" name="Celebrity keys" stackId="a" fill={C.bad} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Busiest server', v:`${serverLabel(bid)}, ${fmtInt(load * bf)} req/s`, tone: load * bf > MODEL.rpsPerServer ? 'bad' : undefined }],
      note:`Celebrity keys from book p.15 (CH5.celebKeys), hashed with SHA-1; their traffic is split equally. Replicas: CH5.replicas distinct servers clockwise, from Dynamo [3]; reads assumed to go to any replica. ${capNote}`,
    };
  }

  case 'ch-wrap': {
    const ids = sIds(4); const b = balance(4, CH5.defaultVnodes, dead);
    const takeaways = ['Explain why hash % N remaps most keys','Draw the ring and the clockwise lookup','Show that adding or removing a server moves about k/n keys','Name both issues of the basic ring','Fix them with virtual nodes, and name the memory trade-off','Find the affected range by walking anticlockwise','Say what consistent hashing does and does not do for hot keys'];
    const done = takeaways.filter(t => w.ticks.includes(t)).length;
    return { ring:{ ticks:b.ring.map(p => ({ at:p.at, tone:'accent' as const })), ends:true }, capRps:b.effCap,
      hot:ids.filter(id => alive(id) && load * (b.shares[id] ?? 0) > MODEL.rpsPerServer),
      edges:[e('u','ring','hash(key)'), ...ids.map(id => e('ring', id, alive(id) ? pct(b.shares[id] ?? 0) : undefined))],
      kill:Object.fromEntries(ids.map(id => [id, killNote(alive(id) ? b.ring : sortRing([...b.ring, ...hashedRing([id], CH5.defaultVnodes, serverName)]), id, null)])) as Record<string, [boolean, string]>,
      panel: <div className="space-y-3">
        <div><div className="mb-1 text-muted">Can you explain each of these?</div>
          <div className="grid gap-1 sm:grid-cols-2">{takeaways.map(t => <label key={t} className="flex items-center gap-2"><input type="checkbox" checked={w.ticks.includes(t)} onChange={() => set('ticks', flip(w.ticks, t))} />{t}</label>)}</div></div>
        <div className="max-w-3xl space-y-1 text-xs">{SYSTEMS.map(sy => <Line1 key={sy.name}><b>{sy.name}</b> [{sy.ref}]: {sy.how}</Line1>)}</div>
        <div className="max-w-3xl text-xs text-muted">{REFERENCES.map(rf => <div key={rf.n}>[{rf.n}] <a href={rf.url} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">{rf.title}</a></div>)}</div>
      </div>,
      metrics:[{ k:'Takeaways', v:`${done} of ${takeaways.length}`, tone: done === takeaways.length ? 'good' : undefined }, { k:'Spread at 100 virtual nodes', v:`${fmt(b.sdPct, 1)}%` }],
      note:`The canvas ring: 4 servers × CH5.defaultVnodes virtual nodes, placed by SHA-1. ${capNote}`,
    };
  }

  default: return null;
  }
}
