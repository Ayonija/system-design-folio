'use client';
// Chapter 4 sandbox widgets (design a rate limiter). Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
// Notes cite the book page or figure and the chapter's reference list ([n], book p.20) each widget reproduces.
import type { ReactNode } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import type { Extra } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import { QA4_ITEMS, GUIDES, RULE_PRESETS, UNITS_SEC, DETAIL_STEPS, ARCH_STEPS, RACE_TRACE, OSI } from '@/content/chapter4';
import {
  MODEL, CH4, ALGOS, RL_DEFAULTS, trafficTrace, simulate, stateBytes, admittedSteady, fixedWindowSend, tbStart, tbWait, tbSend, slidingLogSteps,
  swcEstimate, inRolling, fixedWindowBars, counterMs, storeSeries, rlMemory, raceModel, raceSeries, syncModel, edgeOverPct, retrySeries, roundMs,
  fmt, fmtInt, fmtBytes, type Algo, type Pattern, type RLRule, type DemoReq, type TBState,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf', ink:'#1f2a37' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };
const ALGO_COLOR:Record<Algo, string> = { token:C.accent, leaky:C.good, fixed:C.bad, log:C.soft, counter:C.ink };

type Demo = { clock:number; reqs:DemoReq[] };
export type W4 = {
  rule:RLRule; pattern:Pattern; algo:Algo;
  on:boolean; botPct:number; asked:number[]; where:'client'|'server'; forged:boolean; guides:number[];
  mw:Demo; hd:Demo; tb:TBState; tbSize:number; tbRefill:number; logStep:number; fixedStart:number; fig48Limit:number;
  swc:{ curr:number; prev:number; pos:number; limit:number; round:'down'|'up' };
  store:'db'|'redis'; failMode:'open'|'closed'; step:Record<string, number>;
  users:number; rules:number; perWindow:number; peakK:number;
  ruleKey:keyof typeof RULE_PRESETS; unit:keyof typeof UNITS_SEC; perUnit:number; attempts:number;
  onLimit:'drop'|'queue'; qWorkers:number; raceStep:number; raceMode:'naive'|'lock'|'lua'; keyRps:number;
  syncMode:'none'|'sticky'|'central'; limiters:number; overX:number; edgeOn:boolean; edges:number; lagMs:number;
  flash:boolean; hard:boolean; cacheHit:number;
};
export const W4_0: W4 = {
  rule:RL_DEFAULTS, pattern:'steady', algo:'token',
  on:true, botPct:40, asked:[], where:'server', forged:true, guides:[],
  mw:{ clock:0, reqs:[] }, hd:{ clock:0, reqs:[] }, tb:tbStart(CH4.fig46Size), tbSize:CH4.fig46Size, tbRefill:CH4.fig46RefillPerMin, logStep:0, fixedStart:30, fig48Limit:CH4.fig48Limit,
  swc:{ curr:CH4.swcCurr, prev:CH4.swcPrev, pos:CH4.swcPosPct, limit:CH4.swcLimit, round:'down' },
  store:'redis', failMode:'open', step:{},
  users:10, rules:CH4.bucketsPerUser, perWindow:CH4.gdocsReads, peakK:10,
  ruleKey:'auth', unit:RULE_PRESETS.auth.unit, perUnit:RULE_PRESETS.auth.perUnit, attempts:8,
  onLimit:'drop', qWorkers:10, raceStep:-1, raceMode:'naive', keyRps:200,
  syncMode:'none', limiters:2, overX:3, edgeOn:true, edges:4, lagMs:500,
  flash:true, hard:true, cacheHit:50,
};

type Set = <K extends keyof W4>(k:K, v:W4[K]) => void;
type Args = { extra:Extra; w:W4; set:Set; dead:string[]; load:number; loadMax:number };

// ---------- Small UI primitives, styled like chapter 1–3 controls ----------

function Slider({ label, min, max, step = 1, value, onChange, show }: { label:string; min:number; max:number; step?:number; value:number; onChange:(v:number) => void; show:string }) {
  return <label className="flex items-center gap-3">{label} <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} className="accent-[#2f5d7c]" /><span className="min-w-16 tabular-nums">{show}</span></label>;
}
function Seg<T extends string>({ label, value, options, onChange }: { label:string; value:T; options:{ v:T; t:string }[]; onChange:(v:T) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}><span>{label}</span>
      {options.map(o => <button key={o.v} aria-pressed={value === o.v} onClick={() => onChange(o.v)}
        className={`rounded border px-2.5 py-1 text-xs ${value === o.v ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{o.t}</button>)}
    </div>);
}
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Btn = ({ children, onClick, on, tone }: { children:ReactNode; onClick:() => void; on?:boolean; tone?:'good'|'bad' }) =>
  <button onClick={onClick} aria-pressed={on} className={`rounded border px-2.5 py-1 text-xs ${on ? (tone === 'good' ? 'border-good bg-good/10 text-good' : tone === 'bad' ? 'border-bad bg-bad/10 text-bad' : 'border-accent bg-accent/10 text-accent') : 'border-line hover:border-accent'}`}>{children}</button>;
const Stat = ({ k, v, tone }: { k:string; v:ReactNode; tone?:'good'|'bad' }) =>
  <div><span className="text-muted">{k} </span><b className={`tabular-nums ${tone === 'good' ? 'text-good' : tone === 'bad' ? 'text-bad' : ''}`}>{v}</b></div>;
const Chip = ({ ok, children }: { ok:boolean; children:ReactNode }) =>
  <span className={`rounded border px-1.5 py-0.5 text-xs tabular-nums ${ok ? 'border-good text-good' : 'border-bad text-bad'}`}>{children}</span>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const pct = (x:number, d = 0) => `${fmt(x, d)}%`;
/** "1:00:05" style clock from seconds after h:00:00. */
const clockLabel = (h:number, sec:number) => { const s = Math.round(sec * 10) / 10; const m = Math.floor(s / 60), r = s - m * 60;
  return `${h + Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${(r < 10 ? '0' : '') + fmt(r, 1)}`; };

/** Step-through of a figure. Returns the panel and the nodes to highlight. */
function trace(id:string, steps:{ label:string; nodes:string[] }[], w:W4, set:Set) {
  const k = Math.min(w.step[id] ?? -1, steps.length - 1); const go = (v:number) => set('step', { ...w.step, [id]:v });
  return { focus: k >= 0 ? steps[k].nodes : undefined,
    panel: <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Figure steps"><span className="mr-1">Walk the figure</span>
        {steps.map((_, j) => <button key={j} onClick={() => go(k === j ? -1 : j)} aria-pressed={k === j} aria-label={`Step ${j + 1}`}
          className={`h-7 min-w-7 rounded border px-2 text-xs ${k === j ? 'border-accent bg-accent text-white' : 'border-line hover:border-accent'}`}>{j + 1}</button>)}
        <button onClick={() => go(k + 1 >= steps.length ? -1 : k + 1)} className="ml-1 rounded border border-line px-2.5 py-1 text-xs hover:border-accent">{k + 1 >= steps.length ? 'Reset' : 'Next step'}</button>
      </div>
      <Line1>{k >= 0 ? steps[k].label : 'Pick a step to highlight the components it touches.'}</Line1>
    </div> };
}

/** Rule controls shared by the algorithm stages. */
function RuleControls({ w, set, show }: { w:W4; set:Set; show:('rate'|'window'|'burst'|'queue'|'pattern')[] }) {
  const r = w.rule; const setR = <K extends keyof RLRule>(k:K, v:RLRule[K]) => set('rule', { ...r, [k]:v });
  return <div className="space-y-3"><Row>
    {show.includes('rate') && <Slider label={show.includes('burst') ? 'Refill rate' : show.includes('queue') ? 'Outflow rate' : 'Limit rate'} min={500} max={3000} step={100} value={r.rate} onChange={v => setR('rate', v)} show={`${fmtInt(r.rate)}/s`} />}
    {show.includes('window') && <Slider label="Window" min={5} max={30} value={r.windowSec} onChange={v => setR('windowSec', v)} show={`${r.windowSec} s = ${fmtInt(r.rate * r.windowSec)} req`} />}
    {show.includes('burst') && <Slider label="Bucket size" min={500} max={9000} step={500} value={r.burst} onChange={v => setR('burst', v)} show={`${fmtInt(r.burst)} tokens`} />}
    {show.includes('queue') && <Slider label="Queue size" min={500} max={9000} step={500} value={r.queue} onChange={v => setR('queue', v)} show={`${fmtInt(r.queue)} req`} />}
  </Row>
  {show.includes('pattern') && <Seg label="Traffic pattern" value={w.pattern} onChange={v => set('pattern', v)} options={[{ v:'steady', t:'Steady' }, { v:'burst', t:'Spikes (flash sale)' }, { v:'edge', t:'Window edges (Figure 4-9)' }]} />}
  </div>;
}

const simChart = (rows:{ t:number; offered:number; admitted:number; level?:number }[], apiCap:number, levelName?:string, extra?:ReactNode) =>
  <LineChart data={rows.map(x => ({ ...x, offered:Math.round(x.offered), admitted:Math.round(x.admitted), level: x.level === undefined ? undefined : Math.round(x.level) }))}>
    <CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit="s" /><YAxis yAxisId="l" fontSize={11} tickFormatter={v => fmtInt(v)} />
    {levelName && <YAxis yAxisId="r" orientation="right" fontSize={11} tickFormatter={v => fmtInt(v)} />}<Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
    <ReferenceLine yAxisId="l" y={apiCap} stroke={C.bad} strokeDasharray="4 4" label={{ value:'API capacity', fontSize:10, fill:C.bad, position:'insideTopRight' }} />
    <Line yAxisId="l" name="Offered (req/s)" dataKey="offered" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
    <Line yAxisId="l" name="To API servers (req/s)" dataKey="admitted" stroke={C.accent} dot={false} isAnimationActive={false} />
    {levelName && <Line yAxisId="r" name={levelName} dataKey="level" stroke={C.good} dot={false} isAnimationActive={false} />}
    {extra}
  </LineChart>;

export function chapter4Sandbox({ extra, w, set, dead, load, loadMax }: Args): Sandbox | null {
  if (!extra.startsWith('rl-')) return null;
  const alive = (id:string) => !dead.includes(id);
  const apiCap = ['s1','s2'].filter(alive).length * MODEL.rpsPerServer;
  const r = w.rule;
  const steady = (on = true) => admittedSteady(load, r.rate, on);
  const rejMetric = (adm:number) => ({ k:'Rejected (429)', v: load > 0 ? pct(Math.max(0, load - adm) / load * 100) : '0%', tone: (load > adm ? 'bad' : 'good') as 'bad'|'good' });
  const offeredMetric = { k:'Offered', v:`${fmtInt(load)} req/s` };
  const ruleNote = `Global rule ${fmtInt(r.rate)} req/s (CH4.rate, an assumption below two API servers × MODEL.rpsPerServer).`;
  const hotIf = (adm:number) => adm > apiCap ? ['s1','s2'] : undefined;

  /** One of the five algorithm stages. */
  const algoStage = (algo:Algo, show:Parameters<typeof RuleControls>[0]['show'], levelName:string, panel:ReactNode, note:string, extraLines?:ReactNode): Sandbox => {
    const sid = algo === 'token' ? 'tb' : 'st'; const noRefill = algo === 'token' && !alive('ref');
    const off = trafficTrace(load, w.pattern, r.windowSec); const sim = simulate(algo, noRefill ? { ...r, rate:0 } : r, off); const open = !alive(sid);
    const overflowing = algo === 'token' && !open && !noRefill && sim.rows.some(x => x.level >= r.burst);
    const rows = open ? sim.rows.map(x => ({ ...x, admitted:x.offered, level:undefined })) : sim.rows;
    const adm = open ? sim.offeredAvg : sim.admittedAvg; const peak = open ? Math.max(...off) : sim.peak;
    const rej = open ? 0 : sim.rejectedPct;
    return {
      admitted:adm, hot:[...(peak > apiCap ? ['s1','s2'] : []), ...(rej > 0 ? ['drop'] : [])],
      ...(algo === 'token' ? { focus:['tb', ...(overflowing ? ['ovf'] : [])], overrides:{
        tb:{ label:`Token bucket (size ${fmtInt(r.burst)}): enough tokens?` }, ref:{ label: noRefill ? 'Refiller (stopped)' : `Refiller: +${fmtInt(r.rate)} tokens/s` },
        ovf:{ label: overflowing ? 'Overflow: bucket full, extra tokens lost' : 'Overflow: none, bucket not full' } } } : {}),
      baseMs: algo === 'leaky' && !open ? MODEL.baseLatencyMs + sim.waitMs : undefined,
      panel: <div className="space-y-3">
        <RuleControls w={w} set={set} show={show} />
        {panel}
        {open && <Line1 tone="bad">Limiter state is offline, so it fails open: all {fmtInt(sim.offeredAvg)} req/s pass unthrottled.</Line1>}
        {noRefill && !open && <Line1 tone="bad">The refiller is stopped: the {fmtInt(r.burst)} tokens in the bucket are spent, then every request is dropped. Restore the refiller.</Line1>}
      </div>,
      chartTitle:`60 s of traffic through the ${ALGOS.find(a => a.id === algo)!.name.toLowerCase()}`,
      chart: simChart(rows, apiCap, open ? undefined : levelName, extraLines),
      metrics:[{ k:'Offered (average)', v:`${fmtInt(sim.offeredAvg)} req/s` }, { k:'Rejected (429)', v:pct(rej, 1), tone: rej > 0 ? 'bad' : 'good' },
        { k:'Peak to API servers', v:`${fmtInt(peak)} req/s`, tone: peak > apiCap ? 'bad' : 'good' },
        { k:`Most in any ${r.windowSec} s window`, v:`${fmtInt(open ? sim.offeredAvg * r.windowSec : sim.maxWindow)} of ${fmtInt(sim.limit)}`, tone: !open && sim.windowRatio > 1.001 ? 'bad' : undefined },
        { k:'State per client', v: fmtBytes(stateBytes(sim.memItems)) },
        ...(algo === 'leaky' ? [{ k:'Queue wait', v:`${fmtInt(sim.waitMs)} ms`, tone: (sim.waitMs > 100 ? 'bad' : undefined) as 'bad'|undefined }] : [])],
      note:`${note} Simulation: lib/model.ts simulate(), 1-second steps, requests spread evenly within a step. Rule: RL_DEFAULTS (assumption). State bytes: CH4.keyBytes + items × CH4.valueBytes (assumption).`,
    };
  };

  switch (extra) {
  case 'rl-why': {
    const users = load * (1 - w.botPct / 100), bots = load * w.botPct / 100, botCap = CH4.botClients * CH4.perClientRps;
    const adm = (on:boolean) => users + (on ? Math.min(bots, botCap) : bots);
    const a = adm(w.on); const costDay = (x:number) => x * CH4.paidCallShare * MODEL.secondsPerDay * CH4.pricePerCallUsd;
    const series = Array.from({ length: 10 }, (_, k) => { const b = k * 10; const u = load * (1 - b / 100), bo = load * b / 100;
      return { bot:b, on: Math.round(u + Math.min(bo, botCap)), off: Math.round(load) }; });
    return { admitted:a, hot:hotIf(a), overrides:{ rl:{ label: w.on ? 'Rate limiter' : 'Rate limiter (off)' } },
      panel: <div className="space-y-3">
        <Row><Seg label="Rate limiter" value={w.on ? 'on' : 'off'} onChange={v => set('on', v === 'on')} options={[{ v:'on', t:'On' }, { v:'off', t:'Off' }]} />
          <Slider label="Traffic from bots" min={0} max={90} step={5} value={w.botPct} onChange={v => set('botPct', v)} show={pct(w.botPct)} /></Row>
        <Row><Stat k="Bot requests" v={`${fmtInt(bots)}/s`} /><Stat k="Bots let through" v={`${fmtInt(w.on ? Math.min(bots, botCap) : bots)}/s`} tone={w.on ? 'good' : 'bad'} />
          <Stat k="Paid API cost per day" v={`$${fmtInt(costDay(a))}`} tone={w.on ? 'good' : 'bad'} /><Stat k="Saved by the limiter" v={`$${fmtInt(costDay(adm(false)) - costDay(adm(true)))}`} tone="good" /></Row>
        <Line1 tone={w.on ? 'good' : 'bad'}>{w.on ? `Each of ${CH4.botClients} bot clients is held to ${CH4.perClientRps} req/s; users stay under the per-client rule and pass.` : 'Every bot request reaches the API servers and the paid API: the DoS case in book p.1 [1].'}</Line1>
      </div>,
      chartTitle:'Load on the API servers (req/s) against the share of bot traffic',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="bot" fontSize={11} unit="%" /><YAxis fontSize={11} tickFormatter={v => fmtInt(v)} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={apiCap} stroke={C.bad} strokeDasharray="4 4" /><ReferenceLine x={Math.round(w.botPct / 10) * 10} stroke={C.accent} strokeDasharray="3 3" />
        <Line name="Without a rate limiter" dataKey="off" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="With a per-client limit" dataKey="on" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[offeredMetric, { k:'Blocked', v:`${fmtInt(load - a)} req/s`, tone: load > a ? 'good' : undefined }],
      note:'Benefits from book p.1 [1]; Twitter [2] and Google Docs [3] limits quoted there. Assumptions: CH4.botClients, perClientRps, paidCallShare, pricePerCallUsd.',
    };
  }

  case 'rl-scope': {
    const a = steady(); const n = w.asked.length;
    return { admitted:a, hot:hotIf(a),
      panel: <div className="space-y-2">
        {QA4_ITEMS.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2">
            <Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div>{x.q} {on ? <><b>{x.a}</b> <span className="text-good">→ {x.req}</span></> : <span className="text-muted">Not asked yet: you would {x.assume}.</span>}</div></div>; })}
      </div>,
      metrics:[{ k:'Asked', v:`${n} of ${QA4_ITEMS.length}`, tone: n === QA4_ITEMS.length ? 'good' : undefined }, offeredMetric, rejMetric(a)],
      note:`Questions and answers from book p.2. ${ruleNote}`,
    };
  }

  case 'rl-place': {
    const bypass = w.where === 'client' && w.forged; const a = bypass ? load : steady();
    const series = Array.from({ length: 13 }, (_, k) => { const x = Math.round(k * loadMax / 12); return { load:x, server: Math.min(x, r.rate), client: x }; });
    return { admitted:a, hot:hotIf(a), overrides:{ rl:{ label: w.where === 'client' ? 'Rate limiter (in the client app)' : 'Rate limiter (on the API servers)' } },
      panel: <div className="space-y-3">
        <Row><Seg label="Enforce the limit" value={w.where} onChange={v => set('where', v)} options={[{ v:'client', t:'Client-side' }, { v:'server', t:'Server-side (Figure 4-1)' }]} />
          <label className="flex items-center gap-2"><input type="checkbox" checked={w.forged} onChange={e => set('forged', e.target.checked)} />A malicious client forges requests</label></Row>
        <Line1 tone={bypass ? 'bad' : 'good'}>{bypass ? 'The forged client skips the limiter in its own code: every request reaches the API servers.' : w.where === 'client' ? 'Honest clients obey the limit, but nothing stops one that does not.' : 'The server counts what actually arrives, so forged requests are limited too.'}</Line1>
      </div>,
      chartTitle:'To API servers (req/s) with a forged client',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="load" fontSize={11} /><YAxis fontSize={11} tickFormatter={v => fmtInt(v)} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={apiCap} stroke={C.bad} strokeDasharray="4 4" />
        <Line name="Client-side limit (bypassed)" dataKey="client" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Server-side limit" dataKey="server" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[offeredMetric, rejMetric(a)],
      note:`Placement from book p.3, Figure 4-1. ${ruleNote}`,
    };
  }

  case 'rl-mw': {
    const L = CH4.fig43Limit; const d = w.mw;
    const send = (times:number[]) => { const reqs = [...d.reqs]; times.forEach(t => reqs.push(fixedWindowSend(reqs, t, L, 1))); set('mw', { clock: times[times.length - 1] + 0.1, reqs }); };
    const a = alive('rl') ? steady() : 0;
    const throttled = d.reqs.some(q => !q.ok);
    return { admitted:a, hot: throttled ? ['drop'] : undefined, hide: throttled ? undefined : ['drop'],
      panel: <div className="space-y-3">
        <Row><span>Rule: {L} requests per second (Figure 4-3)</span>
          <Btn onClick={() => send([d.clock])}>Send 1 request</Btn>
          <Btn onClick={() => send([d.clock, d.clock + 0.2, d.clock + 0.4])}>Send {CH4.fig43Sent} within a second</Btn>
          <Btn onClick={() => set('mw', { ...d, clock: Math.floor(d.clock) + 1 })}>Wait for the next second</Btn>
          <Btn onClick={() => set('mw', { clock:0, reqs:[] })}>Reset</Btn></Row>
        <div className="flex flex-wrap gap-1.5">{d.reqs.length === 0 ? <span className="text-muted">No requests yet. Clock {fmt(d.clock, 1)} s.</span>
          : d.reqs.slice(-12).map((q, k) => <Chip key={k} ok={q.ok}>{fmt(q.t, 1)} s · {q.ok ? '200' : '429'}</Chip>)}</div>
        {throttled ? <Line1 tone="bad">Figure 4-3: the middleware answered 429 Too Many Requests, because the third request in one second is over the limit of {L}. Wait for the next second and it passes.</Line1>
          : <Line1>Figure 4-2: the middleware sits between the client and the API servers. Nothing has been throttled yet.</Line1>}
      </div>,
      metrics:[{ k:'Demo: passed', v:`${d.reqs.filter(q => q.ok).length}` }, { k:'Demo: 429', v:`${d.reqs.filter(q => !q.ok).length}`, tone: d.reqs.some(q => !q.ok) ? 'bad' : undefined }, rejMetric(a)],
      note:`Demo: fixed 1-second windows, book p.3, Figures 4-2 and 4-3. Sandbox traffic: ${ruleNote}`,
    };
  }

  case 'rl-gateway': {
    const score = w.guides.reduce((s, k) => s + (GUIDES[k].favors === 'gateway' ? 1 : -1), 0);
    const rec = w.guides.length === 0 ? 'Tick what is true for your company.' : score > 0 ? 'Add the rate limiter to an API gateway.' : score < 0 ? 'Build the rate limiter on the server side.' : 'Either works: weigh engineering time against control of the algorithm.';
    const a = steady();
    return { admitted:a, hot:hotIf(a), focus: w.guides.length === 0 ? undefined : score > 0 ? ['gw'] : score < 0 ? ['s1','s2'] : undefined,
      panel: <div className="space-y-2">
        {GUIDES.map((g, k) => <label key={g.label} className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={w.guides.includes(k)} onChange={() => set('guides', flip(w.guides, k))} />
          <span>{g.label} <span className="text-xs text-muted">({g.favors === 'gateway' ? 'favors a gateway' : 'favors server-side'}: {g.why})</span></span></label>)}
        <Line1 tone={w.guides.length ? 'good' : undefined}>{rec}</Line1>
      </div>,
      metrics:[{ k:'Recommendation', v: w.guides.length === 0 ? 'n/a' : score > 0 ? 'API gateway' : score < 0 ? 'Server-side' : 'Either' }, offeredMetric, rejMetric(a)],
      note:`Guidelines from book p.4; microservices [4]. ${ruleNote}`,
    };
  }

  case 'rl-token': {
    const b = w.tb; const z = w.tbSize, f = w.tbRefill;
    const replay = (k:number) => { let s = tbStart(z); const acts:((x:TBState) => TBState)[] = [x => tbSend(x, 1), x => tbSend(tbWait(x, 5, z, f), 3), x => tbSend(tbWait(x, 15, z, f), 1), x => tbWait(x, 40, z, f)];
      acts.slice(0, k + 1).forEach(a => { s = a(s); }); set('tb', s); };
    return algoStage('token', ['rate','burst','window','pattern'], 'Tokens left', <div className="space-y-2">
      <div className="text-muted">One user’s bucket, as in Figure 4-6:</div>
      <Row><Slider label="Bucket size" min={1} max={10} value={z} onChange={v => { set('tbSize', v); set('tb', tbStart(v)); }} show={`${z}`} />
        <Slider label="Refill per minute" min={1} max={10} value={f} onChange={v => set('tbRefill', v)} show={`${f}`} /></Row>
      <Row>
        <div className="flex items-center gap-1" aria-label={`${b.tokens} of ${z} tokens`}>{Array.from({ length: z }).map((_, k) => <span key={k} className={`h-4 w-4 rounded-full border ${k < b.tokens ? 'border-accent bg-accent/70' : 'border-line'}`} />)}</div>
        <span className="tabular-nums">{clockLabel(1, b.clock)} · {b.tokens} of {z} tokens</span>
        <Btn onClick={() => set('tb', tbSend(b, 1))}>Send 1</Btn><Btn onClick={() => set('tb', tbSend(b, 3))}>Send 3</Btn>
        <Btn onClick={() => set('tb', tbWait(b, 5, z, f))}>Wait 5 s</Btn><Btn onClick={() => set('tb', tbWait(b, 15, z, f))}>Wait 15 s</Btn>
        <Btn onClick={() => set('tb', tbWait(b, 60 - (b.clock % 60), z, f))}>Wait to the next minute</Btn><Btn onClick={() => set('tb', tbStart(z))}>Reset</Btn></Row>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Replay Figure 4-6"><span className="mr-1">Replay Figure 4-6</span>
        {['1:00:00','1:00:05','1:00:20','1:01:00'].map((t, k) => <Btn key={t} onClick={() => replay(k)}>{k + 1} · {t}</Btn>)}</div>
      <div className="flex flex-wrap gap-1.5">{b.log.slice(-12).map((q, k) => <Chip key={k} ok={q.ok}>{clockLabel(1, q.t)} {q.ok ? 'passed' : 'dropped'}</Chip>)}</div>
    </div>, 'Canvas: Figures 4-4 and 4-5 (book pp.5–6). Demo: Figure 4-6 (p.7), refilled at whole-minute intervals as the figure shows. Amazon [5] and Stripe [6] use this algorithm.');
  }

  case 'rl-leaky':
    return algoStage('leaky', ['rate','queue','window','pattern'], 'Queue length', <Line1>Requests join the FIFO queue while there is room and leave at the outflow rate. Queue wait is added to latency: base {MODEL.baseLatencyMs} ms + modeled wait.</Line1>,
      'Figure 4-7 (book p.8); Shopify uses leaky buckets [7]. Queue wait = queue length ÷ outflow rate.');

  case 'rl-fixed': {
    const cnt = inRolling(CH4.fig49Times, w.fixedStart); const bars = fixedWindowBars(CH4.fig48Arrivals, w.fig48Limit);
    const tall = Math.max(...CH4.fig48Arrivals); const lim = bars.reduce((x, b) => x + b.limited, 0), tot = bars.reduce((x, b) => x + b.ok + b.limited, 0);
    return algoStage('fixed', ['rate','window','pattern'], 'Counter in the window', <div className="space-y-2">
      <div className="text-muted">Figure 4-8: 1-second windows. Requests over the limit in a second are rate limited.</div>
      <Row><Slider label="Limit per second" min={1} max={tall} value={w.fig48Limit} onChange={v => set('fig48Limit', v)} show={`${w.fig48Limit}`} />
        <span className="flex items-center gap-1.5 text-xs"><span className="h-3 w-3 rounded-sm bg-good" />successful request</span>
        <span className="flex items-center gap-1.5 text-xs"><span className="h-3 w-3 rounded-sm bg-line" />rate limited request</span></Row>
      <div className="flex max-w-md items-end gap-6 border-b border-l border-muted px-3 pt-1" role="img" aria-label={`Figure 4-8: ${tot - lim} successful and ${lim} rate limited requests over 5 seconds`}>
        {bars.map(b => <div key={b.sec} className="flex flex-col-reverse items-center gap-0.5 pb-0.5">
          {Array.from({ length: b.ok }).map((_, k) => <span key={`o${k}`} className="h-3 w-8 rounded-sm bg-good" />)}
          {Array.from({ length: b.limited }).map((_, k) => <span key={`l${k}`} className="h-3 w-8 rounded-sm bg-line" />)}
          {Array.from({ length: tall - b.ok - b.limited }).map((_, k) => <span key={`e${k}`} className="h-3 w-8" />)}</div>)}
      </div>
      <div className="flex max-w-md gap-6 px-3 text-xs text-muted tabular-nums">{bars.map(b => <span key={b.sec} className="w-8 text-center">1:00:0{b.sec}</span>)}</div>
      <Line1 tone={lim > 0 ? 'bad' : 'good'}>{tot - lim} of {tot} requests succeed; {lim} are rate limited. Each second starts a new counter, so a busy second never borrows from a quiet one.</Line1>
      <div className="text-muted">Figure 4-9: 5 requests per minute, reset at the round minute. Slide a 1-minute window across.</div>
      <Row><Slider label="Window starts at" min={0} max={60} step={5} value={w.fixedStart} onChange={v => set('fixedStart', v)} show={clockLabel(2, w.fixedStart)} />
        <Stat k={`Requests ${clockLabel(2, w.fixedStart)}–${clockLabel(2, w.fixedStart + 60)}`} v={`${cnt} (limit ${CH4.fig49Limit})`} tone={cnt > CH4.fig49Limit ? 'bad' : 'good'} /></Row>
      <div className="relative h-8 max-w-xl rounded border border-line" aria-hidden>
        <div className="absolute inset-y-0 bg-accent/10" style={{ left:`${w.fixedStart / 120 * 100}%`, width:'50%' }} />
        <div className="absolute inset-y-0 left-1/2 border-l border-muted" />
        {CH4.fig49Times.map((t, k) => <span key={k} className="absolute h-2.5 w-2.5 rounded-sm bg-accent" style={{ left:`calc(${t / 120 * 100}% - 5px)`, top: 4 + (CH4.fig49Times.slice(0, k).filter(x => x === t).length * 6) % 24 }} />)}
      </div>
      <div className="flex max-w-xl justify-between text-xs text-muted"><span>2:00:00</span><span>2:01:00</span><span>2:02:00</span></div>
      <Line1 tone={cnt > CH4.fig49Limit ? 'bad' : undefined}>{cnt > CH4.fig49Limit ? `${cnt} requests in one rolling minute: ${fmt(cnt / CH4.fig49Limit, 1)}× the limit, yet each fixed minute holds only 5.` : 'Inside each fixed minute the rule holds. Slide toward 2:00:30.'} Pick “Window edges” above to see the same thing at scale.</Line1>
    </div>, 'Figures 4-8 and 4-9 (book p.9). Arrivals in Figure 4-8 (CH4.fig48Arrivals) and request times in Figure 4-9 (CH4.fig49Times) are read off the figures.');
  }

  case 'rl-log': {
    const steps = slidingLogSteps(CH4.fig410Times, CH4.fig410Limit); const k = w.logStep;
    return algoStage('log', ['rate','window','pattern'], 'Timestamps in the log', <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Figure 4-10 steps"><span className="mr-1">Figure 4-10, 2 per minute</span>
        {steps.map((s, j) => <Btn key={j} on={k === j} onClick={() => set('logStep', j)}>{j + 1} · {clockLabel(1, s.t)}</Btn>)}</div>
      <div className="flex flex-wrap items-center gap-1.5"><span className="text-muted">Log:</span>
        {steps[k].removed.map(t => <span key={`x${t}`} className="text-xs text-bad line-through">{clockLabel(1, t)}</span>)}
        {steps[k].log.map(t => <Chip key={t} ok={t !== steps[k].t || steps[k].ok}>{clockLabel(1, t)}</Chip>)}</div>
      <Line1 tone={steps[k].ok ? 'good' : 'bad'}>{steps[k].removed.length ? `Removed ${steps[k].removed.map(t => clockLabel(1, t)).join(' and ')}: older than ${clockLabel(1, steps[k].t - 60)}. ` : ''}Log size {steps[k].log.length} {steps[k].ok ? '≤' : '>'} {CH4.fig410Limit}: {steps[k].ok ? 'accepted' : 'rejected, but the timestamp stays in the log'}.</Line1>
    </div>, 'Figure 4-10 (book pp.10–11); Redis sorted sets [8]. Rejected timestamps stay in the log, as the book describes, so sustained overload blocks nearly everything.');
  }

  case 'rl-counter': {
    const s = w.swc; const est = swcEstimate(s.curr, s.prev, s.pos, s.limit, s.round); const setS = <K extends keyof W4['swc']>(k:K, v:W4['swc'][K]) => set('swc', { ...s, [k]:v });
    const wrong = CH4.cloudflareRequests * CH4.cloudflareErrPct / 100;
    return algoStage('counter', ['rate','window','pattern'], 'Rolling estimate', <div className="space-y-2">
      <div className="text-muted">Figure 4-11 calculator:</div>
      <Row><Slider label="Previous minute" min={0} max={15} value={s.prev} onChange={v => setS('prev', v)} show={`${s.prev}`} />
        <Slider label="Current minute" min={0} max={15} value={s.curr} onChange={v => setS('curr', v)} show={`${s.curr}`} />
        <Slider label="Position in minute" min={0} max={100} step={5} value={s.pos} onChange={v => setS('pos', v)} show={pct(s.pos)} />
        <Slider label="Limit" min={1} max={15} value={s.limit} onChange={v => setS('limit', v)} show={`${s.limit}/min`} />
        <Seg label="Round" value={s.round} onChange={v => setS('round', v)} options={[{ v:'down', t:'Down' }, { v:'up', t:'Up' }]} /></Row>
      <Line1 tone={est.ok ? 'good' : 'bad'}>{s.curr} + {s.prev} × {pct(100 - s.pos)} = {fmt(est.raw, 2)} → {est.rounded}. {est.rounded} {est.ok ? '<' : '≥'} {s.limit}: {est.ok ? 'the request goes through' : 'the request is rejected'}.</Line1>
      <Line1>Cloudflare [10]: {CH4.cloudflareErrPct}% of {fmtInt(CH4.cloudflareRequests)} requests = {fmtInt(wrong)} wrongly allowed or limited.</Line1>
    </div>, 'Figure 4-11 (book pp.11–12; the book prints “0.7%”, meaning 70%). Cloudflare figures [10]. Other implementation: [9].');
  }

  case 'rl-compare': {
    const off = trafficTrace(load, w.pattern, r.windowSec); const sims = ALGOS.map(a => ({ ...a, s:simulate(a.id, r, off) }));
    const open = !alive('st'); const sel = sims.find(x => x.id === w.algo)!.s;
    const adm = open ? sel.offeredAvg : sel.admittedAvg; const peak = open ? Math.max(...off) : sel.peak;
    const data = off.map((o, t) => ({ t, offered:Math.round(o), ...Object.fromEntries(sims.map(x => [x.id, Math.round(x.s.rows[t].admitted)])) }));
    return { admitted:adm, hot:[...(peak > apiCap ? ['s1','s2'] : []), ...(!open && sel.rejectedPct > 0 ? ['drop'] : [])],
      baseMs: w.algo === 'leaky' && !open ? MODEL.baseLatencyMs + sel.waitMs : undefined,
      overrides:{ rl:{ label:`Rate limiter: ${ALGOS.find(a => a.id === w.algo)!.name.toLowerCase()}` } },
      panel: <div className="space-y-3">
        <RuleControls w={w} set={set} show={['rate','window','burst','queue','pattern']} />
        <Seg label="Drive the sandbox with" value={w.algo} onChange={v => set('algo', v)} options={ALGOS.map(a => ({ v:a.id, t:a.name }))} />
        <div className="max-w-3xl overflow-x-auto text-xs"><table className="w-full text-left tabular-nums">
          <thead className="text-muted"><tr><th className="py-1 font-normal">Algorithm</th><th className="font-normal">Rejected</th><th className="font-normal">Peak to servers</th><th className="font-normal">Most in a {r.windowSec} s window</th><th className="font-normal">State per client</th><th className="font-normal">Queue wait</th></tr></thead>
          <tbody>{sims.map(x => <tr key={x.id} className={`border-t border-line ${x.id === w.algo ? 'font-semibold' : ''}`}><td className="py-1">{x.name}</td><td>{pct(x.s.rejectedPct, 1)}</td>
            <td className={x.s.peak > apiCap ? 'text-bad' : ''}>{fmtInt(x.s.peak)}/s</td><td className={x.s.windowRatio > 1.001 ? 'text-bad' : ''}>{fmt(x.s.windowRatio, 2)}× limit</td>
            <td>{fmtBytes(stateBytes(x.s.memItems))}</td><td>{x.id === 'leaky' ? `${fmtInt(x.s.waitMs)} ms` : '0 ms'}</td></tr>)}</tbody></table></div>
      </div>,
      chartTitle:'To API servers (req/s), all five on the same 60 s', wide:true,
      chart: <LineChart data={data}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit="s" /><YAxis fontSize={11} tickFormatter={v => fmtInt(v)} /><Tooltip {...tip} /><Legend verticalAlign="top" height={36} />
        <ReferenceLine y={apiCap} stroke={C.bad} strokeDasharray="4 4" />
        <Line name="Offered" dataKey="offered" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
        {ALGOS.map(a => <Line key={a.id} name={a.name} dataKey={a.id} stroke={ALGO_COLOR[a.id]} strokeWidth={a.id === w.algo ? 2.5 : 1.2} dot={false} isAnimationActive={false} />)}</LineChart>,
      metrics:[{ k:'Offered (average)', v:`${fmtInt(sel.offeredAvg)} req/s` }, { k:'Rejected (429)', v:pct(open ? 0 : sel.rejectedPct, 1), tone: !open && sel.rejectedPct > 0 ? 'bad' : 'good' },
        { k:'Peak to API servers', v:`${fmtInt(peak)} req/s`, tone: peak > apiCap ? 'bad' : 'good' }],
      note:'Algorithms from book pp.4–12. Same rule for all (RL_DEFAULTS, assumption); simulate() in lib/model.ts. “Most in a window” > 1× is the Figure 4-9 problem; token bucket allows rate × window + bucket size by design.',
    };
  }

  case 'rl-arch': {
    const t = trace('arch', ARCH_STEPS, w, set); const up = alive('redis'); const closed = !up && w.failMode === 'closed';
    const a = closed ? 0 : up ? steady() : load; const cms = up ? counterMs(load, w.store) : 0;
    return { focus:t.focus, admitted:a, outage:closed, hot:[...(hotIf(a) ?? []), ...(up && load * CH4.opsPerCheck > (w.store === 'db' ? MODEL.dbQpsPerNode : CH4.redisOpsPerNode) ? ['redis'] : [])],
      baseMs: MODEL.baseLatencyMs + cms, overrides:{ redis:{ label: w.store === 'db' ? 'Database (disk): counters' : 'Redis: INCR · EXPIRE' } },
      panel: <div className="space-y-3">{t.panel}
        <Row><Seg label="Counter store" value={w.store} onChange={v => set('store', v)} options={[{ v:'redis', t:'Redis (in memory)' }, { v:'db', t:'Database (disk)' }]} />
          <Seg label="If the store fails" value={w.failMode} onChange={v => set('failMode', v)} options={[{ v:'open', t:'Fail open' }, { v:'closed', t:'Fail closed' }]} /></Row>
        <Row><Stat k="Counter check" v={up ? `${roundMs(cms)} ms` : 'skipped'} tone={cms > 5 ? 'bad' : 'good'} /><Stat k="Store load" v={`${fmtInt(load * CH4.opsPerCheck)} commands/s`} />
          <Stat k="Store capacity" v={`${fmtInt(w.store === 'db' ? MODEL.dbQpsPerNode : CH4.redisOpsPerNode)}/s`} /></Row>
        {!up && <Line1 tone="bad">{closed ? 'Fail closed: every request is rejected while Redis is down. The API is effectively offline, which breaks the fault tolerance requirement (book p.2).' : 'Fail open: requests pass unthrottled while Redis is down. The API stays up, but unprotected.'}</Line1>}
      </div>,
      chartTitle:'Response time (ms) against offered load: counters on disk against in memory',
      chart: <LineChart data={storeSeries(apiCap, r.rate, loadMax)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="load" fontSize={11} /><YAxis fontSize={11} unit="ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.round(load / (loadMax / 12)) * Math.round(loadMax / 12)} stroke={C.accent} strokeDasharray="3 3" />
        <Line name="Database (disk seek)" dataKey="db" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Redis (in memory)" dataKey="redis" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[offeredMetric, rejMetric(a), { k:'Counter check', v: up ? `${roundMs(cms)} ms` : 'n/a' }],
      note:`Figure 4-12 (book pp.12–13); Redis INCR, EXPIRE [11]. Disk 10 ms and data center round trip 0.5 ms: chapter 2 Table 2-2 (CH4.diskCounterMs, redisCounterMs). Store as one more queue: MODEL.dbQpsPerNode, CH4.redisOpsPerNode, opsPerCheck (assumptions). ${ruleNote}`,
    };
  }

  case 'rl-sizing': {
    const m = rlMemory(w.users * 1e6, w.rules, w.perWindow, w.peakK * 1000); const a = steady();
    return { admitted:a, hot:hotIf(a),
      panel: <div className="space-y-3">
        <Row><Slider label="Users" min={1} max={100} value={w.users} onChange={v => set('users', v)} show={`${w.users}M`} />
          <Slider label="Rules per user" min={1} max={6} value={w.rules} onChange={v => set('rules', v)} show={`${w.rules}`} />
          <Slider label="Requests allowed per window" min={5} max={1000} step={5} value={w.perWindow} onChange={v => set('perWindow', v)} show={fmtInt(w.perWindow)} />
          <Slider label="Peak requests" min={1} max={500} value={w.peakK} onChange={v => set('peakK', v)} show={`${w.peakK}k/s`} /></Row>
        <div className="max-w-3xl text-xs"><table className="w-full text-left tabular-nums">
          <thead className="text-muted"><tr><th className="py-1 font-normal">Algorithm</th><th className="font-normal">Bytes per key</th><th className="font-normal">Total</th><th className="font-normal">Redis nodes for memory ({MODEL.cacheServerGB} GB each)</th></tr></thead>
          <tbody>{m.rows.map(x => <tr key={x.id} className="border-t border-line"><td className="py-1">{x.name}</td><td>{fmtInt(x.perKey)}</td><td>{fmtBytes(x.bytes)}</td><td className={x.memNodes > 1 ? 'text-bad' : ''}>{x.memNodes}</td></tr>)}</tbody></table></div>
        <Line1>{fmtInt(m.keys)} keys = {w.users}M users × {w.rules} rules. Redis commands: {fmtInt(w.peakK * 1000)} × {CH4.opsPerCheck} = {fmtInt(m.ops)}/s → {m.opsNodes} node{m.opsNodes > 1 ? 's' : ''} at {fmtInt(CH4.redisOpsPerNode)}/s each.</Line1>
      </div>,
      metrics:[{ k:'Keys', v:fmtInt(m.keys) }, { k:'Redis nodes for traffic', v:`${m.opsNodes}` }, rejMetric(a)],
      note:'3 rules per user from book p.7; 300 per window echoes Google Docs [3]. Bytes: CH4.keyBytes + n × CH4.valueBytes; leaking bucket queue sized to the window limit; sliding log counts accepted entries only, so rejected ones add more. Node size MODEL.cacheServerGB, CH4.redisOpsPerNode (assumptions).',
    };
  }

  case 'rl-rules': {
    const p = RULE_PRESETS[w.ruleKey]; const ok = Math.min(w.attempts, w.perUnit), rej = w.attempts - ok; const a = steady();
    const yaml = `domain: ${p.domain}\ndescriptors:\n  - key: ${p.key}\n    value: ${p.value}\n    rate_limit:\n      unit: ${w.unit}\n      requests_per_unit: ${w.perUnit}`;
    const pick = (k:keyof typeof RULE_PRESETS) => { set('ruleKey', k); set('unit', RULE_PRESETS[k].unit); set('perUnit', RULE_PRESETS[k].perUnit); };
    return { admitted:a, hot:hotIf(a),
      panel: <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <pre className="rounded border border-line bg-paper px-3 py-2 text-xs leading-relaxed">{yaml}</pre>
        <div className="space-y-3">
          <Seg label="Rule" value={w.ruleKey} onChange={pick} options={[{ v:'messaging', t:'Marketing messages' }, { v:'auth', t:'Logins' }]} />
          <Seg label="Unit" value={w.unit} onChange={v => set('unit', v)} options={(Object.keys(UNITS_SEC) as (keyof typeof UNITS_SEC)[]).map(u => ({ v:u, t:u }))} />
          <Row><Slider label="requests_per_unit" min={1} max={20} value={w.perUnit} onChange={v => set('perUnit', v)} show={`${w.perUnit}`} />
            <Slider label={`Attempts in one ${w.unit}`} min={0} max={20} value={w.attempts} onChange={v => set('attempts', v)} show={`${w.attempts}`} /></Row>
          <Line1 tone={rej ? 'bad' : 'good'}>{ok} allowed, {rej} rejected with 429. {alive('rw') ? '' : 'Workers are down: this edit would not reach the cache until they return.'}</Line1>
        </div>
      </div>,
      metrics:[{ k:'Rule allows', v:`${w.perUnit} per ${w.unit}` }, { k:'Attempts rejected', v:`${rej}`, tone: rej ? 'bad' : 'good' }, rejMetric(a)],
      note:`Rule format and both examples from Lyft [12], book p.14. ${ruleNote}`,
    };
  }

  case 'rl-headers': {
    const L = CH4.lyftLoginsPerMin, d = w.hd; const last = d.reqs[d.reqs.length - 1]; const a = steady();
    const send = () => { const q = fixedWindowSend(d.reqs, d.clock, L, 60); set('hd', { clock:d.clock + 1, reqs:[...d.reqs, q] }); };
    return { admitted:a, hot: last && !last.ok ? ['drop'] : hotIf(a), focus: last && !last.ok ? ['drop'] : undefined,
      panel: <div className="space-y-3">
        <Row><span>Login rule: {L} per minute. Clock {clockLabel(1, d.clock)}</span>
          <Btn onClick={send}>Send a login attempt</Btn><Btn onClick={() => set('hd', { ...d, clock:d.clock + 10 })}>Wait 10 s</Btn><Btn onClick={() => set('hd', { clock:0, reqs:[] })}>Reset</Btn></Row>
        {last ? <pre className={`rounded border px-3 py-2 text-xs leading-relaxed ${last.ok ? 'border-line' : 'border-bad'}`}>
{`HTTP/1.1 ${last.ok ? '200 OK' : '429 Too Many Requests'}
X-Ratelimit-Limit: ${L}
X-Ratelimit-Remaining: ${last.remaining}${last.ok ? '' : `\nX-Ratelimit-Retry-After: ${last.retryAfter}`}`}</pre> : <p className="text-muted">Send a request to see the response headers.</p>}
        {last && !last.ok && <Line1 tone="bad">Throttled. Wait {last.retryAfter} s (Retry-After), then try again.</Line1>}
      </div>,
      metrics:[{ k:'Last response', v: last ? (last.ok ? '200' : '429') : 'n/a', tone: last ? (last.ok ? 'good' : 'bad') : undefined }, { k:'Remaining', v: last ? `${last.remaining}` : `${L}` }, rejMetric(a)],
      note:`Headers from book pp.14–15. Login rule from Lyft [12]. Fixed 1-minute windows (an assumption; the book does not fix the algorithm here). ${ruleNote}`,
    };
  }

  case 'rl-detail': {
    const t = trace('detail', DETAIL_STEPS, w, set); const up = alive('redis'); const a = up ? steady() : load;
    const limited = up ? Math.max(0, load - r.rate) : 0; const queueing = w.onLimit === 'queue' && alive('mq');
    const drain = w.qWorkers * MODEL.jobsPerWorker; const grow = queueing ? Math.max(0, limited - drain) : 0; const depth = grow * 60;
    return { focus:t.focus, admitted:a, hot:[...(hotIf(a) ?? []), ...(limited > 0 ? [queueing ? 'mq' : 'drop'] : [])],
      panel: <div className="space-y-3">{t.panel}
        <Row><Seg label="Rate-limited requests" value={w.onLimit} onChange={v => set('onLimit', v)} options={[{ v:'drop', t:'Drop (option 1)' }, { v:'queue', t:'Queue (option 2)' }]} />
          {w.onLimit === 'queue' && <Slider label="Queue workers" min={1} max={40} value={w.qWorkers} onChange={v => set('qWorkers', v)} show={`${w.qWorkers} × ${MODEL.jobsPerWorker}/s`} />}</Row>
        <Line1 tone={limited === 0 ? 'good' : queueing && grow === 0 ? 'good' : 'bad'}>{limited === 0 ? 'Nothing is limited at this traffic.'
          : !queueing ? `${fmtInt(limited)} req/s get 429 and are dropped.${w.onLimit === 'queue' ? ' The queue is offline.' : ''}`
          : grow === 0 ? `${fmtInt(limited)} req/s get 429 and are queued; workers (${fmtInt(drain)}/s) keep up.` : `${fmtInt(limited)} req/s are queued, workers drain ${fmtInt(drain)}/s: the queue grows by ${fmtInt(grow)}/s, ${fmtInt(depth)} after a minute. Add workers.`}</Line1>
      </div>,
      metrics:[offeredMetric, rejMetric(a), ...(queueing ? [{ k:'Queue after 1 min', v:fmtInt(depth), tone:(grow > 0 ? 'bad' : 'good') as 'bad'|'good' }] : [])],
      note:`Figure 4-13 (book p.15). Worker rate MODEL.jobsPerWorker (assumption). ${ruleNote}`,
    };
  }

  case 'rl-race': {
    const k = w.raceStep; const s = k >= 0 ? RACE_TRACE[k] : null; const m = raceModel(w.keyRps, w.raceMode);
    const a = Math.min(load, steady() * (1 + m.wrongPct / 100)); const lockSat = w.raceMode === 'lock' && w.keyRps >= 1000 / (CH4.opsPerCheck * CH4.redisCounterMs) * MODEL.maxUtilization;
    return { admitted:a, hot: lockSat ? ['redis'] : hotIf(a), baseMs: MODEL.baseLatencyMs + m.addedMs, overrides:{ redis:{ label:`Redis: counter = ${s ? s.store : 3}` } },
      focus: s ? (k % 2 === 0 ? ['r1','redis'] : ['r2','redis']) : undefined,
      panel: <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Figure 4-14 steps"><span className="mr-1">Figure 4-14</span>
          {RACE_TRACE.map((_, j) => <Btn key={j} on={k === j} onClick={() => set('raceStep', k === j ? -1 : j)}>{j + 1}</Btn>)}</div>
        <Line1 tone={k === 3 ? 'bad' : undefined}>{s ? `${s.label} Stored: ${s.store}.` : 'Original counter value: 3. Step through two concurrent requests.'}</Line1>
        <Row><Seg label="Strategy" value={w.raceMode} onChange={v => set('raceMode', v)} options={[{ v:'naive', t:'Read, then write' }, { v:'lock', t:'Lock' }, { v:'lua', t:'Lua script [13]' }]} />
          <Slider label="Requests on one key" min={10} max={1500} step={10} value={w.keyRps} onChange={v => set('keyRps', v)} show={`${fmtInt(w.keyRps)}/s`} /></Row>
        <Row><Stat k="Lost updates" v={pct(m.wrongPct, 1)} tone={m.wrongPct > 0 ? 'bad' : 'good'} /><Stat k="Added per request" v={`${roundMs(m.addedMs)} ms`} tone={m.addedMs > 5 ? 'bad' : 'good'} /></Row>
      </div>,
      chartTitle:'As traffic on one key grows: lost updates (%) and added ms',
      chart: <LineChart data={raceSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="rps" fontSize={11} /><YAxis yAxisId="l" fontSize={11} unit="%" /><YAxis yAxisId="r" orientation="right" fontSize={11} unit="ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line yAxisId="l" name="Read, then write: lost updates %" dataKey="naive" stroke={C.bad} dot={false} isAnimationActive={false} />
        <Line yAxisId="r" name="Lock: added ms" dataKey="lock" stroke={C.accent} dot={false} isAnimationActive={false} />
        <Line yAxisId="r" name="Lua script: added ms" dataKey="lua" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[offeredMetric, rejMetric(a), { k:'Over-admitted', v:pct(m.wrongPct, 1), tone: m.wrongPct > 0 ? 'bad' : 'good' }],
      note:'Figure 4-14 (book p.16); Lua [13], sorted sets [8]. Lost updates: chance another request arrives in the read-to-write gap, 1 − e^(−λ·gap), gap = CH4.opsPerCheck × redisCounterMs. Lock: the key serves one holder at a time, modeled with latencyMs(). Assumptions.',
    };
  }

  case 'rl-sync': {
    const mode = alive('redis') ? w.syncMode : 'none'; const m = syncModel(w.limiters, w.overX, mode);
    const a = Math.min(load, steady() * m.got); const series = Array.from({ length: 8 }, (_, k) => ({ n:k + 1, none:syncModel(k + 1, w.overX, 'none').got, central:syncModel(k + 1, w.overX, 'central').got }));
    return { admitted:a, hot:[...(hotIf(a) ?? []), ...(m.overPct > 0 ? ['rl1','rl2'] : [])], baseMs: MODEL.baseLatencyMs + m.addedMs,
      overrides:{ redis:{ label: mode === 'central' ? 'Redis (central counters)' : 'Redis (unused)' } },
      panel: <div className="space-y-3">
        <Row><Seg label="Counters" value={w.syncMode} onChange={v => set('syncMode', v)} options={[{ v:'none', t:'Local, no sync (Figure 4-15)' }, { v:'sticky', t:'Sticky sessions' }, { v:'central', t:'Central Redis (Figure 4-16)' }]} /></Row>
        <Row><Slider label="Rate limiter servers" min={1} max={8} value={w.limiters} onChange={v => set('limiters', v)} show={`${w.limiters}`} />
          <Slider label="Client sends" min={1} max={8} value={w.overX} onChange={v => set('overX', v)} show={`${w.overX}× its limit`} /></Row>
        <Line1 tone={m.overPct > 0 || m.remapPct > 0 ? 'bad' : 'good'}>{m.overPct > 0 ? `Each limiter sees 1/${w.limiters} of the client’s traffic, so the client gets ${fmt(m.got, 1)}× its limit.`
          : mode === 'sticky' ? `Limits hold, but adding a ${w.limiters + 1}th limiter remaps about ${pct(m.remapPct)} of clients (modulo hashing), and their counts restart. Not scalable or flexible.`
          : `One count per client in Redis: the limit holds with any number of limiters, for +${m.addedMs} ms per check.`}</Line1>
      </div>,
      chartTitle:`What a client sending ${w.overX}× its limit gets (× limit)`,
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} label={{ value:'Rate limiter servers', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.limiters} stroke={C.accent} strokeDasharray="3 3" />
        <Line name="No synchronization" dataKey="none" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Centralized Redis" dataKey="central" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[offeredMetric, { k:'Client gets', v:`${fmt(m.got, 1)}× limit`, tone: m.overPct > 0 ? 'bad' : 'good' }],
      note:'Figures 4-15 and 4-16 (book pp.16–17). Requests spread round-robin over limiters (stateless web tier). Remap share n/(n+1) for modulo hashing: see chapter 5. Redis hop CH4.redisCounterMs.',
    };
  }

  case 'rl-perf': {
    const edgeUp = alive('edge') && w.edgeOn; const rtt = edgeUp ? CH4.edgeRttMs : CH4.farRttMs;
    const over = edgeUp ? edgeOverPct(w.edges, w.lagMs, r.windowSec) : 0; const a = Math.min(load, steady() * (1 + over / 100));
    const series = Array.from({ length: 11 }, (_, k) => ({ lag:k * 200, edge: +edgeOverPct(w.edges, k * 200, r.windowSec).toFixed(1), central:0 }));
    return { admitted:a, hot:hotIf(a), baseMs: MODEL.baseLatencyMs + rtt, focus: edgeUp ? ['edge'] : ['far'],
      panel: <div className="space-y-3">
        <Row><Seg label="Check limits at" value={w.edgeOn ? 'edge' : 'far'} onChange={v => set('edgeOn', v === 'edge')} options={[{ v:'edge', t:'Nearest edge' }, { v:'far', t:'One far data center' }]} />
          <Slider label="Edge locations a client hits" min={2} max={10} value={w.edges} onChange={v => set('edges', v)} show={`${w.edges}`} />
          <Slider label="Sync interval" min={0} max={2000} step={50} value={w.lagMs} onChange={v => set('lagMs', v)} show={`${fmtInt(w.lagMs)} ms`} /></Row>
        <Row><Stat k="Round trip to the limiter" v={`${rtt} ms`} tone={edgeUp ? 'good' : 'bad'} /><Stat k="Over the limit while syncing" v={pct(over, 1)} tone={over > 0 ? 'bad' : 'good'} />
          <Stat k="Cloudflare edges (May 2020)" v={`${CH4.cloudflareEdges}`} /></Row>
      </div>,
      chartTitle:`Requests over the limit (%) against sync interval, ${r.windowSec} s window`,
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="lag" fontSize={11} unit="ms" /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.round(w.lagMs / 200) * 200} stroke={C.accent} strokeDasharray="3 3" />
        <Line name={`Edges, eventual consistency (${w.edges} locations)`} dataKey="edge" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name={`Central store (+${CH4.farRttMs} ms far away)`} dataKey="central" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[offeredMetric, rejMetric(a)],
      note:'Book pp.17–18, Figure 4-17 [10], edges [14]. Far round trip 150 ms: chapter 2 Table 2-2 (CA → Netherlands → CA). Edge round trip CH4.edgeRttMs and the over-limit formula (e − 1) × min(lag, window) ÷ window are assumptions.',
    };
  }

  case 'rl-monitor': {
    const pat:Pattern = w.flash ? 'burst' : 'steady'; const off = trafficTrace(load, pat, r.windowSec);
    const chosen = simulate(w.algo, r, off), tb = simulate('token', r, off);
    const data = off.map((o, t) => ({ t, offered:Math.round(o), chosen:Math.round(chosen.rows[t].admitted), token:Math.round(tb.rows[t].admitted) }));
    const pk = Math.max(chosen.peak, 0);
    return { admitted: alive('rl') ? chosen.admittedAvg : 0, hot: pk > apiCap ? ['s1','s2'] : undefined,
      panel: <div className="space-y-3">
        <Row><label className="flex items-center gap-2"><input type="checkbox" checked={w.flash} onChange={e => set('flash', e.target.checked)} />Flash sale (spikes of {CH4.burstX}×)</label></Row>
        <Seg label="Current algorithm" value={w.algo} onChange={v => set('algo', v)} options={ALGOS.map(a => ({ v:a.id, t:a.name }))} />
        <RuleControls w={w} set={set} show={['rate','burst']} />
        <Row><Stat k="Valid requests dropped, current" v={pct(chosen.rejectedPct, 1)} tone={chosen.rejectedPct > 5 ? 'bad' : 'good'} /><Stat k="With token bucket" v={pct(tb.rejectedPct, 1)} tone={tb.rejectedPct > 5 ? 'bad' : 'good'} /></Row>
        <Line1 tone={chosen.rejectedPct > 5 ? 'bad' : 'good'}>{chosen.rejectedPct > 5 ? 'Too strict for this traffic: raise the rate a little, or move to a token bucket with a bucket big enough for the sale.' : 'Few valid requests are dropped: the rule fits this traffic.'}</Line1>
      </div>,
      chartTitle:'To API servers (req/s): current algorithm against token bucket',
      chart: <LineChart data={data}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit="s" /><YAxis fontSize={11} tickFormatter={v => fmtInt(v)} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={apiCap} stroke={C.bad} strokeDasharray="4 4" />
        <Line name="Offered (all valid)" dataKey="offered" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
        <Line name={ALGOS.find(a => a.id === w.algo)!.name} dataKey="chosen" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Token bucket" dataKey="token" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Offered (average)', v:`${fmtInt(chosen.offeredAvg)} req/s` }, { k:'Dropped valid', v:pct(chosen.rejectedPct, 1), tone: chosen.rejectedPct > 5 ? 'bad' : 'good' }],
      note:'Monitoring advice from book p.18. Every offered request counts as valid here (assumption). Spikes: CH4.burstX. simulate() in lib/model.ts.',
    };
  }

  case 'rl-wrapup': {
    const off = trafficTrace(load, 'burst', r.windowSec); const softCap = r.rate * (1 + CH4.softOverPct / 100);
    let over = 0; const data = off.map((o, t) => { const hard = Math.min(o, r.rate); over = o > r.rate ? over + 1 : 0;
      const soft = Math.min(o, over > 0 && over <= CH4.softSeconds ? softCap : r.rate); return { t, offered:Math.round(o), hard:Math.round(hard), soft:Math.round(soft) }; });
    const avg = (k:'hard'|'soft') => data.reduce((s, x) => s + x[k], 0) / data.length; const a = avg(w.hard ? 'hard' : 'soft');
    const peak = Math.max(...data.map(x => w.hard ? x.hard : x.soft));
    return { admitted:a, hot: peak > apiCap ? ['s1','s2'] : undefined,
      panel: <div className="space-y-3">
        <Row><Seg label="Limit" value={w.hard ? 'hard' : 'soft'} onChange={v => set('hard', v === 'hard')} options={[{ v:'hard', t:'Hard' }, { v:'soft', t:`Soft (+${CH4.softOverPct}% for ${CH4.softSeconds} s)` }]} />
          <Slider label="Limit rate" min={500} max={3000} step={100} value={r.rate} onChange={v => set('rule', { ...r, rate:v })} show={`${fmtInt(r.rate)}/s`} /></Row>
        <div className="flex flex-wrap items-center gap-1 text-xs" aria-label="OSI layers">{OSI.map((l, k) => <span key={l} className={`rounded border px-2 py-1 ${k === 6 ? 'border-accent text-accent' : k === 2 ? (alive('ipt') ? 'border-accent text-accent' : 'border-dashed border-bad text-bad') : 'border-line text-muted'}`}>{k + 1} {l}{k === 6 ? ': HTTP limiter' : k === 2 ? ': Iptables' : ''}</span>)}</div>
      </div>,
      chartTitle:'To API servers (req/s) during spikes: hard against soft limit',
      chart: <LineChart data={data}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit="s" /><YAxis fontSize={11} tickFormatter={v => fmtInt(v)} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={apiCap} stroke={C.bad} strokeDasharray="4 4" />
        <Line name="Offered" dataKey="offered" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
        <Line name="Hard limit" dataKey="hard" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Soft limit" dataKey="soft" stroke={C.bad} strokeDasharray="2 2" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Peak to API servers', v:`${fmtInt(peak)} req/s`, tone: peak > apiCap ? 'bad' : 'good' }, { k:'Admitted (average)', v:`${fmtInt(a)} req/s` }],
      note:'Hard and soft limits, layers 7 and 3 (Iptables [15], OSI [16]): book p.19. Soft allowance CH4.softOverPct for CH4.softSeconds (assumption).',
    };
  }

  case 'rl-client': {
    const rs = retrySeries(); const calls = load * (1 - (alive('cc') ? w.cacheHit : 0) / 100); const a = admittedSteady(calls, r.rate, true);
    return { admitted:a, hot:hotIf(a),
      panel: <div className="space-y-3">
        <Row><Slider label="Client cache hit rate" min={0} max={95} step={5} value={w.cacheHit} onChange={v => set('cacheHit', v)} show={pct(w.cacheHit)} />
          <Stat k="Calls to the API" v={`${fmtInt(calls)}/s`} /><Stat k="Throttled" v={`${fmtInt(Math.max(0, calls - r.rate))}/s`} tone={calls > r.rate ? 'bad' : 'good'} /></Row>
        <Row><Stat k="Retry every second" v={`${rs.wasted.immediate} wasted, success at ${rs.successAt.immediate} s`} tone="bad" />
          <Stat k="Exponential back-off" v={`${rs.wasted.backoff} wasted, success at ${rs.successAt.backoff} s`} />
          <Stat k="Honor Retry-After" v={`${rs.wasted.honor} wasted, success at ${rs.successAt.honor} s`} tone="good" /></Row>
      </div>,
      chartTitle:`Requests sent after a 429 with Retry-After ${CH4.retryAfterSec} s (cumulative)`,
      chart: <LineChart data={rs.series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit="s" /><YAxis fontSize={11} allowDecimals={false} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={CH4.retryAfterSec} stroke={C.muted} strokeDasharray="3 3" />
        <Line name="Retry every second" dataKey="immediate" stroke={C.bad} type="stepAfter" dot={false} isAnimationActive={false} />
        <Line name="Exponential back-off" dataKey="backoff" stroke={C.accent} type="stepAfter" dot={false} isAnimationActive={false} />
        <Line name="Honor Retry-After" dataKey="honor" stroke={C.good} type="stepAfter" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[offeredMetric, { k:'Reach the limiter', v:`${fmtInt(calls)} req/s` }],
      note:`Client best practices from book p.19; Retry-After header from p.14. Assumptions: CH4.retryAfterSec, back-off 1, 2, 4, 8… s. ${ruleNote}`,
    };
  }

  case 'rl-recap': {
    const off = trafficTrace(load, 'edge', r.windowSec); const sims = ALGOS.map(a => ({ ...a, s:simulate(a.id, r, off) })); const a = alive('redis') ? steady() : load;
    return { admitted:a, hot:hotIf(a),
      panel: <div className="max-w-3xl space-y-1 text-xs">
        <Line1>Rule {fmtInt(r.rate)} req/s, {r.windowSec} s window, bucket {fmtInt(r.burst)}, at {fmtInt(load)} req/s with window-edge spikes:</Line1>
        {sims.map(x => <Line1 key={x.id} tone={x.s.windowRatio > 1.001 || x.s.peak > apiCap ? 'bad' : 'good'}>{x.name}: {pct(x.s.rejectedPct, 1)} rejected, peak {fmtInt(x.s.peak)} req/s, {fmt(x.s.windowRatio, 2)}× the window limit, {fmtBytes(stateBytes(x.s.memItems))} per client.</Line1>)}
        <Line1>Redis check {CH4.redisCounterMs} ms against {CH4.diskCounterMs} ms on disk; edge {CH4.edgeRttMs} ms against {CH4.farRttMs} ms far away.</Line1>
      </div>,
      metrics:[offeredMetric, rejMetric(a)],
      note:'Recap numbers use RL_DEFAULTS and CH4 in lib/model.ts.',
    };
  }

  default: return null;
  }
}
