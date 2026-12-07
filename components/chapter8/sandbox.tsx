'use client';
// Chapter 8 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import type { Extra } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import { crc32, md5 } from '@/lib/hashes';
import { sha1 } from '@/lib/sha1';
import {
  MODEL, CH8, CH8_WEB_CAP, CH8_SPACE, type UrlEstInput, URL_EST_DEFAULTS, urlEstimate, recordsSeries, dataSizeSeries, lengthSeries, minLength,
  toBase62, fromBase62, base62Steps, lengthGrowthSeries, type HashAlgo, demoUrl, hashInsert, hashDemoDb, collideSeries, RECORD_STOPS,
  bloomBitsFor, dupCheck, bloomSeries, bloomPositions, bloomDemo, redirectLoad, codeSeries, redirectPath, cacheSeries, shortenOps, shortenBaseMs,
  urlLimiter, limiterSeries, groupCap, groupAt, urlShards, shardSeries, clickQueue, fmt, fmtInt, fmtBytes,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

export type Row8 = { id:number; short:string; long:string };
type ApiLog = { req:string; status:string; body:string; ok:boolean };
type Shortened = { url:string; existing:boolean; id:number|null; short:string|null; error?:string };
type Lookup = { short:string; where:'cache'|'db'|'none' };
export type W8 = {
  asked:number[]; est:UrlEstInput;
  rows:Row8[]; nextId:number; apiUrl:string; apiShort:string; dedupe:boolean; apiLog:ApiLog[];
  hop:0|1|2|3; code:301|302; repeats:number; fxUrl:string; store:'memory'|'db';
  lenStop:number; alpha:62|36|16;
  t82Url:string; algo:HashAlgo; prefix:number; demoN:number; colUrl:string;
  recStop:number; enc:'hex'|'b62'; bloomOn:boolean; bits:number; bm:number; bk:number; bn:number; bq:string;
  b62In:string; b62Dec:string; approach:'hash'|'b62';
  shortenUrl:string; repeatPct:number; last:Shortened|null;
  probe:string; cached:string[]; lookup:Lookup|null;
  limiter:boolean; perIp:number; ips:number;
  shards:number; replicas:number; workers:number; downMin:number;
};
const BOOK_ROW: Row8 = { id:CH8.bookId, short:toBase62(CH8.bookId), long:CH8.wikiUrl };
const LEN_STOPS = [1e6, 1e8, 1e9, 56_800_235_584, 1e11, CH8.bookRecords, 1e12, 62 ** 7, 1e13];
export const W8_0: W8 = {
  asked:[], est:URL_EST_DEFAULTS,
  rows:[BOOK_ROW], nextId:CH8.bookId + 1, apiUrl:CH8.exampleLong, apiShort:BOOK_ROW.short, dedupe:false, apiLog:[],
  hop:0, code:301, repeats:CH8.repeatVisits, fxUrl:CH8.exampleLong, store:'db',
  lenStop:LEN_STOPS.indexOf(CH8.bookRecords), alpha:62,
  t82Url:CH8.wikiUrl, algo:'md5', prefix:CH8.hashLen, demoN:CH8.demoRecords, colUrl:CH8.wikiUrl,
  recStop:RECORD_STOPS.indexOf(CH8.bookRecords), enc:'b62', bloomOn:true, bits:CH8.bloomBitsPerKey, bm:64, bk:3, bn:8, bq:'',
  b62In:String(CH8.base62Example), b62Dec:BOOK_ROW.short, approach:'b62',
  shortenUrl:CH8.wikiUrl, repeatPct:0, last:null,
  probe:BOOK_ROW.short, cached:[], lookup:null,
  limiter:true, perIp:CH8.perIpPerSec, ips:CH8.attackIps,
  shards:4, replicas:1, workers:7, downMin:0,
};

type Set = <K extends keyof W8>(k:K, v:W8[K]) => void;
type Args = { extra:Extra; w:W8; set:Set; dead:string[]; load:number; hit:number; setHit:(v:number) => void };

// ---------- Small UI primitives, styled like the chapter 2–7 controls ----------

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
    className={`${wide ? 'min-w-0 flex-1' : 'w-40'} rounded border border-line px-2 py-1 font-mono text-xs`} /></label>;
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Btn = ({ children, onClick, on }: { children:ReactNode; onClick:() => void; on?:boolean }) =>
  <button onClick={onClick} aria-pressed={on} className={`rounded border px-2.5 py-1 text-xs ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{children}</button>;
const Mark = ({ ok, children }: { ok:boolean; children?:ReactNode }) => <span className={ok ? 'text-good' : 'text-bad'}>{children ?? (ok ? 'Yes' : 'No')}</span>;
const Th = ({ children }: { children:ReactNode }) => <th className="px-2 py-1 font-normal">{children}</th>;
const Td = ({ children, cls = '' }: { children:ReactNode; cls?:string }) => <td className={`px-2 py-1 ${cls}`}>{children}</td>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const trunc = (s:string, n = 46) => s.length > n ? `${s.slice(0, n - 1)}…` : s;
const big = (v:number) => v >= 1e12 ? `${fmt(v / 1e12, 2)} trillion` : v >= 1e9 ? `${fmt(v / 1e9, 1)} billion` : v >= 1e6 ? `${fmt(v / 1e6, 1)} million` : fmtInt(v);
const kfmt = (v:number) => v >= 1e12 ? `${fmt(v / 1e12)}T` : v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : `${fmt(v, 2)}`;
const isUrl = (s:string) => /^https?:\/\/[^\s/]+\.[^\s]+$/.test(s.trim());
/** Base latency of a redirect at the default hit rate: web work + cache read + misses × database read. */
const readBase = () => redirectPath({ load:0, webCap:CH8_WEB_CAP, dbCap:MODEL.dbQpsPerNode, hitPct:CH8.hitPct, cacheAlive:true }).baseMs;
const READ_NOTE = `Base latency: CH8.webMs + CH8.cacheReadMs + ${100 - CH8.hitPct}% misses × CH8.dbOpMs (book ch. 2 Table 2-2). Web tier: ${fmtInt(CH8_WEB_CAP / MODEL.rpsPerServer)} servers × MODEL.rpsPerServer, sized for 11,600 reads/s at MODEL.targetUtilization.`;
const WRITE_NOTE = 'Shortening is database-bound: MODEL.dbQpsPerNode ÷ database operations per request (one longURL check + one insert).';

/** Figure 8-1: the response headers the book shows, with the three boxed fields. */
function Fig81({ caption }: { caption:string }) {
  const lines: [string, string, boolean][] = [
    ['Request URL', `https://tinyurl.com/${CH8.fig1Short}`, true], ['Request Method', 'GET', false], ['Status Code', '301', true],
    ['Remote Address', '[2606:4700:10::6814:391e]:443', false], ['Referrer Policy', 'no-referrer-when-downgrade', false],
    ['cache-control', 'max-age=0, no-cache, private', false], ['content-type', 'text/html; charset=UTF-8', false],
    ['date', 'Fri, 10 Apr 2020 22:00:23 GMT', false], ['location', CH8.fig1Long, true],
  ];
  return <figure className="max-w-3xl text-xs">
    <div className="space-y-0.5 rounded border border-line bg-paper px-3 py-2 font-mono">
      {lines.map(([k, v, box], i) => <div key={k} className={`${box ? 'rounded border border-accent px-1' : 'px-1'} ${i === 5 ? 'mt-2' : ''} break-all`}><b className="font-medium">{k}:</b> {v}</div>)}
    </div>
    <figcaption className="mt-1 text-muted">{caption}</figcaption>
  </figure>;
}

/** Figure 8-4: the url table. */
function Fig84({ caption }: { caption:string }) {
  return <figure className="w-56 text-xs">
    <div className="overflow-hidden rounded-md border border-ink/40">
      <div className="border-b border-ink/40 bg-line/60 py-1.5 text-center font-serif text-sm">url Table</div>
      <div className="grid grid-cols-[36px_1fr] border-b border-ink/40"><div className="border-r border-ink/40 py-1.5 text-center">PK</div><div className="px-2 py-1.5 font-medium underline">id (auto increment)</div></div>
      <div className="grid grid-cols-[36px_1fr]"><div className="border-r border-ink/40" /><div className="space-y-1 px-2 py-1.5"><div>shortURL</div><div>longURL</div></div></div>
    </div>
    <figcaption className="mt-1 text-muted">{caption}</figcaption>
  </figure>;
}

