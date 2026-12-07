'use client';
// Chapter 7 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import type { Extra } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import {
  MODEL, CH7, snowCompose, snowDecode, parseId, fmtUtc, overflowMs, timestampYears, snowPerMachinePerSec, layoutStats, tuningSeries,
  uuidDupP, uuidYearsTo50, uuid50Count, uuidSeries, multiMasterSeries, multiMasterLagSec, multiMasterResize, dupPerMs, dupSeries,
  sequenceStats, sequenceSeries, skewMs, skewSeries, optionCapacitySeries, haSeries, haDowntimeSec, downtime, fmt, fmtInt, fmtDuration,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };
const FIG_ID = snowCompose({ ts:CH7.figTimestamp, dc:CH7.figDatacenter, machine:CH7.figMachine, seq:CH7.figSequence }).toString();

type Option = 'mm'|'uu'|'tk'|'sf';
type Epoch = 'unix'|'twitter'|'custom';
export type W7 = {
  db2:boolean; asked:number[]; k:number; k2:number; share:number; uuid:string; uuidExp:number; tickets:1|2;
  tsPick:'fig'|'zero'|'max'; dc:number; mc:number; seq:number; option:Option; dupId:boolean; guard:boolean;
  idText:string; epoch:Epoch; back:number; policy:'refuse'|'keep'; hours:number; seqBits:number; nodeBits:number;
};
export const W7_0: W7 = {
  db2:false, asked:[], k:2, k2:3, share:70, uuid:CH7.exampleUuid, uuidExp:9, tickets:1,
  tsPick:'fig', dc:CH7.figDatacenter, mc:CH7.figMachine, seq:CH7.figSequence, option:'sf', dupId:false, guard:false,
  idText:FIG_ID, epoch:'twitter', back:0, policy:'refuse', hours:0, seqBits:CH7.sequenceBits, nodeBits:CH7.datacenterBits + CH7.machineBits,
};

type Set = <K extends keyof W7>(k:K, v:W7[K]) => void;
type Args = { extra:Extra; w:W7; set:Set; dead:string[]; load:number };

// ---------- Small UI primitives, styled like the chapter 2 and 3 controls ----------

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
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Bar1 = ({ pct, tone = 'accent' }: { pct:number; tone?:'accent'|'bad'|'good' }) =>
  <div className="h-1.5 w-full rounded bg-line"><div className={`h-1.5 rounded ${tone === 'bad' ? 'bg-bad' : tone === 'good' ? 'bg-good' : 'bg-accent'}`} style={{ width:`${Math.max(1, Math.min(100, pct))}%` }} /></div>;
const Stat = ({ k, v, tone }: { k:string; v:ReactNode; tone?:'good'|'bad' }) =>
  <div><span className="text-muted">{k} </span><b className={`tabular-nums ${tone === 'good' ? 'text-good' : tone === 'bad' ? 'text-bad' : ''}`}>{v}</b></div>;
