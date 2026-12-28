'use client';
// Chapter 2 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode, ReactElement } from 'react';
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, Cell, ReferenceLine } from 'recharts';
import type { Extra, E, RingSpec } from '@/content/types';
import {
  MODEL, UNITS, BITS_PER_BYTE, BYTES_PER_ASCII_CHAR, LATENCY_OPS, NINES, TWITTER_DEFAULTS, powerOfTwo, requestBudget, downtime, parallel, serial,
  twitter, plan, scaleCost, serversNeeded, fmt, fmtInt, fmtBytes, fmtBytesBinary, fmtNs, fmtDuration, fmtPct, roundMs,
  type BudgetInput, type TwitterInput,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf' };

export type W = {
  power:number; chars:number; copies:number; op:string;
  year:2010|2020; src:BudgetInput['src']; seeks:number; trips:number; far:boolean; compress:boolean;
  nines:number; t:TwitterInput; servers:number;
  a:number; b:number; round:'pow10'|'sig1'; unit:number;
  reads:number; cdn:number; web:number; workers:number; dcs:number;
};
export const W0: W = {
  power:30, chars:140, copies:1_000_000, op:'mem',
  year:2010, src:'mem', seeks:0, trips:2, far:false, compress:false,
  nines:1, t:TWITTER_DEFAULTS, servers:10,
  a:99987, b:9.1, round:'pow10', unit:1,
  reads:MODEL.readsPerUserPerDay, cdn:50, web:60, workers:16, dcs:2,
};
export const CH2_EXTRAS: Extra[] = ['pow2','latency','budget','avail','qps','storage','tips','plan'];

type Metric = { k:string; v:string; tone?:'good'|'bad' };
export type Sandbox = {
  panel:ReactNode; chart?:ReactElement; chartTitle?:string; wide?:boolean; metrics:Metric[]; note:string;
  baseMs?:number; syncLoad?:number; overrides?:Record<string, { cap?:number; label?:string }>; focus?:string[];
  /** Optional: nodes drawn as overloaded (brick ring, brick pulses into them). */
  hot?:string[];
  /** Optional: requests/s that reach the servers after rate limiting. Status, utilization, latency and pulses into servers use it. Default: the traffic slider. */
  admitted?:number;
  /** Optional: force the Outage status (e.g. a limiter that fails closed). */
  outage?:boolean;
  /** Optional: nodes to leave off the canvas for the current widget setting. */
  hide?:string[];
  /** Optional: failure notes for the current widget setting; replaces the stage's `kill`. */
  kill?:Record<string, [boolean, string]>;
  /** Optional: edges for the current widget setting; replace the stage's `edges` (chapter 5 relabels and reroutes them). */
  edges?:E[];
  /** Optional: stage capacity in req/s, replacing the sum of server capacities (chapter 5: the busiest server on the ring sets it). */
  capRps?:number;
  /** Optional: what the 'ring' node draws (chapter 5). */
  ring?:RingSpec;
  /** Optional: canvas caption for the current widget setting; replaces the stage's `figure` (chapter 5 canvases change figure as you act). */
  figure?:string;
  /** Optional: changing it refits the canvas (chapter 16 views draw different parts of one stage graph). */
  canvasKey?:string;
};
type Set = <K extends keyof W>(k:K, v:W[K]) => void;
type Args = { extra:Extra; w:W; set:Set; dead:string[]; hit:number; setHit:(v:number) => void; jump:(x:Extra) => void };

// ---------- Small UI primitives, styled like chapter 1 controls ----------

function Slider({ label, min, max, step = 1, value, onChange, show }: { label:string; min:number; max:number; step?:number; value:number; onChange:(v:number) => void; show:string }) {
  return <label className="flex items-center gap-3">{label} <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} className="accent-[#2f5d7c]" /><span className="min-w-16 tabular-nums">{show}</span></label>;
}
function Seg<T extends string|number>({ label, value, options, onChange }: { label:string; value:T; options:{ v:T; t:string; disabled?:boolean }[]; onChange:(v:T) => void }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}><span>{label}</span>
      {options.map(o => <button key={String(o.v)} disabled={o.disabled} aria-pressed={value === o.v} onClick={() => onChange(o.v)}
        className={`rounded border px-2.5 py-1 text-xs disabled:opacity-30 ${value === o.v ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{o.t}</button>)}
    </div>);
}
const Check = ({ label, value, onChange }: { label:string; value:boolean; onChange:(v:boolean) => void }) =>
  <label className="flex items-center gap-2"><input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} />{label}</label>;
const Num = ({ label, value, onChange, step = 1 }: { label:string; value:number; onChange:(v:number) => void; step?:number }) =>
  <label className="flex items-center gap-2">{label} <input type="number" value={value} min={0} step={step} onChange={e => onChange(Math.max(0, +e.target.value || 0))} className="w-28 rounded border border-line px-2 py-1 tabular-nums" /></label>;
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Bar1 = ({ pct, tone = 'accent' }: { pct:number; tone?:'accent'|'bad' }) =>
  <div className="h-1.5 w-full rounded bg-line"><div className={`h-1.5 rounded ${tone === 'bad' ? 'bg-bad' : 'bg-accent'}`} style={{ width:`${Math.max(1, Math.min(100, pct))}%` }} /></div>;
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };
const logTick = (t:number) => fmtNs(10 ** (t - 1)).replace(/\.0 /, ' ');

// ---------- The widgets ----------

export function chapter2Sandbox({ extra, w, set, dead, hit, setHit, jump }: Args): Sandbox | null {
  const setT = <K extends keyof TwitterInput>(k:K, v:TwitterInput[K]) => set('t', { ...w.t, [k]:v });
  const tw = twitter(w.t);
  const webOverride = (count:number, label:string) => ({ web:{ cap: count * MODEL.rpsPerServer, label:`${label} ×${count}` } });

  switch (extra) {
  case 'pow2': {
    const p = powerOfTwo(w.power); const unit = UNITS.find(u => u.power === Math.floor(w.power / 10) * 10);
    const bytes = w.chars * w.copies * BYTES_PER_ASCII_CHAR;
    return {
      focus: unit ? [unit.id] : [],
      panel: <div className="space-y-3">
        <Row><Slider label="Power of two" min={0} max={50} value={w.power} onChange={v => set('power', v)} show={`2^${w.power}`} /></Row>
        <Row>
          <div><span className="text-muted">Exact </span><b className="tabular-nums">{fmtInt(p.exact)}</b></div>
          <div><span className="text-muted">Shorthand </span><b className="tabular-nums">{fmtInt(p.approx)}</b></div>
          <div><span className="text-muted">Shorthand undercounts by </span><b className="tabular-nums">{fmt(p.errorPct, 1)}%</b></div>
        </Row>
        <table className="w-full max-w-xl border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Table 2-1. Select a row.</caption>
          <thead><tr className="border-b border-line text-muted">{['Power','Approximate value','Full name','Short name'].map(h => <th key={h} className="px-2 py-1 font-normal">{h}</th>)}</tr></thead>
          <tbody>{UNITS.map(u => <tr key={u.id} className={`border-b border-line last:border-0 ${unit?.id === u.id ? 'bg-accent/10 font-medium' : ''}`}>
            <td className="px-2 py-1"><button onClick={() => set('power', u.power)} className="underline decoration-line underline-offset-2 hover:decoration-accent">{u.power}</button></td>
            <td className="px-2 py-1">{u.approx}</td><td className="px-2 py-1">{u.full}</td><td className="px-2 py-1">{u.short}</td></tr>)}</tbody>
        </table>
        <Row>
          <Num label="ASCII characters" value={w.chars} onChange={v => set('chars', v)} />
          <Num label="× copies" value={w.copies} onChange={v => set('copies', v)} />
          <div>= <b className="tabular-nums">{fmtInt(bytes)} bytes</b> = {fmtInt(bytes * BITS_PER_BYTE)} bits ≈ <b>{fmtBytes(bytes)}</b> <span className="text-muted">({fmtBytesBinary(bytes)} in powers of two)</span></div>
        </Row>
      </div>,
      chartTitle:'How far the decimal shorthand undercounts each unit',
      chart: <BarChart data={UNITS.map(u => ({ name:u.short, err: +powerOfTwo(u.power).errorPct.toFixed(1) }))}>
        <CartesianGrid stroke={C.grid} /><XAxis dataKey="name" fontSize={11} /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} formatter={(v:number) => [`${v}%`, 'Undercount']} />
        <Bar dataKey="err" isAnimationActive={false}>{UNITS.map(u => <Cell key={u.id} fill={unit?.id === u.id ? C.accent : C.soft} />)}</Bar></BarChart>,
      metrics:[{ k:'Selected unit', v: unit ? `${unit.short} = 2^${unit.power}` : 'below 1 KB' }],
      note:'Exact arithmetic: 2^n against 10^(3·⌊n/10⌋)·2^(n mod 10). Byte and character sizes from book p.2.',
    };
  }

  case 'latency': {
    const sel = LATENCY_OPS.find(o => o.id === w.op) ?? LATENCY_OPS[0];
    const ns = sel.ns2010 ?? sel.ns2020!; const memRef = 100;
    return {
      focus:[sel.node], wide:true,
      panel: <div className="space-y-3">
        <div className="grid gap-1 sm:grid-cols-2" role="group" aria-label="Operation">
          {LATENCY_OPS.map(o => <button key={o.id} aria-pressed={o.id === sel.id} onClick={() => set('op', o.id)}
            className={`flex justify-between gap-3 rounded border px-2.5 py-1 text-left text-xs ${o.id === sel.id ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>
            <span>{o.name}</span><span className="tabular-nums text-muted">{o.ns2010 !== null ? fmtNs(o.ns2010) : '2020 only'}</span></button>)}
        </div>
        <Line1>{sel.name}: <b>{sel.ns2010 !== null ? fmtNs(sel.ns2010) : 'not in Table 2-2'}</b> in 2010{sel.ns2020 !== null && <>, <b>{fmtNs(sel.ns2020)}</b> in 2020</>}. That is <b>{fmt(ns / memRef, ns < memRef ? 3 : 0)}×</b> a main memory reference.</Line1>
        <Line1>On a human scale, if an L1 cache reference took 1 second, this would take <b>{fmtDuration(ns / 0.5)}</b>.</Line1>
      </div>,
      chartTitle:'Table 2-2 (2010) against Figure 2-1 (2020), log scale',
      chart: <BarChart layout="vertical" data={LATENCY_OPS.map(o => ({ name:o.name, y2010: o.ns2010 ? Math.log10(o.ns2010) + 1 : null, y2020: o.ns2020 ? Math.log10(o.ns2020) + 1 : null }))} margin={{ left:8 }}>
        <CartesianGrid stroke={C.grid} /><XAxis type="number" domain={[0, 10]} ticks={[0,1,2,3,4,5,6,7,8,9,10]} tickFormatter={logTick} fontSize={10} />
        <YAxis type="category" dataKey="name" width={210} fontSize={10} interval={0} /><Tooltip {...tip} formatter={(v:number, k:string) => [fmtNs(10 ** (v - 1)), k]} /><Legend verticalAlign="top" height={20} />
        <Bar name="2010" dataKey="y2010" fill={C.accent} isAnimationActive={false}>{LATENCY_OPS.map(o => <Cell key={o.id} fill={o.id === sel.id ? C.accent : C.soft} />)}</Bar>
        <Bar name="2020" dataKey="y2020" fill={C.good} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Selected', v: fmtNs(ns) }],
      note:'Operation times are the book’s published figures (p.3 Table 2-2, p.4 Figure 2-1), not measurements of this machine.',
    };
  }

  case 'budget': {
    const memDead = dead.includes('mem');
    const src: BudgetInput['src'] = memDead && w.src === 'mem' ? 'disk' : w.src;
    const input: BudgetInput = { year:w.year, src, seeks: memDead ? Math.max(1, w.seeks) : w.seeks, trips:w.trips, far:w.far, compress:w.compress };
    const b = requestBudget(input); const other = requestBudget({ ...input, year: w.year === 2010 ? 2020 : 2010 });
    const zipSave = requestBudget({ ...input, compress:false }).totalMs - requestBudget({ ...input, compress:true }).totalMs;
    const r = (ms:number) => ms >= 1 ? `${roundMs(ms)} ms` : `${fmt(ms * 1000, 1)} µs`;
    const mem1 = requestBudget({ ...input, src:'mem', seeks:0, trips:0, far:false, compress:false }).steps[2].ms;
    const disk1 = requestBudget({ ...input, src:'disk', seeks:0, trips:0, far:false, compress:false }).steps[2].ms;
    return {
      baseMs: b.totalMs, focus: w.far ? ['nl'] : [src === 'net' ? 'peer' : src === 'mem' ? 'mem' : 'disk'],
      panel: <div className="space-y-3">
        <Row>
          <Seg label="Numbers from" value={w.year} onChange={v => set('year', v)} options={[{ v:2010, t:'2010' }, { v:2020, t:'2020' }]} />
          <Seg label="Read 1 MB from" value={src} onChange={v => set('src', v)} options={[{ v:'mem', t:'Memory', disabled:memDead }, { v:'ssd', t:'SSD', disabled:w.year === 2010 }, { v:'disk', t:'Disk' }, { v:'net', t:'Network' }]} />
        </Row>
        <Row>
          <Slider label="Disk seeks" min={0} max={5} value={input.seeks} onChange={v => set('seeks', v)} show={`${input.seeks}`} />
          <Slider label="Round trips in data center" min={0} max={5} value={w.trips} onChange={v => set('trips', v)} show={`${w.trips}`} />
          <Check label="User in another region" value={w.far} onChange={v => set('far', v)} />
          <Check label="Compress before sending" value={w.compress} onChange={v => set('compress', v)} />
        </Row>
        <div className="grid max-w-xl gap-1.5">{b.steps.map(s => <div key={s.step} className="grid grid-cols-[180px_1fr_70px] items-center gap-3 text-xs">
          <span>{s.step}</span><Bar1 pct={s.ms / b.totalMs * 100} tone={s.ms / b.totalMs > 0.5 ? 'bad' : 'accent'} /><span className="text-right tabular-nums">{r(s.ms)}</span></div>)}</div>
        <div className="grid gap-1 text-xs">
          <Line1>Memory is fast, disk is slow: 1 MB from memory takes {r(mem1)}, from disk {r(disk1)} ({fmt(disk1 / mem1, 0)}× slower).</Line1>
          <Line1>Avoid disk seeks: each one adds {r(requestBudget({ ...input, seeks:1, trips:0 }).steps[1].ms)}.</Line1>
          <Line1 tone={zipSave > 0 ? 'good' : 'bad'}>Compression is fast and pays off over the internet: it changes this response by {r(Math.abs(zipSave))} ({zipSave >= 0 ? 'saved' : 'lost'}).</Line1>
          <Line1>Data centers in other regions cost 150 ms per round trip, in 2010 and 2020 alike.</Line1>
          {memDead && <Line1 tone="bad">The memory cache is down, so this request reads from disk.</Line1>}
        </div>
      </div>,
      chartTitle:'Where the time goes, 2010 against 2020',
      chart: <BarChart data={b.steps.map((s, k) => ({ step:s.step.replace(' over internet', '').replace(' in data center', ''), [w.year]: +s.ms.toFixed(3), [w.year === 2010 ? 2020 : 2010]: +other.steps[k].ms.toFixed(3) }))}>
        <CartesianGrid stroke={C.grid} /><XAxis dataKey="step" fontSize={10} interval={0} /><YAxis fontSize={11} unit="ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar dataKey="2010" fill={C.accent} isAnimationActive={false} /><Bar dataKey="2020" fill={C.good} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Service time', v:`${roundMs(b.totalMs)} ms` }, { k:`Same request with ${w.year === 2010 ? 2020 : 2010} numbers`, v:`${roundMs(other.totalMs)} ms` }],
      note:'Step times come from Table 2-2 and Figure 2-1. Internet transfer uses MODEL.internetMBps and MODEL.compressionRatio (both assumptions). The total replaces MODEL.baseLatencyMs in the curve.',
    };
  }

  case 'avail': {
    const a = NINES[w.nines]; const webUp = ['s1','s2'].filter(id => !dead.includes(id)).length;
    const lbA = dead.includes('lb') ? 0 : a; const dbA = dead.includes('db') ? 0 : a; const webA = parallel(a, webUp);
    const total = serial([lbA, webA, dbA]); const down = downtime(total);
    const sla = downtime(MODEL.slaAvailability).perYearSec; const meets = total >= MODEL.slaAvailability;
    const series = NINES.map(x => ({ nines:fmtPct(x), one: downtime(x).perYearSec / 60, chain: downtime(serial([x, x, x])).perYearSec / 60, redundant: downtime(serial([x, parallel(x, 2), x])).perYearSec / 60 }));
    return {
      panel: <div className="space-y-3">
        <table className="w-full max-w-xl border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Table 2-3. Select the availability of each component.</caption>
          <thead><tr className="border-b border-line text-muted">{['Availability','Downtime per day','Downtime per year'].map(h => <th key={h} className="px-2 py-1 font-normal">{h}</th>)}</tr></thead>
          <tbody>{NINES.map((x, k) => <tr key={x} className={`border-b border-line last:border-0 ${k === w.nines ? 'bg-accent/10 font-medium' : ''}`}>
            <td className="px-2 py-1"><button aria-pressed={k === w.nines} onClick={() => set('nines', k)} className="underline decoration-line underline-offset-2 hover:decoration-accent">{fmtPct(x)}</button></td>
            <td className="px-2 py-1 tabular-nums">{fmtDuration(downtime(x).perDaySec)}</td><td className="px-2 py-1 tabular-nums">{fmtDuration(downtime(x).perYearSec)}</td></tr>)}</tbody>
        </table>
        <Line1>Chain = load balancer × web tier × database = {fmtPct(lbA)} × {fmtPct(webA)} ({webUp} of 2 servers up) × {fmtPct(dbA)} = <b>{fmtPct(total)}</b>.</Line1>
        <Line1 tone={meets ? 'good' : 'bad'}>A 99.9% SLA, the level the big cloud providers promise, allows {fmtDuration(sla)} down per year. This design is down about <b>{total > 0 ? fmtDuration(down.perYearSec) : 'all year'}</b>, so it {meets ? 'meets' : 'misses'} that SLA.</Line1>
      </div>,
      chartTitle:'Downtime per year (minutes, log scale): one part, a chain, a chain with redundancy',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="nines" fontSize={11} /><YAxis scale="log" domain={['auto','auto']} fontSize={11} tickFormatter={(v:number) => fmt(v, 1)} /><Tooltip {...tip} formatter={(v:number) => fmtDuration(v * 60)} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={fmtPct(a)} stroke={C.accent} strokeDasharray="3 3" />
        <Line name="One component" dataKey="one" stroke={C.muted} dot={false} isAnimationActive={false} />
        <Line name="Chain of three" dataKey="chain" stroke={C.bad} dot={false} isAnimationActive={false} />
        <Line name="Chain, two web servers" dataKey="redundant" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Availability', v: fmtPct(total), tone: meets ? 'good' : 'bad' }, { k:'Downtime per year', v: total > 0 ? fmtDuration(down.perYearSec) : 'all year' }],
      note:'Downtime = (1 − availability) × time, with MODEL.daysPerYear = 365.25 (reproduces Table 2-3). Series and parallel rules assume independent failures.',
    };
  }

  case 'qps': {
    const need = serversNeeded(tw.peakQps); const at100 = serversNeeded(tw.peakQps, 1);
    const day = Array.from({ length:25 }, (_, h) => ({ hour:h, demand: Math.round(Math.max(0, tw.qps * (1 + (w.t.peakX - 1) * Math.sin(Math.PI * (h - 6) / 12)))), capacity: w.servers * MODEL.rpsPerServer }));
    return {
      syncLoad: Math.round(tw.peakQps), overrides: webOverride(w.servers, 'Web servers'),
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Monthly active users" min={10} max={1000} step={10} value={w.t.mauM} onChange={v => setT('mauM', v)} show={`${w.t.mauM} million`} />
          <Slider label="Use it daily" min={5} max={100} step={5} value={w.t.dailyPct} onChange={v => setT('dailyPct', v)} show={`${w.t.dailyPct}%`} />
          <Slider label="Tweets per user per day" min={1} max={10} value={w.t.tweets} onChange={v => setT('tweets', v)} show={`${w.t.tweets}`} />
          <Slider label="Peak factor" min={1} max={4} step={0.5} value={w.t.peakX} onChange={v => setT('peakX', v)} show={`${w.t.peakX}×`} />
          <Slider label="Web servers" min={1} max={30} value={w.servers} onChange={v => set('servers', v)} show={`${w.servers}`} />
        </Row>
        <div className="grid gap-1">
          <Line1>DAU = {fmtInt(w.t.mauM)} million × {w.t.dailyPct}% = <b>{fmt(tw.dau / 1e6, 1)} million</b></Line1>
          <Line1>QPS = {fmt(tw.dau / 1e6, 1)} million × {w.t.tweets} ÷ 24 h ÷ 3,600 s = <b>{fmtInt(tw.qps)}</b> (book: about 3,500)</Line1>
          <Line1>Peak QPS = {w.t.peakX} × {fmtInt(tw.qps)} = <b>{fmtInt(tw.peakQps)}</b> (book: about 7,000)</Line1>
          <Line1 tone={w.servers >= need ? 'good' : 'bad'}>Servers needed for the peak: <b>{need}</b> at {MODEL.targetUtilization * 100}% utilization ({at100} at 100%, with no headroom). You run {w.servers}.</Line1>
        </div>
      </div>,
      chartTitle:'Illustrative day: demand against provisioned capacity (req/s)',
      chart: <LineChart data={day}><CartesianGrid stroke={C.grid} /><XAxis dataKey="hour" fontSize={11} unit="h" /><YAxis fontSize={11} tickFormatter={(v:number) => v >= 1000 ? `${v / 1000}k` : `${v}`} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Demand" dataKey="demand" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Capacity" dataKey="capacity" stroke={w.servers * MODEL.rpsPerServer >= tw.peakQps ? C.good : C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Average QPS', v: fmtInt(tw.qps) }, { k:'Peak QPS', v: fmtInt(tw.peakQps) }, { k:'Servers needed', v: `${need}`, tone: w.servers >= need ? 'good' : 'bad' }],
      note:'MODEL.peakFactor = 2 and MODEL.secondsPerDay come from book p.6. MODEL.targetUtilization = 70% is an assumption. The daily shape is illustrative.',
    };
  }

  case 'storage': {
    const years = Array.from({ length: w.t.years + 1 }, (_, y) => ({ year:y, media: +(tw.mediaPerDay * 365 * y / 1e15).toFixed(2), text: +(tw.textPerDay * 365 * y / 1e15).toFixed(3) }));
    const perTweet = [{ k:'tweet_id', b:MODEL.tweetIdBytes }, { k:'text', b:MODEL.tweetTextBytes }, { k:'media', b:w.t.mediaMB * MODEL.mediaBytes }];
    return {
      syncLoad: Math.round(tw.peakQps), overrides: webOverride(w.servers, 'Web servers'), focus: dead.includes('obj') ? ['db'] : ['obj'],
      panel: <div className="space-y-3">
        <p className="text-muted">From the QPS stage: {fmt(tw.dau / 1e6, 1)} million DAU × {w.t.tweets} tweets = {fmt(tw.tweetsPerDay / 1e6, 0)} million tweets per day.</p>
        <Row>
          <Slider label="Tweets with media" min={0} max={50} value={w.t.mediaPct} onChange={v => setT('mediaPct', v)} show={`${w.t.mediaPct}%`} />
          <Slider label="Media size" min={0.1} max={5} step={0.1} value={w.t.mediaMB} onChange={v => setT('mediaMB', v)} show={`${w.t.mediaMB} MB`} />
          <Slider label="Keep data for" min={1} max={10} value={w.t.years} onChange={v => setT('years', v)} show={`${w.t.years} years`} />
        </Row>
        <div className="grid max-w-xl gap-1.5">{perTweet.map(p => <div key={p.k} className="grid grid-cols-[80px_1fr_80px] items-center gap-3 text-xs">
          <span>{p.k}</span><Bar1 pct={Math.log10(p.b) / Math.log10(perTweet[2].b) * 100} /><span className="text-right tabular-nums">{fmtBytes(p.b)}</span></div>)}
          <span className="text-xs text-muted">Bars on a log scale. One media item outweighs id + text {fmtInt(perTweet[2].b / (MODEL.tweetIdBytes + MODEL.tweetTextBytes))}×.</span></div>
        <div className="grid gap-1">
          <Line1>Media per day = {fmt(tw.dau / 1e6, 1)} million × {w.t.tweets} × {w.t.mediaPct}% × {w.t.mediaMB} MB = <b>{fmtBytes(tw.mediaPerDay)}</b> (book: 30 TB). In powers of two: {fmtBytesBinary(tw.mediaPerDay)}.</Line1>
          <Line1>{w.t.years}-year media = {fmtBytes(tw.mediaPerDay)} × 365 × {w.t.years} = <b>{fmtBytes(tw.mediaTotal)}</b> (book: about 55 PB).</Line1>
          <Line1>Text and ids, for contrast: {fmtBytes(tw.textPerDay)} per day, {fmtBytes(tw.textTotal)} over {w.t.years} years.</Line1>
          <Line1>Implied average upload bandwidth for media: <b>{fmtBytes(tw.ingestBps)}/s</b> ({fmt(tw.ingestBps * 8 / 1e9, 1)} Gbps).</Line1>
          {dead.includes('obj') && <Line1 tone="bad">Object storage is down: {fmtBytes(tw.mediaPerDay / 24)} of media per hour cannot be stored.</Line1>}
        </div>
      </div>,
      chartTitle:'Cumulative storage (PB): media against text',
      chart: <LineChart data={years}><CartesianGrid stroke={C.grid} /><XAxis dataKey="year" fontSize={11} unit="y" /><YAxis fontSize={11} unit=" PB" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Media" dataKey="media" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Text + tweet_id" dataKey="text" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Media per day', v: fmtBytes(tw.mediaPerDay) }, { k:`Media over ${w.t.years} years`, v: fmtBytes(tw.mediaTotal) }, { k:'Upload bandwidth', v:`${fmtBytes(tw.ingestBps)}/s` }],
      note:'Sizes from book p.6 (MODEL.tweetIdBytes, MODEL.tweetTextBytes, MODEL.mediaBytes), in decimal units as the book uses. Replicas and thumbnails are excluded, as in the book.',
    };
  }

  case 'tips': {
    const rnd = (x:number, m:W['round']) => x <= 0 ? 0 : m === 'pow10' ? 10 ** Math.round(Math.log10(x)) : +x.toPrecision(1);
    const exact = w.b > 0 ? w.a / w.b : 0; const ra = rnd(w.a, w.round), rb = rnd(w.b, w.round); const approx = rb > 0 ? ra / rb : 0;
    const err = exact > 0 ? (approx / exact - 1) * 100 : 0;
    const units = ['KB','MB','GB','TB'];
    const errs = Array.from({ length:19 }, (_, k) => { const d = 1 + k * 0.5; const ex = w.a / d;
      return { d, pow10: +((rnd(w.a, 'pow10') / rnd(d, 'pow10') / ex - 1) * 100).toFixed(1), sig1: +((rnd(w.a, 'sig1') / rnd(d, 'sig1') / ex - 1) * 100).toFixed(1) }; });
    const asks: [string, Extra][] = [['QPS','qps'], ['Peak QPS','qps'], ['Storage','storage'], ['Cache','plan'], ['Number of servers','plan']];
    return {
      panel: <div className="space-y-3">
        <Row>
          <Num label="Divide" value={w.a} onChange={v => set('a', v)} /><Num label="by" value={w.b} step={0.1} onChange={v => set('b', v)} />
          <Seg label="Round to" value={w.round} onChange={v => set('round', v)} options={[{ v:'pow10', t:'Nearest power of ten' }, { v:'sig1', t:'One significant figure' }]} />
        </Row>
        <Line1 tone={Math.abs(err) <= 15 ? 'good' : 'bad'}>Exact: {fmt(exact, 2)}. Rounded: {fmtInt(ra)} ÷ {fmt(rb, 2)} = <b>{fmt(approx, 2)}</b>, off by {fmt(err, 1)}%. Fine for choosing a design; say the rounding out loud.</Line1>
        <Row>
          <Seg label="Label the 5:" value={w.unit} onChange={v => set('unit', v)} options={units.map((u, k) => ({ v:k, t:`5 ${u}` }))} />
          <span>= <b className="tabular-nums">{fmtInt(5 * 1000 ** (w.unit + 1))} bytes</b>. A bare 5 could be any of these, each 1,000× apart.</span>
        </Row>
        <div><span className="text-muted">Assumptions, written down: </span>{fmtInt(w.t.mauM)} million MAU · {w.t.dailyPct}% daily · {w.t.tweets} tweets per user per day · peak {w.t.peakX}× · {w.t.mediaPct}% media at {w.t.mediaMB} MB · kept {w.t.years} years.</div>
        <div className="flex flex-wrap items-center gap-2"><span className="text-muted">Commonly asked, practice them:</span>
          {asks.map(([t, x]) => <button key={t} onClick={() => jump(x)} className="rounded border border-line px-2.5 py-1 text-xs hover:border-accent">{t}</button>)}</div>
      </div>,
      chartTitle:`Rounding error by method: ${fmtInt(w.a)} ÷ divisor`,
      chart: <LineChart data={errs}><CartesianGrid stroke={C.grid} /><XAxis dataKey="d" fontSize={11} /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={0} stroke={C.muted} />
        <Line name="Nearest power of ten" dataKey="pow10" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="One significant figure" dataKey="sig1" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Rounding error', v:`${fmt(err, 1)}%`, tone: Math.abs(err) <= 15 ? 'good' : 'bad' }],
      note:'Rounding arithmetic only. The web tier capacity here (4 servers × MODEL.rpsPerServer) is a stage default.',
    };
  }

  case 'plan': {
    const p = plan({ t:w.t, readsPerUser:w.reads, hitPct: dead.includes('cache') ? 0 : hit, cdnPct: dead.includes('cdn') ? 0 : w.cdn,
      workers: dead.includes('w') ? 0 : w.workers, dcs:w.dcs });
    const queueUp = !dead.includes('q'); const net = p.jobsIn - p.drain;
    const span = Math.max(16, p.shards + 4); const costs = Array.from({ length:span }, (_, k) => ({ units:k + 1, ...scaleCost(k + 1) }));
    const verticalFits = p.shards <= MODEL.maxScaleUpFactor;
    const row = (tier:string, body:ReactNode, tone?:'good'|'bad') => <div className="grid grid-cols-[150px_1fr] gap-3 border-b border-line py-1.5 last:border-0">
      <span className={tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : 'text-muted'}>{tier}</span><span>{body}</span></div>;
    return {
      syncLoad: Math.round(p.originPeak), overrides: webOverride(w.web, 'Stateless web tier'),
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Reads per user per day" min={1} max={100} value={w.reads} onChange={v => set('reads', v)} show={`${w.reads}`} />
          <Slider label="CDN offload" min={0} max={95} step={5} value={w.cdn} onChange={v => set('cdn', v)} show={`${w.cdn}%`} />
          <Slider label="Cache hit rate" min={0} max={99} value={hit} onChange={setHit} show={`${hit}%`} />
          <Slider label="Web servers" min={1} max={150} value={w.web} onChange={v => set('web', v)} show={`${w.web}`} />
          <Slider label="Media workers" min={0} max={40} value={w.workers} onChange={v => set('workers', v)} show={`${w.workers}`} />
          <Slider label="Data centers" min={1} max={3} value={w.dcs} onChange={v => set('dcs', v)} show={`${w.dcs}`} />
        </Row>
        <div className="max-w-2xl text-xs">
          {row('CDN', <>Serves {fmtInt(p.cdnServed)} of {fmtInt(p.readsPeak)} peak reads/s.{dead.includes('cdn') && ' Offline: the origin takes them all.'}</>, dead.includes('cdn') ? 'bad' : undefined)}
          {row('Stateless web tier', <>Origin peak {fmtInt(p.originPeak)} req/s needs <b>{p.webNeeded}</b> servers at {MODEL.targetUtilization * 100}%. You run {w.web}.</>, w.web >= p.webNeeded ? 'good' : 'bad')}
          {row('Cache', <>Hot set {fmt(p.cacheGB, 1)} GB, so {p.cacheServers} cache server{p.cacheServers > 1 ? 's' : ''} of {MODEL.cacheServerGB} GB. Database reads after cache: {fmtInt(p.dbReads)}/s.</>, dead.includes('cache') ? 'bad' : undefined)}
          {row('Database', <>{fmtInt(p.dbQps)} queries/s and {fmt(p.storageTB, 0)} TB of tweets over {w.t.years} years. Shards needed: {p.shardsByQps} for load, {p.shardsByStorage} for storage, so <b>{p.shards}</b>. Scaling up {verticalFits ? 'could still fit on one machine, at a premium' : `cannot reach this: one machine tops out near ${MODEL.maxScaleUpFactor} nodes’ worth`}.</>, verticalFits ? undefined : 'bad')}
          {row('Message queue', !queueUp ? <>Offline: {fmtInt(p.jobsIn)} media jobs/s are rejected.</> : net > 0
            ? <>{fmtInt(p.jobsIn)} jobs/s arrive, {fmtInt(p.drain)}/s drain. The queue grows by {fmtInt(net * 60)} jobs a minute. Needs {p.workersNeeded} workers.</>
            : <>{fmtInt(p.jobsIn)} jobs/s arrive, {fmtInt(p.drain)}/s drain. A one-minute backlog clears in {fmt(p.jobsIn * 60 / Math.max(1, -net), 0)} s.</>, !queueUp || net > 0 ? 'bad' : 'good')}
          {row('Data centers', <>{w.dcs} × {fmtPct(MODEL.slaAvailability)} gives {fmtPct(p.availability)}: about {fmtDuration(downtime(p.availability).perYearSec)} down per year.</>, w.dcs > 1 ? 'good' : undefined)}
          {row('Logging and metrics', dead.includes('t') ? <>Offline: you cannot compare these estimates with real traffic.</> : <>Watch peak QPS, cache hit rate, queue depth and p99 latency against these numbers.</>, dead.includes('t') ? 'bad' : undefined)}
        </div>
      </div>,
      chartTitle:'Database: relative cost to scale up against scale out',
      chart: <LineChart data={costs}><CartesianGrid stroke={C.grid} /><XAxis dataKey="units" fontSize={11} label={{ value:'Capacity needed (standard nodes)', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={p.shards} stroke={C.accent} strokeDasharray="3 3" label={{ value:'needed', fontSize:10, fill:C.accent, position:'top' }} />
        <Line name="Scale up (stops at hardware limit)" dataKey="up" stroke={C.bad} dot={false} connectNulls={false} isAnimationActive={false} /><Line name="Scale out (shards)" dataKey="out" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Database load', v:`${fmtInt(p.dbQps)} q/s` }, { k:'Shards', v:`${p.shards}` }, { k:'Queue', v: !queueUp ? 'offline' : net > 0 ? `+${fmtInt(net * 60)}/min` : 'keeping up', tone: !queueUp || net > 0 ? 'bad' : 'good' }],
      note:'Assumptions: MODEL.readsPerUserPerDay, cacheHotFraction, cacheServerGB, dbQpsPerNode, shardStorageTB, jobsPerWorker, scaleUpCostExponent, maxScaleUpFactor. Book: peakFactor, tweet sizes, slaAvailability.',
    };
  }
  default: return null;
  }
}