/** Book p.2: the clarifying questions, and which requirement each one settles. */
const QA = [
  { q:'Can you give an example of how a URL shortener works?', a:`${CH8.exampleLong} gets the alias https://tinyurl.com/${CH8.exampleShort}. Clicking the alias redirects to the original URL.`, req:[0, 1] },
  { q:'What is the traffic volume?', a:'100 million URLs are generated per day.', req:[2] },
  { q:'How long is the shortened URL?', a:'As short as possible.', req:[3] },
  { q:'What characters are allowed in the shortened URL?', a:'Numbers (0-9) and letters (a-z, A-Z).', req:[4] },
  { q:'Can shortened URLs be deleted or updated?', a:'No, for simplicity.', req:[5] },
];
const REQS = ['URL shortening: long URL in, short URL out', 'URL redirecting: short URL in, redirect to the original', '100 million new URLs per day', 'As short as possible', 'Characters: 0-9, a-z, A-Z', 'Short URLs are never deleted or updated'];

/** Table 8-3, row by row. */
const T83: [string, string][] = [
  ['Fixed short URL length.', 'The short URL length is not fixed. It goes up with the ID.'],
  ['It does not need a unique ID generator.', 'This option depends on a unique ID generator.'],
  ['Collision is possible and must be resolved.', 'Collision is impossible because the ID is unique.'],
  ['It is impossible to figure out the next available short URL because it does not depend on an ID.', 'It is easy to figure out the next available short URL if the ID increments by 1 for a new entry. This can be a security concern.'],
];

// ---------- The widgets ----------