const Btn = ({ children, onClick, on }: { children:ReactNode; onClick:() => void; on?:boolean }) =>
  <button onClick={onClick} aria-pressed={on} className={`rounded border px-2.5 py-1 text-xs ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{children}</button>;
const Mark = ({ ok, children }: { ok:boolean; children?:ReactNode }) => <span className={ok ? 'text-good' : 'text-bad'}>{children ?? (ok ? 'Yes' : 'No')}</span>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const kfmt = (v:number) => v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : `${fmt(v, 3)}`;
const tinySec = (s:number) => s >= 0.001 ? fmtDuration(s) : `${s.toExponential(1)} seconds`;

/** Figure 7-5: the snowflake layout as the book draws it, bit counts above each section. */
function LayoutFigure({ caption }: { caption:string }) {
  const cells = [['1 bit', '0', 1], ['41 bits', 'timestamp', 41], ['5 bits', 'datacenter ID', 5], ['5 bits', 'machine ID', 5], ['12 bits', 'sequence number', 12]] as const;
  return <figure className="max-w-3xl text-xs">
    <div className="flex">{cells.map(([b, , w]) => <div key={b + w} style={{ flexGrow:Math.max(w, 4), flexBasis:0 }} className="min-w-0 px-1 text-center text-muted">{b}</div>)}</div>
    <div className="flex border border-ink/40">{cells.map(([b, label, w]) => <div key={b + w} style={{ flexGrow:Math.max(w, 4), flexBasis:0 }} className="min-w-0 border-l border-ink/40 px-1 py-2 text-center first:border-l-0">{label}</div>)}</div>
    <figcaption className="mt-1 text-muted">{caption}</figcaption>
  </figure>;
}

/** The 64 bits of one snowflake ID, split into the Figure 7-5 sections. */
function BitBar({ id }: { id:bigint }) {
  const d = snowDecode(id);
  const parts = [
    { k:'Sign', bits:d.bits.sign, v:`${d.sign}`, cls:'bg-line' },
    { k:'Timestamp', bits:d.bits.ts, v:fmtInt(d.ts), cls:'bg-accent/15' },
    { k:'Datacenter', bits:d.bits.dc, v:`${d.dc}`, cls:'bg-accent/30' },
    { k:'Machine', bits:d.bits.machine, v:`${d.machine}`, cls:'bg-accent/45' },
    { k:'Sequence', bits:d.bits.seq, v:`${d.seq}`, cls:'bg-accent/10' },
  ];
  return <div className="flex max-w-3xl text-xs" aria-label="64-bit layout">
    {parts.map(p => <div key={p.k} style={{ flexGrow:p.bits.length, flexBasis:0 }} className={`min-w-0 border border-white px-1.5 py-1 ${p.cls}`}>
      <div className="break-all font-mono text-[10px] leading-tight">{p.bits}</div>
      <div className="mt-1 text-muted">{p.k} · {p.bits.length} bit{p.bits.length === 1 ? '' : 's'}</div><b className="tabular-nums">{p.v}</b></div>)}
  </div>;
}

/** Book p.2: the clarifying questions, and which requirement each one settles. */
const QA = [
  { q:'What are the characteristics of unique IDs?', a:'They must be unique and sortable.', req:[0, 3] },
  { q:'For each new record, does the ID go up by 1?', a:'It goes up with time, not necessarily by 1. Evening IDs are larger than morning IDs on the same day.', req:[3] },
  { q:'Do IDs contain only numerical values?', a:'Yes.', req:[1] },
  { q:'What is the ID length requirement?', a:'IDs must fit into 64 bits.', req:[2] },
  { q:'What is the scale of the system?', a:'10,000 IDs per second.', req:[4] },
];
const REQS = ['Unique', 'Numerical values only', 'Fits into 64 bits', 'Ordered by date', 'Over 10,000 IDs per second'];

/** Book Step 2, option by option. Cells: [ok, text]. */
const MATRIX: { req:string; cells:Record<Option, [boolean, string]> }[] = [
  { req:'Unique',                    cells:{ mm:[true,'Yes, while k is fixed'], uu:[true,'Almost surely'], tk:[true,'Yes'], sf:[true,'Yes'] } },
  { req:'Numerical values only',     cells:{ mm:[true,'Yes'], uu:[false,'No: hex text'], tk:[true,'Yes'], sf:[true,'Yes'] } },
  { req:'Fits into 64 bits',         cells:{ mm:[true,'Yes'], uu:[false,'No: 128 bits'], tk:[true,'Yes'], sf:[true,'Yes'] } },
  { req:'Ordered by date',           cells:{ mm:[false,'Not across servers'], uu:[false,'No'], tk:[true,'Yes, with one server'], sf:[true,'Yes, to the ms'] } },
  { req:'Over 10,000 IDs per second (modeled)', cells:{ mm:[false,'At the limit: 2 × 5,000'], uu:[true,'Yes'], tk:[false,'No: 5,000'], sf:[true,'Yes: 4,096,000 per machine'] } },
  { req:'No single point of failure', cells:{ mm:[true,'Yes'], uu:[true,'Yes'], tk:[false,'No'], sf:[true,'Yes'] } },
  { req:'Easy to add servers or data centers', cells:{ mm:[false,'No: renumbering'], uu:[true,'Yes'], tk:[false,'Central server'], sf:[true,'Yes: assign a new machine ID'] } },
];
const OPTIONS: { v:Option; t:string; node:string; baseMs:number }[] = [
  { v:'mm', t:'Multi-master', node:'mm', baseMs:CH7.dbIdMs },
  { v:'uu', t:'UUID', node:'uu', baseMs:CH7.localIdMs },
  { v:'tk', t:'Ticket server', node:'tk', baseMs:CH7.dbIdMs },
  { v:'sf', t:'Snowflake', node:'sf', baseMs:CH7.snowflakeMs },
];

function newUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = Array.from({ length:16 }, () => Math.floor(Math.random() * 256)); b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ---------- The widgets ----------

export function chapter7Sandbox({ extra, w, set, dead, load }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);
  const target = CH7.targetIdsPerSec;

  switch (extra) {
  case 'id-autoinc': {
    const cap = (w.db2 ? 2 : 1) * CH7.autoIncPerSec;
    const rows = CH7.figIds.map((s, k) => { const d = snowDecode(parseId(s)!); const prev = k ? snowDecode(parseId(CH7.figIds[k - 1])!).ms : -Infinity; return { s, d, later: d.ms > prev }; });
    return {
      hide: w.db2 ? [] : ['db2'], baseMs:CH7.dbIdMs,
      kill: w.db2 ? { db1:[false,'MySQL 2 carries everything at half the capacity. Its IDs still overlap MySQL 1’s, because both started at 1.'],
                      db2:[false,'MySQL 1 carries everything at half the capacity. The duplicates already issued stay in the data.'] }
                  : { db1:[true,'The only database is down. No new record can get an ID until it returns.'] },
      panel: <div className="space-y-3">
        <Row><Check label="Add a second database with its own auto_increment" value={w.db2} onChange={v => set('db2', v)} /></Row>
        {w.db2 ? <Line1 tone="bad">MySQL 1 issues 1, 2, 3, 4 … and MySQL 2 also issues 1, 2, 3, 4 … Capacity doubles to {fmtInt(cap)} IDs per second, but every ID now exists twice.</Line1>
          : <Line1 tone={cap < target ? 'bad' : undefined}>One database is modeled at {fmtInt(CH7.autoIncPerSec)} inserts per second, half the {fmtInt(target)} target. A single server is not large enough.</Line1>}
        <table className="w-full max-w-2xl border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Figure 7-1 user_id values, decoded as snowflake IDs (stage 9 shows how).</caption>
          <thead><tr className="border-b border-line text-muted">{['user_id','Created (UTC)','Later than the row above'].map(h => <th key={h} className="px-2 py-1 font-normal">{h}</th>)}</tr></thead>
          <tbody>{rows.map(r => <tr key={r.s} className="border-b border-line last:border-0"><td className="px-2 py-1 tabular-nums">{r.s}</td><td className="px-2 py-1">{fmtUtc(r.d.ms)}</td><td className="px-2 py-1"><Mark ok={r.later} /></td></tr>)}</tbody>
        </table>
      </div>,
      metrics:[{ k:'Meets 10,000 IDs/s', v: cap >= target ? 'Yes' : 'No', tone: cap >= target ? 'good' : 'bad' },
        { k:'Duplicate IDs', v: w.db2 ? 'Every ID' : 'None', tone: w.db2 ? 'bad' : 'good' }],
      note:'Database capacity: CH7.autoIncPerSec (= MODEL.dbQpsPerNode, assumption); base latency CH7.dbIdMs. Decoding uses CH7.twitterEpochMs (book p.5).',
    };
  }

  case 'id-scope': {
    const known = new Set(w.asked.flatMap(k => QA[k].req));
    const baseline = [true, true, true, true, CH7.autoIncPerSec >= target];
    return {
      baseMs:CH7.dbIdMs,
      panel: <div className="space-y-3">
        <div className="space-y-2">{QA.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2">
            <Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div>{x.q} {on ? <b>{x.a}</b> : <span className="text-muted">Not asked yet.</span>}</div></div>; })}</div>
        <table className="w-full max-w-xl border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Requirements found so far, against one auto_increment database</caption>
          <thead><tr className="border-b border-line text-muted"><th className="px-2 py-1 font-normal">Requirement</th><th className="px-2 py-1 font-normal">Single database meets it</th></tr></thead>
          <tbody>{REQS.map((r, k) => <tr key={r} className="border-b border-line last:border-0"><td className="px-2 py-1">{known.has(k) ? r : <span className="text-muted">Unknown: ask, or write an assumption</span>}</td>
            <td className="px-2 py-1">{known.has(k) ? <Mark ok={baseline[k]}>{baseline[k] ? 'Yes' : `No: ${fmtInt(CH7.autoIncPerSec)} per second modeled`}</Mark> : ''}</td></tr>)}</tbody>
        </table>
      </div>,
      metrics:[{ k:'Requirements known', v:`${known.size} of ${REQS.length}`, tone: known.size === REQS.length ? 'good' : undefined }],
      note:'Questions and answers from book p.2. Database capacity: CH7.autoIncPerSec (assumption).',
    };
  }

  case 'id-multimaster': {
    const perServer = CH7.autoIncPerSec, m1Load = load * w.share / 100, lag = multiMasterLagSec(w.share, 10);
    const resize = multiMasterResize(w.k, 5, w.k2, 5); const clashes = resize.reduce((a, r) => a + r.clash.length, 0);
    const seq = (i:number) => `${i}, ${i + w.k}, ${i + 2 * w.k} …`;
    return {
      baseMs:CH7.dbIdMs, hot: alive('m1') && alive('m2') && m1Load > perServer ? ['m1'] : undefined,
      overrides:{ m1:{ label:`MySQL 1 · ${seq(1)}` }, m2:{ label: w.k > 2 ? `MySQL 2–${w.k} · ${seq(2)}` : `MySQL 2 · ${seq(2)}`, cap:(w.k - 1) * perServer } },
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Database servers (k)" min={2} max={5} value={w.k} onChange={v => set('k', v)} show={`${w.k}`} />
          <Slider label="Traffic on MySQL 1" min={50} max={90} value={w.share} onChange={v => set('share', v)} show={`${w.share}%`} />
        </Row>
        <Line1 tone={lag > 0 ? 'bad' : undefined}>{lag > 0 ? <>With k = 2 and {w.share}% of traffic on MySQL 1, the ID MySQL 2 issues at 10 s is smaller than IDs MySQL 1 issued <b>{fmt(lag)} s</b> earlier. IDs no longer go up with time.</>
          : 'With traffic split evenly, the two sequences stay close. Any imbalance breaks the time order.'}</Line1>
        <Row><Slider label={`Change k from ${w.k} to`} min={1} max={6} value={w.k2} onChange={v => set('k2', v)} show={`${w.k2}`} /></Row>
        <div className="grid max-w-3xl gap-1 text-xs sm:grid-cols-2">
          {resize.map(r => <div key={r.server}><span className="text-muted">MySQL {r.server}{r.isNew ? ' (new)' : ''} next: </span>
            {r.next.map((v, j) => <span key={j} className={`tabular-nums ${r.clash.includes(v) ? 'font-medium text-bad' : ''}`}>{v}{j < r.next.length - 1 ? ', ' : ''}</span>)}</div>)}
        </div>
        <Line1 tone={clashes ? 'bad' : undefined}>Each server has issued 5 IDs, covering 1 to {w.k * 5}. {w.k2 === w.k ? 'k is unchanged, so the numbering continues safely.'
          : clashes ? `After the change, ${clashes} of the next IDs (in brick) were already issued.` : 'No clash in the next IDs, but the old interleaving is gone.'}{w.k2 < w.k && ` MySQL ${w.k2 + 1}–${w.k} leave the pool.`}</Line1>
      </div>,
      chartTitle:'IDs issued over time with k = 2',
      chart: <LineChart data={multiMasterSeries(load, w.share)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit="s" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name={`MySQL 1 (${w.share}%)`} dataKey="m1" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name={`MySQL 2 (${100 - w.share}%)`} dataKey="m2" stroke={C.muted} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'MySQL 1 load', v:`${fmtInt(m1Load)}/s`, tone: m1Load > perServer ? 'bad' : undefined }, { k:'Collisions after the change', v:`${clashes}`, tone: clashes ? 'bad' : 'good' }],
      note:'Per-server capacity CH7.autoIncPerSec (assumption). Renumbering follows MySQL auto_increment_increment/offset rules: each server continues at the next value above its maximum that matches its offset.',
    };
  }

  case 'id-uuid': {
    const u = w.uuid, hex = u.replace(/-/g, ''), letters = (hex.match(/[a-f]/g) ?? []).length;
    const rate = 10 ** w.uuidExp, years = uuidYearsTo50(rate);
    const rateName = { 3:'1 thousand', 6:'1 million', 9:'1 billion', 12:'1 trillion' }[w.uuidExp] ?? fmtInt(rate);
    return {
      baseMs:CH7.localIdMs,
      panel: <div className="space-y-3">
        <Row><button onClick={() => set('uuid', newUuid())} className="rounded border border-line px-2.5 py-1 text-xs hover:border-accent">Generate a UUID</button>
          <b className="font-mono tabular-nums">{u}</b>{u === CH7.exampleUuid && <span className="text-xs text-muted">the book’s example</span>}</Row>
        <Row>
          <Stat k="Length" v={`${CH7.uuidBits} bits`} tone="bad" /><Stat k="Hex letters" v={`${letters} of 32`} tone={letters ? 'bad' : undefined} />
          <Stat k="Version" v={hex[12]} /><Stat k="Random bits" v={`${CH7.uuidRandomBits}`} />
        </Row>
        <div className="max-w-md space-y-1"><div className="text-xs text-muted">128 bits against the 64-bit budget</div><Bar1 pct={100} tone="bad" /><Bar1 pct={50} tone="good" /></div>
        <Row><Seg label="Generation rate" value={w.uuidExp} options={[3, 6, 9, 12].map(v => ({ v, t:`10^${v}/s` }))} onChange={v => set('uuidExp', v)} /></Row>
        <Line1>At {rateName} UUIDs per second, the chance of a duplicate reaches 50% after <b>{years >= 1 ? `${fmt(years, 1)} years` : fmtDuration(years * MODEL.daysPerYear * MODEL.secondsPerDay)}</b> ({fmt(uuid50Count() / 1e18, 2)} × 10^18 UUIDs).
          {w.uuidExp === 9 && <> The book’s “about 100 years” gives {fmt(uuidDupP(1e9 * 100 * MODEL.daysPerYear * MODEL.secondsPerDay) * 100, 0)}%.</>}</Line1>
      </div>,
      chartTitle:'Chance of at least one duplicate (%) against years of generation',
      chart: <LineChart data={uuidSeries(rate)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="years" fontSize={11} label={{ value:'Years', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} unit="%" domain={[0, 100]} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={50} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="1 billion per second (book’s quote)" dataKey="quote" stroke={C.muted} dot={false} isAnimationActive={false} /><Line name={`${rateName} per second`} dataKey="yours" stroke={C.accent} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Fits 64 bits', v:'No', tone:'bad' }, { k:'Numeric', v: letters ? 'No' : 'This one, by chance', tone: letters ? 'bad' : undefined }, { k:'Ordered by time', v:'No', tone:'bad' }],
      note:'Birthday bound 1 − e^(−n²/2·2^122) with CH7.uuidRandomBits from [1]. Capacity CH7.uuidPerSecPerServer and latency CH7.localIdMs are assumptions.',
    };
  }

  case 'id-ticket': {
    const two = w.tickets === 2, cap = (two ? 2 : 1) * CH7.autoIncPerSec;
    const up = [alive('t1'), two && alive('t2')];
    const ids = up[0] && up[1] ? '1, 2, 3, 4, 5, 6 …' : up[0] ? (two ? '1, 3, 5, 7 … (odd only)' : '1, 2, 3, 4 …') : up[1] ? '2, 4, 6, 8 … (even only)' : 'none';
    const series = Array.from({ length: 11 }, (_, k) => { const x = k * 2000; return { load:x, one:Math.min(x, CH7.autoIncPerSec), two:Math.min(x, 2 * CH7.autoIncPerSec) }; });
    return {
      baseMs:CH7.dbIdMs, hide: two ? [] : ['t2'], overrides: two ? { t1:{ label:'Ticket server 1 (odd)' } } : undefined,
      kill: two ? { t1:[false,'Ticket server 2 keeps issuing even IDs at half the capacity. Odd IDs stop, and server 2 drifts ahead.'], t2:[false,'Ticket server 1 keeps issuing odd IDs at half the capacity. Even IDs stop, and server 1 drifts ahead.'] }
                : { t1:[true,'The only ticket server is down. Every system that needs an ID fails until it returns. Run a second server.'] },
      panel: <div className="space-y-3">
        <Row><Seg label="Ticket servers" value={w.tickets} options={[{ v:1 as const, t:'One' }, { v:2 as const, t:'Two, odd and even (Flickr)' }]} onChange={v => set('tickets', v)} /></Row>
        <div className="max-w-2xl rounded border border-line bg-paper px-3 py-2 font-mono text-xs leading-relaxed">
          <div>REPLACE INTO Tickets64 (stub) VALUES (&apos;a&apos;);</div><div>SELECT LAST_INSERT_ID();</div>
          {two && <div className="mt-1 text-muted">server 1: auto-increment-increment = 2, auto-increment-offset = 1<br />server 2: auto-increment-increment = 2, auto-increment-offset = 2</div>}
        </div>
        <Line1 tone={ids === 'none' ? 'bad' : undefined}>IDs handed out now: <b>{ids}</b></Line1>
      </div>,
      chartTitle:'IDs served per second against requests: one server vs two',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="load" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={target} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="One ticket server" dataKey="one" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Two (Flickr)" dataKey="two" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Meets 10,000 IDs/s', v: cap > target ? 'Yes' : cap === target ? 'At the limit' : 'No', tone: cap > target ? 'good' : 'bad' },
        { k:'Single point of failure', v: two ? 'No' : 'Yes', tone: two ? 'good' : 'bad' }],
      note:'Ticket table, SQL and odd/even setup from Flickr [2]. Per-server capacity CH7.autoIncPerSec and latency CH7.dbIdMs are assumptions.',
    };
  }

  case 'id-layout': {
    const ts = w.tsPick === 'fig' ? CH7.figTimestamp : w.tsPick === 'zero' ? 0 : 2 ** CH7.timestampBits - 1;
    const id = snowCompose({ ts, dc:w.dc, machine:w.mc, seq:w.seq });
    return {
      baseMs:CH7.snowflakeMs,
      panel: <div className="space-y-3">
        <LayoutFigure caption="Figure 7-5: the 64-bit layout of a snowflake ID." />
        <Row><Seg label="Timestamp" value={w.tsPick} options={[{ v:'fig' as const, t:'Book example (Apr 2020)' }, { v:'zero' as const, t:'The epoch itself' }, { v:'max' as const, t:'Last ms before overflow' }]} onChange={v => set('tsPick', v)} /></Row>
        <Row>
          <Slider label="Datacenter ID" min={0} max={31} value={w.dc} onChange={v => set('dc', v)} show={`${w.dc}`} />
          <Slider label="Machine ID" min={0} max={31} value={w.mc} onChange={v => set('mc', v)} show={`${w.mc}`} />
          <Slider label="Sequence" min={0} max={4095} value={w.seq} onChange={v => set('seq', v)} show={`${w.seq}`} />
        </Row>
        <BitBar id={id} />
        <Line1>ID <b className="tabular-nums">{id.toString()}</b>, created {fmtUtc(ts + CH7.twitterEpochMs)}. Section sizes: 2^5 = 32 data centers, 2^5 = 32 machines each, 2^12 = 4,096 sequence values per ms.</Line1>
      </div>,
      metrics:[{ k:'Per machine', v:`${fmtInt(snowPerMachinePerSec())} IDs/s` }, { k:'Machines possible', v:fmtInt(2 ** (CH7.datacenterBits + CH7.machineBits)) }],
      note:'Bit layout and epoch from book p.5; latency CH7.snowflakeMs (assumption: one round trip in the data center, book ch. 2).',
    };
  }

  case 'id-compare': {
    const o = OPTIONS.find(x => x.v === w.option)!;
    return {
      baseMs:o.baseMs, focus:[o.node], hide: OPTIONS.filter(x => x.v !== w.option).map(x => x.node),
      kill: w.option === 'tk' ? { tk:[true,'The single ticket server is down. Every system that needs an ID fails.'] } : {},
      panel: <div className="space-y-3">
        <Row><Seg label="Load option" value={w.option} options={OPTIONS.map(x => ({ v:x.v, t:x.t }))} onChange={v => set('option', v)} /></Row>
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <thead><tr className="border-b border-line text-muted"><th className="px-2 py-1 font-normal">Requirement</th>{OPTIONS.map(x => <th key={x.v} className={`px-2 py-1 font-normal ${x.v === w.option ? 'bg-accent/10 text-accent' : ''}`}>{x.t}</th>)}</tr></thead>
          <tbody>{MATRIX.map(r => <tr key={r.req} className="border-b border-line last:border-0"><td className="px-2 py-1">{r.req}</td>
            {OPTIONS.map(x => <td key={x.v} className={`px-2 py-1 ${x.v === w.option ? 'bg-accent/5' : ''}`}><Mark ok={r.cells[x.v][0]}>{r.cells[x.v][1]}</Mark></td>)}</tr>)}</tbody>
        </table>
      </div>,
      chartTitle:'Modeled IDs per second against nodes (log scale)',
      chart: <LineChart data={optionCapacitySeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} label={{ value:'Nodes', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => fmtInt(v)} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={target} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Ticket server" dataKey="ticket" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Multi-master" dataKey="multi" stroke={C.muted} dot={false} isAnimationActive={false} />
        <Line name="UUID" dataKey="uuid" stroke={C.soft} dot={false} isAnimationActive={false} /><Line name="Snowflake" dataKey="snow" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Requirements met', v:`${MATRIX.filter(r => r.cells[w.option][0]).length} of ${MATRIX.length}`, tone: MATRIX.every(r => r.cells[w.option][0]) ? 'good' : 'bad' }],
      note:'Dashed line: the 10,000 IDs/s target (book p.2). Capacities: CH7.autoIncPerSec, CH7.uuidPerSecPerServer (assumptions), 4,096 IDs per ms per snowflake machine (book p.7).',
    };
  }

  case 'id-workerid': {
    const refused = w.dupId && w.guard, both = alive('a') && alive('b') && !refused;
    const lambda = load / 2 / 1000, dups = w.dupId && both ? dupPerMs(lambda) * 1000 : 0;
    return {
      baseMs:CH7.snowflakeMs, hide: refused ? ['b'] : [], hot: dups > 0 ? ['a', 'b'] : undefined,
      overrides: w.dupId ? { b:{ label:'Machine B · ID 12 (duplicate)' } } : undefined,
      kill: refused ? { a:[true,'Machine A is down and machine B refused to start. No IDs until one of them is fixed.'] } : undefined,
      panel: <div className="space-y-3">
        <Row><Check label="Machine B misconfigured with machine A’s ID (12)" value={w.dupId} onChange={v => set('dupId', v)} />
          <Check label="Startup check refuses a duplicate machine ID" value={w.guard} onChange={v => set('guard', v)} /></Row>
        <Line1 tone={dups > 0 ? 'bad' : refused ? undefined : 'good'}>{!w.dupId ? 'Machine IDs 12 and 13 differ, so the two machines can never issue the same ID.'
          : refused ? 'The startup check found machine ID 12 already in use, so machine B refused to start. IDs stay unique; capacity halves until B gets a free ID.'
          : !both ? 'Only one of the two machines is running, so nothing collides right now.'
          : <>Both machines count 0, 1, 2 … every millisecond under the same datacenter and machine ID. At {fmt(lambda, 2)} IDs per ms each, about <b>{fmtInt(dups)} duplicate IDs per second</b> reach the database.</>}</Line1>
      </div>,
      chartTitle:'Duplicate IDs per second against total requests (two machines)',
      chart: <LineChart data={dupSeries(100_000)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="load" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => fmtInt(v)} /><Legend verticalAlign="top" height={20} />
        <Line name="Different machine IDs" dataKey="unique" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="Same machine ID" dataKey="shared" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Duplicate IDs', v:`${fmtInt(dups)}/s`, tone: dups > 0 ? 'bad' : 'good' }],
      note:'Requests split evenly, Poisson arrivals per ms: duplicates per ms = E[min(A, B)], capped at 4,096 (dupPerMs in lib/model.ts).',
    };
  }

  case 'id-timestamp': {
    const id = parseId(w.idText), d = id !== null ? snowDecode(id) : null;
    const epochs: { v:Epoch; t:string; ms:number }[] = [{ v:'unix', t:'Unix epoch (1970)', ms:0 }, { v:'twitter', t:'Twitter epoch (2010)', ms:CH7.twitterEpochMs }, { v:'custom', t:'Custom (Jan 2026)', ms:CH7.customEpochMs }];
    const ep = epochs.find(x => x.v === w.epoch)!;
    const yr = (ms:number) => new Date(ms).getUTCFullYear();
    return {
      baseMs:CH7.snowflakeMs,
      overrides: d ? { dec:{ label:`${d.ts}` }, ms:{ label:`${d.ts} + ${CH7.twitterEpochMs} = ${d.ms}` }, utc:{ label:fmtUtc(d.ms) } } : undefined,
      panel: <div className="space-y-3">
        <Row><label className="flex items-center gap-2">Snowflake ID <input value={w.idText} onChange={e => set('idText', e.target.value)} inputMode="numeric" className="w-56 rounded border border-line px-2 py-1 tabular-nums" /></label>
          <div className="flex flex-wrap gap-1.5"><Btn on={w.idText === FIG_ID} onClick={() => set('idText', FIG_ID)}>Figure 7-7</Btn>
            {CH7.figIds.map((s, k) => <Btn key={s} on={w.idText === s} onClick={() => set('idText', s)}>Stage 1 user_id {k + 1}</Btn>)}</div></Row>
        {d ? <><BitBar id={id!} />
          <Line1>1. Timestamp bits to decimal: <b className="tabular-nums">{d.ts}</b>. 2. Add the Twitter epoch: {d.ts} + {CH7.twitterEpochMs} = <b className="tabular-nums">{d.ms}</b>. 3. To UTC: <b>{fmtUtc(d.ms)}</b>.</Line1></>
          : <Line1 tone="bad">That is not a valid ID. Enter digits only, up to 9223372036854775807 (2^63 − 1).</Line1>}
        <Row><Seg label="Epoch" value={w.epoch} options={epochs.map(x => ({ v:x.v, t:x.t }))} onChange={v => set('epoch', v)} /></Row>
        <Line1>41 bits hold 2^41 − 1 = {fmtInt(2 ** 41 - 1)} ms ≈ {fmt(timestampYears(41), 1)} years. From the {ep.t.toLowerCase()}, IDs overflow on <b>{fmtUtc(overflowMs(ep.ms, 41))}</b>.</Line1>
      </div>,
      chartTitle:'Overflow year by epoch: 41 bits against 42 (sign bit used)',
      chart: <BarChart data={epochs.map(x => ({ name:x.t, b41:yr(overflowMs(x.ms, 41)), b42:yr(overflowMs(x.ms, 42)) }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="name" fontSize={11} /><YAxis fontSize={11} domain={[2000, 2200]} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar name="41 bits" dataKey="b41" fill={C.accent} isAnimationActive={false} /><Bar name="42 bits" dataKey="b42" fill={C.soft} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Created', v: d ? fmtUtc(d.ms) : 'n/a', tone: d ? undefined : 'bad' }, { k:'Overflow', v:fmtUtc(overflowMs(ep.ms, 41)) }],
      note:'Exact 64-bit arithmetic with BigInt. Epoch and layout from book pp.5–7; CH7.customEpochMs is an example.',
    };
  }

  case 'id-sequence': {
    const s = sequenceStats(alive('gen') ? load : 0);
    return {
      baseMs:CH7.snowflakeMs, hot: s.waitingPerSec > 0 ? ['seq'] : undefined,
      panel: <div className="space-y-3">
        <div className="max-w-md space-y-1"><div className="text-xs text-muted">Sequence values used each millisecond</div><Bar1 pct={s.usedPerMs / s.cap * 100} tone={s.waitingPerSec > 0 ? 'bad' : 'accent'} /></div>
        <Line1 tone={s.waitingPerSec > 0 ? 'bad' : undefined}>{s.perMs < 1 ? `Under one ID per millisecond: the sequence is almost always 0.`
          : s.waitingPerSec > 0 ? `${fmt(s.perMs, 0)} requests per ms against 4,096 sequence values: ${fmtInt(s.waitingPerSec)} IDs a second wait for the next millisecond. Add a machine.`
          : `${fmt(s.perMs, 1)} IDs per ms: the sequence climbs to about ${fmtInt(Math.ceil(s.perMs) - 1)}, then resets to 0 on the next millisecond.`}</Line1>
      </div>,
      chartTitle:'IDs requested against issued, per millisecond, one machine',
      chart: <LineChart data={sequenceSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="perMs" fontSize={11} label={{ value:'Requests per ms', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Requested" dataKey="requested" stroke={C.muted} dot={false} isAnimationActive={false} /><Line name="Issued (12-bit sequence)" dataKey="issued" stroke={C.accent} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Sequence per ms', v:`${fmt(s.usedPerMs, 1)} of ${fmtInt(s.cap)}` }, { k:'Waiting', v:`${fmtInt(s.waitingPerSec)}/s`, tone: s.waitingPerSec > 0 ? 'bad' : 'good' },
        { k:'Headroom over target', v:`${fmt(snowPerMachinePerSec() / target, 1)}×` }],
      note:'2^12 = 4,096 per ms (book p.7). Steady arrivals assumed; real bursts hit the ceiling sooner.',
    };
  }

  case 'id-clock': {
    const ntp = alive('ntp'), skew = skewMs(w.hours, ntp), perMs = load / 2 / 1000, aUp = alive('a');
    const affected = aUp ? Math.min(perMs, 2 ** CH7.sequenceBits) * w.back : 0;
    return {
      baseMs:CH7.snowflakeMs, hot: aUp && w.back > 0 && w.policy === 'keep' ? ['a'] : undefined,
      panel: <div className="space-y-3">
        <Row><Slider label="Hours since start" min={0} max={24} value={w.hours} onChange={v => set('hours', v)} show={`${w.hours} h`} />
          <Stat k="Worst-case skew between A and B" v={`${fmt(skew, 1)} ms`} tone={skew > 10 ? 'bad' : 'good'} /></Row>
        <Line1 tone={ntp ? 'good' : skew > 10 ? 'bad' : undefined}>{ntp ? 'NTP keeps each clock within about 1 ms on a local network, so IDs from A and B sort in true order to within about 2 ms.'
          : `NTP is down: each clock drifts by up to ${CH7.driftPpm} parts per million. IDs from A and B can now sort out of real order by up to ${fmt(skew, 0)} ms.`}</Line1>
        <Row><Slider label="Step machine A’s clock back" min={0} max={100} value={w.back} onChange={v => set('back', v)} show={`${w.back} ms`} />
          <Seg label="When the clock goes back" value={w.policy} options={[{ v:'refuse' as const, t:'Refuse until it catches up' }, { v:'keep' as const, t:'Keep generating' }]} onChange={v => set('policy', v)} /></Row>
        {w.back > 0 && <Line1 tone={w.policy === 'keep' ? 'bad' : undefined}>{w.policy === 'refuse'
          ? `Machine A pauses for ${w.back} ms, as Twitter’s snowflake does. About ${fmtInt(affected)} requests wait; no ID repeats.`
          : `Machine A re-enters ${w.back} ms it already used and restarts the sequence at 0 each time: up to ${fmtInt(affected)} duplicate IDs.`}</Line1>}
      </div>,
      chartTitle:'Worst-case clock skew between two machines (ms) over hours',
      chart: <LineChart data={skewSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="h" fontSize={11} unit="h" /><YAxis fontSize={11} unit="ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Free-running clocks" dataKey="free" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Synced by NTP" dataKey="ntp" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Skew', v:`${fmt(skew, 1)} ms`, tone: skew > 10 ? 'bad' : undefined },
        { k: w.policy === 'keep' ? 'Duplicate IDs' : 'Delayed requests', v:fmtInt(affected), tone: affected > 0 && w.policy === 'keep' ? 'bad' : undefined }],
      note:'NTP accuracy CH7.ntpLanMs from [4]; drift CH7.driftPpm is an assumption. Skew assumes the two clocks drift in opposite directions.',
    };
  }

  case 'id-tuning': {
    const s = layoutStats(w.seqBits, w.nodeBits), machines = ['g1', 'g2'].filter(alive).length, total = machines * s.perMachine;
    const overYear = Math.floor(new Date(CH7.twitterEpochMs).getUTCFullYear() + s.years);
    return {
      baseMs:CH7.snowflakeMs, overrides:{ g1:{ cap:s.perMachine }, g2:{ cap:s.perMachine } },
      panel: <div className="space-y-3">
        <Row><Slider label="Sequence bits" min={4} max={20} value={w.seqBits} onChange={v => set('seqBits', v)} show={`${w.seqBits}`} />
          <Slider label="Datacenter + machine bits" min={4} max={16} value={w.nodeBits} onChange={v => set('nodeBits', v)} show={`${w.nodeBits}`} /></Row>
        <div className="flex max-w-3xl text-xs">{[['Sign', 1, 'bg-line'], ['Timestamp', s.tsBits, 'bg-accent/15'], ['Datacenter + machine', w.nodeBits, 'bg-accent/35'], ['Sequence', w.seqBits, 'bg-accent/10']].map(([k, b, cls]) =>
          <div key={k as string} style={{ flexGrow:b as number, flexBasis:0 }} className={`min-w-0 border border-white px-1.5 py-1 ${cls}`}><div className="truncate text-muted">{k}</div><b>{b}</b></div>)}</div>
        <Row><Stat k="Lifetime" v={`${fmt(s.years, s.years < 10 ? 2 : 0)} years`} tone={s.years < 30 ? 'bad' : undefined} /><Stat k="Overflow (Twitter epoch)" v={`year ${fmtInt(overYear)}`} />
          <Stat k="Machines" v={fmtInt(s.machines)} /><Stat k="Per machine" v={`${fmtInt(s.perMachine)} IDs/s`} /></Row>
      </div>,
      chartTitle:'Lifetime (years) against IDs per second per machine, by sequence bits (log scales)',
      chart: <LineChart data={tuningSeries(w.nodeBits)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="seq" fontSize={11} label={{ value:'Sequence bits', fontSize:11, position:'insideBottom', offset:-2 }} />
        <YAxis yAxisId="y" fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><YAxis yAxisId="r" orientation="right" fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} />
        <Tooltip {...tip} /><Legend verticalAlign="top" height={20} /><ReferenceLine yAxisId="y" x={w.seqBits} stroke={C.soft} strokeDasharray="4 4" />
        <Line yAxisId="y" name="Lifetime (years)" dataKey="years" stroke={C.accent} dot={false} isAnimationActive={false} /><Line yAxisId="r" name="IDs/s per machine" dataKey="perMachine" stroke={C.muted} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Two machines', v:`${fmtInt(total)} IDs/s`, tone: total > target ? 'good' : 'bad' }],
      note:'63 usable bits = timestamp + datacenter/machine + sequence (book p.8). Lifetime uses the book’s 365-day year.',
    };
  }

  case 'id-ha': {
    const up = ['g1', 'g2', 'g3', 'g4'].filter(alive).length, lbUp = alive('lb');
    const sec = lbUp ? haDowntimeSec(up) : downtime(0).perYearSec;
    return {
      baseMs:CH7.snowflakeMs,
      panel: <div className="space-y-3">
        <Row><Stat k="Generators running" v={`${up} of 4`} tone={up === 4 ? 'good' : up === 0 ? 'bad' : undefined} /><Stat k="Expected downtime" v={lbUp ? `${tinySec(sec)} a year` : 'down now'} tone={!lbUp || up <= 1 ? 'bad' : 'good'} /></Row>
        <Line1 tone={!lbUp || up === 0 ? 'bad' : undefined}>{!lbUp ? 'The load balancer is down, so no generator is reachable. It needs its own redundancy.'
          : up === 0 ? 'Every generator is down. Restore any one and IDs flow again: they need no coordination.'
          : `Each machine is modeled at ${MODEL.slaAvailability * 100}% availability. IDs stop only if all ${up} running machines fail at once. A single ticket server is down ${tinySec(downtime(MODEL.slaAvailability).perYearSec)} a year.`}</Line1>
      </div>,
      chartTitle:'Downtime per year (seconds, log scale) against nodes',
      chart: <LineChart data={haSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} label={{ value:'Nodes', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={(v:number) => v.toExponential(0)} /><Tooltip {...tip} formatter={(v:number) => tinySec(v)} /><Legend verticalAlign="top" height={20} />
        <Line name="One central ticket server" dataKey="central" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Independent snowflake machines" dataKey="spread" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Availability', v: lbUp && up ? `1 − ${((1 - MODEL.slaAvailability) ** up).toExponential(0)}` : '0', tone: lbUp && up >= 2 ? 'good' : 'bad' }],
      note:'Per-machine availability MODEL.slaAvailability (99.9%, book ch. 2); failures assumed independent. Downtime = (1 − a)^n × one year.',
    };
  }

  case 'id-recap': {
    const up = ['g1', 'g2', 'g3', 'g4'].filter(alive).length, cap = up * snowPerMachinePerSec();
    const checks: [string, boolean, string][] = [
      ['Unique', true, 'distinct datacenter and machine IDs, sequence per ms'], ['Numerical values only', true, 'a 64-bit integer'],
      ['Fits into 64 bits', true, '1 + 41 + 5 + 5 + 12'], ['Ordered by date', true, 'timestamp in the top bits'],
      ['Over 10,000 IDs per second', cap > target, `${fmtInt(cap)} per second modeled across ${up} machines`],
    ];
    return {
      baseMs:CH7.snowflakeMs,
      panel: <table className="w-full max-w-2xl border border-line text-left text-xs">
        <caption className="pb-1 text-left text-muted">The book’s requirements, checked against this design</caption>
        <tbody>{checks.map(([k, ok, why]) => <tr key={k} className="border-b border-line last:border-0"><td className="px-2 py-1">{k}</td><td className="px-2 py-1"><Mark ok={ok} /></td><td className="px-2 py-1 text-muted">{why}</td></tr>)}</tbody>
      </table>,
      metrics:[{ k:'Requirements met', v:`${checks.filter(c => c[1]).length} of ${checks.length}`, tone: checks.every(c => c[1]) ? 'good' : 'bad' }],
      note:'Capacity: 4,096 IDs per ms per machine (book p.7); latency CH7.snowflakeMs (assumption).',
    };
  }

  default: return null;
  }
}
