'use client';
// Chapter 3 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import type { Extra } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import { SIGNALS, QA_ITEMS, BLUEPRINT_DRILLS, DOS_DRILLS, TRACES, TOPICS, TIMEPLAN, type Drill } from '@/content/chapter3';
import {
  MODEL, CH3, FEED_DEFAULTS, feedEstimate, feedPeakRps, reworkRisk, clarifySeries, overEngSeries, feedReadSeries, signalCurve,
  fanoutQueue, readPath, cacheDbSeries, tierLoads, dbScale, dbScaleSeries, dbLoadAfterCache, fmt, fmtInt, fmtBytes, type FeedInput,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

export type W3 = {
  ticks:string[]; asked:number[]; qn:number; picks:Record<string, number>; step:Record<string, number>;
  friends:number; workers:number; cdn:number; topics:string[]; plan:number[]; session:number;
  feed:FeedInput; dauIx:number; mode:'capacity'|'cost';
};
export const W3_0: W3 = {
  ticks:[], asked:[], qn:0, picks:{}, step:{},
  friends:CH3.avgFriends, workers:CH3.defaultWorkers, cdn:90, topics:[], plan:TIMEPLAN.map(t => t.def), session:CH3.sessionMinutes[0],
  feed:FEED_DEFAULTS, dauIx:CH3.dauStopsM.indexOf(10), mode:'capacity',
};

type Set = <K extends keyof W3>(k:K, v:W3[K]) => void;
type Args = { extra:Extra; w:W3; set:Set; dead:string[]; hit:number; setHit:(v:number) => void; load:number; setLoad:(v:number) => void; loadMax:number };

// ---------- Small UI primitives, styled like chapter 1 and 2 controls ----------

function Slider({ label, min, max, step = 1, value, onChange, show }: { label:string; min:number; max:number; step?:number; value:number; onChange:(v:number) => void; show:string }) {
  return <label className="flex items-center gap-3">{label} <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} className="accent-[#2f5d7c]" /><span className="min-w-16 tabular-nums">{show}</span></label>;
}
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Bar1 = ({ pct, tone = 'accent' }: { pct:number; tone?:'accent'|'bad'|'good' }) =>
  <div className="h-1.5 w-full rounded bg-line"><div className={`h-1.5 rounded ${tone === 'bad' ? 'bg-bad' : tone === 'good' ? 'bg-good' : 'bg-accent'}`} style={{ width:`${Math.max(1, Math.min(100, pct))}%` }} /></div>;
const Btn = ({ children, onClick, on, tone }: { children:ReactNode; onClick:() => void; on?:boolean; tone?:'good'|'bad' }) =>
  <button onClick={onClick} aria-pressed={on} className={`rounded border px-2.5 py-1 text-xs ${on ? (tone === 'good' ? 'border-good bg-good/10 text-good' : tone === 'bad' ? 'border-bad bg-bad/10 text-bad' : 'border-accent bg-accent/10 text-accent') : 'border-line hover:border-accent'}`}>{children}</button>;
const Stat = ({ k, v, tone }: { k:string; v:ReactNode; tone?:'good'|'bad' }) =>
  <div><span className="text-muted">{k} </span><b className={`tabular-nums ${tone === 'good' ? 'text-good' : tone === 'bad' ? 'text-bad' : ''}`}>{v}</b></div>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const pct = (x:number) => `${Math.round(x * 100)}%`;

/** Step-through of a concrete use case. Returns the panel and the nodes to highlight. */
function trace(id:string, w:W3, set:Set) {
  const steps = TRACES[id]; const k = Math.min(w.step[id] ?? -1, steps.length - 1);
  const go = (v:number) => set('step', { ...w.step, [id]:v });
  return {
    focus: k >= 0 ? steps[k].nodes : undefined,
    panel: <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Use case steps"><span className="mr-1">Walk the use case</span>
        {steps.map((_, j) => <button key={j} onClick={() => go(k === j ? -1 : j)} aria-pressed={k === j} aria-label={`Step ${j + 1}`}
          className={`h-7 min-w-7 rounded border px-2 text-xs ${k === j ? 'border-accent bg-accent text-white' : 'border-line hover:border-accent'}`}>{j + 1}</button>)}
        <button onClick={() => go(k + 1 >= steps.length ? -1 : k + 1)} className="ml-1 rounded border border-line px-2.5 py-1 text-xs hover:border-accent">{k + 1 >= steps.length ? 'Reset' : 'Next step'}</button>
      </div>
      <Line1>{k >= 0 ? steps[k].label : 'Pick a step to highlight the components it touches.'}</Line1>
    </div>,
  };
}