export function chapter8Sandbox({ extra, w, set, dead, load, hit, setHit }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);
  const writeCap = (ops:number) => MODEL.dbQpsPerNode / ops;

  /** Figure 8-7 applied to the shared url table. Returns the new state pieces; nothing is written when the ID generator is down. */
  const shorten = (url:string, dedupe:boolean, idGenUp:boolean): Shortened => {
    const u = url.trim();
    if (!isUrl(u)) return { url:u, existing:false, id:null, short:null, error:'That is not a full URL. Enter one that starts with http:// or https://.' };
    const found = dedupe ? w.rows.find(r => r.long === u) : undefined;
    if (found) return { url:u, existing:true, id:found.id, short:found.short };
    if (!idGenUp) return { url:u, existing:false, id:null, short:null, error:'The unique ID generator is down, so this new long URL cannot be shortened. Restore it and try again.' };
    const id = w.nextId, short = toBase62(id);
    set('rows', [...w.rows, { id, short, long:u }]); set('nextId', id + 1);
    return { url:u, existing:false, id, short };
  };

  switch (extra) {
  case 'url-scope': {
    const known = new Set(w.asked.flatMap(k => QA[k].req));
    return {
      baseMs:readBase(),
      panel: <div className="space-y-3">
        <div className="space-y-2">{QA.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2">
            <Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div className="min-w-0 break-words">{x.q} {on ? <b>{x.a}</b> : <span className="text-muted">Not asked yet.</span>}</div></div>; })}</div>
        <table className="w-full max-w-xl border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Requirements found so far</caption>
          <tbody>{REQS.map((r, k) => <tr key={r} className="border-b border-line last:border-0"><Td>{known.has(k) ? r : <span className="text-muted">Unknown: ask, or write an assumption</span>}</Td></tr>)}
            <tr><Td>High availability, scalability and fault tolerance <span className="text-muted">(given)</span></Td></tr></tbody>
        </table>
      </div>,
      metrics:[{ k:'Requirements known', v:`${known.size} of ${REQS.length}`, tone: known.size === REQS.length ? 'good' : undefined }],
      note:`Questions and answers from book p.2. ${READ_NOTE}`,
    };
  }

  case 'url-estimate': {
    const x = urlEstimate(w.est);
    const setE = <K extends keyof UrlEstInput>(k:K, v:UrlEstInput[K]) => set('est', { ...w.est, [k]:v });
    const rows: [string, string, string, boolean][] = [
      ['Writes per second', '1,160', fmtInt(x.writeQps), true], ['Reads per second', '11,600', fmtInt(x.readQps), true],
      ['Records', '365 billion', big(x.records), true], ['Storage', `${CH8.bookStorageTB} TB (printed)`, fmtBytes(x.bytes), false],
      ['Short URL length (base 62)', '7', `${x.len}`, true], ['Web servers at 70%', '–', `${x.webServers}`, true],
    ];
    return {
      baseMs:readBase(), syncLoad:Math.round(x.readQps), overrides:{ web:{ cap:x.webServers * MODEL.rpsPerServer, label:`Web servers (×${x.webServers})` } },
      edges:[{ id:'users-lb', source:'users', target:'lb', label:`${fmtInt(x.readQps)} reads/s` }, { id:'lb-web', source:'lb', target:'web' }, { id:'web-db', source:'web', target:'db', label:`${fmtInt(x.writeQps)} writes/s` }],
      panel: <div className="space-y-3">
        <Row>
          <Slider label="URLs per day" min={10} max={1000} step={10} value={w.est.perDayM} onChange={v => setE('perDayM', v)} show={`${w.est.perDayM} million`} />
          <Slider label="Reads per write" min={1} max={100} value={w.est.ratio} onChange={v => setE('ratio', v)} show={`${w.est.ratio}`} />
          <Slider label="Years" min={1} max={20} value={w.est.years} onChange={v => setE('years', v)} show={`${w.est.years}`} />
          <Slider label="Average URL length" min={20} max={500} step={10} value={w.est.urlBytes} onChange={v => setE('urlBytes', v)} show={`${w.est.urlBytes} bytes`} />
          <Btn onClick={() => set('est', URL_EST_DEFAULTS)}>Book values</Btn>
        </Row>
        <table className="w-full max-w-2xl border border-line text-left text-xs">
          <thead><tr className="border-b border-line text-muted"><Th>Quantity</Th><Th>Book (p.2)</Th><Th>Computed from the sliders</Th></tr></thead>
          <tbody>{rows.map(([k, bk, v, ok]) => <tr key={k} className="border-b border-line last:border-0"><Td>{k}</Td><Td cls={ok ? '' : 'text-bad'}>{bk}</Td><Td cls="tabular-nums font-medium">{v}</Td></tr>)}</tbody>
        </table>
        <Line1 tone="bad">The book’s 365 TB multiplies by 10 years twice. {big(x.records)} records × {w.est.urlBytes} bytes = <b>{fmtBytes(x.bytes)}</b>; the book’s formula would give {fmtBytes(x.bookBytes)}.</Line1>
      </div>,
      chartTitle:'Records stored by year against what 6 and 7 characters hold (log scale)',
      chart: <LineChart data={recordsSeries(w.est)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="year" fontSize={11} label={{ value:'Years', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} scale="log" domain={[1e9, 1e14]} allowDataOverflow tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => big(v)} /><Legend verticalAlign="top" height={20} />
        <Line name="Records" dataKey="records" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="62^6" dataKey="n6" stroke={C.bad} strokeDasharray="4 4" dot={false} isAnimationActive={false} /><Line name="62^7" dataKey="n7" stroke={C.good} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Writes', v:`${fmtInt(x.writeQps)}/s` }, { k:'Reads', v:`${fmtInt(x.readQps)}/s` }, { k:'Storage', v:fmtBytes(x.bytes) }, { k:'Short URL length', v:`${x.len} characters` }],
      note:'Inputs from book p.2 (CH8.urlsPerDay, readsPerWrite, years, urlBytes; 365-day years). Web servers = ⌈reads ÷ (MODEL.rpsPerServer × MODEL.targetUtilization)⌉. Base latency: CH8.webMs + CH8.cacheReadMs + misses × CH8.dbOpMs (book ch. 2 Table 2-2).',
    };
  }

  case 'url-api': {
    const post = () => {
      const r = shorten(w.apiUrl, w.dedupe, true);
      const log: ApiLog = r.error ? { req:'POST /api/v1/data/shorten', status:'400 Bad Request', body:r.error, ok:false }
        : r.existing ? { req:'POST /api/v1/data/shorten', status:'200 OK', body:`{"shortUrl": "https://tinyurl.com/${r.short}"} (already shortened)`, ok:true }
        : { req:'POST /api/v1/data/shorten', status:'201 Created', body:`{"shortUrl": "https://tinyurl.com/${r.short}"}`, ok:true };
      set('apiLog', [log, ...w.apiLog].slice(0, 5)); if (r.short) set('apiShort', r.short);
    };
    const get = () => {
      const s = w.apiShort.trim().replace(/^https?:\/\/tinyurl\.com\//, ''), row = w.rows.find(r => r.short === s);
      const log: ApiLog = row ? { req:`GET /api/v1/${s}`, status:'301 Moved Permanently', body:`location: ${row.long}`, ok:true }
        : { req:`GET /api/v1/${s}`, status:'404 Not Found', body:'No long URL for this short URL. Check it for typos.', ok:false };
      set('apiLog', [log, ...w.apiLog].slice(0, 5));
    };
    const dups = w.rows.length - new Set(w.rows.map(r => r.long)).size;
    return {
      baseMs:readBase(),
      panel: <div className="space-y-3">
        <Row><Text wide label="longUrl" value={w.apiUrl} onChange={v => set('apiUrl', v)} /><Btn onClick={post}>POST /api/v1/data/shorten</Btn></Row>
        <Row><Check label="Check for the long URL before creating (stage 13)" value={w.dedupe} onChange={v => set('dedupe', v)} /></Row>
        <Row><Text label="shortUrl" value={w.apiShort} onChange={v => set('apiShort', v)} /><Btn onClick={get}>GET /api/v1/shortUrl</Btn></Row>
        <div className="max-w-3xl space-y-1 rounded border border-line bg-paper px-3 py-2 font-mono text-xs" aria-live="polite">
          {w.apiLog.length ? w.apiLog.map((l, k) => <div key={k} className="break-all"><span className="text-muted">{l.req} → </span><b className={l.ok ? 'text-good' : 'text-bad'}>{l.status}</b> {l.body}</div>)
            : <div className="text-muted">Send a request to see the response.</div>}
        </div>
        <Line1 tone={dups ? 'bad' : undefined}>{dups ? `The table now holds ${dups} duplicate long URL${dups > 1 ? 's' : ''}: the same POST sent twice made two short URLs. Turn on the check to make retries safe.`
          : 'POST returns 201 Created for a new short URL [1]. GET answers 301 with a location header, or 404 if the short URL is unknown.'}</Line1>
      </div>,
      metrics:[{ k:'Rows in the url table', v:fmtInt(w.rows.length) }, { k:'Duplicate long URLs', v:`${dups}`, tone: dups ? 'bad' : 'good' }, { k:'Writes', v:`${fmtInt(load / CH8.readsPerWrite)}/s` }],
      note:`Status codes follow [1]. Writes shown at 1 per ${CH8.readsPerWrite} reads (book p.2). ${READ_NOTE}`,
    };
  }

  case 'url-hop': {
    const focus = w.hop === 1 ? ['client', 'web'] : w.hop === 2 ? ['web', 'client'] : w.hop === 3 ? ['client', 'site'] : ['web'];
    const say = ['', `1. The client sends GET https://tinyurl.com/${CH8.fig1Short} to the tinyurl server.`,
      '2. The tinyurl server answers status code 301, with the long URL in the location header. No page body is needed.',
      `3. The browser follows the location header and visits ${trunc(CH8.fig1Long, 60)} on the Amazon server.`][w.hop];
    return {
      baseMs:readBase(), focus,
      panel: <div className="space-y-3">
        <Row><Seg label="Step" value={w.hop} options={[{ v:0 as const, t:'All' }, { v:1 as const, t:'1 · visit short URL' }, { v:2 as const, t:'2 · 301 + location' }, { v:3 as const, t:'3 · visit long URL' }]} onChange={v => set('hop', v)} /></Row>
        {say && <Line1>{say}</Line1>}
        <Fig81 caption="Figure 8-1: the browser’s view of a tinyurl request. Boxed: the short URL, the 301 and the location header." />
        <Line1>The response in Figure 8-1 also says cache-control: max-age=0, no-cache. That tells the browser to ask again next time, so tinyurl still sees repeat clicks even though it uses 301 (stage 5).</Line1>
      </div>,
      metrics:[{ k:'Requests per click', v:'2: shortener, then destination' }],
      note:`Headers redrawn from book p.3. ${READ_NOTE}`,
    };
  }

  case 'url-codes': {
    const up = alive('web') && alive('ht'), toServers = redirectLoad(load, w.code, w.repeats), seen = w.code === 301 ? 1 / w.repeats : 1;
    return {
      baseMs:readBase(), admitted:toServers,
      overrides:{ users:{ label: w.code === 301 ? 'Browsers (cache the 301)' : 'Browsers (302: no caching)' } },
      edges:[{ id:'users-web', source:'users', target:'web', label: w.code === 301 ? 'first visit only' : 'every visit' }, { id:'web-ht', source:'web', target:'ht', label:'get(shortURL)' }, { id:'users-site', source:'users', target:'site', label:'redirected' }],
      panel: <div className="space-y-3">
        <Row><Seg label="Redirect" value={w.code} options={[{ v:301 as const, t:'301 permanent' }, { v:302 as const, t:'302 temporary' }]} onChange={v => set('code', v)} />
          <Slider label="Visits per browser to the same link" min={1} max={10} value={w.repeats} onChange={v => set('repeats', v)} show={`${w.repeats}`} /></Row>
        <Line1 tone={w.code === 301 ? undefined : 'good'}>{w.code === 301
          ? <>Browsers reuse the cached 301 for {w.repeats - 1} of every {w.repeats} visits. The shortener serves <b>{fmtInt(toServers)}</b> of {fmtInt(load)} clicks per second and sees only {fmt(seen * 100, 0)}% of them for analytics.</>
          : <>Every click reaches the shortener: <b>{fmtInt(toServers)}</b> requests per second, and 100% of clicks are counted.</>}</Line1>
        {!up && <Line1 tone="bad">{w.code === 301 ? `Browsers that cached the 301 still reach the long URL (about ${fmt((1 - seen) * 100, 0)}% of clicks). Every other click fails.` : 'Every click fails: with 302, nothing is cached in the browser.'}</Line1>}
      </div>,
      chartTitle:'Requests reaching the shortener (req/s) against visits per browser',
      chart: <LineChart data={codeSeries(load)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="r" fontSize={11} label={{ value:'Visits per browser', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => fmtInt(v)} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.repeats} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="301: first visit only" dataKey="c301" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="302: every visit" dataKey="c302" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Clicks counted', v:`${fmt(seen * 100, 0)}%`, tone: seen < 1 ? 'bad' : 'good' }, { k:'Answered by browser caches', v:`${fmtInt(load - toServers)}/s` }],
      note:`Visits per browser: CH8.repeatVisits (assumption). A 301 is cached until the browser evicts it, unless its cache headers forbid reuse. ${READ_NOTE}`,
    };
  }

  case 'url-fx': {
    const u = w.fxUrl.trim(), h = md5(u).slice(0, CH8.hashLen);
    const pairs = [[u, h], [CH8.wikiUrl, md5(CH8.wikiUrl).slice(0, CH8.hashLen)], [CH8.fig1Long, md5(CH8.fig1Long).slice(0, CH8.hashLen)]].filter((p, i, a) => a.findIndex(q => q[0] === p[0]) === i);
    return {
      baseMs:readBase(), overrides:{ long:{ label:trunc(u || 'longURL', 34) }, short:{ label:`https://tinyurl.com/${h}` } },
      panel: <div className="space-y-3">
        <Row><Text wide label="longURL" value={w.fxUrl} onChange={v => set('fxUrl', v)} /></Row>
        <Line1>fx(longURL) = first 7 characters of MD5 = <b className="font-mono">{h}</b>. Hashing it again gives <b className="font-mono">{md5(u).slice(0, CH8.hashLen)}</b>: one longURL, one hashValue.</Line1>
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Stored pairs: how a hashValue maps back to its longURL</caption>
          <thead><tr className="border-b border-line text-muted"><Th>hashValue</Th><Th>longURL</Th></tr></thead>
          <tbody>{pairs.map(([l, s]) => <tr key={l} className="border-b border-line last:border-0"><Td cls="font-mono">{s}</Td><Td cls="break-all">{l}</Td></tr>)}</tbody>
        </table>
        <Line1 tone={alive('db') ? 'good' : 'bad'}>{alive('db') ? 'Requirement 2 holds only because the pair is stored: nothing can compute a 2 KB URL back out of 7 characters.' : 'The stored pairs are gone. fx still works one way, but no hashValue maps back to its longURL.'}</Line1>
      </div>,
      metrics:[{ k:'Requirement 1', v:'Met', tone:'good' }, { k:'Requirement 2', v: alive('db') ? 'Met, by lookup' : 'Not met', tone: alive('db') ? 'good' : 'bad' }],
      note:`MD5 computed in lib/hashes.ts (RFC 1321). ${READ_NOTE}`,
    };
  }

  case 'url-table': {
    const x = urlEstimate(URL_EST_DEFAULTS), ramServers = Math.ceil(x.bytes / (MODEL.cacheServerGB * 1e9)), mem = w.store === 'memory';
    return {
      baseMs: CH8.webMs + (mem ? 0 : CH8.dbOpMs), focus:[mem ? 'ht' : 'db'], hot: mem ? ['ht'] : undefined,
      edges:[{ id:'web-ht', source:'web', target:'ht', label: mem ? 'everything (does not fit)' : 'not used' }, { id:'web-db', source:'web', target:'db', label: mem ? 'not used' : 'read · write' }],
      panel: <div className="space-y-3">
        <Row><Seg label="Keep the mapping in" value={w.store} options={[{ v:'memory' as const, t:'A hash table in memory' }, { v:'db' as const, t:'A relational database' }]} onChange={v => set('store', v)} /></Row>
        <div className="flex flex-wrap items-start gap-6"><Fig84 caption="Figure 8-4: the url table." />
          <div className="min-w-0 flex-1 space-y-2">
            <Line1 tone={mem ? 'bad' : 'good'}>{mem ? <>After 10 years the pairs take {fmtBytes(x.bytes)}. At {MODEL.cacheServerGB} GB of RAM per server that is <b>{fmtInt(ramServers)} servers</b> of memory, and a restart loses it all.</>
              : <>{fmtBytes(x.bytes)} on disk fits on {Math.ceil(x.bytes / 1e12 / MODEL.shardStorageTB)} database nodes at {MODEL.shardStorageTB} TB each, and survives restarts.</>}</Line1>
            <Line1>Each lookup that misses memory costs a round trip and a disk seek: {fmt(CH8.dbOpMs, 1)} ms. The cache in stage 14 wins most of that back.</Line1>
          </div></div>
      </div>,
      chartTitle:'Data size by year against one server’s RAM and one database node’s disk (TB, log scale)',
      chart: <LineChart data={dataSizeSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="year" fontSize={11} label={{ value:'Years', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} scale="log" domain={[0.01, 100]} allowDataOverflow tickFormatter={(v:number) => `${v}`} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Data (TB)" dataKey="dataTB" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="One server’s RAM" dataKey="ramTB" stroke={C.bad} strokeDasharray="4 4" dot={false} isAnimationActive={false} /><Line name="One database node’s disk" dataKey="diskTB" stroke={C.good} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Data after 10 years', v:fmtBytes(x.bytes) }, { k:'Fits in one server’s RAM', v:'No', tone:'bad' }, { k:'Servers of RAM needed', v:fmtInt(ramServers), tone: mem ? 'bad' : undefined }],
      note:'Data size from book p.2 (corrected to 36.5 TB). RAM per server MODEL.cacheServerGB and disk per node MODEL.shardStorageTB are assumptions; base latency adds CH8.dbOpMs for a database read (book ch. 2 Table 2-2).',
    };
  }

  case 'url-length': {
    const rec = LEN_STOPS[w.lenStop], need = minLength(rec, w.alpha), need62 = minLength(rec, 62);
    const names: Record<number, string> = { 62:'0-9, a-z, A-Z (62)', 36:'0-9, a-z (36)', 16:'hex 0-9, a-f (16)' };
    return {
      baseMs:readBase(), overrides:{ abc:{ label:`${w.alpha} characters` }, len:{ label:`${need} characters` }, space:{ label:`${w.alpha}^${need} ≈ ${big(w.alpha ** need)}` } },
      panel: <div className="space-y-3">
        <Row><Slider label="URLs to support" min={0} max={LEN_STOPS.length - 1} value={w.lenStop} onChange={v => set('lenStop', v)} show={big(rec)} />
          <Seg label="Alphabet" value={w.alpha} options={[62, 36, 16].map(v => ({ v:v as 62|36|16, t:names[v] }))} onChange={v => set('alpha', v)} /></Row>
        <table className="w-full max-w-md border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Table 8-1: maximal number of URLs for each length n (base 62)</caption>
          <thead><tr className="border-b border-line text-muted"><Th>n</Th><Th>Maximal number of URLs</Th></tr></thead>
          <tbody>{lengthSeries().slice(0, 7).map(r => <tr key={r.n} className={`border-b border-line last:border-0 ${r.n === need62 ? 'bg-accent/10' : ''}`}>
            <Td>{r.n}</Td><Td cls="tabular-nums">62^{r.n} = {fmtInt(r.b62)}{r.n === 7 ? ' ≈ 3.5 trillion' : ''} {r.b62 >= rec ? <Mark ok>enough</Mark> : <Mark ok={false}>too few</Mark>}</Td></tr>)}</tbody>
        </table>
        <Line1 tone={need <= CH8.hashLen ? 'good' : 'bad'}>With {names[w.alpha]}, {big(rec)} URLs need <b>{need} characters</b>: {w.alpha}^{need - 1} = {big(w.alpha ** (need - 1))} is too few, {w.alpha}^{need} = {big(w.alpha ** need)} is enough{w.alpha ** need >= rec ? ` (${fmt(w.alpha ** need / rec, 1)}× the need)` : ''}.</Line1>
      </div>,
      chartTitle:'URLs each length can hold, by alphabet (log scale)',
      chart: <LineChart data={lengthSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} label={{ value:'Characters', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} scale="log" domain={[10, 1e15]} allowDataOverflow tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => big(v)} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={rec} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Base 62" dataKey="b62" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="Base 36" dataKey="b36" stroke={C.muted} dot={false} isAnimationActive={false} /><Line name="Hex (16)" dataKey="b16" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Length needed', v:`${need} characters`, tone: need <= CH8.hashLen ? 'good' : 'bad' }],
      note:`Table 8-1 from book p.7; dashed line: URLs to support. ${READ_NOTE}`,
    };
  }

  case 'url-collide': {
    const u = w.t82Url.trim(), hashes: [HashAlgo, string, string][] = [['crc32', 'CRC32', crc32(u)], ['md5', 'MD5', md5(u)], ['sha1', 'SHA-1', sha1(u)]];
    const space = 16 ** w.prefix, demo = hashDemoDb(w.algo, w.prefix, w.demoN);
    const db = new Map(demo.db), run = hashInsert(db, w.colUrl.trim(), w.algo, w.prefix);
    const est = dupCheck(w.demoN, space, null), collisions = run.attempts.filter(a => a.taken && a.taken !== w.colUrl.trim()).length;
    const saveUp = alive('save');
    return {
      baseMs:shortenBaseMs(est.ops, false), overrides:{ save:{ cap:writeCap(est.ops) }, short:{ label: run.short ? `shortURL: ${run.short}` : 'shortURL' } },
      focus: collisions ? ['exist', 'retry'] : ['exist'], hot: collisions ? ['retry'] : undefined,
      panel: <div className="space-y-3">
        <Row><Text wide label="URL" value={w.t82Url} onChange={v => set('t82Url', v)} /></Row>
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Table 8-2, computed live. Book column: the values as printed for the Wikipedia URL.</caption>
          <thead><tr className="border-b border-line text-muted"><Th>Hash function</Th><Th>Hash value (hexadecimal)</Th><Th>Length</Th><Th>Book</Th></tr></thead>
          <tbody>{hashes.map(([id, name, h]) => { const book = CH8.table82[id]; const same = u === CH8.wikiUrl;
            return <tr key={id} className="border-b border-line last:border-0"><Td>{name}</Td><Td cls="break-all font-mono">{h}</Td><Td cls="tabular-nums">{h.length}</Td>
              <Td>{same ? <Mark ok={book === h}>{book === h ? 'matches' : `printed with ${book.length} digits`}</Mark> : <span className="text-muted">n/a</span>}</Td></tr>; })}</tbody>
        </table>
        <Row>
          <Seg label="Hash" value={w.algo} options={hashes.map(([v, t]) => ({ v, t }))} onChange={v => set('algo', v)} />
          <Slider label="Keep the first" min={2} max={7} value={w.prefix} onChange={v => set('prefix', v)} show={`${w.prefix} hex characters`} />
          <Slider label="URLs already stored" min={20} max={240} step={20} value={w.demoN} onChange={v => set('demoN', v)} show={`${w.demoN}`} />
        </Row>
        <Row><Text wide label="Shorten" value={w.colUrl} onChange={v => set('colUrl', v)} /></Row>
        <ol className="max-w-3xl space-y-1 text-xs" aria-live="polite">{run.attempts.map((a, k) => <li key={k} className="border-l-2 border-line pl-3">
          <span className="text-muted">Attempt {k + 1}: </span><span className="break-all font-mono">{trunc(a.input, 40)}</span> → {a.hash.slice(0, 12)}… → <b className="font-mono">{a.short}</b>{' '}
          {a.taken === null ? <Mark ok>free: save to DB</Mark> : a.taken === w.colUrl.trim() ? <Mark ok>same long URL already saved: return it</Mark> : <Mark ok={false}>taken by {trunc(a.taken, 30)}: append “{CH8.predefined}” and hash again</Mark>}</li>)}
          {run.short === null && <li className="border-l-2 border-bad pl-3 text-bad">No free value after {run.attempts.length} tries: the space is nearly full. Keep more characters.</li>}</ol>
        {!saveUp && <Line1 tone="bad">The database is down, so the “exist in DB?” check cannot run. No short URL can be saved.</Line1>}
      </div>,
      chartTitle:'Chance a new short URL collides (%) against records stored',
      chart: <LineChart data={collideSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="label" fontSize={11} /><YAxis fontSize={11} unit="%" domain={[0, 100]} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x="365B" stroke={C.soft} strokeDasharray="4 4" />
        <Line name="7 hex characters (268M values)" dataKey="hex" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="7 base 62 characters (3.5T values)" dataKey="b62" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Database queries for this URL', v:`${run.attempts.length}`, tone: run.attempts.length > 1 ? 'bad' : undefined }, { k:'Collision chance per attempt', v:`${fmt(est.p * 100, 2)}%`, tone: est.p > 0.1 ? 'bad' : undefined },
        { k:'Collisions while loading the table', v:fmtInt(demo.collisions) }],
      note:`Hashes computed live (lib/hashes.ts, lib/sha1.ts). Predefined string: CH8.predefined (assumption). Database work per request = 1 ÷ (1 − stored ÷ 16^prefix) checks + 1 insert. ${WRITE_NOTE}`,
    };
  }

  case 'url-bloom': {
    const records = RECORD_STOPS[w.recStop], space = w.enc === 'hex' ? 16 ** CH8.hashLen : CH8_SPACE, on = w.bloomOn && alive('bf');
    const r = dupCheck(records, space, on ? w.bits : null), memBytes = records * w.bits / 8;
    const members = Array.from({ length: w.bn }, (_, i) => md5(demoUrl(i)).slice(0, CH8.hashLen));
    const q = w.bq.trim() || md5(demoUrl(999)).slice(0, CH8.hashLen), demo = bloomDemo(members, w.bm, w.bk), qBits = bloomPositions(q, w.bm, w.bk);
    const maybe = qBits.every(p => demo.bits[p]), isMember = members.includes(q);
    return {
      baseMs:shortenBaseMs(r.full ? 1 : r.ops, false), overrides:{ db:{ cap: r.full ? 0 : writeCap(r.ops) }, bf:{ label: on ? `Bloom filter · ${fmtBytes(memBytes)}` : 'Bloom filter (off)' } },
      outage:r.full, hot: r.full ? ['db'] : undefined,
      panel: <div className="space-y-3">
        <div className="text-xs text-muted">A small filter: {w.bn} stored short URLs, {w.bm} bits, {w.bk} hash functions. Filled bits are set; outlined bits belong to the short URL you test.</div>
        <Row>
          <Slider label="Bits (m)" min={16} max={256} step={16} value={w.bm} onChange={v => set('bm', v)} show={`${w.bm}`} />
          <Slider label="Hash functions (k)" min={1} max={6} value={w.bk} onChange={v => set('bk', v)} show={`${w.bk}`} />
          <Slider label="Stored short URLs (n)" min={1} max={40} value={w.bn} onChange={v => set('bn', v)} show={`${w.bn}`} />
        </Row>
        <div className="flex max-w-3xl flex-wrap gap-0.5" aria-label="Bloom filter bits">{Array.from(demo.bits).map((b, i) =>
          <div key={i} title={`bit ${i}`} className={`h-3.5 w-3.5 rounded-sm ${b ? 'bg-accent' : 'bg-line'} ${qBits.includes(i) ? 'ring-2 ring-ink' : ''}`} />)}</div>
        <Row><Text label="Test a short URL" value={w.bq} onChange={v => set('bq', v)} />
          <Btn onClick={() => set('bq', members[0])}>Use a stored one</Btn><Btn onClick={() => set('bq', '')}>Use a new one</Btn></Row>
        <Line1 tone={maybe && !isMember ? 'bad' : 'good'}><b className="font-mono">{q}</b>: {!maybe ? 'a bit is unset, so it is definitely not stored. Skip the database.'
          : isMember ? 'all its bits are set and it is stored: ask the database, which confirms the collision.' : 'all its bits are set, but it is not stored: a false positive. One wasted database query.'}
          {' '}False positives: {fmt(demo.measured * 100, 1)}% measured over 1,000 tests, {fmt(demo.theory * 100, 1)}% from (1 − e^(−kn/m))^k.</Line1>
        <div className="border-t border-line pt-3 text-xs text-muted">At production scale</div>
        <Row>
          <Slider label="Records stored" min={0} max={RECORD_STOPS.length - 1} value={w.recStop} onChange={v => set('recStop', v)} show={big(records)} />
          <Seg label="7 characters of" value={w.enc} options={[{ v:'hex' as const, t:'hex' }, { v:'b62' as const, t:'base 62' }]} onChange={v => set('enc', v)} />
          <Check label="Bloom filter" value={w.bloomOn} onChange={v => set('bloomOn', v)} />
          <Slider label="Bits per URL" min={2} max={20} value={w.bits} onChange={v => set('bits', v)} show={`${w.bits}`} />
        </Row>
        <Line1 tone={r.full ? 'bad' : undefined}>{r.full ? <>{big(records)} records fill all {big(space)} values of 7 {w.enc === 'hex' ? 'hex' : 'base 62'} characters: no free short URL is left, and inserts fail. Use base 62 or a longer prefix.</>
          : <>{fmt(r.p * 100, 2)}% of attempts collide, so each new URL takes {fmt(r.attempts, 3)} attempts and <b>{fmt(r.dbReads, 3)} database checks</b>{on ? <> (false positive rate {fmt((r.fp ?? 0) * 100, 2)}%, k = {Math.max(1, Math.round(w.bits * Math.LN2))}, {fmtBytes(memBytes)} of memory)</> : ''}.</>}</Line1>
      </div>,
      chartTitle:`Database checks per new short URL against records stored (7 ${w.enc === 'hex' ? 'hex' : 'base 62'} characters)`,
      chart: <LineChart data={bloomSeries(space, w.bits)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="label" fontSize={11} /><YAxis fontSize={11} domain={[0, 'auto']} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Without a filter" dataKey="without" stroke={C.bad} dot={false} connectNulls={false} isAnimationActive={false} /><Line name={`Bloom filter, ${w.bits} bits per URL`} dataKey="with" stroke={C.good} dot={false} connectNulls={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Database checks per new URL', v: r.full ? 'n/a: space full' : fmt(r.dbReads, 3), tone: r.full ? 'bad' : on ? 'good' : undefined },
        { k:'Filter memory', v: on ? fmtBytes(memBytes) : 'off' }, { k:'Bits for 1% at this size', v:`${fmt(bloomBitsFor(0.01), 1)} per URL` }],
      note:`False positive rate (1 − e^(−k/b))^k with b bits per URL and the optimal k = b ln 2 [2]. Checks per insert = p ÷ (1 − p) + fp with a filter, 1 ÷ (1 − p) without. Filter bits by double hashing (CRC32 + MD5). ${WRITE_NOTE}`,
    };
  }

  case 'url-base62': {
    const raw = w.b62In.trim(), ok = /^\d{1,19}$/.test(raw), v = ok ? BigInt(raw) : null;
    const steps = v !== null ? base62Steps(v) : [], s = v !== null ? toBase62(v) : '', dec = fromBase62(w.b62Dec.trim());
    const digits = [...steps].reverse();
    return {
      baseMs:shortenBaseMs(shortenOps(0), true), overrides:{ short:{ label:`tinyurl.com/${s || '…'}` } },
      edges:[{ id:'idg-conv', source:'idg', target:'conv', label: ok ? trunc(raw, 16) : '' }, { id:'conv-short', source:'conv', target:'short', label:s }, { id:'conv-db', source:'conv', target:'db', label:'save' }],
      panel: <div className="space-y-3">
        <Row><Text label="Number (base 10)" value={w.b62In} onChange={v2 => set('b62In', v2)} /><Btn on={raw === String(CH8.base62Example)} onClick={() => set('b62In', String(CH8.base62Example))}>11157 (book)</Btn>
          <Btn on={raw === String(CH8.bookId)} onClick={() => set('b62In', String(CH8.bookId))}>2009215674938 (stage 13)</Btn></Row>
        {v !== null ? <figure className="max-w-2xl text-xs">
          <table className="w-full rounded border border-line text-left">
            <thead><tr className="border-b border-line text-muted"><Th>Divide</Th><Th>Quotient</Th><Th>Remainder</Th><Th>Base 62</Th></tr></thead>
            <tbody>{steps.map((r, k) => <tr key={k} className="border-b border-line last:border-0"><Td cls="tabular-nums">62 ⟌ {r.n.toString()}</Td><Td cls="tabular-nums">{r.q.toString()}</Td><Td cls="tabular-nums">{r.r}</Td><Td cls="font-mono font-medium">{r.ch}</Td></tr>)}</tbody>
          </table>
          <figcaption className="mt-1 text-muted">Figure 8-6, redrawn live: read the remainders from the last row up.</figcaption>
        </figure> : <Line1 tone="bad">Enter a whole number of up to 19 digits, such as 11157.</Line1>}
        {v !== null && <Line1>{raw} = {digits.map((r, k) => `${r.r} × 62^${digits.length - 1 - k}`).join(' + ')} = [{digits.map(r => r.r).join(', ')}] → <b className="font-mono">{s}</b>. Short URL: https://tinyurl.com/{s}</Line1>}
        <Row><Text label="Decode a short URL" value={w.b62Dec} onChange={v2 => set('b62Dec', v2)} />
          <span>{dec !== null ? <>→ ID <b className="tabular-nums">{dec.toString()}</b></> : <span className="text-bad">Use only 0-9, a-z and A-Z, up to 12 characters.</span>}</span></Row>
        <div className="max-w-3xl font-mono text-[11px] leading-relaxed text-muted">{CH8.alphabet.split('').map((ch, i) => <span key={ch} className="mr-2 inline-block">{i}-{ch}</span>)}</div>
      </div>,
      metrics:[{ k:'Short URL length', v: s ? `${s.length} characters` : 'n/a' }, { k:'Database operations per new URL', v:`${shortenOps(0)}` }],
      note:`Mapping 0-9, a-z, A-Z from book p.8; exact with BigInt. ${WRITE_NOTE}`,
    };
  }

  case 'url-compare': {
    const hash = w.approach === 'hash', hOps = dupCheck(CH8.bookRecords, CH8_SPACE, null).ops, ops = hash ? hOps : shortenOps(0);
    const lastId = w.nextId - 1, next = [1, 2, 3].map(k => toBase62(lastId + k));
    const hashNext = [1, 2, 3].map(k => md5(demoUrl(5000 + k)).slice(0, CH8.hashLen));
    return {
      baseMs:shortenBaseMs(ops, !hash), focus: hash ? ['hfn'] : ['idg', 'conv'], overrides:{ db:{ cap:writeCap(ops) } },
      kill: hash ? { hfn:[true,'Nothing computes the hash, so no new short URLs.'], db:[true,'The collision check and the insert both need the database.'], idg:[false,'The hash approach does not use the ID generator. Nothing changes.'] }
        : { idg:[true,'Base 62 depends on the unique ID generator. New URLs cannot be shortened until it returns.'], db:[true,'New rows cannot be saved.'], hfn:[false,'Base 62 does not use the hash. Nothing changes.'] },
      panel: <div className="space-y-3">
        <Row><Seg label="Load" value={w.approach} options={[{ v:'hash' as const, t:'Hash + collision resolution' }, { v:'b62' as const, t:'Base 62 conversion' }]} onChange={v => set('approach', v)} /></Row>
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Table 8-3</caption>
          <thead><tr className="border-b border-line text-muted"><th className={`px-2 py-1 font-normal ${hash ? 'bg-accent/10 text-accent' : ''}`}>Hash + collision resolution</th><th className={`px-2 py-1 font-normal ${!hash ? 'bg-accent/10 text-accent' : ''}`}>Base 62 conversion</th></tr></thead>
          <tbody>{T83.map(([a, b]) => <tr key={a} className="border-b border-line last:border-0"><Td cls={hash ? 'bg-accent/5' : ''}>{a}</Td><Td cls={!hash ? 'bg-accent/5' : ''}>{b}</Td></tr>)}</tbody>
        </table>
        <Line1 tone={hash ? 'good' : 'bad'}>{hash ? <>Next short URLs: <b className="font-mono">{hashNext.join(', ')}</b>. Each depends on a URL nobody has sent yet, so none can be guessed.</>
          : <>The last ID issued was {fmtInt(lastId)} ({toBase62(lastId)}). Anyone can guess the next ones: <b className="font-mono">{next.join(', ')}</b>, and walk the table.</>}</Line1>
        <Line1>A 64-bit snowflake ID such as 1567981766075453440 is {toBase62(BigInt('1567981766075453440')).length} base 62 characters: {toBase62(BigInt('1567981766075453440'))}. Seven characters stop at 62^7 − 1 = {fmtInt(62 ** 7 - 1)}.</Line1>
      </div>,
      chartTitle:'Short URL length against URLs created',
      chart: <LineChart data={lengthGrowthSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="label" fontSize={11} interval={3} /><YAxis fontSize={11} domain={[0, 8]} allowDecimals={false} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Base 62 of a counter" dataKey="b62" type="stepAfter" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Hash: fixed 7" dataKey="hash" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Database operations per new URL', v:fmt(ops, 3) }, { k:'Needs an ID generator', v: hash ? 'No' : 'Yes', tone: hash ? 'good' : 'bad' }, { k:'Guessable', v: hash ? 'No' : 'Yes', tone: hash ? 'good' : 'bad' }],
      note:`Hash operations at 365 billion records in 62^7 values: 1 ÷ (1 − p) checks + 1 insert. Base 62: one longURL check + one insert. ${WRITE_NOTE}`,
    };
  }

  case 'url-shorten': {
    const ops = shortenOps(w.repeatPct), last = w.last;
    const focus = !last ? ['chk'] : last.error ? ['gen'] : last.existing ? ['chk', 'ret'] : ['gen', 'conv', 'save'];
    const run = (url:string) => { if (!alive('save')) { set('last', { url, existing:false, id:null, short:null, error:'The database is down: step 2 cannot check and step 6 cannot save. Restore it and try again.' }); return; }
      set('last', shorten(url, true, alive('gen'))); };
    return {
      baseMs:shortenBaseMs(ops, true), focus, overrides:{ save:{ cap:writeCap(ops) } },
      panel: <div className="space-y-3">
        <Row><Text wide label="longURL" value={w.shortenUrl} onChange={v => set('shortenUrl', v)} /><Btn onClick={() => run(w.shortenUrl)}>Shorten</Btn></Row>
        <Row><Btn onClick={() => { set('shortenUrl', CH8.wikiUrl); run(CH8.wikiUrl); }}>The book’s URL</Btn>
          <Btn onClick={() => { const u = demoUrl(w.nextId % 10000); set('shortenUrl', u); run(u); }}>A new URL</Btn>
          <Btn onClick={() => { set('rows', [BOOK_ROW]); set('nextId', CH8.bookId + 1); set('last', null); }}>Reset to the book’s table</Btn></Row>
        {last && <Line1 tone={last.error ? 'bad' : 'good'}>{last.error ?? (last.existing
          ? <>Step 2 found it, so step 3 returns the stored short URL <b className="font-mono">{last.short}</b>. No new ID and no new row.</>
          : <>Step 4 issued ID {last.id}, step 5 converted it to <b className="font-mono">{last.short}</b>, step 6 saved the row.</>)}</Line1>}
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Table 8-4 (first row) and the rows you add</caption>
          <thead><tr className="border-b border-line text-muted"><Th>id</Th><Th>shortURL</Th><Th>longURL</Th></tr></thead>
          <tbody>{w.rows.slice(-6).map(r => <tr key={r.id} className={`border-b border-line last:border-0 ${last?.short === r.short ? 'bg-accent/10' : ''}`}><Td cls="tabular-nums">{r.id}</Td><Td cls="font-mono">{r.short}</Td><Td cls="break-all">{r.long}</Td></tr>)}</tbody>
        </table>
        <Row><Slider label="Requests for long URLs already shortened" min={0} max={90} step={10} value={w.repeatPct} onChange={v => set('repeatPct', v)} show={`${w.repeatPct}%`} /></Row>
      </div>,
      metrics:[{ k:'Database operations per request', v:fmt(ops, 2) }, { k:'New IDs needed', v:`${fmtInt(load * (1 - w.repeatPct / 100))}/s` }],
      note:`Flow and example from book p.10. Each request checks longURL once and inserts only new URLs; latency adds CH7.snowflakeMs for the ID. ${WRITE_NOTE}`,
    };
  }

  case 'url-cache': {
    const cacheUp = alive('cache'), dbUp = alive('db');
    const p = redirectPath({ load, webCap:CH8_WEB_CAP, dbCap:MODEL.dbQpsPerNode, hitPct:hit, cacheAlive:cacheUp });
    const lookup = () => {
      const s = w.probe.trim().replace(/^https?:\/\/tinyurl\.com\//, '');
      if (cacheUp && w.cached.includes(s)) { set('lookup', { short:s, where:'cache' }); return; }
      const row = dbUp ? w.rows.find(r => r.short === s) : undefined;
      set('lookup', { short:s, where: row ? 'db' : 'none' });
      if (row && cacheUp) set('cached', [...w.cached, s]);
    };
    const L = w.lookup, row = L ? w.rows.find(r => r.short === L.short) : undefined;
    const steps = !L ? [] : [`1. GET https://tinyurl.com/${L.short}`, '2. The load balancer forwards it to a web server.',
      L.where === 'cache' ? '3. Cache hit: the long URL comes straight from the cache.' : `3. Cache miss${cacheUp ? '' : ' (the cache is down)'}.`,
      ...(L.where === 'cache' ? [] : [L.where === 'db' ? `4. Fetched from the database${cacheUp ? ' and stored in the cache for next time' : ''}.` : !dbUp ? '4. The database is down, so the lookup fails. Retry once it is restored.' : '4. Not in the database either: probably an invalid short URL. Answer 404 Not Found.']),
      ...(L.where === 'none' ? [] : [`5. Return ${trunc(row?.long ?? '', 60)} with a 301.`])];
    return {
      baseMs:p.baseMs, capRps:p.cap, hot: p.dbLoad > MODEL.dbQpsPerNode && dbUp ? ['db'] : undefined,
      panel: <div className="space-y-3">
        <Row><Slider label="Cache hit rate" min={0} max={99} value={hit} onChange={setHit} show={`${hit}%`} /></Row>
        <Row><Text label="Short URL" value={w.probe} onChange={v => set('probe', v)} /><Btn onClick={lookup}>Click it</Btn>
          <Btn onClick={() => { set('cached', []); set('lookup', null); }}>Empty the cache</Btn>
          <span className="text-xs text-muted">Cached: {w.cached.length ? w.cached.join(', ') : 'nothing yet'}</span></Row>
        {steps.length > 0 && <ol className="max-w-3xl space-y-1 text-xs" aria-live="polite">{steps.map(t => <li key={t} className={`border-l-2 pl-3 ${t.includes('404') || t.includes('fails') ? 'border-bad text-bad' : 'border-line'}`}>{t}</li>)}</ol>}
        <Line1 tone={p.dbLoad > MODEL.dbQpsPerNode ? 'bad' : undefined}>{cacheUp ? `${hit}% of ${fmtInt(load)} clicks per second hit the cache, so the database serves ${fmtInt(p.dbLoad)} per second against a capacity of ${fmtInt(MODEL.dbQpsPerNode)}.`
          : `The cache is down: all ${fmtInt(load)} clicks per second go to a database that handles ${fmtInt(MODEL.dbQpsPerNode)}.`}{p.dbBound < CH8_WEB_CAP ? ' The database, not the web tier, now sets the capacity.' : ''}</Line1>
      </div>,
      chartTitle:'Database load against cache hit rate (req/s)',
      chart: <LineChart data={cacheSeries(load, MODEL.dbQpsPerNode)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="hit" fontSize={11} unit="%" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => fmtInt(v)} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.round((cacheUp ? hit : 0) / 10) * 10} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Database load" dataKey="db" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Database capacity" dataKey="cap" stroke={C.bad} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Database load', v:`${fmtInt(p.dbLoad)}/s`, tone: p.dbLoad > MODEL.dbQpsPerNode ? 'bad' : 'good' }, { k:'Capacity set by', v: p.dbBound < CH8_WEB_CAP ? 'database' : 'web tier' }],
      note:`Capacity = min(web tier, MODEL.dbQpsPerNode ÷ misses). Base latency = CH8.webMs + CH8.cacheReadMs + misses × CH8.dbOpMs (book ch. 2 Table 2-2). Lookups are read-through: a database hit is copied into the cache.`,
    };
  }

  case 'url-limit': {
    const on = w.limiter && alive('rl'), r = urlLimiter({ load, normal:CH8.bookWriteQps, on, ips:w.ips, perIp:w.perIp }), cap = writeCap(shortenOps(0));
    return {
      baseMs:shortenBaseMs(shortenOps(0), true), admitted:r.admitted, hot: r.attack > 0 && !on ? ['bad'] : undefined,
      edges:[{ id:'users-rl', source:'users', target:'rl', label:`${fmtInt(r.normal)}/s` }, { id:'bad-rl', source:'bad', target:'rl', label:`${fmtInt(r.attack)}/s` },
        { id:'rl-web', source:'rl', target:'web', label:`${fmtInt(r.admitted)}/s pass` }, { id:'web-db', source:'web', target:'db' }],
      panel: <div className="space-y-3">
        <Row><Check label="Rate limiter on" value={w.limiter} onChange={v => set('limiter', v)} />
          <Slider label="Limit per IP" min={1} max={100} value={w.perIp} onChange={v => set('perIp', v)} show={`${w.perIp}/s`} />
          <Slider label="Attacking IP addresses" min={1} max={500} value={w.ips} onChange={v => set('ips', v)} show={`${w.ips}`} /></Row>
        <Line1 tone={r.admitted > cap ? 'bad' : 'good'}>{r.attack === 0 ? `Only normal traffic: ${fmtInt(r.normal)} shortening requests per second.`
          : on ? <>The limiter lets each of {w.ips} attacking addresses send {w.perIp} per second and drops the rest: <b>{fmtInt(r.blocked)}</b> requests per second blocked. {r.admitted > cap ? 'Still too many: the attack is spread across enough addresses to get through.' : 'Normal users keep their capacity.'}</>
          : <>{fmtInt(r.attack)} attack requests per second reach the database alongside {fmtInt(r.normal)} normal ones. Each would take an ID and a row.</>}</Line1>
        {w.limiter && !alive('rl') && <Line1 tone="bad">The rate limiter is down, so nothing is filtered. Fail open keeps the service up but lets the attack through.</Line1>}
      </div>,
      chartTitle:'Requests reaching the database (req/s) against requests sent',
      chart: <LineChart data={limiterSeries(20_000, CH8.bookWriteQps, w.ips, w.perIp)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="load" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => fmtInt(v)} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={cap} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="No limiter" dataKey="off" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Limiter per IP" dataKey="on" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Blocked', v:`${fmtInt(r.blocked)}/s`, tone: r.blocked > 0 ? 'good' : undefined }, { k:'Attack getting through', v:`${fmtInt(r.passed)}/s`, tone: r.passed > 0 ? 'bad' : 'good' }],
      note:`Normal writes CH8.bookWriteQps (book p.2); traffic above it is attack traffic. Limit CH8.perIpPerSec and CH8.attackIps are assumptions. Dashed line: database write capacity. ${WRITE_NOTE}`,
    };
  }

  case 'url-scale': {
    const groups = [1, 2, 3, 4].filter(k => k === 1 || load >= groupAt(k)), webUp = groups.filter(k => alive(`g${k}`)).length;
    const deadShards = [0, 1, 2, 3].filter(k => k < w.shards && !alive(`sh${k}`)).length, dataTB = urlEstimate(URL_EST_DEFAULTS).bytes / 1e12;
    const sh = urlShards({ shards:w.shards, replicas:w.replicas, deadShards, dataTB });
    const p = redirectPath({ load, webCap:webUp * groupCap(), dbCap:sh.readCap, hitPct:hit, cacheAlive:alive('cache') });
    const shardKill: [boolean, string] = w.replicas > 0 ? [false,'A replica is promoted to primary. This shard keeps serving with one copy fewer.'] : [true, `This shard has no replica: the ${fmt(100 / w.shards, 1)}% of short URLs that hash to it fail until it returns. Add a replica.`];
    return {
      baseMs:p.baseMs, capRps:p.cap,
      hide:[...[0, 1, 2, 3].filter(k => k >= w.shards).map(k => `sh${k}`), ...(w.shards > 4 ? [] : ['shx'])],
      overrides:{ ...Object.fromEntries([0, 1, 2, 3].map(k => [`sh${k}`, { label:`Shard ${k + 1} · ${w.replicas} replica${w.replicas === 1 ? '' : 's'}` }])),
        shx:{ label: w.shards === 5 ? 'Shard 5' : `Shards 5–${w.shards}` } },
      kill:{ ...Object.fromEntries([1, 2, 3, 4].map(k => [`g${k}`, [false,'Stateless: the load balancer sends its traffic to the other web servers.'] as [boolean, string]])),
        cache:[false,'Every read falls through to the shards.'], ...Object.fromEntries([0, 1, 2, 3].filter(k => k < w.shards).map(k => [`sh${k}`, shardKill])) },
      panel: <div className="space-y-3">
        <Row><Slider label="Shards" min={1} max={8} value={w.shards} onChange={v => set('shards', v)} show={`${w.shards}`} />
          <Slider label="Replicas per shard" min={0} max={2} value={w.replicas} onChange={v => set('replicas', v)} show={`${w.replicas}`} />
          <Slider label="Cache hit rate" min={0} max={99} value={hit} onChange={setHit} show={`${hit}%`} /></Row>
        <Line1 tone={sh.fits ? 'good' : 'bad'}>{fmt(dataTB, 1)} TB over {w.shards} shard{w.shards > 1 ? 's' : ''} is {fmt(sh.perShardTB, 2)} TB each{sh.fits ? `, within ${MODEL.shardStorageTB} TB.` : `, over the ${MODEL.shardStorageTB} TB per node. Add shards.`} {sh.machines} database machines in all.</Line1>
        <Line1>{groups.length} of 4 web server groups running ({groups.length * CH8.serversPerGroup} servers). The next group starts at {groups.length < 4 ? `${fmtInt(groupAt(groups.length + 1))} req/s` : 'n/a: all running'}.
          {' '}The longURL check on the write path asks all {w.shards} shard{w.shards > 1 ? 's' : ''}.</Line1>
        {sh.failPct > 0 && <Line1 tone="bad">{fmt(sh.failPct, 1)}% of short URLs live on a shard with no copy left. They fail until it is restored.</Line1>}
      </div>,
      chartTitle:'Storage per shard (TB) and database read capacity (k req/s) against shards',
      chart: <LineChart data={shardSeries(dataTB, w.replicas)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="shards" fontSize={11} label={{ value:'Shards', fontSize:11, position:'insideBottom', offset:-2 }} />
        <YAxis yAxisId="tb" fontSize={11} /><YAxis yAxisId="k" orientation="right" fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="tb" y={MODEL.shardStorageTB} stroke={C.soft} strokeDasharray="4 4" /><ReferenceLine yAxisId="tb" x={w.shards} stroke={C.soft} />
        <Line yAxisId="tb" name="TB per shard" dataKey="tb" stroke={C.bad} dot={false} isAnimationActive={false} /><Line yAxisId="k" name="Read capacity (k req/s)" dataKey="readK" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Database read capacity', v:`${fmtInt(sh.readCap)}/s` }, { k:'TB per shard', v:fmt(sh.perShardTB, 2), tone: sh.fits ? 'good' : 'bad' }, { k:'Database load', v:`${fmtInt(p.dbLoad)}/s`, tone: p.dbLoad > sh.readCap ? 'bad' : undefined }],
      note:`Web groups: CH8.serversPerGroup × MODEL.rpsPerServer, autoscaled at MODEL.targetUtilization. Shards: MODEL.dbQpsPerNode per copy, MODEL.shardStorageTB per node (assumptions). Capacity = min(web, read capacity ÷ misses).`,
    };
  }

  case 'url-analytics': {
    const workers = alive('wk') ? w.workers : 0, qUp = alive('q'), cq = clickQueue({ clicks:load, workers, downMin:w.downMin });
    const p = redirectPath({ load, webCap:CH8_WEB_CAP, dbCap:MODEL.dbQpsPerNode, hitPct:CH8.hitPct, cacheAlive:true });
    return {
      baseMs:p.baseMs + CH8.cacheReadMs, hot: cq.growing && qUp ? ['q'] : undefined,
      panel: <div className="space-y-3">
        <Row><Slider label="Analytics workers" min={1} max={12} value={w.workers} onChange={v => set('workers', v)} show={`${w.workers} × ${fmtInt(CH8.eventsPerWorker)}/s`} />
          <Slider label="Workers stop for" min={0} max={15} value={w.downMin} onChange={v => set('downMin', v)} show={`${w.downMin} min`} /></Row>
        <Line1 tone={!qUp || cq.growing ? 'bad' : 'good'}>{!qUp ? `The queue is down: ${fmtInt(load)} click events per second are lost. Redirects still work.`
          : cq.growing ? `${fmtInt(load)} clicks per second against ${fmtInt(cq.cap)} processed: the backlog grows by ${fmtInt((load - cq.cap) * 60)} events a minute and never drains. Add workers.`
          : w.downMin > 0 ? `During a ${w.downMin}-minute stop, ${fmtInt(cq.peak)} events pile up. Afterwards they drain in ${fmt(cq.drainMin, 1)} minutes. No click is lost; the counts are just late.`
          : `${fmtInt(cq.cap)} events per second processed against ${fmtInt(load)} clicks: the queue stays empty.`}</Line1>
      </div>,
      chartTitle:'Click events waiting in the queue over 30 minutes',
      chart: <LineChart data={cq.series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit=" min" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => fmtInt(v)} /><Legend verticalAlign="top" height={20} />
        <Line name="Backlog (events)" dataKey="backlog" stroke={qUp ? C.accent : C.soft} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Clicks to count', v:`${fmtInt(load)}/s` }, { k:'Worker capacity', v:`${fmtInt(cq.cap)}/s`, tone: cq.cap > load ? 'good' : 'bad' },
        { k:'Drain time', v: !isFinite(cq.drainMin) ? 'never' : `${fmt(cq.drainMin, 1)} min`, tone: !isFinite(cq.drainMin) ? 'bad' : undefined }],
      note:`302 redirects: every click is an event. Worker rate CH8.eventsPerWorker is an assumption; publishing adds CH8.cacheReadMs (one round trip in the data center). Workers stop at minute 5.`,
    };
  }

  case 'url-recap': {
    const dbCap = 4 * 2 * MODEL.dbQpsPerNode, p = redirectPath({ load, webCap:CH8_WEB_CAP, dbCap, hitPct:CH8.hitPct, cacheAlive:true }), wcap = 4 * writeCap(shortenOps(0)), x = urlEstimate(URL_EST_DEFAULTS);
    const checks: [string, boolean, string][] = [
      ['URL shortening', true, 'POST api/v1/data/shorten → base 62 of a unique ID'], ['URL redirecting', true, 'GET api/v1/shortUrl → cache, then database → 301 or 302'],
      ['100 million new URLs per day', wcap > CH8.bookWriteQps, `${fmtInt(wcap)} writes/s modeled across 4 shards vs 1,160 needed`],
      ['11,600 reads per second', p.cap > CH8.bookReadQps, `${fmtInt(p.cap)} reads/s modeled with an ${CH8.hitPct}% cache hit rate`],
      ['As short as possible', true, `7 characters hold ${big(CH8_SPACE)} ≥ 365 billion`], ['Characters 0-9, a-z, A-Z', true, 'base 62 alphabet'],
      ['10 years of data', true, `${fmtBytes(x.bytes)} over 4 shards of ${MODEL.shardStorageTB} TB`], ['High availability', true, 'stateless web tier, replicated shards, redundant load balancers'],
    ];
    return {
      baseMs:p.baseMs, capRps:p.cap,
      panel: <table className="w-full max-w-3xl border border-line text-left text-xs">
        <caption className="pb-1 text-left text-muted">The book’s requirements, checked against this design</caption>
        <tbody>{checks.map(([k, ok, why]) => <tr key={k} className="border-b border-line last:border-0"><Td>{k}</Td><Td><Mark ok={ok} /></Td><Td cls="text-muted">{why}</Td></tr>)}</tbody>
      </table>,
      metrics:[{ k:'Requirements met', v:`${checks.filter(c => c[1]).length} of ${checks.length}`, tone: checks.every(c => c[1]) ? 'good' : 'bad' }],
      note:`Read capacity = min(web tier, 4 shards × 2 copies × MODEL.dbQpsPerNode ÷ misses). Write capacity = 4 shards × MODEL.dbQpsPerNode ÷ 2 operations.`,
    };
  }

  default: return null;
  }
}
