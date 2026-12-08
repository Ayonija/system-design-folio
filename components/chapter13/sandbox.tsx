'use client';
// Chapter 13 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine, Cell } from 'recharts';
import type { Extra } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import { freqLabel, topLabel } from '@/content/chapter13';
import {
  MODEL, CH13, AC_PEAK, AC_SERVERS, AC_FLEET_CAP, AC_BASE_MS, type AcEstInput, AC_EST_DEFAULTS, acEstimate, acQpsSeries, acBaseMs, acServerRps, latencyMs, roundMs,
  buildTrie, trieId, topText, topkSearch, type TrieEntry, TRIE_T, TRIE_B7, TRIE_B8, TRIE_B10, TABLE_13_1, FIG_13_2, DINNER,
  lookupCost, lookupSeries, sqlCost, sqlSeries, SQL_ROWS, trieMemory, memorySeries, REBUILD, type RebuildId, rebuild, rebuildSeries,
  logVolume, TABLE_13_3, TABLE_13_4, aggregate, storeRead, trieStoreSeries, queryPath, hitSeries, trieDbRps, trieCacheServers, ajaxBytes, browserHitPct,
  sampleError, samplingSeries, updateWrites, updateSeries, naiveShards, smartShards, shardName, shardCap, SECOND_LEVEL_A, letterShardSeries, FIRST_LETTER_PCT, LETTERS,
  childArrayBytes, childMapBytes, trieNodes, trendRun, hash32, fmt, fmtInt, fmtBytes, fmtDuration,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf', ink:'#1f2a37' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

type Region = 0|1|2;
export type W13 = {
  typed:string; asked:number[]; keyMs:number; est:AcEstInput;
  gStep:number; gAdded:string[]; gDraft:string;
  qPrefix:string; rowsStop:number; tPrefix:string; freqs:Record<string, number>;
  kPrefix:string; kK:number; kStep:number; longQ:string; cacheK:number; qStop:number;
  every:RebuildId; logs:{ q:string; t:string }[]; logBy:'day'|'week'; logDraft:string;
  store:'doc'|'kv'; dbKey:string; hit:number;
  bTyped:string; bSeen:Record<string, number>; bClock:number; bLog:{ p:string; cache:boolean }[]; maxAge:number;
  sampleStop:number; seed:number; beer:number; updStop:number;
  blocked:string[]; purged:string[]; cachedK:number;
  nShards:number; mapN:number; smart:boolean; mapPrefix:string;
  langText:string; region:Region; cdn:boolean;
  spikeX:number; halfH:number; startH:number;
};
const Q_STOPS = [10, 25, 50, 100, 200, 400];
const SAMPLE_STOPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const UPD_STOPS = [1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9];
export const W13_0: W13 = {
  typed:'dinner', asked:[], keyMs:CH13.keyMs, est:AC_EST_DEFAULTS,
  gStep:0, gAdded:[], gDraft:'twitch',
  qPrefix:'tw', rowsStop:0, tPrefix:'tr', freqs:{}, kPrefix:'be', kK:2, kStep:3,
  longQ:'how to design a search autocomplete system that answers in under one hundred milliseconds', cacheK:CH13.k, qStop:Q_STOPS.indexOf(100),
  every:'week', logs:TABLE_13_3, logBy:'week', logDraft:'toy',
  store:'kv', dbKey:'be', hit:CH13.hitPct,
  bTyped:'', bSeen:{}, bClock:0, bLog:[], maxAge:CH13.maxAgeS,
  sampleStop:SAMPLE_STOPS.indexOf(100), seed:1, beer:30, updStop:UPD_STOPS.indexOf(1e6),
  blocked:[], purged:[], cachedK:CH13.k,
  nShards:2, mapN:2, smart:true, mapPrefix:'search',
  langText:'dinner', region:1, cdn:true,
  spikeX:5, halfH:6, startH:48,
};

type Set = <K extends keyof W13>(k:K, v:W13[K]) => void;
type Args = { extra:Extra; w:W13; set:Set; dead:string[]; load:number };

// ---------- Small UI primitives, styled like the chapter 2–12 controls ----------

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
const Text = ({ label, value, onChange, wide }: { label:string; value:string; onChange:(v:string) => void; wide?:boolean }) =>
  <label className={`flex min-w-0 items-center gap-2 ${wide ? 'w-full max-w-2xl' : ''}`}>{label} <input value={value} onChange={e => onChange(e.target.value)} spellCheck={false}
    className={`${wide ? 'min-w-0 flex-1' : 'w-48'} rounded border border-line px-2 py-1 font-mono text-xs`} /></label>;
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Btn = ({ children, onClick, on, disabled }: { children:ReactNode; onClick:() => void; on?:boolean; disabled?:boolean }) =>
  <button onClick={onClick} aria-pressed={on} disabled={disabled} className={`rounded border px-2.5 py-1 text-xs disabled:opacity-30 ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{children}</button>;
const Mark = ({ ok, children }: { ok:boolean; children?:ReactNode }) => <span className={ok ? 'text-good' : 'text-bad'}>{children ?? (ok ? 'Yes' : 'No')}</span>;
const Th = ({ children }: { children:ReactNode }) => <th className="px-2 py-1 font-normal">{children}</th>;
const Td = ({ children, cls = '' }: { children:ReactNode; cls?:string }) => <td className={`px-2 py-1 ${cls}`}>{children}</td>;
const Tbl = ({ caption, head, rows, hi }: { caption?:string; head:string[]; rows:ReactNode[][]; hi?:(i:number) => boolean }) =>
  <table className="w-full max-w-3xl border border-line text-left text-xs">{caption && <caption className="pb-1 text-left text-muted">{caption}</caption>}
    <thead><tr className="border-b border-line text-muted">{head.map(h => <Th key={h}>{h}</Th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className={`border-b border-line last:border-0 ${hi?.(i) ? 'bg-accent/5 font-medium' : ''}`}>{r.map((c, j) => <Td key={j} cls={j > 0 ? 'tabular-nums' : ''}>{c}</Td>)}</tr>)}</tbody></table>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const kfmt = (v:number) => v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : `${fmt(v, 3)}`;
const ps = (v:number) => `${fmtInt(v)}/s`;
const ms = (v:number) => v >= 1000 ? `${fmt(v / 1000, 2)} s` : v >= 1 ? `${fmt(v, 1)} ms` : v >= 0.001 ? `${fmt(v * 1000, 1)} µs` : `${fmt(v * 1e6, 0)} ns`;
const pct = (v:number, d = 1) => `${fmt(v, d)}%`;
/** Lowercase, as the requirements say (book p.2). */
const lc = (v:string) => v.toLowerCase();
const FLEET_NOTE = `API servers: ${AC_SERVERS} × CH13.rpsPerServer (${fmtInt(CH13.rpsPerServer)} requests/s each, an assumption) = ${fmtInt(AC_FLEET_CAP)} requests/s, sized for the ${fmtInt(AC_PEAK)}/s peak at MODEL.targetUtilization. Base latency ${fmt(AC_BASE_MS, 1)} ms: CH13.nearRttMs round trip + CH13.dcRttMs to Trie Cache + a cached lookup. Budget: CH13.budgetMs (book p.2 [1]).`;
const std = { baseMs:AC_BASE_MS };
const budgetTone = (v:number|null) => v === null ? 'bad' as const : v <= CH13.budgetMs ? 'good' as const : 'bad' as const;
/** Deterministic standard normal from a string, so server and browser render the same numbers. */
const unit01 = (s:string) => (hash32(s) + 0.5) / 2 ** 32;
const gauss = (s:string) => Math.sqrt(-2 * Math.log(unit01(`${s}|u`))) * Math.cos(2 * Math.PI * unit01(`${s}|v`));

const QA = [
  { q:'Is matching only at the beginning of a query, or in the middle as well?', a:'Only at the beginning of a search query.' },
  { q:'How many suggestions should the system return?', a:'5.' },
  { q:'How does the system know which 5 to return?', a:'By popularity, decided by historical query frequency.' },
  { q:'Does the system support spell check?', a:'No: no spell check or autocorrect.' },
  { q:'Are search queries in English?', a:'Yes. Multi-language support if time allows at the end.' },
  { q:'Do we allow capitalization and special characters?', a:'No: all queries are lowercase alphabetic characters.' },
  { q:'How many users use the product?', a:'10 million DAU.' },
];
const REQS = ['Prefix match only', 'Return k = 5', 'Rank by historical frequency', 'No spell check', 'English (others later)', 'Lowercase a–z', '10M daily active users'];
const SUGGEST: TrieEntry[] = [...DINNER, ...TABLE_13_1, ...TRIE_T, ...TRIE_B8].filter((x, i, a) => a.findIndex(y => y.q === x.q) === i);
const LANGS = [{ t:'English', s:'dinner' }, { t:'French', s:'dîner' }, { t:'Spanish', s:'cena' }, { t:'Hindi', s:'रात का खाना' }, { t:'Chinese', s:'晚餐' },
  { t:'Japanese', s:'夕食' }, { t:'Arabic', s:'عشاء' }, { t:'Emoji', s:'🍝' }];
const REGIONS = ['US', 'Europe', 'Asia'] as const;
/** Made-up country tries for the prefix “foot”, to show that suggestions can differ by country. */
const COUNTRY_TOP = [['football schedule', 'football scores', 'foot massage near me', 'football playoffs', 'footwear sale'],
  ['football results', 'football transfers', 'football fixtures', 'foot spa', 'footpath map'],
  ['football live', 'football world cup', 'foot reflexology', 'football highlights', 'footwear online']];

/** Suggestion list with the typed part plain and the completion bold, like the book's figures. */
function Suggest({ typed, items, caption, dim }: { typed:string; items:{ q:string; bad?:boolean }[]; caption:string; dim?:number }) {
  return (
    <figure className="w-full max-w-sm">
      <div className="rounded-t border border-line bg-white px-3 py-1.5 font-mono text-xs">{typed || <span className="text-muted">type a prefix</span>}<span className="text-accent">|</span></div>
      <ul className="rounded-b border border-t-0 border-line bg-white text-xs">{items.length === 0 && <li className="px-3 py-1.5 text-muted">No suggestions</li>}
        {items.map((x, i) => <li key={x.q} className={`border-t border-line px-3 py-1 first:border-0 ${dim !== undefined && i >= dim ? 'text-muted' : ''} ${x.bad ? 'text-bad line-through' : ''}`}>
          {x.q.startsWith(typed) ? <>{typed}<b>{x.q.slice(typed.length)}</b></> : x.q}</li>)}</ul>
      <figcaption className="pt-1 text-xs text-muted">{caption}</figcaption>
    </figure>);
}

export function chapter13Sandbox({ extra, w, set, dead, load }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);
  const fleet = alive('api') ? AC_FLEET_CAP : 0;

  switch (extra) {
  case 'ac-intro': {
    const t = lc(w.typed), list = SUGGEST.filter(x => t && x.q.startsWith(t)).sort((a, b) => b.f - a.f).slice(0, 10);
    const reqs = Array.from({ length:t.length }, (_, i) => `search?q=${t.slice(0, i + 1)}`);
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Text label="Search box" value={w.typed} onChange={v => set('typed', lc(v))} />
          <Btn onClick={() => set('typed', 'dinner')}>Book example: dinner</Btn><Btn onClick={() => set('typed', 'tw')}>tw</Btn></Row>
        <div className="flex flex-wrap items-start gap-6">
          <Suggest typed={t} items={alive('api') ? list : []} dim={CH13.k} caption="Figure 13-1: suggestions for “dinner”, redrawn without branding. Frequencies are made up; this design returns the first 5 (in ink)." />
          <div className="min-w-0 space-y-1 text-xs"><div className="text-muted">Requests sent while typing ({reqs.length}):</div>
            {reqs.slice(-8).map(r => <div key={r} className="font-mono">{r}</div>)}{reqs.length > 8 && <div className="text-muted">… and {reqs.length - 8} earlier</div>}</div>
        </div>
        {!alive('api') && <Line1 tone="bad">The autocomplete service is down: the box shows nothing, but search still works.</Line1>}
      </div>,
      metrics:[{ k:'Requests for this query', v:`${reqs.length}` }, { k:'Suggestions', v:`${Math.min(list.length, CH13.k)} of ${CH13.k}` }],
      note:`Each keystroke is one request (book p.2). ${FLEET_NOTE}`,
    };
  }

  case 'ac-scope': {
    const known = w.asked.length;
    return {
      ...std,
      panel: <div className="space-y-3">
        <div className="space-y-2">{QA.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2">
            <Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div className="min-w-0">{x.q} {on ? <b>{x.a}</b> : <span className="text-muted">Not asked yet.</span>}</div></div>; })}</div>
        <Row><Btn onClick={() => set('asked', QA.map((_, k) => k))}>Ask all</Btn><Btn onClick={() => set('asked', [])}>Reset</Btn></Row>
        <Tbl caption="Requirements found so far" head={['Requirement']} rows={REQS.map((q, k) => [w.asked.includes(k) ? q : <span className="text-muted">Unknown: ask, or write an assumption</span>])} />
      </div>,
      metrics:[{ k:'Requirements known', v:`${known} of ${QA.length}`, tone: known === QA.length ? 'good' : undefined }],
      note:`Questions and answers from book p.2. ${FLEET_NOTE}`,
    };
  }

  case 'ac-reqs': {
    const half = AC_FLEET_CAP / 2, cap = (alive('apiA') ? half : 0) + (alive('apiB') ? half : 0), down = !alive('lb') || cap === 0;
    const lat = down ? null : latencyMs(load, cap, AC_BASE_MS);
    const behind = (l:number) => Math.max(0, Math.ceil(l / w.keyMs) - 1);
    const word = 'dinner', b = lat === null ? null : behind(lat);
    const checks: [string, boolean, string][] = [
      ['Fast', lat !== null && lat <= CH13.budgetMs, lat === null ? 'No response' : `${roundMs(lat)} ms against a ${CH13.budgetMs} ms budget`],
      ['Relevant', true, 'Only queries that start with the prefix'], ['Sorted', true, 'By historical frequency'],
      ['Scalable', !down && load <= cap, `${fmtInt(cap)} requests/s of capacity for ${fmtInt(load)}/s`],
      ['Highly available', !down, alive('apiA') && alive('apiB') ? 'Two server groups' : down ? 'Nothing is serving' : 'One group down, still serving'],
    ];
    const series = Array.from({ length:13 }, (_, i) => { const x = i * 10_000; return { load:x, behind: cap > 0 && !down ? behind(latencyMs(x, cap, AC_BASE_MS)) : null }; });
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Slider label="Time between keystrokes" min={80} max={400} step={10} value={w.keyMs} onChange={v => set('keyMs', v)} show={`${w.keyMs} ms`} />
          <span className="text-xs text-muted">{fmt(60000 / w.keyMs / 5, 0)} words a minute</span></Row>
        <Tbl caption={`Typing “${word}”: what the list shows just before each next key`} head={['Typed', ...word.split('').map((_, i) => word.slice(0, i + 1))]}
          rows={[['List is for', ...word.split('').map((_, j) => b === null ? '–' : j - b >= 0 ? word.slice(0, j - b + 1) : '…')]]} />
        <Line1 tone={b === 0 ? 'good' : 'bad'}>{b === null ? 'No suggestions arrive at all.' : b === 0 ? 'Each answer arrives before the next key: the list keeps up.' : `Answers take longer than a keystroke: the list trails the typing by ${b} character${b > 1 ? 's' : ''}, which reads as stutter.`}</Line1>
        <Tbl head={['Requirement', 'Met', 'Now']} rows={checks.map(([k, ok, why]) => [k, <Mark key={k} ok={ok} />, why])} />
      </div>,
      chartTitle:'Characters the list trails the typing, against load (requests/s)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="load" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} allowDecimals={false} /><Tooltip {...tip} />
        <ReferenceLine x={Math.round(load / 10_000) * 10_000} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Characters behind" dataKey="behind" stroke={C.bad} dot={false} isAnimationActive={false} type="stepAfter" /></LineChart>,
      metrics:[{ k:'Latency budget', v: lat === null ? 'n/a' : `${roundMs(lat)} of ${CH13.budgetMs} ms`, tone:budgetTone(lat) },
        { k:'List trails by', v: b === null ? 'n/a' : `${b} characters`, tone: b === 0 ? 'good' : 'bad' }],
      note:`Typing speed CH13.keyMs is an assumption (about 60 words a minute). ${FLEET_NOTE}`,
    };
  }

  case 'ac-estimate': {
    const x = acEstimate(w.est), setE = <K extends keyof AcEstInput>(k:K, v:AcEstInput[K]) => set('est', { ...w.est, [k]:v });
    const rows: [string, string, string][] = [
      ['Bytes per query', '20 (p.2)', `${x.queryBytes} (${w.est.words} × ${w.est.chars})`],
      ['Searches per day', '–', fmtInt(x.searchesPerDay)], ['Requests per day', '–', fmtInt(x.reqPerDay)],
      ['QPS', '~24,000 (p.3)', fmtInt(x.qps)], ['Peak QPS', '~48,000 (p.3)', fmtInt(x.peak)],
      ['New data per day', '0.4 GB (p.3)', fmtBytes(x.newBytesPerDay)], ['New data per year', '–', fmtBytes(x.newBytesPerYear)],
      ['API servers at peak', '–', `${x.servers}`]];
    const dinner = Array.from({ length:6 }, (_, i) => `search?q=${'dinner'.slice(0, i + 1)}`);
    return {
      ...std, syncLoad:Math.round(x.peak), overrides:{ api:{ cap:x.servers * CH13.rpsPerServer, label:`API servers (×${x.servers})` }, users:{ label:`${fmt(w.est.dauM)}M daily users` } },
      edges:[{ id:'users-api', source:'users', target:'api', label:`${kfmt(x.peak)} requests/s at peak` }, { id:'api-logs', source:'api', target:'logs', label:`${fmtBytes(x.newBytesPerDay)}/day` }],
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Daily active users" min={1} max={200} value={w.est.dauM} onChange={v => setE('dauM', v)} show={`${w.est.dauM} million`} />
          <Slider label="Searches per user per day" min={1} max={50} value={w.est.searches} onChange={v => setE('searches', v)} show={`${w.est.searches}`} />
          <Slider label="Words per query" min={1} max={10} value={w.est.words} onChange={v => setE('words', v)} show={`${w.est.words}`} />
          <Slider label="Characters per word" min={2} max={10} value={w.est.chars} onChange={v => setE('chars', v)} show={`${w.est.chars}`} />
          <Slider label="Requests per search" min={1} max={50} value={w.est.reqs} onChange={v => setE('reqs', v)} show={`${w.est.reqs}`} />
          <Slider label="Peak factor" min={1} max={4} step={0.5} value={w.est.peakX} onChange={v => setE('peakX', v)} show={`${w.est.peakX}×`} />
          <Slider label="New queries" min={0} max={100} value={w.est.newPct} onChange={v => setE('newPct', v)} show={pct(w.est.newPct, 0)} />
          <Btn onClick={() => set('est', AC_EST_DEFAULTS)}>Book values</Btn>
          <Btn onClick={() => set('est', { ...w.est, reqs:w.est.words * w.est.chars })}>One request per character</Btn>
        </Row>
        <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs">{dinner.map(d => <span key={d}>{d}</span>)}</div>
        <Tbl head={['Quantity', 'Book', 'Computed from the sliders']} rows={rows.map(([k, b, v]) => [k, b, <b key={k}>{v}</b>])} />
        <Line1>QPS = {fmt(w.est.dauM)}M × {w.est.searches} × {w.est.reqs} ÷ 86,400 = {fmtInt(x.qps)}. The book rounds 23,148 up to ~24,000 and doubles that to ~48,000; the exact peak is {fmtInt(acEstimate(AC_EST_DEFAULTS).peak)}.</Line1>
      </div>,
      chartTitle:'Requests per second against daily active users (millions)',
      chart: <LineChart data={acQpsSeries(w.est)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="dau" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.est.dauM} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Average QPS" dataKey="qps" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Peak QPS" dataKey="peak" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Peak', v:ps(x.peak) }, { k:'New data per day', v:fmtBytes(x.newBytesPerDay) }],
      note:'Book inputs: CH13.dau, searchesPerUser, wordsPerQuery, charsPerWord, requestsPerSearch (p.2), newQueryPct (p.3), MODEL.peakFactor. Server count uses CH13.rpsPerServer (assumption) at MODEL.targetUtilization.',
    };
  }

  case 'ac-hld': {
    const writes = load / CH13.requestsPerSearch;
    return {
      ...std,
      panel: <div className="space-y-3">
        <Line1>A finished search is one write to the gathering service; each of its ~{CH13.requestsPerSearch} keystrokes is a read from the query service. Reads outnumber writes {CH13.requestsPerSearch} to 1.</Line1>
        <Line1 tone="bad">In this first design both hit the same frequency table, and the gathering service updates it in real time.</Line1>
      </div>,
      chartTitle:'Requests per second to each service at the current traffic',
      chart: <BarChart data={[{ s:'Query service (reads)', v:Math.round(load) }, { s:'Data gathering (writes)', v:Math.round(writes) }]}><CartesianGrid stroke={C.grid} /><XAxis dataKey="s" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} />
        <Bar dataKey="v" name="Requests/s" isAnimationActive={false}><Cell fill={C.accent} /><Cell fill={C.good} /></Bar></BarChart>,
      metrics:[{ k:'Reads', v:ps(load) }, { k:'Writes', v:ps(alive('gather') ? writes : 0), tone: alive('gather') ? undefined : 'bad' }],
      note:`Writes = traffic ÷ CH13.requestsPerSearch (book p.2). ${FLEET_NOTE}`,
    };
  }

  case 'ac-gather': {
    const seq = [...FIG_13_2.slice(0, w.gStep), ...w.gAdded];
    const tableAt = (qs:string[]) => qs.reduce<{ q:string; f:number }[]>((t, q) => t.some(r => r.q === q) ? t.map(r => r.q === q ? { ...r, f:r.f + 1 } : r) : [...t, { q, f:1 }], []);
    const snaps = [0, 1, 2, 3, 4].map(k => ({ head: k === 0 ? 'start' : `query: ${FIG_13_2[k - 1]}`, rows:tableAt(FIG_13_2.slice(0, k)), on:k <= w.gStep }));
    const now = tableAt(seq), add = () => { const q = lc(w.gDraft.trim()); if (q) set('gAdded', [...w.gAdded, q]); };
    const ok = alive('gather') && alive('table');
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Btn onClick={() => set('gStep', Math.min(4, w.gStep + 1))} disabled={w.gStep >= 4 || !ok}>Next query{w.gStep < 4 ? `: ${FIG_13_2[w.gStep]}` : ''}</Btn>
          <Btn onClick={() => { set('gStep', 0); set('gAdded', []); }}>Reset</Btn>
          <Text label="Your query" value={w.gDraft} onChange={v => set('gDraft', lc(v))} /><Btn onClick={add} disabled={!ok}>Search</Btn></Row>
        <figure>
          <div className="flex flex-wrap gap-3">{snaps.map(s => <div key={s.head} className={`border-r border-dashed border-line pr-3 last:border-0 ${s.on ? '' : 'opacity-30'}`}>
            <div className="mb-1 text-center text-xs text-muted">{s.head}</div>
            <Tbl head={['Query', 'Frequency']} rows={s.rows.length ? s.rows.map(r => [r.q, r.f]) : [['', '']]} /></div>)}</div>
          <figcaption className="pt-1 text-xs text-muted">Figure 13-2: the frequency table after each query, drawn live.</figcaption>
        </figure>
        {w.gAdded.length > 0 && <Tbl caption="The table now, with your searches" head={['Query', 'Frequency']} rows={now.map(r => [r.q, r.f])} />}
        {!ok && <Line1 tone="bad">{alive('table') ? 'The gathering service is down: this search would not be counted.' : 'The frequency table is down: nothing can be counted or read.'}</Line1>}
      </div>,
      metrics:[{ k:'Rows', v:`${now.length}` }, { k:'Searches counted', v:`${seq.length}` }, { k:'Writes at this traffic', v:ps(load / CH13.requestsPerSearch) }],
      note:`Writes = traffic ÷ CH13.requestsPerSearch. ${FLEET_NOTE}`,
    };
  }

  case 'ac-query': {
    const p = lc(w.qPrefix), rows = SQL_ROWS[w.rowsStop], small = rows === TABLE_13_1.length;
    const hits = TABLE_13_1.filter(r => p && r.q.startsWith(p)).sort((a, b) => b.f - a.f);
    const c = sqlCost(p, rows, small ? hits.length : undefined), up = alive('table');
    return {
      ...std, baseMs:acBaseMs(c.ms), capRps:up ? Math.min(fleet, c.dbRps) : 0, outage:!up,
      edges:[{ id:'user-api', source:'user', target:'api', label:p || '…' }, { id:'api-table', source:'api', target:'table', label:`SELECT … LIKE '${p}%'` }],
      overrides:{ table:{ label:`frequency_table: ${kfmt(rows)} rows` } },
      panel: <div className="space-y-3">
        <Row><Text label="Prefix" value={w.qPrefix} onChange={v => set('qPrefix', lc(v))} />
          <Slider label="Table rows" min={0} max={SQL_ROWS.length - 1} value={w.rowsStop} onChange={v => set('rowsStop', v)} show={small ? '8 (Table 13-1)' : kfmt(rows)} /></Row>
        <div className="flex flex-wrap items-start gap-6">
          <Tbl caption="Table 13-1: the frequency table (matching rows highlighted)" head={['Query', 'Frequency']} rows={TABLE_13_1.map(r => [r.q, r.f])} hi={i => !!p && TABLE_13_1[i].q.startsWith(p)} />
          <Suggest typed={p} items={up ? hits.slice(0, CH13.k) : []} caption="Figure 13-3: the top 5 for the prefix, drawn live." />
        </div>
        <figure><pre className="rounded border border-line bg-white px-3 py-2 font-mono text-xs leading-relaxed">{`SELECT * FROM frequency_table\nWHERE query LIKE '${p}%'\nORDER BY frequency DESC\nLIMIT 5`}</pre>
          <figcaption className="pt-1 text-xs text-muted">Figure 13-4: the SQL query, with your prefix. The book prints the pattern in backticks; SQL needs quotes.</figcaption></figure>
        <Line1 tone={c.ms <= CH13.budgetMs ? 'good' : 'bad'}>{fmtInt(c.matches)} matching rows: {ms(CH13.seekMs)} seek + {ms(c.scanMs)} to read them + {ms(c.sortMs)} to sort = <b>{ms(c.ms)}</b> per keystroke. The database answers {fmtInt(c.dbRps)} of these per second.</Line1>
      </div>,
      chartTitle:'Time per request (ms, log) against table rows: SQL vs a trie with cached top 5',
      chart: <LineChart data={sqlSeries(p || 't')}><CartesianGrid stroke={C.grid} /><XAxis dataKey="rows" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={CH13.budgetMs} stroke={C.bad} strokeDasharray="4 4" label={{ value:'100 ms', fontSize:10, fill:C.bad, position:'insideTopLeft' }} />
        <Line name="SQL LIKE + sort" dataKey="sql" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Trie, cached top 5" dataKey="trie" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Matching rows', v:fmtInt(c.matches) }, { k:'Database time', v:ms(c.ms), tone: c.ms <= CH13.budgetMs ? 'good' : 'bad' }, { k:'Database capacity', v:ps(c.dbRps) }],
      note:`Rows read at CH13.disk1mbNs per MB plus one CH13.seekMs (book ch. 2 Table 2-2); sort at CH13.compareNs per comparison; matches from FIRST_LETTER_PCT and CH13.branching (assumptions). Capacity: CH13.dbNodes × min(MODEL.dbQpsPerNode, CH13.cores × 1000 ÷ time). ${FLEET_NOTE}`,
    };
  }

  case 'ac-trie': {
    const trie = buildTrie(TRIE_T), p = lc(w.tPrefix), r = topkSearch(trie, p, 6);
    const deepest = r.path[r.path.length - 1] ?? '', node = trie.get(p);
    const nodes = trie.size, used = nodes - 1;
    return {
      ...std, focus:r.path.map(trieId),
      panel: <div className="space-y-3">
        <Row><Text label="Prefix" value={w.tPrefix} onChange={v => set('tPrefix', lc(v))} />{['tr', 'tree', 'wi', 'to', 'tx'].map(x => <Btn key={x} on={p === x} onClick={() => set('tPrefix', x)}>{x}</Btn>)}</Row>
        <Line1 tone={r.found ? 'good' : 'bad'}>{!p ? 'The root: the empty string.' : r.found
          ? <>Found in {p.length} step{p.length > 1 ? 's' : ''}. “{p}” is {node?.f !== undefined ? <b>a stored query</b> : <b>a prefix only</b>}{node && node.children.length ? <>; below it: {r.valid.map(x => x.q).join(', ')}</> : ''}.</>
          : <>Not in the trie: the walk stops at “{deepest || 'root'}” because no child is ‘{p[deepest.length]}’.</>}</Line1>
        <Tbl head={['Quantity', 'Value']} rows={[['Nodes, with the root', nodes], ['Stored queries', TRIE_T.length], ['Child slots (26 per node)', fmtInt(nodes * CH13.alphabet)],
          ['Slots in use', `${used} (${pct(used / (nodes * CH13.alphabet) * 100)})`], ['Bytes per node: 1 character + 26 pointers', `${1 + CH13.alphabet * CH13.pointerBytes} B`]]} />
      </div>,
      metrics:[{ k:'Steps to the prefix', v:`${r.path.length - 1}` }, { k:'Slots in use', v:pct(used / (nodes * CH13.alphabet) * 100) }],
      note:`Pointers are CH13.pointerBytes (assumption). ${FLEET_NOTE}`,
    };
  }

  case 'ac-freq': {
    const entries = TRIE_T.map(x => ({ q:x.q, f:w.freqs[x.q] ?? x.f })), trie = buildTrie(entries, entries.length);
    const top = trie.get('')!.top;
    return {
      ...std, overrides:Object.fromEntries(entries.map(x => [trieId(x.q), { label:freqLabel(trie.get(x.q)!) }])), focus:top.slice(0, 1).map(x => trieId(x.q)),
      panel: <div className="space-y-3">
        <Row>{entries.map(x => <Slider key={x.q} label={x.q} min={0} max={60} value={x.f} onChange={v => set('freqs', { ...w.freqs, [x.q]:v })} show={`${x.f}`} />)}
          <Btn onClick={() => set('freqs', {})}>Table 13-2 values</Btn></Row>
        <div className="flex flex-wrap items-start gap-6">
          <Tbl caption="Table 13-2: query frequencies (book, and now)" head={['Query', 'Book', 'Now']} rows={TRIE_T.map(x => [x.q, x.f, <b key={x.q}>{w.freqs[x.q] ?? x.f}</b>])} />
          <Tbl caption="Ranking of every query" head={['Rank', 'Query']} rows={top.map((x, i) => [`${i + 1}`, `${x.q}: ${x.f}`])} />
        </div>
      </div>,
      metrics:[{ k:'Most searched', v:`${top[0].q}: ${top[0].f}` }, { k:'Bytes per query node', v:`${1 + CH13.alphabet * CH13.pointerBytes + CH13.freqBytes} B` }],
      note:`Frequencies are stored in CH13.freqBytes (assumption). ${FLEET_NOTE}`,
    };
  }

  case 'ac-topk': {
    const trie = buildTrie(TRIE_B7), p = lc(w.kPrefix), r = topkSearch(trie, p, w.kK), step = w.kStep;
    const book = topkSearch(buildTrie(TRIE_T), 'tr', 2);
    const sc = lookupCost('scan', p || 'b'), perServer = acServerRps(sc.ms);
    const focus = step === 1 ? r.path : step === 2 ? r.subtree : step === 3 ? r.top.map(x => x.q) : [];
    return {
      ...std, baseMs:acBaseMs(sc.ms), capRps:alive('api') ? AC_SERVERS * perServer : 0, focus:focus.map(trieId),
      panel: <div className="space-y-3">
        <Row><Text label="Prefix" value={w.kPrefix} onChange={v => set('kPrefix', lc(v))} /><Slider label="k" min={1} max={5} value={w.kK} onChange={v => set('kK', v)} show={`${w.kK}`} />
          <Seg label="Show" value={step} options={[{ v:1, t:'1. Find prefix' }, { v:2, t:'2. Collect subtree' }, { v:3, t:'3. Sort, top k' }]} onChange={v => set('kStep', v)} /></Row>
        <Tbl head={['Step', 'Result here', 'Complexity']} rows={[
          ['1. Find the prefix node', r.found ? `${r.path.length - 1} steps to “${p}”` : `“${p}” is not in the trie`, 'O(p)'],
          ['2. Traverse the subtree for valid children', `${r.subtree.length} nodes visited, ${r.valid.length} valid: ${r.valid.map(x => `${x.q}: ${x.f}`).join(', ') || 'none'}`, 'O(c)'],
          ['3. Sort, keep the top k', `Top ${w.kK}: ${topText(r.top)}`, 'O(c log c)']]} hi={i => i === step - 1} />
        <Line1>The book’s text runs it on the trie of stage 9 with “tr” and k = 2: valid nodes tree: 10, true: 35, try: 29; top 2 <b>{topText(book.top)}</b>.</Line1>
        <Line1 tone={sc.ms <= CH13.budgetMs ? 'good' : 'bad'}>At scale (a trie of {fmtInt(CH13.trieQueries / 1e6)}M queries, {fmtInt(trieNodes() / 1e6)}M nodes), “{p || 'b'}” has about {fmtInt(sc.sub)} nodes below it:
          find {ms(sc.findMs)} + walk {ms(sc.walkMs)} + sort {ms(sc.sortMs)} = <b>{ms(sc.ms)}</b> of CPU per request. One server answers {fmt(perServer, 1)} per second.</Line1>
      </div>,
      chartTitle:'Time per request (ms, log) against prefix length: basic algorithm vs cached top k',
      chart: <LineChart data={lookupSeries(p || 'b')}><CartesianGrid stroke={C.grid} /><XAxis dataKey="p" fontSize={11} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={CH13.budgetMs} stroke={C.bad} strokeDasharray="4 4" />
        <Line name="Basic: walk and sort" dataKey="scan" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Cached top k (stage 12)" dataKey="cached" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'CPU per request', v:ms(sc.ms), tone: sc.ms <= CH13.budgetMs ? 'good' : 'bad' }, { k:'Per server', v:`${fmt(perServer, 1)}/s` }],
      note:`Node visit = CH13.nodeNs (book ch. 2 Table 2-2: main memory reference). Subtree size from CH13.trieQueries × CH13.nodesPerQuery, FIRST_LETTER_PCT and CH13.branching; CH13.compareNs and CH13.cores are assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'ac-limit': {
    const q = lc(w.longQ), p = q.length, capped = Math.min(p, CH13.maxPrefix), saved = Math.max(0, p - CH13.maxPrefix);
    const series = Array.from({ length:13 }, (_, i) => ({ len:i * 10, none:i * 10, cap:Math.min(i * 10, CH13.maxPrefix) }));
    return {
      ...std,
      panel: <div className="space-y-3">
        <Text label="Query" value={w.longQ} onChange={v => set('longQ', lc(v))} wide />
        <p className="break-all rounded border border-line bg-white px-3 py-2 font-mono text-xs">{q.slice(0, CH13.maxPrefix)}<span className="text-muted line-through">{q.slice(CH13.maxPrefix)}</span></p>
        <Line1 tone="good">Typed {p} characters; the server walks {capped} steps at most. {saved > 0 ? `The last ${saved} characters share the suggestions of the first ${CH13.maxPrefix}, and the client can skip ${saved} requests.` : 'Under the cap: nothing is cut.'}</Line1>
      </div>,
      chartTitle:`Steps to find the prefix node against characters typed. The cap is ${CH13.maxPrefix}`,
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="len" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.min(120, Math.round(p / 10) * 10)} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="No limit: O(p)" dataKey="none" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name={`Limit ${CH13.maxPrefix}: O(1)`} dataKey="cap" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Steps', v:`${capped}` }, { k:'Requests skipped', v:`${saved}` }, { k:'Find time', v:ms(capped * CH13.nodeNs / 1e6) }],
      note:`CH13.maxPrefix from book p.10; a step costs CH13.nodeNs (book ch. 2 Table 2-2). ${FLEET_NOTE}`,
    };
  }

  case 'ac-cache': {
    const k = w.cacheK, q = Q_STOPS[w.qStop] * 1e6, trie = buildTrie(TRIE_B8, k);
    const plain = trieMemory(q, k, false), cached = trieMemory(q, k, true);
    const scan = lookupCost('scan', 'be', q), hit = lookupCost('cached', 'be', q, k);
    return {
      ...std, overrides:Object.fromEntries([...trie.values()].filter(t => t.prefix).map(t => [trieId(t.prefix), { label:topLabel(t) }])),
      panel: <div className="space-y-3">
        <Row><Slider label="k cached per node" min={1} max={10} value={k} onChange={v => set('cacheK', v)} show={`${k}`} />
          <Slider label="Queries in the trie" min={0} max={Q_STOPS.length - 1} value={w.qStop} onChange={v => set('qStop', v)} show={`${Q_STOPS[w.qStop]} million`} /></Row>
        <Line1>The node for “be” stores <b>{topText(trie.get('be')!.top)}</b>. Reading it costs one short walk and {k} list entries.</Line1>
        <Tbl head={['', 'Basic trie', `Top ${k} cached at each node`]} rows={[
          ['Bytes per node', `${plain.base} B`, `${cached.base} + ${cached.top} B`],
          ['Memory', fmtBytes(plain.bytes), fmtBytes(cached.bytes)],
          [`Cache servers (${MODEL.cacheServerGB} GB each)`, `${plain.servers}`, `${cached.servers}`],
          ['Time for “be”', ms(scan.ms), ms(hit.ms)]]} />
        <Line1 tone="good">Space for time: {fmt((cached.bytes / plain.bytes - 1) * 100, 0)}% more memory makes each request about {fmtInt(scan.ms / hit.ms)} times faster.</Line1>
      </div>,
      chartTitle:'Trie memory (GB) against queries stored (millions)',
      chart: <LineChart data={memorySeries(k)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Q_STOPS[w.qStop]} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Basic trie" dataKey="plain" stroke={C.good} dot={false} isAnimationActive={false} /><Line name={`Top ${k} cached`} dataKey="cached" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Memory', v:fmtBytes(cached.bytes) }, { k:'Cache servers', v:`${cached.servers}` }, { k:'Time per request', v:ms(hit.ms), tone:'good' }],
      note:`A node is 1 + CH13.alphabet × CH13.pointerBytes + CH13.freqBytes bytes; each cached entry is a 20-byte query (book p.2) + CH13.freqBytes. Trie size: CH13.nodesPerQuery (assumption). Servers: MODEL.cacheServerGB. ${FLEET_NOTE}`,
    };
  }

  case 'ac-pipeline': {
    const r = rebuild(w.every), opt = REBUILD.find(x => x.id === w.every)!;
    const cacheCap = trieCacheServers() * CH13.trieServerRps, cacheUp = alive('cache'), dbUp = alive('triedb');
    const cap = cacheUp ? cacheCap - r.liveWrites : dbUp ? trieDbRps() : 0;
    const label = w.every === 'rt' ? 'Update on every search' : `Update ${opt.t.toLowerCase()}`;
    return {
      ...std, baseMs: cacheUp ? AC_BASE_MS : acBaseMs() + CH13.seekMs, capRps:cap,
      edges:[{ id:'logs-agg', source:'logs', target:'agg' }, { id:'agg-aggdata', source:'agg', target:'aggdata' }, { id:'aggdata-workers', source:'aggdata', target:'workers' },
        { id:'workers-triedb', source:'workers', target:'triedb', label }, { id:'triedb-cache', source:'triedb', target:'cache', label: w.every === 'rt' ? 'live copy' : `${opt.t} snapshot of DB` }],
      panel: <div className="space-y-3">
        <Seg label="Rebuild the trie" value={w.every} options={REBUILD.map(x => ({ v:x.id, t:x.t }))} onChange={v => set('every', v)} />
        <Tbl head={['', 'Value']} rows={[['One build (workers)', `${fmtDuration(r.buildS)} with ${CH13.workers} workers`],
          ['Average age of suggestions', w.every === 'rt' ? 'about 0' : fmtDuration(r.lagS)],
          ['Builds per week', `${fmt(r.buildsPerWeek, 0)}`], ['Worker time per week', `${fmt(r.workerHours, 1)} hours`],
          ['Node writes on the serving trie', w.every === 'rt' ? ps(r.liveWrites) : 'none: swapped in whole']]} />
        <Line1 tone={w.every === 'rt' ? 'bad' : 'good'}>{w.every === 'rt'
          ? `Every search rewrites its node and every ancestor: ${fmtInt(r.liveWrites)} node writes a second compete with reads on Trie Cache, which serves ${fmtInt(cacheCap)} operations a second.`
          : `The serving trie is never written between builds. Suggestions are on average ${fmtDuration(r.lagS)} old.`}</Line1>
        {!alive('workers') && <Line1 tone="bad">Workers are down: no new trie is built, and suggestions keep aging.</Line1>}
      </div>,
      chartTitle:'Rebuild interval: suggestion age (hours) vs worker time per week (hours), log',
      chart: <BarChart data={rebuildSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} /><YAxis fontSize={11} scale="log" domain={[0.1, 'auto']} allowDataOverflow /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar name="Average age of suggestions" dataKey="lag" fill={C.bad} isAnimationActive={false} /><Bar name="Worker hours per week" dataKey="work" fill={C.accent} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Suggestion age', v: w.every === 'rt' ? 'live' : fmtDuration(r.lagS) }, { k:'Live writes', v:ps(r.liveWrites), tone: r.liveWrites ? 'bad' : 'good' }],
      note:`Build time: CH13.trieQueries ÷ (CH13.buildQps × CH13.workers), assumptions. Live writes: searches per second × 20 characters (book p.2), each costing one cache operation. Trie Cache: trie memory ÷ MODEL.cacheServerGB servers × CH13.trieServerRps; Trie DB: CH13.dbNodes × MODEL.dbQpsPerNode. Base latency ${fmt(AC_BASE_MS, 1)} ms (CH13.nearRttMs + CH13.dcRttMs).`,
    };
  }

  case 'ac-logs': {
    const agg = aggregate(w.logs, w.logBy), v = logVolume();
    const add = () => {
      const q = lc(w.logDraft.trim()); if (!q) return;
      const last = w.logs[w.logs.length - 1]?.t ?? '2019-10-01 00:00:00';
      const t = new Date(Date.parse(last.replace(' ', 'T') + 'Z') + 86400e3 + 61e3).toISOString().replace('T', ' ').slice(0, 19);
      set('logs', [...w.logs, { q, t }]);
    };
    const chart = ['2019-10-01', '2019-10-08', '2019-10-15'].map(t => ({ t, tree:TABLE_13_4.find(r => r.q === 'tree' && r.t === t)!.f, toy:TABLE_13_4.find(r => r.q === 'toy' && r.t === t)!.f }));
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Text label="Search" value={w.logDraft} onChange={v => set('logDraft', lc(v))} /><Btn onClick={add} disabled={!alive('logs')}>Log it (one day later)</Btn>
          <Btn onClick={() => set('logs', TABLE_13_3)}>Table 13-3 rows</Btn><Seg label="Aggregate by" value={w.logBy} options={[{ v:'day', t:'Day' }, { v:'week', t:'Week' }]} onChange={v => set('logBy', v)} /></Row>
        <div className="flex flex-wrap items-start gap-6">
          <Tbl caption="Table 13-3: the analytics log, append-only, drawn live" head={['query', 'time']} rows={w.logs.map(r => [r.q, r.t])} />
          <Tbl caption={`Aggregated by ${w.logBy}${alive('agg') ? '' : ' (aggregators down: stale)'}`} head={['query', 'time', 'frequency']} rows={(alive('agg') ? agg : aggregate(TABLE_13_3, w.logBy)).map(r => [r.q, r.t, r.f])} />
          <Tbl caption="Table 13-4: the book’s weekly aggregate" head={['query', 'time', 'frequency']} rows={TABLE_13_4.map(r => [r.q, r.t, fmtInt(r.f)])} />
        </div>
        <Line1>At the book’s scale: {fmtInt(v.perDay / 1e6)}M log rows a day × {v.rawRow} B = {fmtBytes(v.rawPerDay)} a day, {fmtBytes(v.rawPerWeek)} a week. The weekly aggregate keeps about {fmtInt(v.aggRowsPerWeek / 1e6)}M rows × {v.aggRow} B = {fmtBytes(v.aggPerWeek)}.</Line1>
      </div>,
      chartTitle:'Weekly frequency from Table 13-4 (week starting)',
      chart: <BarChart data={chart}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar name="tree" dataKey="tree" fill={C.accent} isAnimationActive={false} /><Bar name="toy" dataKey="toy" fill={C.good} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Raw log per day', v:fmtBytes(v.rawPerDay) }, { k:'Aggregated per week', v:fmtBytes(v.aggPerWeek) }],
      note:`Log row = 20-byte query (book p.2) + CH13.timeBytes; aggregated row adds CH13.freqBytes; CH13.weeklyDistinctPct is an assumption. Weeks start on 2019-10-01, as in Table 13-4. ${FLEET_NOTE}`,
    };
  }

  case 'ac-triedb': {
    const trie = buildTrie(TRIE_B10), keys = [...trie.values()].filter(t => t.prefix), key = trie.has(w.dbKey) ? w.dbKey : 'be';
    const path = Array.from({ length:key.length + 1 }, (_, i) => key.slice(0, i));
    const read = storeRead(w.store), writeOne = w.store === 'kv' ? `${key.length} keys (the node and its ancestors)` : `the whole snapshot (${fmtBytes(storeRead('doc'))})`;
    return {
      ...std, focus:path.map(trieId),
      panel: <div className="space-y-3">
        <Seg label="Trie DB" value={w.store} options={[{ v:'doc', t:'Document store (MongoDB [4])' }, { v:'kv', t:'Key-value store' }]} onChange={v => set('store', v)} />
        <figure>
          <Tbl head={['Key', 'Value']} rows={keys.map(t => [<button key={t.prefix} onClick={() => set('dbKey', t.prefix)} aria-pressed={key === t.prefix} className="underline decoration-line underline-offset-2 hover:text-accent">{t.prefix}</button>, topText(t.top)])}
            hi={i => keys[i].prefix === key} />
          <figcaption className="pt-1 text-xs text-muted">Figure 13-10 (right): each trie node as a key-value pair, drawn live. The book lists values unsorted; they are sorted here, as the query service returns them.</figcaption>
        </figure>
        <Line1>{w.store === 'kv' ? <>get(“{key}”) returns <b>{topText(trie.get(key)!.top)}</b> in one read of about {fmtBytes(read)}.</>
          : <>The serialized trie is one document: a cache miss reloads about {fmtBytes(read)} to answer “{key}”.</>} Changing one node rewrites {writeOne}.</Line1>
      </div>,
      chartTitle:'Bytes read on a cache miss (log) against queries in the trie',
      chart: <LineChart data={trieStoreSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="q" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Document: whole snapshot" dataKey="doc" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Key-value: one prefix" dataKey="kv" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Read on a miss', v:fmtBytes(read), tone: w.store === 'kv' ? 'good' : 'bad' }, { k:'Keys', v:`${keys.length}` }],
      note:`Value = k × (20-byte query + CH13.freqBytes) + a key of up to CH13.maxPrefix bytes. Snapshot = trieMemory(). Prefix keys in a hash table follow the prefix hash tree [3]. ${FLEET_NOTE}`,
    };
  }

  case 'ac-qservice': {
    const q = queryPath({ hitPct:w.hit, apiAlive:alive('api'), cacheAlive:alive('cache'), dbAlive:alive('db') });
    const cap = alive('cache') && !alive('db') ? Math.min(q.api, q.cache) : q.cap, dbLoad = alive('db') ? load * q.miss : 0;
    const failPct = alive('db') ? 0 : q.miss * 100;
    return {
      ...std, baseMs:AC_BASE_MS + q.miss * q.missMs, capRps:cap, outage:!alive('cache') && !alive('db'),
      panel: <div className="space-y-3">
        <Row><Slider label="Trie Cache hit rate" min={0} max={99} value={w.hit} onChange={v => set('hit', v)} show={pct(w.hit, 0)} /></Row>
        <Tbl head={['Tier', 'Capacity', 'Load now']} rows={[['API servers', ps(q.api), ps(load)], [`Trie Cache (${trieCacheServers()} servers)`, alive('cache') ? ps(q.cache) : 'offline', alive('cache') ? ps(load) : '–'],
          ['Trie DB (misses)', alive('db') ? ps(q.db) : 'offline', ps(dbLoad)]]} hi={i => i === 2 && dbLoad > q.db} />
        <Line1 tone={dbLoad > q.db ? 'bad' : 'good'}>{!alive('cache') ? 'Trie Cache is down: every request goes to Trie DB.' : `${pct(q.miss * 100)} of requests miss and are replenished from Trie DB, then served from the cache.`}
          {failPct > 0 && ` Trie DB is down: ${pct(failPct)} of requests (the misses) get no suggestions.`}</Line1>
      </div>,
      chartTitle:'Trie DB load (requests/s) against hit rate (%) at the current traffic',
      chart: <LineChart data={hitSeries(load)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="h" fontSize={11} unit="%" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={[50, 60, 70, 80, 85, 90, 95, 98, 99].reduce((a, b) => Math.abs(b - w.hit) < Math.abs(a - w.hit) ? b : a)} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Trie DB load" dataKey="db" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Trie DB capacity" dataKey="cap" stroke={C.good} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Trie DB load', v:ps(dbLoad), tone: dbLoad > q.db ? 'bad' : undefined }, { k:'Misses failing', v:pct(failPct), tone: failPct ? 'bad' : undefined }],
      note:`A miss adds CH13.seekMs + CH13.dcRttMs. Trie DB: CH13.dbNodes × MODEL.dbQpsPerNode; Trie Cache: CH13.trieServerRps per server; hit rate CH13.hitPct by default (assumptions). ${FLEET_NOTE}`,
    };
  }

  case 'ac-browser': {
    const hitPct = browserHitPct(w.maxAge), admitted = load * (1 - hitPct / 100), json = ajaxBytes();
    const type = (raw:string) => {
      const v = lc(raw); set('bTyped', v);
      if (!v || v === w.bTyped) return;
      const seen = w.bSeen[v], fresh = seen !== undefined && w.bClock - seen < w.maxAge;
      if (!fresh) set('bSeen', { ...w.bSeen, [v]:w.bClock });
      set('bLog', [{ p:v, cache:fresh }, ...w.bLog].slice(0, 60));
    };
    const sent = w.bLog.filter(x => !x.cache).length, fromCache = w.bLog.length - sent;
    const series = [0, 5, 15, 30, 60, 90, 120].map(m => ({ m, none:Math.round(load), cached:Math.round(load * (1 - browserHitPct(m * 60) / 100)) }));
    return {
      ...std, admitted,
      panel: <div className="space-y-3">
        <Row><Text label="Search box" value={w.bTyped} onChange={type} />
          <Btn onClick={() => set('bClock', w.bClock + 1800)}>Wait 30 minutes</Btn><Btn onClick={() => { set('bSeen', {}); set('bLog', []); set('bClock', 0); }}>Clear browser cache</Btn>
          <Slider label="max-age" min={0} max={7200} step={300} value={w.maxAge} onChange={v => set('maxAge', v)} show={`${fmtInt(w.maxAge)} s`} /></Row>
        <div className="flex flex-wrap items-start gap-6">
          <figure className="min-w-0 max-w-md">
            <div className="rounded border border-line bg-white px-3 py-2 font-mono text-[11px] leading-relaxed">
              <div className="text-muted">Request URL: …/complete/search?q=system design interview</div><div className="text-muted">Request method: GET · Status code: 200 OK</div>
              <div className="mt-1 text-muted">Response headers</div>
              <div className="rounded border border-ink px-1">cache-control: private, max-age={w.maxAge}</div>
              <div>content-type: application/json; charset=UTF-8</div><div>content-encoding: br</div><div>date: Tue, 17 Dec 2019 22:52:01 GMT</div>
              <div>expires: Tue, 17 Dec 2019 22:52:01 GMT</div><div>x-frame-options: SAMEORIGIN</div>
            </div>
            <figcaption className="pt-1 text-xs text-muted">Figure 13-12: the autocomplete response header, redrawn (a subset). max-age follows the slider.</figcaption>
          </figure>
          <div className="min-w-0 space-y-1 text-xs"><div className="text-muted">Browser clock {fmtDuration(w.bClock)} · last requests:</div>
            {w.bLog.slice(0, 8).map((x, i) => <div key={i} className="font-mono">{x.p} <span className={x.cache ? 'text-good' : 'text-muted'}>{x.cache ? 'from browser cache' : 'sent (AJAX)'}</span></div>)}
            {w.bLog.length === 0 && <div className="text-muted">Type, backspace, retype.</div>}</div>
        </div>
        <Line1>AJAX: each keystroke fetches about {fmtBytes(json)} of JSON instead of a {fmtBytes(CH13.pageBytes)} page. At {fmtInt(admitted)} requests/s that is {fmtBytes(admitted * json)}/s rather than {fmtBytes(admitted * CH13.pageBytes)}/s.</Line1>
      </div>,
      chartTitle:'Requests reaching the servers against max-age (minutes)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={series.reduce((a, b) => Math.abs(b.m * 60 - w.maxAge) < Math.abs(a.m * 60 - w.maxAge) ? b : a).m} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="No browser cache" dataKey="none" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Browser cache" dataKey="cached" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Answered by browsers', v:pct(hitPct) }, { k:'This session', v:`${sent} sent, ${fromCache} from cache` }],
      note:`max-age=3600 from book p.16. CH13.repeatPct (repeats within an hour), CH13.pageBytes and the JSON sizes are assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'ac-sampling': {
    const N = SAMPLE_STOPS[w.sampleStop], v = logVolume(N);
    const est = TABLE_13_1.map(x => { const f = x.f * 1000, mean = f / N, s = Math.max(0, Math.round(mean + gauss(`${x.q}|${w.seed}|${N}`) * Math.sqrt(mean)));
      return { q:x.q, f, est:s * N }; });
    const byEst = [...est].sort((a, b) => b.est - a.est), same = byEst.slice(0, CH13.k).every((x, i) => x.q === TABLE_13_1[i].q);
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Slider label="Log 1 in N" min={0} max={SAMPLE_STOPS.length - 1} value={w.sampleStop} onChange={v => set('sampleStop', v)} show={`N = ${N}`} />
          <Btn onClick={() => set('seed', w.seed + 1)}>Sample again</Btn></Row>
        <Tbl caption="Table 13-1 frequencies as weekly counts (× 1,000), and what the sampled log estimates" head={['Query', 'True count', 'Estimated', 'True rank', 'Estimated rank']}
          rows={est.map((x, i) => [x.q, fmtInt(x.f), fmtInt(x.est), `${i + 1}`, <Mark key={x.q} ok={byEst.indexOf(x) === i}>{byEst.indexOf(x) + 1}</Mark>])} />
        <Line1 tone={same ? 'good' : 'bad'}>{same ? 'The top 5 comes out the same.' : 'The sampled top 5 differs from the true one: close counts swapped.'} Logging 1 in {N} cuts the raw log to {fmtBytes(v.rawPerDay)} a day.</Line1>
      </div>,
      chartTitle:'Log size per day (GB, left) and error for a query seen 10,000 times a week (%, right), against N',
      chart: <LineChart data={samplingSeries(10_000)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} scale="log" domain={[1, 1000]} type="number" ticks={[1, 10, 100, 1000]} />
        <YAxis yAxisId="l" fontSize={11} scale="log" domain={['auto', 'auto']} /><YAxis yAxisId="r" orientation="right" fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="l" x={N} stroke={C.soft} strokeDasharray="4 4" />
        <Line yAxisId="l" name="Log GB per day" dataKey="gb" stroke={C.good} dot={false} isAnimationActive={false} /><Line yAxisId="r" name="Count error ±" dataKey="err" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Log per day', v:fmtBytes(v.rawPerDay) }, { k:'Error at 10,000/week', v:`± ${pct(sampleError(10_000, N) * 100)}` }, { k:'Top 5 unchanged', v: same ? 'Yes' : 'No', tone: same ? 'good' : 'bad' }],
      note:`Sampling error: one standard deviation of a Poisson count, √(N ÷ f). Samples are drawn deterministically (hash32). Log row size from logVolume(). ${FLEET_NOTE}`,
    };
  }

  case 'ac-update': {
    const before = buildTrie(TRIE_B10), after = buildTrie(TRIE_B10.map(x => x.q === 'beer' ? { ...x, f:w.beer } : x));
    const changed = [...after.values()].filter(t => t.top.some(x => x.q === 'beer')).map(t => t.prefix);
    const U = UPD_STOPS[w.updStop], uw = updateWrites(U);
    return {
      ...std, focus:changed.map(trieId), overrides:Object.fromEntries([...after.values()].filter(t => t.prefix).map(t => [trieId(t.prefix), { label:topLabel(t) }])),
      panel: <div className="space-y-3">
        <Row><Slider label="beer frequency" min={0} max={60} value={w.beer} onChange={v => set('beer', v)} show={`${w.beer}`} />
          <Btn onClick={() => set('beer', 10)}>Before: 10</Btn><Btn onClick={() => set('beer', 30)}>Book: 30</Btn></Row>
        <figure>
          <Tbl head={['Node', 'Before (beer: 10)', `Now (beer: ${w.beer})`]} rows={[...after.values()].filter(t => t.prefix).map(t => [t.prefix, topText(before.get(t.prefix)!.top), topText(t.top)])}
            hi={i => changed.includes([...after.values()].filter(t => t.prefix)[i].prefix)} />
          <figcaption className="pt-1 text-xs text-muted">Figure 13-13 as a table: left side (beer: 10) and right side, drawn live. Highlighted nodes are rewritten.</figcaption>
        </figure>
        <Row><Slider label="Updates per week" min={0} max={UPD_STOPS.length - 1} value={w.updStop} onChange={v => set('updStop', v)} show={kfmt(U)} /></Row>
        <Line1 tone={uw.direct < uw.rebuild ? 'good' : 'bad'}>Option 2 writes {kfmt(uw.direct)} nodes a week ({kfmt(U)} updates × 20 levels); option 1 writes {kfmt(uw.rebuild)} once. {uw.direct < uw.rebuild ? 'Direct updates write less here, but each write lands on the trie being read.' : 'A weekly rebuild is cheaper at this rate.'}</Line1>
      </div>,
      chartTitle:'Node writes per week (log) against updates per week',
      chart: <LineChart data={updateSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="u" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={U} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Option 1: weekly rebuild" dataKey="rebuild" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="Option 2: update nodes directly" dataKey="direct" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Nodes rewritten', v:`${changed.length}` }, { k:'Writes per week (option 2)', v:kfmt(uw.direct) }],
      note:`An update rewrites one node per character of a 20-byte query (book p.2); a rebuild writes trieNodes() (CH13.nodesPerQuery, assumption). ${FLEET_NOTE}`,
    };
  }

  case 'ac-filter': {
    const src = TABLE_13_1.filter(x => !w.purged.includes(x.q)), cached = src.filter(x => x.q.startsWith('tw')).sort((a, b) => b.f - a.f).slice(0, w.cachedK);
    const on = alive('filter'), shown = (on ? cached.filter(x => !w.blocked.includes(x.q)) : cached).slice(0, CH13.k);
    const leak = shown.filter(x => w.blocked.includes(x.q)).length;
    return {
      ...std, baseMs:AC_BASE_MS + (on ? CH13.filterMs : 0),
      panel: <div className="space-y-3">
        <Row><Slider label="Suggestions cached per node" min={CH13.k} max={8} value={w.cachedK} onChange={v => set('cachedK', v)} show={`${w.cachedK}`} />
          <Btn onClick={() => set('purged', w.blocked)} disabled={w.blocked.every(b => w.purged.includes(b))}>Run next weekly build</Btn>
          <Btn onClick={() => { set('blocked', []); set('purged', []); }}>Reset</Btn></Row>
        <div className="flex flex-wrap items-start gap-6">
          <div className="space-y-1 text-xs"><div className="text-muted">Cached for “tw” in Trie Cache (click to block):</div>
            {cached.map(x => <div key={x.q}><Btn on={w.blocked.includes(x.q)} onClick={() => set('blocked', flip(w.blocked, x.q))}>{w.blocked.includes(x.q) ? 'Unblock' : 'Block'}</Btn> <span className={w.blocked.includes(x.q) ? 'text-bad line-through' : ''}>{x.q}: {x.f}</span></div>)}
            {w.purged.length > 0 && <div className="text-muted">Removed from the database: {w.purged.join(', ')}</div>}</div>
          <Suggest typed="tw" items={shown.map(x => ({ q:x.q, bad:w.blocked.includes(x.q) }))} caption="What the API servers return, after the filter layer." />
        </div>
        <Line1 tone={!on && leak ? 'bad' : shown.length < CH13.k ? 'bad' : 'good'}>{!on && leak ? `The filter layer is down: ${leak} blocked suggestion${leak > 1 ? 's' : ''} reach users.`
          : shown.length < CH13.k ? `Only ${shown.length} of ${CH13.k}: blocked items leave gaps. Cache spares per node, or run the next build.` : `A full list of ${CH13.k}.`}</Line1>
      </div>,
      metrics:[{ k:'Returned', v:`${shown.length} of ${CH13.k}`, tone: shown.length === CH13.k && !leak ? 'good' : 'bad' }, { k:'Blocked rules', v:`${w.blocked.length}` }],
      note:`Data: Table 13-1 for “tw”. The filter adds CH13.filterMs (assumption). Each extra cached entry costs 28 bytes per node (stage 12). ${FLEET_NOTE}`,
    };
  }

  case 'ac-shard': {
    const n = w.nShards, sh = naiveShards(n), busiest = sh.reduce((a, b) => b.pct > a.pct ? b : a), cap = Math.min(fleet, shardCap(sh));
    return {
      ...std, capRps:cap, hide:Array.from({ length:26 }, (_, i) => `sh${i}`).filter((_, i) => i >= n), hot:[`sh${sh.indexOf(busiest)}`],
      overrides:Object.fromEntries(sh.map((s, i) => [`sh${i}`, { label:`Shard ${i + 1}: ${shardName(s)} · ${pct(s.pct)}` }])),
      panel: <div className="space-y-3">
        <Row><Slider label="Shards" min={1} max={26} value={n} onChange={v => set('nShards', v)} show={`${n}`} />
          <Btn onClick={() => set('nShards', 2)}>2: a–m, n–z</Btn><Btn onClick={() => set('nShards', 3)}>3: a–i, j–r, s–z</Btn><Btn onClick={() => set('nShards', 26)}>26: one per letter</Btn></Row>
        <Line1 tone={cap >= load ? 'good' : 'bad'}>The busiest shard, {shardName(busiest)}, gets {pct(busiest.pct)} of requests against an even {pct(100 / n)}. It saturates at {ps(CH13.trieServerRps)} when total traffic reaches {ps(shardCap(sh))}.</Line1>
        <Tbl caption="Second level: ‘a’ split into four servers (book p.17)" head={['Shard', 'Share of all queries']} rows={SECOND_LEVEL_A.map(s => [s.name, pct(s.pct, 2)])} />
      </div>,
      chartTitle:'Share of queries per shard (%). Dashed: an even split',
      chart: <BarChart data={sh.map((s, i) => ({ name:shardName(s), pct:+s.pct.toFixed(1), i }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="name" fontSize={10} interval={0} /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} />
        <ReferenceLine y={100 / n} stroke={C.muted} strokeDasharray="4 4" />
        <Bar dataKey="pct" name="Share" isAnimationActive={false}>{sh.map((s, i) => <Cell key={i} fill={s === busiest ? C.bad : C.accent} />)}</Bar></BarChart>,
      metrics:[{ k:'Busiest shard', v:`${shardName(busiest)}: ${pct(busiest.pct)}`, tone:'bad' }, { k:'Storage capacity', v:ps(shardCap(sh)) }],
      note:`FIRST_LETTER_PCT and SECOND_LETTER_PCT are assumptions shaped like English (dictionary first letters; letter frequency). Each shard serves CH13.trieServerRps (assumption). ${FLEET_NOTE}`,
    };
  }

  case 'ac-shardmap': {
    const n = w.mapN, sh = w.smart ? smartShards(n) : naiveShards(n), cap = Math.min(fleet, shardCap(sh));
    const pre = lc(w.mapPrefix), at = pre ? sh.findIndex(s => pre[0] >= s.from && pre[0] <= s.to) : -1;
    const node = (i:number) => `sh${Math.min(i, 2) + 1}`;
    const uz = 'uvwxyz'.split('').reduce((s, c) => s + FIRST_LETTER_PCT[c], 0);
    const rest = sh.slice(2);
    return {
      ...std, capRps:cap, focus:['smm', ...(at >= 0 ? [node(at)] : [])], hide: n === 1 ? ['sh2', 'sh3'] : n === 2 ? ['sh3'] : [],
      overrides:{ sh1:{ label:`Shard 1: ${shardName(sh[0])} · ${pct(sh[0].pct)}` }, ...(n > 1 ? { sh2:{ label:`Shard 2: ${shardName(sh[1])} · ${pct(sh[1].pct)}` } } : {}),
        ...(rest.length ? { sh3:{ label: rest.length === 1 ? `Shard 3: ${shardName(rest[0])} · ${pct(rest[0].pct)}` : `Shards 3–${n}: ${shardName(rest[0])} … ${shardName(rest[rest.length - 1])}` } } : {}) },
      panel: <div className="space-y-3">
        <Row><Slider label="Shards" min={1} max={10} value={n} onChange={v => set('mapN', v)} show={`${n}`} />
          <Seg label="Split" value={w.smart ? 1 : 0} options={[{ v:0, t:'Naive: equal letters' }, { v:1, t:'Smart: from history' }]} onChange={v => set('smart', v === 1)} />
          <Text label="Prefix" value={w.mapPrefix} onChange={v => set('mapPrefix', lc(v))} /></Row>
        <Line1>{at >= 0 ? <>1. The shard map manager says “{pre}” lives on <b>shard {at + 1}</b> ({shardName(sh[at])}). 2. The web server reads it from that shard.</> : 'Type a prefix that starts with a–z.'}
          {at === 0 && !alive('sh1') && <span className="text-bad"> Shard 1 is down: this prefix gets no suggestions.</span>}</Line1>
        <Tbl head={['Shard', 'Range', 'Share']} rows={sh.map((s, i) => [`${i + 1}`, shardName(s), pct(s.pct)])} hi={i => i === at} />
        <Line1>The book’s example holds in this model: ‘s’ alone is {pct(FIRST_LETTER_PCT.s)} of queries, and ‘u’ to ‘z’ together {pct(uz)}, so each can be one shard.</Line1>
      </div>,
      chartTitle:'Busiest shard’s share (%) against number of shards',
      chart: <LineChart data={letterShardSeries().slice(0, 12)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={n} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Naive" dataKey="naive" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Smart" dataKey="smart" stroke={C.good} dot={false} isAnimationActive={false} />
        <Line name="Perfectly even" dataKey="even" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Busiest shard', v:pct(Math.max(...sh.map(s => s.pct))) }, { k:'Storage capacity', v:ps(shardCap(sh)) }],
      note:`Smart split: contiguous letter ranges that minimize the busiest shard (smartShards), from FIRST_LETTER_PCT (assumption). Single letters cannot go below ‘s’ at ${pct(FIRST_LETTER_PCT.s)}: split it by second letter beyond that. ${FLEET_NOTE}`,
    };
  }

  case 'ac-lang': {
    const enc = (s:string) => new TextEncoder().encode(s).length, cps = (s:string) => Array.from(s).length;
    const t = w.langText, b = enc(t), c = cps(t), nonAz = Array.from(t).filter(ch => !/[a-z ]/.test(ch)).length;
    const nodes = trieNodes(), arr = childArrayBytes(CH13.unicodeChars), map = childMapBytes(1);
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Text label="Text" value={t} onChange={v => set('langText', v)} />{LANGS.map(l => <Btn key={l.t} on={t === l.s} onClick={() => set('langText', l.s)}>{l.t}</Btn>)}</Row>
        <Tbl head={['Text', 'Characters', 'UTF-8 bytes', 'Bytes per character']} rows={LANGS.map(l => [`${l.t}: ${l.s}`, cps(l.s), enc(l.s), fmt(enc(l.s) / cps(l.s), 2)])} hi={i => LANGS[i].s === t} />
        <Line1 tone={nonAz ? 'bad' : 'good'}>“{t}” has {c} characters in {b} bytes; {nonAz} {nonAz === 1 ? 'is' : 'are'} outside a–z, so a 26-slot node cannot hold {nonAz === 1 ? 'it' : 'them'}.</Line1>
        <Tbl head={['Children stored as', 'Bytes per node', `Trie of ${fmtInt(nodes / 1e6)}M nodes`]} rows={[
          ['Array of 26 pointers (English)', `${childArrayBytes(CH13.alphabet)} B`, fmtBytes(nodes * childArrayBytes(CH13.alphabet))],
          [`Array of ${fmtInt(CH13.unicodeChars)} pointers (every Unicode character)`, fmtBytes(arr), fmtBytes(nodes * arr)],
          ['Hash map of the children present (about 1 per node)', `${map} B`, fmtBytes(nodes * map)]]} />
      </div>,
      metrics:[{ k:'UTF-8 bytes', v:`${b}` }, { k:'Characters', v:`${c}` }, { k:'Map vs full array', v:`${fmtInt(arr / map)}× smaller`, tone:'good' }],
      note:`Unicode 16.0 character count [5] in CH13.unicodeChars. A map entry is a 4-byte code point + CH13.pointerBytes, at CH13.mapSlack slots per child (assumption). ${FLEET_NOTE}`,
    };
  }

  case 'ac-country': {
    const cdn = w.cdn && alive('cdn'), rtt = (r:number, viaCdn:boolean) => viaCdn || r === 0 ? CH13.nearRttMs : CH13.farRttMs;
    const lat = (r:number, viaCdn:boolean) => fleet > 0 ? roundMs(latencyMs(load, fleet, acBaseMs(undefined, rtt(r, viaCdn)))) : null;
    const now = lat(w.region, cdn), ids = ['us', 'eu', 'asia'];
    const data = REGIONS.map((name, r) => ({ name, origin:lat(r, false), cdn:lat(r, true) }));
    return {
      ...std, baseMs:acBaseMs(undefined, rtt(w.region, cdn)), focus:[ids[w.region], cdn ? 'cdn' : 'api'],
      edges:[...ids.map(id => ({ id:`${id}-cdn`, source:id, target:'cdn' })), { id:'cdn-api', source:'cdn', target:'api', label: cdn ? 'weekly tries' : 'pass-through' }],
      panel: <div className="space-y-3">
        <Row><Seg label="User in" value={w.region} options={REGIONS.map((t, i) => ({ v:i as Region, t }))} onChange={v => set('region', v)} />
          <Check label="Serve tries from CDN edges" value={w.cdn} onChange={v => set('cdn', v)} /></Row>
        <Suggest typed="foot" items={COUNTRY_TOP[w.region].map(q => ({ q }))} caption={`The ${REGIONS[w.region]} trie for “foot”. Made-up examples: each country gets its own top 5.`} />
        <Line1 tone={budgetTone(now)}>{cdn ? 'Answered by a nearby edge' : w.region === 0 ? 'Answered by the US origin, nearby' : `Answered by the US origin, an ocean away (${CH13.farRttMs} ms round trip)`}: {now === null ? 'no answer' : `${now} ms`} against a {CH13.budgetMs} ms budget.</Line1>
      </div>,
      chartTitle:'Latency (ms) by user region at the current traffic: origin only vs CDN',
      chart: <BarChart data={data}><CartesianGrid stroke={C.grid} /><XAxis dataKey="name" fontSize={11} /><YAxis fontSize={11} unit="ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={CH13.budgetMs} stroke={C.bad} strokeDasharray="4 4" />
        <Bar name="US origin only" dataKey="origin" fill={C.bad} isAnimationActive={false} /><Bar name="CDN edge" dataKey="cdn" fill={C.good} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Round trip', v:`${rtt(w.region, cdn)} ms` }, { k:'Latency budget', v: now === null ? 'n/a' : `${now} of ${CH13.budgetMs} ms`, tone:budgetTone(now) }],
      note:`Round trips: CH13.nearRttMs (assumption) and CH13.farRttMs (book ch. 2 Table 2-2, CA → Netherlands → CA). ${FLEET_NOTE}`,
    };
  }

  case 'ac-trending': {
    const r = trendRun({ spikeX:w.spikeX, halfLifeH:w.halfH, startH:w.startH }), streamUp = alive('stream') && alive('kafka');
    const show = (h:number|null) => h === null ? 'not this week' : `${h} hour${h === 1 ? '' : 's'} after the news`;
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Slider label="News breaks at hour" min={0} max={160} step={4} value={w.startH} onChange={v => set('startH', v)} show={`${w.startH}`} />
          <Slider label="Peak interest" min={1} max={20} value={w.spikeX} onChange={v => set('spikeX', v)} show={`${w.spikeX}× the 5th query`} />
          <Slider label="Half-life of a search" min={1} max={72} value={w.halfH} onChange={v => set('halfH', v)} show={`${w.halfH} h`} /></Row>
        <Tbl head={['Ranking', 'Enters the top 5']} rows={[
          ['Weekly trie (the original design)', `At the next build: ${168 - w.startH} hours after the news`],
          ['Stream, all-time counts', show(r.enterAll)],
          [`Stream, recent searches weighted (half-life ${w.halfH} h)`, streamUp ? show(r.enterDecay) : 'stream down: never']]} hi={i => i === 2} />
        <Line1 tone={streamUp ? 'good' : 'bad'}>{streamUp ? 'Weighting recent searches lets a breaking query beat steady favorites within hours; all-time counts bury it under weeks of history.' : 'The stream is down: only the weekly trie updates, so trending queries wait for the next build.'}</Line1>
      </div>,
      chartTitle:'Trending query’s score ÷ the 5th query’s score, by hour of the week (above 1: in the top 5)',
      chart: <LineChart data={r.rows}><CartesianGrid stroke={C.grid} /><XAxis dataKey="h" fontSize={11} ticks={[0, 24, 48, 72, 96, 120, 144, 168]} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={1} stroke={C.muted} strokeDasharray="4 4" /><ReferenceLine x={w.startH} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Recent searches weighted" dataKey="decay" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="All-time counts" dataKey="all" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Weighted stream', v:streamUp ? show(r.enterDecay) : 'down', tone: streamUp && r.enterDecay !== null ? 'good' : 'bad' }, { k:'Weekly trie', v:`${168 - w.startH} h` }],
      note:`The 5th query is searched CH13.fifthPerHour times an hour with a week of history; news interest fades with CH13.newsFadeH. Score with half-life h: S(t) = S(t − 1) × 0.5^(1/h) + searches(t). All assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'ac-recap': {
    const x = acEstimate(AC_EST_DEFAULTS), peakLat = latencyMs(AC_PEAK, AC_FLEET_CAP, AC_BASE_MS), mem = trieMemory();
    const checks: [string, boolean, string][] = [
      ['10M DAU at peak', AC_FLEET_CAP >= x.peak, `${fmtInt(AC_FLEET_CAP)} requests/s modeled vs ${fmtInt(x.peak)} at peak (${AC_SERVERS} API servers)`],
      [`Results within ${CH13.budgetMs} ms`, peakLat <= CH13.budgetMs, `${roundMs(peakLat)} ms at peak; a cached top 5 costs ${ms(lookupCost('cached', 'twitter').ms)} of work`],
      ['Top 5 by frequency, prefix only', true, 'Top k cached at every trie node'],
      ['Fits in memory', true, `${fmtBytes(mem.bytes)} on ${mem.servers} cache servers, sharded by letter range`],
      ['Survives a Trie Cache outage at peak', trieDbRps() >= x.peak, `Trie DB alone serves ${fmtInt(trieDbRps())} requests/s: replicate the cache`],
      ['Fresh suggestions', false, 'Weekly build: trending queries need the stream path'],
    ];
    return {
      ...std,
      panel: <Tbl caption="The book’s requirements, checked against this design" head={['Requirement', 'Met', 'How']} rows={checks.map(([k, ok, why]) => [k, <Mark key={k} ok={ok} />, why])} />,
      metrics:[{ k:'Requirements met', v:`${checks.filter(c => c[1]).length} of ${checks.length}`, tone: checks.every(c => c[1]) ? 'good' : undefined }, { k:'Latency at peak', v:`${roundMs(peakLat)} ms`, tone:budgetTone(peakLat) }],
      note:FLEET_NOTE,
    };
  }

  default: return null;
  }
}