/** Do/don't choices with feedback. */
function drills(id:string, items:Drill[], w:W3, set:Set) {
  const got = items.filter((d, k) => { const p = w.picks[`${id}${k}`]; return p !== undefined && d.options[p].good; }).length;
  const answered = items.filter((_, k) => w.picks[`${id}${k}`] !== undefined).length;
  return { got, answered, panel: <div className="space-y-3">
    {items.map((d, k) => { const key = `${id}${k}`; const p = w.picks[key];
      return <div key={key}><p>{d.prompt}</p>
        <div className="mt-1 flex flex-wrap gap-2">{d.options.map((o, j) => <Btn key={j} on={p === j} tone={o.good ? 'good' : 'bad'} onClick={() => set('picks', { ...w.picks, [key]:j })}>{o.label}</Btn>)}</div>
        {p !== undefined && <div className="mt-1"><Line1 tone={d.options[p].good ? 'good' : 'bad'}>{d.options[p].result}</Line1></div>}
      </div>; })}
  </div> };
}

export function chapter3Sandbox({ extra, w, set, dead, hit, setHit, load, setLoad, loadMax }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);
  const toTraffic = (rps:number) => setLoad(Math.min(loadMax, Math.max(100, Math.ceil(rps / 100) * 100)));

  switch (extra) {
  case 'signals': {
    const goods = SIGNALS.filter(x => x.good), reds = SIGNALS.filter(x => !x.good);
    const g = goods.filter(x => w.ticks.includes(x.label)).length, r = reds.filter(x => w.ticks.includes(x.label)).length;
    const [verdict, tone] = r > 0 ? ['Red flag noted, whatever else goes well', 'bad' as const]
      : g >= CH3.strongSignalCount ? ['Strong, conclusive signal', 'good' as const] : ['Inconclusive: not enough signal yet', undefined];
    const box = (list:typeof SIGNALS, title:string, bad:boolean) => <div><div className={`mb-1 ${bad ? 'text-bad' : 'text-muted'}`}>{title}</div>
      {list.map(x => <label key={x.label} className="flex items-center gap-2"><input type="checkbox" checked={w.ticks.includes(x.label)} onChange={() => set('ticks', flip(w.ticks, x.label))} />{x.label}</label>)}</div>;
    return {
      panel: <div className="space-y-3">
        <p>Tick what the candidate shows during the session.</p>
        <div className="grid gap-4 sm:grid-cols-2">{box(goods, 'Signals the interviewer looks for', false)}{box(reds, 'Red flags', true)}</div>
        <div className="max-w-md space-y-1"><Bar1 pct={g / goods.length * 100} tone={r ? 'bad' : g >= CH3.strongSignalCount ? 'good' : 'accent'} />
          <Line1 tone={tone}>{verdict}: {g} of {goods.length} signals, {r} red flag{r === 1 ? '' : 's'}.</Line1></div>
      </div>,
      chartTitle:'Over-engineering: monthly upkeep (relative) compounds',
      chart: <LineChart data={overEngSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="month" fontSize={11} label={{ value:'Months after launch', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name={`Right-sized (${CH3.rightSizedComponents} components)`} dataKey="right" stroke={C.good} dot={false} isAnimationActive={false} />
        <Line name={`Over-engineered (${CH3.overEngComponents} components)`} dataKey="over" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Evaluation', v: r ? 'Red flag' : g >= CH3.strongSignalCount ? 'Conclusive' : 'Inconclusive', tone: r ? 'bad' : g >= CH3.strongSignalCount ? 'good' : undefined }],
      note:'Assumptions: CH3.strongSignalCount, rightSizedComponents, overEngComponents, rightSizedGrowth, overEngGrowth.',
    };
  }

  case 'steps': {
    const done = [1, 2, 3, 4].filter(k => alive(`st${k}`)).length;
    return {
      panel: <div className="grid max-w-3xl grid-cols-4 gap-2 text-xs">
        {TIMEPLAN.map((t, k) => { const on = alive(`st${k + 1}`);
          return <div key={t.label} className={`rounded border p-2 ${on ? 'border-line' : 'border-dashed border-bad text-bad'}`}>
            <div className="font-medium">{t.label}</div><div className="text-muted">{t.min}–{t.max} min of 45</div>{!on && <div>Skipped</div>}</div>; })}
      </div>,
      metrics:[{ k:'Steps covered', v:`${done} of 4`, tone: done === 4 ? 'good' : 'bad' }],
      note:'Time ranges from book p.9.',
    };
  }

  case 'clarify': {
    const risk = reworkRisk(w.qn), r0 = reworkRisk(0), mins = w.qn * CH3.minutesPerQuestion;
    return {
      panel: <div className="space-y-3">
        <Row><Slider label="Questions asked before designing" min={0} max={CH3.openQuestions} value={w.qn} onChange={v => set('qn', v)} show={`${w.qn} of ${CH3.openQuestions}`} /></Row>
        <Row><Stat k="Minutes spent asking" v={fmt(mins)} tone={mins > 10 ? 'bad' : undefined} /><Stat k="Chance the design misses a requirement" v={pct(risk)} tone={risk > 0.3 ? 'bad' : 'good'} /><Stat k="Jimmy, answering at once" v={pct(r0)} tone="bad" /></Row>
        <Line1 tone={w.qn === 0 ? 'bad' : undefined}>{w.qn === 0 ? 'Jimmy’s approach: first to answer, most likely to build the wrong system.' : `${CH3.openQuestions - w.qn} requirement${CH3.openQuestions - w.qn === 1 ? '' : 's'} still unknown: ask, or write an assumption on the whiteboard.`}</Line1>
      </div>,
      chartTitle:'Expected minutes spent designing the right system, 45-minute session',
      chart: <LineChart data={clarifySeries(w.qn)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} label={{ value:'Minutes into the interview', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name={`Clarify first (${w.qn} questions)`} dataKey="clarify" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="Answer at once (Jimmy)" dataKey="jimmy" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Miss risk', v:pct(risk), tone: risk > 0.3 ? 'bad' : 'good' }],
      note:'Assumptions: CH3.openQuestions (book pp.2–3), pChangePerUnknown, minutesPerQuestion. Session length from book p.9.',
    };
  }

  case 'scope': {
    const peak = feedPeakRps(CH3.newsFeedDau); const dauAsked = QA_ITEMS.some((x, k) => x.dau && w.asked.includes(k));
    return {
      panel: <div className="space-y-2">
        {QA_ITEMS.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2">
            <Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div>{x.q} {on ? <b>{x.a}</b> : <span className="text-muted">Not asked yet: you must {x.assume}.</span>}</div></div>; })}
        {dauAsked && <Line1>10 million DAU works out to about <b>{fmtInt(peak)} req/s</b> at peak (modeled), well past one box.{' '}
          <button onClick={() => toTraffic(peak)} className="rounded border border-line px-2 py-0.5 text-xs hover:border-accent">Set traffic to this peak</button></Line1>}
      </div>,
      metrics:[{ k:'Asked', v:`${w.asked.length} of ${QA_ITEMS.length}`, tone: w.asked.length === QA_ITEMS.length ? 'good' : undefined },
        { k:'Assumptions to write down', v:`${QA_ITEMS.length - w.asked.length}`, tone: w.asked.length < QA_ITEMS.length ? 'bad' : 'good' }],
      note:'Answers from book p.3. Peak: DAU × (CH3.feedViewsPerUserPerDay + postsPerUserPerDay) ÷ 86,400 × MODEL.peakFactor.',
    };
  }

  case 'blueprint': {
    const d = drills('bp', BLUEPRINT_DRILLS, w, set); const dbLoad = dbLoadAfterCache(load, hit, alive('cache'));
    return {
      panel: <div className="space-y-3">
        <Row><Slider label="Cache hit rate" min={0} max={99} value={hit} onChange={setHit} show={`${hit}%`} /></Row>
        {d.panel}
      </div>,
      metrics:[{ k:'Data store load', v:`${fmtInt(dbLoad)} q/s`, tone: dbLoad > MODEL.dbQpsPerNode ? 'bad' : undefined },
        { k:'Judgment calls', v:`${d.got} of ${BLUEPRINT_DRILLS.length}`, tone: d.answered && d.got === d.answered ? 'good' : d.answered ? 'bad' : undefined }],
      note:'Data store capacity: MODEL.dbQpsPerNode (assumption).',
    };
  }

  case 'sizing': {
    const f = w.feed; const est = feedEstimate(f); const setF = <K extends keyof FeedInput>(k:K, v:FeedInput[K]) => set('feed', { ...f, [k]:v });
    const row = (k:string, v:ReactNode, how:string) => <div className="grid grid-cols-[170px_110px_1fr] gap-3 border-b border-line py-1 last:border-0"><span className="text-muted">{k}</span><b className="tabular-nums">{v}</b><span className="text-muted">{how}</span></div>;
    return {
      panel: <div className="space-y-3">
        <Row>
          <Slider label="DAU" min={1} max={50} value={f.dau / 1e6} onChange={v => setF('dau', v * 1e6)} show={`${f.dau / 1e6}M`} />
          <Slider label="Feed views per user per day" min={1} max={40} value={f.views} onChange={v => setF('views', v)} show={`${f.views}`} />
          <Slider label="Posts per user per day" min={1} max={10} value={f.posts} onChange={v => setF('posts', v)} show={`${f.posts}`} />
          <Slider label="Average friends" min={50} max={CH3.maxFriends} step={50} value={f.friends} onChange={v => setF('friends', v)} show={`${fmtInt(f.friends)}`} />
          <Slider label="Peak factor" min={1} max={5} value={f.peakX} onChange={v => setF('peakX', v)} show={`${f.peakX}×`} />
          <Slider label="Posts with media" min={0} max={50} value={f.mediaPct} onChange={v => setF('mediaPct', v)} show={`${f.mediaPct}%`} />
          <Slider label="Retention" min={1} max={10} value={f.years} onChange={v => setF('years', v)} show={`${f.years} years`} />
        </Row>
        <div className="max-w-3xl text-xs">
          {row('Feed reads', `${fmtInt(est.readPeak)}/s`, `peak; average ${fmtInt(est.readAvg)}/s = DAU × views ÷ 86,400`)}
          {row('Post writes', `${fmtInt(est.writePeak)}/s`, `peak; average ${fmtInt(est.writeAvg)}/s`)}
          {row('Web servers', est.servers, `peak ${fmtInt(est.peak)} req/s ÷ (${fmtInt(MODEL.rpsPerServer)} × ${MODEL.targetUtilization * 100}%)`)}
          {row('Fanout writes', `${fmtInt(est.fanoutPeak)}/s`, `peak posts × ${fmtInt(f.friends)} friends: why fanout goes through a queue`)}
          {row('Storage', fmtBytes(est.storageTotal), `${fmtBytes(est.textPerDay)} text + ${fmtBytes(est.mediaPerDay)} media per day, ${f.years} years`)}
          {row('Media egress', `${fmtBytes(est.mediaEgressBps)}/s`, `peak, ${CH3.postsPerFeedPage} posts per page: why media goes to a CDN`)}
          {row('News feed cache', fmtBytes(est.feedCacheBytes), `DAU × ${CH3.feedIdsPerUser} ids × ${CH3.bytesPerFeedEntry} bytes`)}
        </div>
        <button onClick={() => toTraffic(est.peak)} className="rounded border border-line px-2.5 py-1 text-xs hover:border-accent">Send peak QPS to the traffic slider</button>
        {est.peak > loadMax && <span className="ml-3 text-xs text-bad">Peak exceeds the slider’s {fmtInt(loadMax)} req/s; the sandbox shows the top of the range.</span>}
      </div>,
      metrics:[{ k:'Peak QPS', v:fmtInt(est.peak) }, { k:'Servers needed', v:`${est.servers}` }],
      note:'Book p.3: 10M DAU, 5,000 friends. Chapter 2: peakFactor, post id and text bytes, media size. Assumptions: CH3.feedViewsPerUserPerDay, postsPerUserPerDay, avgFriends, postsPerFeedPage, feedIdsPerUser, bytesPerFeedEntry; servers at MODEL.targetUtilization.',
    };
  }

  case 'publish': {
    const t = trace('publish', w, set); const writes = alive('fs') && alive('fc') ? load * w.friends : 0;
    return { focus:t.focus,
      panel: <div className="space-y-3">{t.panel}
        <Row><Slider label="Average friends" min={50} max={CH3.maxFriends} step={50} value={w.friends} onChange={v => set('friends', v)} show={fmtInt(w.friends)} /></Row></div>,
      metrics:[{ k:'Posts saved', v: alive('ps') && alive('pdb') ? `${fmtInt(load)}/s` : '0/s', tone: alive('ps') && alive('pdb') ? undefined : 'bad' },
        { k:'News feed cache writes', v:`${fmtInt(writes)}/s`, tone: writes > CH3.cacheOpsPerNode ? 'bad' : undefined }],
      note:'Fanout writes = post requests × CH3 friends. Cache node capacity: CH3.cacheOpsPerNode (assumption).',
    };
  }

  case 'build': {
    const t = trace('build', w, set); const pre = MODEL.baseLatencyMs + CH3.cacheReadMs, agg = Math.round(MODEL.baseLatencyMs + w.friends * CH3.perFriendFetchMs);
    return { focus:t.focus,
      panel: <div className="space-y-3">{t.panel}
        <Row><Slider label="Friends" min={50} max={CH3.maxFriends} step={50} value={w.friends} onChange={v => set('friends', v)} show={fmtInt(w.friends)} />
          <Stat k="Precomputed" v={`${pre} ms`} tone="good" /><Stat k="Aggregate on read" v={`${agg} ms`} tone={agg > pre * 2 ? 'bad' : undefined} /></Row></div>,
      chartTitle:'Feed read latency (ms, unloaded) against friend count',
      chart: <LineChart data={feedReadSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="friends" fontSize={11} /><YAxis fontSize={11} unit="ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Precomputed feed cache" dataKey="pre" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="Aggregate friends’ posts on read" dataKey="agg" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Feed read', v: alive('fc') && alive('nfs') ? `${pre} ms + queueing` : 'unavailable', tone: alive('fc') && alive('nfs') ? undefined : 'bad' }],
      note:'Assumptions: CH3.cacheReadMs, perFriendFetchMs. 5,000-friend maximum from book p.3.',
    };
  }

  case 'focus': {
    const chosen = TOPICS.filter(t => w.topics.includes(t.label)); const used = chosen.reduce((a, t) => a + t.minutes, 0); const sig = chosen.reduce((a, t) => a + t.signal, 0);
    const over = used > CH3.deepDiveBudgetMin;
    const good = TOPICS.filter(t => !t.trap).sort((a, b) => b.signal / b.minutes - a.signal / a.minutes); const trap = TOPICS.filter(t => t.trap);
    const focused = signalCurve([...good, ...trap]), rabbit = signalCurve([...trap, ...good]);
    return { focus: chosen.length ? chosen.flatMap(t => t.nodes) : undefined, hot: chosen.some(t => t.trap) ? ['nfs'] : undefined,
      panel: <div className="space-y-3">
        <p>Pick what to dive into. You have up to {CH3.deepDiveBudgetMin} minutes.</p>
        <div className="space-y-1">{TOPICS.map(t => <label key={t.label} className="flex items-center gap-2"><input type="checkbox" checked={w.topics.includes(t.label)} onChange={() => set('topics', flip(w.topics, t.label))} />
          <span className={t.trap && w.topics.includes(t.label) ? 'text-bad' : ''}>{t.label}</span><span className="text-xs text-muted">{t.minutes} min · signal {t.signal}</span></label>)}</div>
        <div className="max-w-md space-y-1"><Bar1 pct={used / CH3.deepDiveBudgetMin * 100} tone={over ? 'bad' : 'accent'} />
          <Line1 tone={over ? 'bad' : undefined}>{used} of {CH3.deepDiveBudgetMin} minutes, signal {sig}. {chosen.some(t => t.trap) ? 'EdgeRank in detail costs precious time and proves little about scalable design.' : over ? 'Over budget: drop a topic.' : ''}</Line1></div>
      </div>,
      chartTitle:'Signal gained over the deep dive (relative)',
      chart: <LineChart data={focused.map((v, t) => ({ t, focused:v, rabbit:rabbit[t] }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} label={{ value:'Minutes', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Most important components first" dataKey="focused" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="EdgeRank rabbit hole first" dataKey="rabbit" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Deep-dive time', v:`${used} min`, tone: over ? 'bad' : undefined }, { k:'Signal', v:`${sig}` }],
      note:'Budget CH3.deepDiveBudgetMin from book p.9. Topic minutes and signal are assumptions (content/chapter3.ts).',
    };
  }

  case 'fanout': {
    const t = trace('fanout', w, set); const qUp = alive('q') && alive('fs') && alive('gdb');
    const q = fanoutQueue(qUp ? load : 0, w.workers, w.friends, alive('fw') && alive('fc'));
    const growing = qUp && q.backlog > 0;
    return { focus:t.focus, hot: growing ? ['q'] : undefined,
      panel: <div className="space-y-3">{t.panel}
        <Row>
          <Slider label="Average friends" min={50} max={CH3.maxFriends} step={50} value={w.friends} onChange={v => set('friends', v)} show={fmtInt(w.friends)} />
          <Slider label="Fanout workers" min={1} max={40} value={w.workers} onChange={v => set('workers', v)} show={`${w.workers}`} />
        </Row>
        <Row>
          <Stat k="Feed cache writes" v={`${fmtInt(q.writesPerSec)}/s`} />
          <Stat k="Each worker" v={`${fmt(q.perWorker, 0)} jobs/s`} />
          <Stat k="Workers needed" v={`${q.needed}`} tone={w.workers >= q.needed ? 'good' : 'bad'} />
        </Row>
        <Line1 tone={!qUp ? 'bad' : growing ? 'bad' : 'good'}>{!qUp ? 'Fanout is stopped upstream: no jobs are queued, so friends’ feeds go stale.'
          : q.drain === 0 ? `Workers are offline: the queue grows by ${fmtInt(load)} jobs every second and drains when they return.`
          : growing ? `During a ${CH3.queueBurstSeconds} s burst the queue reaches ${fmtInt(q.backlog)} jobs, then drains in ${isFinite(q.drainSec) ? `${fmt(q.drainSec, 0)} s` : 'never at this worker count'}. Add workers.`
          : 'Workers keep up: the queue stays empty.'}</Line1>
      </div>,
      chartTitle:`Queue depth: ${CH3.queueBurstSeconds} s burst, then ${CH3.afterBurstShare * 100}% traffic`,
      chart: <LineChart data={q.series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit="s" /><YAxis fontSize={11} tickFormatter={v => fmtInt(v)} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={CH3.queueBurstSeconds} stroke={C.muted} strokeDasharray="3 3" />
        <Line name={`${w.workers} workers`} dataKey="chosen" stroke={growing ? C.bad : C.accent} dot={false} isAnimationActive={false} /><Line name={`${q.needed} workers (needed)`} dataKey="ideal" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Queue after burst', v:`${fmtInt(q.backlog)} jobs`, tone: growing ? 'bad' : 'good' }, { k:'Drain time', v: q.backlog === 0 ? '0 s' : isFinite(q.drainSec) ? `${fmt(q.drainSec, 0)} s` : 'never', tone: growing ? 'bad' : 'good' }],
      note:'Assumptions: CH3.workerWritesPerSec, queueBurstSeconds, afterBurstShare. Traffic here = post requests/s.',
    };
  }

  case 'retrieve': {
    const t = trace('retrieve', w, set); const r = readPath(load, hit, w.cdn, alive); const cap = MODEL.dbQpsPerNode;
    return { focus:t.focus, hot:[...(r.postDb > cap ? ['pdb'] : []), ...(r.userDb > cap ? ['udb'] : [])],
      panel: <div className="space-y-3">{t.panel}
        <Row>
          <Slider label="User and post cache hit rate" min={0} max={99} value={hit} onChange={setHit} show={`${hit}%`} />
          <Slider label="CDN hit rate" min={0} max={99} value={w.cdn} onChange={v => set('cdn', v)} show={`${w.cdn}%`} />
        </Row>
        <div className="grid max-w-2xl gap-2 text-xs sm:grid-cols-2">
          {[['Post DB', r.postDb], ['User DB', r.userDb]].map(([k, v]) => <div key={k as string}>
            <div className="mb-1 flex justify-between"><span>{k}</span><span className="tabular-nums">{fmtInt(v as number)} of {fmtInt(cap)} q/s</span></div>
            <Bar1 pct={(v as number) / cap * 100} tone={(v as number) > cap ? 'bad' : 'accent'} /></div>)}
        </div>
      </div>,
      chartTitle:'Post DB load against feed traffic (q/s)',
      chart: <LineChart data={cacheDbSeries(alive('pc') ? hit : 0)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="load" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.round(load / 500) * 500} stroke={C.accent} strokeDasharray="3 3" />
        <Line name="Without cache" dataKey="none" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name={`With cache (${alive('pc') ? hit : 0}% hits)`} dataKey="cached" stroke={C.good} dot={false} isAnimationActive={false} />
        <Line name="DB capacity" dataKey="cap" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Post DB load', v:`${fmtInt(r.postDb)} q/s`, tone: r.postDb > cap ? 'bad' : undefined }, { k:'Media from origin', v:`${fmtInt(r.origin)}/s` },
        { k:'Media latency', v:`${r.mediaMs} ms`, tone: r.mediaMs <= CH3.cdnLatencyMs + 20 ? 'good' : 'bad' }],
      note:'CDN 40 ms against origin 120 ms: book ch. 1. Assumptions: MODEL.dbQpsPerNode, CH3.mediaObjectsPerFeedRead.',
    };
  }

  case 'wrapup': {
    const webCap = ['s1','s2'].filter(alive).length * MODEL.rpsPerServer;
    const tiers = tierLoads({ load, webCap, hitPct:hit, friends:w.friends, workers:w.workers, alive });
    const top = tiers.reduce((a, b) => b.util > a.util ? b : a);
    const topics = ['Bottlenecks and improvements','Recap of the design','Error cases: server failure, network loss','Operations: metrics, error logs, rollout','The next scale curve','Refinements with more time'];
    const covered = topics.filter(x => w.ticks.includes(x)).length;
    return { focus: top.nodes, hot: tiers.filter(t => t.util > 1).flatMap(t => t.nodes),
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Cache hit rate" min={0} max={99} value={hit} onChange={setHit} show={`${hit}%`} />
          <Slider label="Average friends" min={50} max={CH3.maxFriends} step={50} value={w.friends} onChange={v => set('friends', v)} show={fmtInt(w.friends)} />
          <Slider label="Fanout workers" min={1} max={40} value={w.workers} onChange={v => set('workers', v)} show={`${w.workers}`} />
        </Row>
        <div className="max-w-2xl space-y-2 text-xs">{tiers.map(t => <div key={t.id}>
          <div className="mb-1 flex justify-between"><span>{t.label}{t.id === top.id && <b className={t.util > 1 ? 'text-bad' : 'text-accent'}> · bottleneck</b>}</span>
            <span className="tabular-nums">{t.cap === 0 ? 'offline' : `${fmtInt(t.load)} of ${fmtInt(t.cap)}/s (${pct(t.util)})`}</span></div>
          <Bar1 pct={t.cap === 0 ? 100 : t.util * 100} tone={t.util > 1 ? 'bad' : 'accent'} /></div>)}</div>
        <div><div className="mb-1 text-muted">Wrap-up topics covered</div>
          <div className="grid gap-1 sm:grid-cols-2">{topics.map(x => <label key={x} className="flex items-center gap-2"><input type="checkbox" checked={w.ticks.includes(x)} onChange={() => set('ticks', flip(w.ticks, x))} />{x}</label>)}</div></div>
      </div>,
      metrics:[{ k:'Bottleneck', v:`${top.label} ${top.cap === 0 ? '(offline)' : pct(top.util)}`, tone: top.util > 1 ? 'bad' : undefined }, { k:'Topics covered', v:`${covered} of ${topics.length}`, tone: covered === topics.length ? 'good' : undefined }],
      note:'Assumptions: CH3.cacheOpsPerNode, workerWritesPerSec, feed view and post rates; MODEL.dbQpsPerNode.',
    };
  }

  case 'curve': {
    const dau = CH3.dauStopsM[w.dauIx] * 1e6; const d = dbScale(dau, alive('cache') ? hit : 0); const web = d.f.servers;
    return { hot: d.upFits ? undefined : ['sh0','sh1','sh2','sh3'],
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Daily active users" min={0} max={CH3.dauStopsM.length - 1} value={w.dauIx} onChange={v => set('dauIx', v)} show={`${CH3.dauStopsM[w.dauIx]}M`} />
          <Slider label="Cache hit rate" min={0} max={99} value={hit} onChange={setHit} show={`${hit}%`} />
          <div className="flex items-center gap-2" role="group" aria-label="Chart compares"><span>Compare</span>
            <Btn on={w.mode === 'capacity'} onClick={() => set('mode', 'capacity')}>Capacity</Btn><Btn on={w.mode === 'cost'} onClick={() => set('mode', 'cost')}>Cost</Btn></div>
        </Row>
        <Row><Stat k="Peak QPS" v={fmtInt(d.f.peak)} /><Stat k="Web servers" v={web} /><Stat k="Database demand" v={`${fmtInt(d.demand)} q/s`} /></Row>
        <div className="grid max-w-3xl gap-4 text-xs sm:grid-cols-2">
          <div><div className="mb-1">Scale up: one bigger machine</div>
            <div className="h-14 w-24 rounded border border-line p-1"><div className={`h-full rounded ${d.upFits ? 'bg-accent/70' : 'bg-bad/70'}`} style={{ width:`${Math.min(100, d.units / MODEL.maxScaleUpFactor * 100)}%` }} /></div>
            <Line1 tone={d.upFits ? undefined : 'bad'}>{d.upFits ? `A ${d.units}× machine, relative cost ${d.upCost}. One failure takes the database down.` : `Needs ${d.units}× a standard node; the largest machine is ${MODEL.maxScaleUpFactor}×. Scaling up stops here.`}</Line1></div>
          <div><div className="mb-1">Scale out: shards</div>
            <div className="flex max-w-xs flex-wrap gap-1">{Array.from({ length: Math.min(d.units, 60) }).map((_, k) => <div key={k} className="h-3 w-3 rounded-sm bg-good/70" />)}</div>
            <Line1 tone="good">{d.units} shard{d.units > 1 ? 's' : ''}, relative cost {d.outCost}. Losing one affects 1/{d.units} of users.</Line1></div>
        </div>
        {d.f.peak <= loadMax && <button onClick={() => toTraffic(d.f.peak)} className="rounded border border-line px-2.5 py-1 text-xs hover:border-accent">Send this peak to the traffic slider</button>}
      </div>,
      chartTitle: w.mode === 'capacity' ? 'Database capacity (q/s) against demand' : 'Relative database cost',
      chart: w.mode === 'capacity'
        ? <LineChart data={dbScaleSeries(alive('cache') ? hit : 0)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="dau" fontSize={11} /><YAxis fontSize={11} tickFormatter={v => fmtInt(v)} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
            <ReferenceLine x={`${CH3.dauStopsM[w.dauIx]}M`} stroke={C.accent} strokeDasharray="3 3" />
            <Line name="Demand" dataKey="demand" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Scale up (largest machine)" dataKey="upCap" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Scale out (shards)" dataKey="outCap" stroke={C.good} dot={false} type="stepAfter" isAnimationActive={false} /></LineChart>
        : <LineChart data={dbScaleSeries(alive('cache') ? hit : 0)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="dau" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
            <ReferenceLine x={`${CH3.dauStopsM[w.dauIx]}M`} stroke={C.accent} strokeDasharray="3 3" />
            <Line name="Scale up (ends at the ceiling)" dataKey="upCost" stroke={C.bad} dot={false} connectNulls={false} isAnimationActive={false} /><Line name="Scale out" dataKey="outCost" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Database', v: d.upFits ? `${d.units}× node fits` : `${d.units} shards needed`, tone: d.upFits ? undefined : 'bad' }],
      note:'Assumptions: MODEL.dbQpsPerNode, maxScaleUpFactor, scaleUpCostExponent; CH3 feed rates. Book p.8: “1 million users … 10 million users”.',
    };
  }

  case 'dos': {
    const d = drills('dos', DOS_DRILLS, w, set);
    return { panel:d.panel,
      metrics:[{ k:'Interview moments', v:`${d.got} of ${DOS_DRILLS.length} handled well`, tone: d.answered && d.got === d.answered ? 'good' : d.answered ? 'bad' : undefined }],
      note:'Dos and don’ts from book p.9.' };
  }

  case 'time': {
    const scale = w.session / CH3.sessionMinutes[0]; const total = w.plan.reduce((a, b) => a + b, 0); const over = total > w.session;
    const shades = ['bg-accent','bg-accent/70','bg-accent/45','bg-accent/25'];
    return {
      panel: <div className="space-y-3">
        <div className="flex items-center gap-2" role="group" aria-label="Session length"><span>Session</span>
          {CH3.sessionMinutes.map(m => <Btn key={m} on={w.session === m} onClick={() => set('session', m)}>{m} minutes</Btn>)}</div>
        <Row>{TIMEPLAN.map((t, k) => { const lo = Math.round(t.min * scale), hi = Math.round(t.max * scale), v = w.plan[k];
          return <div key={t.label}><Slider label={t.label} min={0} max={30} value={v} onChange={x => set('plan', w.plan.map((p, j) => j === k ? x : p))} show={`${v} min`} />
            <div className={`text-xs ${v < lo || v > hi ? 'text-bad' : 'text-muted'}`}>Guide {lo}–{hi} min{v < lo ? ': too short' : v > hi ? ': too long' : ''}</div></div>; })}</Row>
        <div className="max-w-3xl">
          <div className="flex h-6 w-full overflow-hidden rounded border border-line" aria-label="Time line">
            {w.plan.map((v, k) => <div key={k} className={`${shades[k]} h-full`} style={{ width:`${v / Math.max(total, w.session) * 100}%` }} title={`${TIMEPLAN[k].label}: ${v} min`} />)}
          </div>
          <div className="mt-1 flex justify-between text-xs text-muted"><span>0</span><span className={over ? 'text-bad' : ''}>{total} of {w.session} min{over ? `: ${total - w.session} min over` : ''}</span></div>
        </div>
      </div>,
      metrics:[{ k:'Planned', v:`${total} of ${w.session} min`, tone: over ? 'bad' : 'good' }, { k:'Deep dive', v:`${w.plan[2]} min` }],
      note:'Ranges from book p.9 for 45 minutes; for 60 minutes they are scaled by 60/45.',
    };
  }

  case 'recap': {
    const est = feedEstimate(FEED_DEFAULTS); const q = fanoutQueue(est.writePeak, w.workers, CH3.avgFriends, true);
    return {
      panel: <div className="max-w-2xl space-y-1 text-xs">
        <Line1>Scope: post and view feed, web and mobile, reverse chronological, 5,000 friends max, 10M DAU, images and videos.</Line1>
        <Line1>Numbers: {fmtInt(est.peak)} req/s peak, {est.servers} web servers, {fmtInt(est.fanoutPeak)} fanout writes/s, {fmtBytes(est.feedCacheBytes)} feed cache.</Line1>
        <Line1>Fanout: {q.needed} workers keep up with peak posts at {fmtInt(CH3.avgFriends)} friends each.</Line1>
        <Line1>Time: 3–10, 10–15, 10–25 and 3–5 minutes of 45.</Line1>
      </div>,
      metrics:[{ k:'Modeled peak', v:`${fmtInt(est.peak)} req/s` }],
      note:'Recap numbers use FEED_DEFAULTS in lib/model.ts.',
    };
  }

  default: return null;
  }
}
