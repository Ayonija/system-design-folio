'use client';
// Chapter 9 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import type { Extra } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import { sha1 } from '@/lib/sha1';
import {
  MODEL, CH9, CH9_SERVERS, CH9_PER_SERVER, CH9_FLEET_CAP, CH9_FETCH_MS, CH9_STORED_PAGES, NEW_PER_PAGE, downloader, threadSeries, dnsSeries, parseSeries,
  type CrawlEstInput, CRAWL_EST_DEFAULTS, crawlEstimate, crawlStorageSeries, crawlFunnel, type SeedPlan, SEED_PLANS, SEED_SITES, seedCoverage, seedSeries, seedSite,
  dedupCost, dedupSeries, storageTier, MEM_STOPS, storageSeries, extractLinks, type FilterRules, FILTER_DEFAULTS, ERROR_LINKS, urlFilter, seenMemory, seenSeries,
  type Mini, miniStart, miniStep, miniNext, MINI_WEB, traverse, longestRun, traverseSeries, politeness, politeSeries, priorityQueues, prioritySeries,
  type FSim, fsimStart, fsimTick, minGapSec, recrawlPlan, type RecrawlPolicy, BUDGET_STOPS, freshSeries, frontierStore, BUFFER_STOPS, bufferSeries,
  ROBOTS_AMAZON, robotsCheck, robotsLoad, robotsSeries, locality, localitySeries, timeoutModel, TIMEOUT_STOPS, timeoutSeries, hostMoves, movesSeries, crawlOwner,
  checkpoint, CHECKPOINT_STOPS, checkpointSeries, crashModel, extensionCap, extensionSeries, TRAP_BASE, trapUrl, trapCrawled, trapSeries, PAGE_PARTS,
  rendering, renderSeries, IRLBOT_RATE, hash32, bloomPositions, bloomFp, serial, parallel, ninesOf, fmt, fmtInt, fmtBytes, fmtDuration,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf', ink:'#1f2a37' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

type Trait = 'scale'|'robust'|'polite'|'extend';
type Talk = 'spam'|'shard'|'scale'|'avail'|'analytics';
export type W9 = {
  level:0|1|2; useCase:number; asked:number[];
  trait:Trait; parStop:number; badPct:number; share:number;
  est:CrawlEstInput; comp:string; plan:SeedPlan; hops:number;
  threads:number; dnsMs:number; inline:boolean; parseMs:number;
  pageA:string; pageB:string; memStop:number;
  html:string; base:string; rules:FilterRules; myUrl:string; extraUrls:string[];
  bAdded:string[]; bInput:string; bLast:string; fpPct:number;
  mini:Mini; order:'bfs'|'dfs'; visits:number;
  polite:boolean; bigShare:number; multiple:number; queues:number; bias:number;
  fsim:FSim; delay:number; workers:number; fbias:number;
  budgetStop:number; policy:RecrawlPolicy; weighted:boolean;
  fmode:'memory'|'disk'|'hybrid'; bufStop:number;
  robots:string; agent:string; rpath:string; rcache:boolean;
  servers:number; dnsCache:boolean; dnsHit:number; syncDns:boolean;
  distributed:boolean; lthreads:number; toStop:number;
  ringN:number; ringHost:string; ckptStop:number; handled:boolean; validate:boolean;
  png:boolean; monitor:boolean; pngPer:number;
  prob:'dup'|'trap'|'noise'; useLen:boolean; maxLen:number; useCap:boolean; hostCap:number; strip:string[];
  rmode:'none'|'all'|'js'; jsPct:number; talk:Talk; recall:number; replicas:number;
};
const FIG93 = `<html class="client-nojs" lang="en" dir="ltr">
  <head>
    <meta charset="UTF-8"/>
    <title>Wikipedia, the free encyclopedia</title>
  </head>
  <body>
    <li><a href="/wiki/Cong_Weixi" title="Cong Weixi">Cong Weixi</a></li>
    <li><a href="/wiki/Kay_Hagan" title="Kay Hagan">Kay Hagan</a></li>
    <li><a href="/wiki/Vladimir_Bukovsky" title="Vladimir Bukovsky">Vladimir Bukovsky</a></li>
    <li><a href="/wiki/John_Conyers" title="John Conyers">John Conyers</a></li>
  </body>
</html>`;
const PAR_STOPS = [1, 10, 100, 500, 1000, 2000, 5000];
export const W9_0: W9 = {
  level:2, useCase:0, asked:[], trait:'scale', parStop:2, badPct:CH9.malformedPct, share:0.6,
  est:CRAWL_EST_DEFAULTS, comp:'frontier', plan:'one', hops:4,
  threads:CH9.threads, dnsMs:CH9.dnsMs, inline:false, parseMs:CH9.parseMs,
  pageA:'<html><body><h1>Apple pie</h1><p>Mix flour, butter and apples. Bake for 45 minutes.</p></body></html>',
  pageB:'<html><body><h1>Apple pie</h1><p>Mix flour, butter and apples. Bake for 45 minutes.</p></body></html>', memStop:3,
  html:FIG93, base:'https://en.wikipedia.org/', rules:FILTER_DEFAULTS, myUrl:'https://example.com/photo.jpg', extraUrls:[],
  bAdded:[], bInput:'https://en.wikipedia.org/wiki/Kay_Hagan', bLast:'', fpPct:1,
  mini:miniStart(), order:'bfs', visits:30,
  polite:false, bigShare:0.6, multiple:CH9.politeMultiple, queues:3, bias:2,
  fsim:fsimStart(3), delay:2, workers:3, fbias:3,
  budgetStop:BUDGET_STOPS.indexOf(1000), policy:'uniform', weighted:false,
  fmode:'hybrid', bufStop:3,
  robots:`${ROBOTS_AMAZON}\n\nUser-agent: *\nDisallow: /gp/cart/`, agent:'Googlebot', rpath:'/creatorhub/new', rcache:true,
  servers:CH9_SERVERS, dnsCache:true, dnsHit:CH9.dnsHitPct, syncDns:true,
  distributed:false, lthreads:CH9.threads, toStop:3,
  ringN:5, ringHost:'wikipedia.com', ckptStop:3, handled:true, validate:true,
  png:true, monitor:true, pngPer:CH9.pngPerPage,
  prob:'trap', useLen:true, maxLen:2000, useCap:false, hostCap:100000, strip:[],
  rmode:'js', jsPct:CH9.jsPagePct, talk:'spam', recall:80, replicas:3,
};

type Set = <K extends keyof W9>(k:K, v:W9[K]) => void;
type Args = { extra:Extra; w:W9; set:Set; dead:string[]; load:number };

// ---------- Small UI primitives, styled like the chapter 2–8 controls ----------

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
const Area = ({ label, value, onChange, rows = 6 }: { label:string; value:string; onChange:(v:string) => void; rows?:number }) =>
  <label className="block max-w-3xl"><span className="mb-1 block">{label}</span><textarea value={value} rows={rows} onChange={e => onChange(e.target.value)} spellCheck={false}
    className="w-full rounded border border-line bg-paper px-2 py-1 font-mono text-xs" /></label>;
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Btn = ({ children, onClick, on, disabled }: { children:ReactNode; onClick:() => void; on?:boolean; disabled?:boolean }) =>
  <button onClick={onClick} aria-pressed={on} disabled={disabled} className={`rounded border px-2.5 py-1 text-xs disabled:opacity-30 ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{children}</button>;
const Mark = ({ ok, children }: { ok:boolean; children?:ReactNode }) => <span className={ok ? 'text-good' : 'text-bad'}>{children ?? (ok ? 'Yes' : 'No')}</span>;
const Th = ({ children }: { children:ReactNode }) => <th className="px-2 py-1 font-normal">{children}</th>;
const Td = ({ children, cls = '' }: { children:ReactNode; cls?:string }) => <td className={`px-2 py-1 ${cls}`}>{children}</td>;
const Tbl = ({ caption, head, rows }: { caption?:string; head:string[]; rows:ReactNode[][] }) =>
  <table className="w-full max-w-3xl border border-line text-left text-xs">{caption && <caption className="pb-1 text-left text-muted">{caption}</caption>}
    <thead><tr className="border-b border-line text-muted">{head.map(h => <Th key={h}>{h}</Th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{r.map((c, j) => <Td key={j} cls={j > 0 ? 'tabular-nums' : ''}>{c}</Td>)}</tr>)}</tbody></table>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const big = (v:number) => v >= 1e12 ? `${fmt(v / 1e12, 2)} trillion` : v >= 1e9 ? `${fmt(v / 1e9, 1)} billion` : v >= 1e6 ? `${fmt(v / 1e6, 1)} million` : fmtInt(v);
const kfmt = (v:number) => v >= 1e12 ? `${fmt(v / 1e12)}T` : v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : `${fmt(v, 2)}`;
const ps = (v:number) => `${fmtInt(v)}/s`;
const FLEET_NOTE = `Downloaders: ${CH9_SERVERS} servers × ${fmtInt(CH9_PER_SERVER)} pages/s = min(CH9.threads × 1000 ÷ fetch ms, CH9.nicMBps ÷ CH9.pageBytes), sized for the 800 pages/s peak at MODEL.targetUtilization. Base latency: one fetch, ${fmtInt(CH9_FETCH_MS)} ms (DNS + CH9.roundTrips × CH9.nearRttMs + CH9.thinkMs + 500 KB at MODEL.internetMBps).`;
const std = { baseMs:CH9_FETCH_MS };

/** Table 9-1, drawn. */
function Table91({ rows }: { rows:[string, string][] }) {
  return <figure className="w-64 text-xs"><table className="w-full border border-ink/40 text-left">
    <thead><tr className="border-b border-ink/40 bg-line/60"><th className="border-r border-ink/40 px-2 py-1 font-medium">Host</th><th className="px-2 py-1 font-medium">Queue</th></tr></thead>
    <tbody>{rows.map(([h, q]) => <tr key={h + q} className="border-b border-ink/40 last:border-0"><td className="border-r border-ink/40 px-2 py-1">{h}</td><td className="px-2 py-1">{q}</td></tr>)}</tbody></table>
    <figcaption className="mt-1 text-muted">Table 9-1: the mapping table, live.</figcaption></figure>;
}

const USES = [
  { t:'Search engine indexing', d:'The most common use. Collect pages to build a local index for a search engine. Googlebot is the crawler behind Google search.' },
  { t:'Web archiving', d:'Preserve the web for future use. National libraries archive web sites: the US Library of Congress [1] and the EU web archive [2].' },
  { t:'Web mining', d:'Discover useful knowledge. Top financial firms download shareholder meetings and annual reports to learn key company initiatives.' },
  { t:'Web monitoring', d:'Find copyright and trademark infringements. Digimarc [3] uses crawlers to discover pirated works and reports.' },
];
/** Book p.3: the clarifying questions and which requirement each settles. */
const QA = [
  { q:'What is the main purpose of the crawler: search engine indexing, data mining, or something else?', a:'Search engine indexing.' },
  { q:'How many web pages does the crawler collect per month?', a:'1 billion pages.' },
  { q:'What content types are included? HTML only, or PDFs and images too?', a:'HTML only.' },
  { q:'Shall we consider newly added or edited web pages?', a:'Yes.' },
  { q:'Do we need to store HTML pages crawled from the web?', a:'Yes, up to 5 years.' },
  { q:'How do we handle web pages with duplicate content?', a:'Pages with duplicate content should be ignored.' },
];
const REQS = ['Purpose: search engine indexing', 'Scale: 1 billion pages per month', 'Content: HTML only', 'Recrawl new and edited pages', 'Store HTML for 5 years', 'Ignore duplicate content'];
const COMPS: Record<string, [string, string]> = {
  seed:['Seed URLs', 'Starting points for the crawl (stage 6).'], frontier:['URL Frontier', 'Stores URLs still to download. A FIFO queue to start with (stages 16–20).'],
  dl:['HTML Downloader', 'Downloads pages over HTTP, after checking robots.txt (stages 7, 21–25).'], dns:['DNS Resolver', 'Turns a hostname into an IP address (stages 7, 23).'],
  parser:['Content Parser', 'Parses and validates pages, separately from downloading (stage 8).'], cseen:['Content Seen?', 'Drops pages whose content is already stored, by hash (stage 9).'],
  cstore:['Content Storage', 'Disk for everything, memory for popular pages (stage 10).'], extract:['Link Extractor', 'Pulls links out of HTML and makes them absolute (stage 11).'],
  filter:['URL Filter', 'Drops unwanted types, error links and blacklisted sites (stage 12).'], useen:['URL Seen?', 'Passes only URLs never seen before (stage 13).'],
  ustore:['URL Storage', 'Stores URLs already visited (stage 13).'],
};
const MINI_FOCUS: Record<number, string[]> = { 1:['seed','frontier'], 2:['frontier','dl'], 3:['dl','dns'], 4:['parser'], 5:['parser','cseen'], 6:['cseen','cstore'],
  7:['cseen','extract'], 8:['filter'], 9:['filter','useen'], 10:['useen','ustore'], 11:['useen','frontier'] };
const DIST_HOSTS = ['wikipedia.com', 'apple.com', 'nike.com', 'bbc.com', 'amazon.com', 'lime.com', 'peach.com', 'mango.com'];
const FILTER_CANDIDATES = ['https://en.wikipedia.org/wiki/Kay_Hagan', 'https://en.wikipedia.org/static/logo.png', 'https://example.com/annual-report.pdf', ERROR_LINKS[0],
  'https://spam.example/win-a-prize', trapUrl(500)];

// ---------- The widgets ----------

export function chapter9Sandbox({ extra, w, set, dead, load }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);
  const f = crawlFunnel(load);

  switch (extra) {
  case 'wc-crawl': {
    const kids: Record<string, string[]> = { a:['lime', 'peach', 'mango'], b:['banana'], c:['orange', 'plum'] };
    const hide = [...(w.level < 1 ? ['a', 'b', 'c'] : []), ...(w.level < 2 ? Object.values(kids).flat() : []),
      ...Object.entries(kids).filter(([p]) => dead.includes(p)).flatMap(([, k]) => k)];
    const shown = 10 - new Set(hide).size, focus = w.level === 0 ? ['seedpg'] : w.level === 1 ? ['a', 'b', 'c'] : Object.values(kids).flat();
    return {
      ...std, capRps:CH9_FLEET_CAP, hide:[...new Set(hide)], focus,
      panel: <div className="space-y-3">
        <Row><Seg label="Crawl up to" value={w.level} options={[{ v:0 as const, t:'The first page' }, { v:1 as const, t:'1 link away' }, { v:2 as const, t:'2 links away' }]} onChange={v => set('level', v)} /></Row>
        <Line1>{['The crawler downloads the first page and finds links to a.com, b.com and c.com.', 'It downloads those three pages and finds six more links.', 'It downloads the six pages. None links anywhere new, so this small crawl is done.'][w.level]}</Line1>
        <Row><Seg label="Used for" value={w.useCase} options={USES.map((u, i) => ({ v:i, t:u.t }))} onChange={v => set('useCase', v)} /></Row>
        <Line1>{USES[w.useCase].d}</Line1>
      </div>,
      metrics:[{ k:'Pages found', v:`${shown} of 10`, tone: shown === 10 ? 'good' : undefined }],
      note:FLEET_NOTE,
    };
  }

  case 'wc-scope': {
    const known = w.asked.length;
    return {
      ...std,
      panel: <div className="space-y-3">
        <div className="space-y-2">{QA.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2">
            <Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div className="min-w-0">{x.q} {on ? <b>{x.a}</b> : <span className="text-muted">Not asked yet.</span>}</div></div>; })}</div>
        <Tbl caption="Requirements found so far" head={['Requirement']} rows={REQS.map((r, k) => [w.asked.includes(k) ? r : <span className="text-muted">Unknown: ask, or write an assumption</span>])} />
      </div>,
      metrics:[{ k:'Requirements known', v:`${known} of ${QA.length}`, tone: known === QA.length ? 'good' : undefined }],
      note:`Questions and answers from book p.3. ${FLEET_NOTE}`,
    };
  }

  case 'wc-traits': {
    const par = PAR_STOPS[w.parStop], rate = par * 1000 / CH9_FETCH_MS;
    const cr = crashModel({ handled:false, badPct:w.badPct, perServer:CH9_PER_SERVER });
    const rude = politeness({ rate:load, share:w.share, multiple:CH9.politeMultiple, polite:false }), nice = politeness({ rate:load, share:w.share, multiple:CH9.politeMultiple, polite:true });
    const seriesPar = PAR_STOPS.map(p => ({ p, days:+(CH9.pagesPerMonth / (p * 1000 / CH9_FETCH_MS) / 86400).toPrecision(3) }));
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Seg label="Without" value={w.trait} options={[{ v:'scale' as Trait, t:'Scalability' }, { v:'robust' as Trait, t:'Robustness' }, { v:'polite' as Trait, t:'Politeness' }, { v:'extend' as Trait, t:'Extensibility' }]} onChange={v => set('trait', v)} /></Row>
        {w.trait === 'scale' && <><Row><Slider label="Parallel fetches" min={0} max={PAR_STOPS.length - 1} value={w.parStop} onChange={v => set('parStop', v)} show={fmtInt(par)} /></Row>
          <Line1 tone={rate * 30 * 86400 >= CH9.pagesPerMonth ? 'good' : 'bad'}>{fmtInt(par)} fetch{par > 1 ? 'es' : ''} at a time, {fmtInt(CH9_FETCH_MS)} ms each: {fmt(rate, 1)} pages/s. 1 billion pages take <b>{fmtDuration(CH9.pagesPerMonth / rate)}</b>; the goal is one month.</Line1></>}
        {w.trait === 'robust' && <><Row><Slider label="Bad pages" min={0.1} max={5} step={0.1} value={w.badPct} onChange={v => set('badPct', v)} show={`${fmt(w.badPct)}%`} /></Row>
          <Line1 tone="bad">If one bad page crashes the crawler, it crashes every {fmtInt(100 / w.badPct)} pages and spends {CH9.restartS} s restarting: {fmt(cr.perServer, 1)} pages/s per server instead of {fmtInt(CH9_PER_SERVER)}, {fmtInt(cr.crashesPerHour)} crashes an hour.</Line1></>}
        {w.trait === 'polite' && <><Row><Slider label="One host’s share of the frontier" min={0} max={1} step={0.05} value={w.share} onChange={v => set('share', v)} show={`${fmt(w.share * 100, 0)}%`} /></Row>
          <Line1 tone="bad">Without politeness that host gets <b>{fmt(rude.busiest, 0)} requests/s</b>. Polite: at most {fmt(nice.hostMax, 2)}/s, one page at a time with a wait of {CH9.politeMultiple}× the fetch.</Line1></>}
        {w.trait === 'extend' && <Line1>Without extensibility, crawling PNG files means changing the downloader, parser and storage. With plug-in modules (stage 28) it is one new module and no changes; the cost is network: HTML capacity per server drops from {fmtInt(extensionCap(false))} to {fmtInt(extensionCap(true))} pages/s with {CH9.pngPerPage} PNGs per page.</Line1>}
      </div>,
      ...(w.trait === 'scale' ? { chartTitle:'Days to crawl 1 billion pages against parallel fetches (log scales)',
        chart: <LineChart data={seriesPar}><CartesianGrid stroke={C.grid} /><XAxis dataKey="p" fontSize={11} scale="log" domain={['auto', 'auto']} type="number" ticks={PAR_STOPS} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} />
          <ReferenceLine y={30} stroke={C.good} strokeDasharray="4 4" label={{ value:'one month', fontSize:10, fill:C.good }} /><Line name="Days" dataKey="days" stroke={C.accent} dot isAnimationActive={false} /></LineChart> } : {}),
      metrics:[{ k:'Crawl of 1 billion pages', v:fmtDuration(CH9.pagesPerMonth / rate) }],
      note:`Fetch time CH9_FETCH_MS; restart CH9.restartS; politeness wait CH9.politeMultiple × fetch (assumptions). ${FLEET_NOTE}`,
    };
  }

  case 'wc-estimate': {
    const x = crawlEstimate(w.est), setE = <K extends keyof CrawlEstInput>(k:K, v:CrawlEstInput[K]) => set('est', { ...w.est, [k]:v });
    const rows: [string, string, string][] = [['Pages per second', '~400', fmt(x.qps, 1)], ['Peak pages per second', '800', fmtInt(x.peak)],
      ['Storage per month', '500 TB', fmtBytes(x.monthBytes)], [`Storage for ${w.est.years} years`, '30 PB', fmtBytes(x.totalBytes)],
      ['Download bandwidth (average · peak)', '–', `${fmt(x.gbps, 2)} · ${fmt(x.peakGbps, 2)} Gbps`], ['Downloader servers at 70%', '–', `${x.servers}`]];
    return {
      ...std, syncLoad:Math.round(x.peak), overrides:{ dl:{ cap:x.servers * x.perServer, label:`HTML downloaders (×${x.servers})` } },
      edges:[{ id:'web-dl', source:'web', target:'dl', label:`${fmtInt(x.peak)} pages/s at peak` }, { id:'dl-parser', source:'dl', target:'parser' }, { id:'parser-cstore', source:'parser', target:'cstore', label:`${fmtBytes(x.monthBytes)}/month` }],
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Pages per month" min={0.1} max={10} step={0.1} value={w.est.pagesB} onChange={v => setE('pagesB', v)} show={`${fmt(w.est.pagesB)} billion`} />
          <Slider label="Average page" min={50} max={2000} step={50} value={w.est.pageKB} onChange={v => setE('pageKB', v)} show={`${w.est.pageKB} KB`} />
          <Slider label="Years stored" min={1} max={10} value={w.est.years} onChange={v => setE('years', v)} show={`${w.est.years}`} />
          <Slider label="Peak factor" min={1} max={4} step={0.5} value={w.est.peakX} onChange={v => setE('peakX', v)} show={`${w.est.peakX}×`} />
          <Check label="Drop duplicates (29%)" value={w.est.dedup} onChange={v => setE('dedup', v)} />
          <Btn onClick={() => set('est', CRAWL_EST_DEFAULTS)}>Book values</Btn>
        </Row>
        <Tbl head={['Quantity', 'Book (pp.3–4)', 'Computed from the sliders']} rows={rows.map(([k, b, v]) => [k, b, <b key={k}>{v}</b>])} />
        <Line1>The book rounds 385.8 up to 400 before doubling, so its peak is 800 rather than {fmtInt(x.qps * 2)}. Storage uses the rounded page count, not the rate, so it is exact.</Line1>
      </div>,
      chartTitle:'Content stored (PB) by year: everything vs duplicates dropped',
      chart: <LineChart data={crawlStorageSeries(w.est)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="year" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Every page stored" dataKey="raw" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Duplicates dropped" dataKey="dedup" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Peak', v:`${fmtInt(x.peak)} pages/s` }, { k:'Storage', v:fmtBytes(x.totalBytes) }, { k:'Bandwidth at peak', v:`${fmt(x.peakGbps, 2)} Gbps` }],
      note:'Inputs from book pp.3–4: CH9.pagesPerMonth, daysPerMonth, pageBytes, retentionYears; MODEL.peakFactor. Duplicates: CH9.dupShare [6]. Servers = ⌈peak ÷ (per-server capacity × MODEL.targetUtilization)⌉.',
    };
  }

  case 'wc-design': {
    const rate: Record<string, number> = { seed:0, frontier:load + f.fresh, dl:load, dns:load * (1 - CH9.dnsHitPct / 100), parser:f.downloaded, cseen:f.parsed, cstore:f.unique,
      extract:f.unique, filter:f.links, useen:f.kept, ustore:f.kept };
    const bars = [{ k:'Downloaded', v:f.downloaded }, { k:'Valid', v:f.parsed }, { k:'New content', v:f.unique }, { k:'Links', v:f.links }, { k:'Filtered', v:f.kept }, { k:'New URLs', v:f.fresh }].map(b => ({ ...b, v:Math.round(b.v) }));
    return {
      ...std, focus:[w.comp],
      panel: <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Component">{Object.entries(COMPS).map(([id, [t]]) => <Btn key={id} on={w.comp === id} onClick={() => set('comp', id)}>{t}</Btn>)}</div>
        <Line1><b>{COMPS[w.comp][0]}:</b> {COMPS[w.comp][1]} {w.comp !== 'seed' && <>At {fmtInt(load)} pages/s it handles about <b>{ps(rate[w.comp])}</b>{w.comp === 'dns' ? ' uncached lookups' : ''}.</>}</Line1>
        <Line1 tone={f.growth > 0 ? undefined : 'bad'}>Each page brings {fmt(NEW_PER_PAGE, 2)} new URLs, so the frontier {f.growth > 0 ? `grows by ${ps(f.growth)}: the crawl never runs out of work.` : 'shrinks: the crawl will run dry.'}</Line1>
      </div>,
      chartTitle:'What happens to the pages downloaded each second',
      chart: <BarChart data={bars}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={10} interval={0} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => ps(v)} /><Bar dataKey="v" name="Per second" fill={C.accent} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Stored', v:`${fmtBytes(f.storedBps)}/s` }, { k:'New URLs', v:ps(f.fresh) }],
      note:`Rates use CH9.malformedPct, dupShare [6], linksPerPage, filteredPct, newUrlPct and dnsHitPct (assumptions except dupShare). ${FLEET_NOTE}`,
    };
  }

  case 'wc-seeds': {
    const cov = seedCoverage(w.plan)[w.hops], seeds = SEED_PLANS[w.plan];
    const names: Record<SeedPlan, string> = { one:'One site (a university)', locality:'By country', topic:'By topic', both:'Country × topic' };
    return {
      ...std, overrides:{ seed:{ label:`Seed URLs (${seeds.length})` }, web:{ label:`${SEED_SITES} sites · ${fmt(cov, 0)}% reached` } },
      panel: <div className="space-y-3">
        <Row><Seg label="Seeds" value={w.plan} options={(Object.keys(names) as SeedPlan[]).map(p => ({ v:p, t:names[p] }))} onChange={v => set('plan', v)} />
          <Slider label="Links followed" min={0} max={8} value={w.hops} onChange={v => set('hops', v)} show={`${w.hops}`} /></Row>
        <Line1>Seeds: {seeds.map(seedSite).join(', ')}.</Line1>
        <Line1 tone={cov > 90 ? 'good' : undefined}>Within {w.hops} links the crawl reaches <b>{fmt(cov, 0)}%</b> of the {SEED_SITES} sites. Most links stay inside one country and topic, so a single seed takes many hops to leave its corner.</Line1>
        <Line1>The frontier is a FIFO queue: URLs are downloaded in the order they were found, which is breadth-first order.</Line1>
      </div>,
      chartTitle:'Share of sites reached (%) against links followed, by seed strategy',
      chart: <LineChart data={seedSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="hops" fontSize={11} /><YAxis fontSize={11} domain={[0, 100]} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.hops} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="One site" dataKey="one" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="By country" dataKey="locality" stroke={C.soft} dot={false} isAnimationActive={false} />
        <Line name="By topic" dataKey="topic" stroke={C.muted} dot={false} isAnimationActive={false} /><Line name="Country × topic" dataKey="both" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Sites reached', v:`${fmt(cov, 0)}%` }, { k:'Seeds', v:`${seeds.length}` }],
      note:`Generated web (lib/model.ts seedGraph, an assumption): 3 links per site inside its cluster, 35% chance of one more in its country, 6% chance of one anywhere. ${FLEET_NOTE}`,
    };
  }

  case 'wc-fetch': {
    const d = downloader({ threads:w.threads, dnsMs:w.dnsMs, dnsCache:false }), dc = downloader({ threads:w.threads, dnsMs:w.dnsMs });
    const parts = [{ k:'DNS lookup', v:w.dnsMs, c:'bg-bad/60' }, { k:'Connect and ask', v:CH9.roundTrips * CH9.nearRttMs, c:'bg-accent/40' }, { k:'Server time', v:CH9.thinkMs, c:'bg-accent/70' }, { k:'Transfer 500 KB', v:d.transferMs, c:'bg-good/60' }];
    const tot = parts.reduce((a, p) => a + p.v, 0);
    return {
      baseMs:dc.fetchMs, capRps:CH9_SERVERS * dc.cap,
      panel: <div className="space-y-3">
        <Row><Slider label="Worker threads per server" min={1} max={300} value={w.threads} onChange={v => set('threads', v)} show={`${w.threads}`} />
          <Slider label="DNS lookup" min={CH9.dnsMinMs} max={CH9.dnsMaxMs} step={5} value={w.dnsMs} onChange={v => set('dnsMs', v)} show={`${w.dnsMs} ms`} /></Row>
        <Line1>DNS Resolver: {CH9.wikiHost} → <b className="font-mono">{CH9.wikiIp}</b> (as of {CH9.wikiDate}, book p.6).</Line1>
        <div className="max-w-3xl"><div className="mb-1 text-xs text-muted">One fetch of a page from a new host: {fmtInt(tot)} ms</div>
          <div className="flex h-6 overflow-hidden rounded border border-line text-[10px]">{parts.map(p => <div key={p.k} className={`${p.c} flex items-center justify-center overflow-hidden whitespace-nowrap px-1`} style={{ width:`${p.v / tot * 100}%` }} title={`${p.k}: ${fmtInt(p.v)} ms`}>{p.k}</div>)}</div></div>
        <Line1>Per server: {w.threads} threads × 1000 ÷ {fmtInt(dc.fetchMs)} ms = {fmtInt(dc.threadCap)} pages/s, but the network card carries {fmtInt(dc.nicCap)}. Limit: <b>{dc.bottleneck}</b>.</Line1>
      </div>,
      chartTitle:'Pages per second per server against worker threads',
      chart: <LineChart data={threadSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="threads" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.threads} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Thread limit" dataKey="threadsCap" stroke={C.soft} dot={false} isAnimationActive={false} /><Line name="Network card limit" dataKey="nic" stroke={C.bad} strokeDasharray="4 4" dot={false} isAnimationActive={false} /><Line name="Capacity" dataKey="cap" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Per server', v:`${fmtInt(dc.cap)} pages/s` }, { k:'Fetch time', v:`${fmtInt(dc.fetchMs)} ms` }],
      note:`DNS range book p.15 (CH9.dnsMinMs–dnsMaxMs); CH9.dnsHitPct of lookups are cached (stage 23). Threads, RTT, server time and NIC are assumptions in CH9. Capacity = ${CH9_SERVERS} servers × per-server limit.`,
    };
  }

  case 'wc-parse': {
    const d = downloader({ inlineParse:w.inline, parseMs:w.parseMs }), parsers = Math.ceil(load * w.parseMs / 1000 / CH9.coresPerServer);
    return {
      baseMs:d.fetchMs, capRps:CH9_SERVERS * d.cap, hide:w.inline ? ['parser'] : [],
      edges: w.inline ? [{ id:'dl-cseen', source:'dl', target:'cseen', label:'parsed inside the downloader' }, { id:'dl-bad', source:'dl', target:'bad', label:'rejected' }]
        : [{ id:'dl-parser', source:'dl', target:'parser', label:'raw HTML' }, { id:'parser-cseen', source:'parser', target:'cseen', label:'valid pages' }, { id:'parser-bad', source:'parser', target:'bad', label:'rejected' }],
      overrides:{ dl:{ label: w.inline ? `HTML downloaders (×${CH9_SERVERS}) + parsing` : `HTML downloaders (×${CH9_SERVERS})` } },
      panel: <div className="space-y-3">
        <Row><Check label="Parse inside the downloader" value={w.inline} onChange={v => set('inline', v)} />
          <Slider label="Parse time per page" min={0} max={300} step={5} value={w.parseMs} onChange={v => set('parseMs', v)} show={`${w.parseMs} ms`} /></Row>
        <Line1 tone={w.inline && d.bottleneck === 'CPU spent parsing' ? 'bad' : 'good'}>{w.inline
          ? <>Each downloader also parses: {CH9.coresPerServer} cores × 1000 ÷ {w.parseMs} ms = {fmtInt(d.cpuCap)} pages/s of CPU. Limit: <b>{d.bottleneck}</b>, {fmtInt(d.cap)} pages/s per server.</>
          : <>Downloaders only download ({fmtInt(d.cap)} pages/s each). {parsers} parser server{parsers === 1 ? '' : 's'} of {CH9.coresPerServer} cores handle {fmtInt(load)} pages/s, and scale on their own.</>}</Line1>
        <Line1>The parser rejects about {CH9.malformedPct}% as malformed: {ps(load * CH9.malformedPct / 100)} that never reach storage.</Line1>
      </div>,
      chartTitle:'Downloader pages per second per server against parse time',
      chart: <LineChart data={parseSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="ms" fontSize={11} unit=" ms" /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.parseMs} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Parse inside" dataKey="inline" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Separate parser" dataKey="separate" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Per downloader', v:`${fmtInt(d.cap)} pages/s` }, { k:'Parser servers', v: w.inline ? '0 (inline)' : `${parsers}` }],
      note:`Parse time CH9.parseMs, cores CH9.coresPerServer and malformed share CH9.malformedPct are assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'wc-content': {
    const ha = sha1(w.pageA), hb = sha1(w.pageB), same = ha === hb, cost = dedupCost(CH9_STORED_PAGES);
    let diff = 0; while (diff < Math.min(w.pageA.length, w.pageB.length) && w.pageA[diff] === w.pageB[diff]) diff++;
    const cseenUp = alive('cseen');
    return {
      ...std,
      panel: <div className="space-y-3">
        <div className="grid max-w-3xl gap-3 md:grid-cols-2"><Area label="Page from URL 1" value={w.pageA} onChange={v => set('pageA', v)} rows={4} /><Area label="Page from URL 2" value={w.pageB} onChange={v => set('pageB', v)} rows={4} /></div>
        <Line1 tone={same ? 'good' : undefined}>SHA-1: <span className="font-mono">{ha.slice(0, 16)}…</span> and <span className="font-mono">{hb.slice(0, 16)}…</span>. {same
          ? <b>Same fingerprint: the second page is a duplicate and is discarded.</b> : <>Different fingerprints, so both are stored. They first differ at character {diff + 1}.</>}</Line1>
        <Line1>Against all {big(CH9_STORED_PAGES)} stored pages, a byte-by-byte check would take {fmtDuration(cost.charMs / 1000)} per new page, even from memory. The hash check takes {fmt(cost.hashMs, 2)} ms.</Line1>
        {!cseenUp && <Line1 tone="bad">Content Seen? is down: duplicates go to storage, about {fmtBytes(f.dups * CH9.pageBytes * 86400)} a day at this rate.</Line1>}
      </div>,
      chartTitle:'Time to check one page against N stored pages (ms, log scales)',
      chart: <LineChart data={dedupSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} scale="log" type="number" domain={['auto', 'auto']} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Character by character" dataKey="char" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Compare hashes" dataKey="hash" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Duplicates dropped', v: cseenUp ? ps(f.dups) : '0/s', tone: cseenUp ? 'good' : 'bad' }, { k:'Storage saved', v: cseenUp ? `${fmtBytes(f.dups * CH9.pageBytes * 86400 * 30)}/month` : 'none' }],
      note:'SHA-1 computed live (lib/sha1.ts). Compare cost: book ch. 2 Table 2-2 (1 MB from memory in 250 µs; a lookup is one 0.5 ms round trip). Duplicate share CH9.dupShare [6].',
    };
  }

  case 'wc-store': {
    const frac = alive('mem') ? MEM_STOPS[w.memStop] : 0, s = storageTier(frac);
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Slider label="Pages kept in memory" min={0} max={MEM_STOPS.length - 1} value={w.memStop} onChange={v => set('memStop', v)} show={`${+(MEM_STOPS[w.memStop] * 100).toPrecision(2)}%`} /></Row>
        <Line1>{big(frac * CH9_STORED_PAGES)} of {big(CH9_STORED_PAGES)} pages in memory ({fmtBytes(s.ramBytes)} of RAM) serve <b>{fmt(s.hit * 100, 1)}%</b> of reads. A memory read takes {fmt(s.memMs, 3)} ms, a disk read {fmt(s.diskMs, 0)} ms.</Line1>
        <Line1>Average read: <b>{fmt(s.avgMs, 2)} ms</b>. RAM servers needed at {MODEL.cacheServerGB} GB each: {fmtInt(Math.ceil(s.ramBytes / (MODEL.cacheServerGB * 1e9)))}.</Line1>
      </div>,
      chartTitle:'Reads served from memory (%) and average read time (ms) against share of pages in memory',
      chart: <LineChart data={storageSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="pct" fontSize={11} /><YAxis yAxisId="h" fontSize={11} domain={[0, 100]} unit="%" /><YAxis yAxisId="ms" orientation="right" fontSize={11} unit="ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line yAxisId="h" name="Memory hit rate" dataKey="hit" stroke={C.good} dot={false} isAnimationActive={false} /><Line yAxisId="ms" name="Average read" dataKey="ms" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Memory hit rate', v:`${fmt(s.hit * 100, 1)}%` }, { k:'Average read', v:`${fmt(s.avgMs, 2)} ms` }, { k:'RAM', v:fmtBytes(s.ramBytes) }],
      note:`Zipf popularity with exponent 1 is an assumption. 60 billion pages = book pp.3–4 (1 billion × 12 × 5). Read times from book ch. 2 Table 2-2. ${FLEET_NOTE}`,
    };
  }

  case 'wc-extract': {
    const links = extractLinks(w.html, w.base), up = alive('extract');
    return {
      ...std,
      panel: <div className="space-y-3">
        <figure className="max-w-3xl space-y-2">
          <Area label="HTML page" value={w.html} onChange={v => set('html', v)} rows={8} />
          <Row><Text label="Page URL" value={w.base} onChange={v => set('base', v)} /><Btn onClick={() => { set('html', FIG93); set('base', 'https://en.wikipedia.org/'); }}>Book example</Btn></Row>
          <div className="rounded border border-line bg-paper px-3 py-2 font-mono text-xs"><div className="mb-1 font-sans text-muted">Extracted links:</div>
            {links.length ? links.map((l, i) => <div key={i} className="break-all">{l.abs ?? <span className="text-bad">{l.href} (cannot be resolved)</span>}{l.relative && <span className="font-sans text-muted"> · from {l.href}</span>}</div>) : <span className="font-sans text-muted">No links found. Add an &lt;a href="…"&gt; tag.</span>}</div>
          <figcaption className="text-xs text-muted">Figure 9-3: link extraction, live. Relative paths get the page’s prefix.</figcaption>
        </figure>
      </div>,
      metrics:[{ k:'Links on this page', v:`${links.length}` }, { k:'Relative', v:`${links.filter(l => l.relative).length}` }, { k:'Links extracted', v: up ? ps(f.links) : '0/s', tone: up ? undefined : 'bad' }],
      note:`Links per page CH9.linksPerPage (assumption) for the per-second rate. Resolution uses the URL standard (new URL(href, page)). ${FLEET_NOTE}`,
    };
  }

  case 'wc-filter': {
    const rules = alive('filter') ? w.rules : { types:false, errors:false, blacklist:false, maxLen:Infinity };
    const urls = [...FILTER_CANDIDATES, ...w.extraUrls], res = urls.map(u => ({ u, why:urlFilter(u, rules) }));
    const setR = <K extends keyof FilterRules>(k:K, v:FilterRules[K]) => set('rules', { ...w.rules, [k]:v });
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Check label="Content types and extensions" value={w.rules.types} onChange={v => setR('types', v)} /><Check label="Error links" value={w.rules.errors} onChange={v => setR('errors', v)} />
          <Check label="Blacklisted sites" value={w.rules.blacklist} onChange={v => setR('blacklist', v)} />
          <Slider label="Maximum URL length" min={100} max={2000} step={50} value={w.rules.maxLen} onChange={v => setR('maxLen', v)} show={`${w.rules.maxLen}`} /></Row>
        <Row><Text wide label="Your URL" value={w.myUrl} onChange={v => set('myUrl', v)} /><Btn onClick={() => w.myUrl.trim() && set('extraUrls', [...w.extraUrls, w.myUrl.trim()].slice(-4))}>Add to the list</Btn></Row>
        <Tbl head={['Link', 'Result']} rows={res.map(r => [<span key="u" className="break-all font-mono">{r.u.length > 80 ? `${r.u.slice(0, 79)}…` : r.u}</span>, r.why ? <Mark ok={false}>Excluded: {r.why}</Mark> : <Mark ok>Kept</Mark>])} />
      </div>,
      metrics:[{ k:'Kept', v:`${res.filter(r => !r.why).length} of ${res.length}` }, { k:'Excluded per second', v:ps(f.links - f.kept) }],
      note:`Blacklist and error links are examples in lib/model.ts. Per-second rate uses CH9.filteredPct (assumption). ${FLEET_NOTE}`,
    };
  }

  case 'wc-seen': {
    const m = 64, k = 3, bits = new Array<number>(m).fill(0); w.bAdded.forEach(u => bloomPositions(u, m, k).forEach(p => { bits[p] = 1; }));
    const probe = w.bInput.trim(), pos = bloomPositions(probe, m, k), maybe = pos.every(p => bits[p]);
    const check = () => { if (!probe) return; set('bLast', maybe ? (w.bAdded.includes(probe) ? 'seen' : 'fp') : 'new'); if (!maybe) set('bAdded', [...w.bAdded, probe]); };
    const fp = w.fpPct / 100, N = 6e10, mem = seenMemory(N, fp), skipped = fp * NEW_PER_PAGE * CH9.pagesPerMonth;
    const est = (1 - Math.exp(-k * w.bAdded.length / m)) ** k;
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Text wide label="URL" value={w.bInput} onChange={v => set('bInput', v)} /><Btn onClick={check}>Check, and add if new</Btn><Btn onClick={() => { set('bAdded', []); set('bLast', ''); }}>Clear</Btn></Row>
        <div className="flex flex-wrap gap-0.5" aria-label="Bloom filter bits">{bits.map((b, i) => <span key={i} className={`h-4 w-3 rounded-sm border ${pos.includes(i) && probe ? 'border-accent' : 'border-line'} ${b ? 'bg-accent/70' : 'bg-white'}`} title={`bit ${i}`} />)}</div>
        <Line1 tone={w.bLast === 'fp' ? 'bad' : w.bLast === 'new' ? 'good' : undefined}>{w.bLast === 'new' ? 'At least one bit was 0: definitely new. Added to the frontier and the filter.'
          : w.bLast === 'seen' ? 'All bits set: seen before. Skipped, correctly.' : w.bLast === 'fp' ? 'All bits set, but this URL was never added: a false positive. This page will never be crawled.'
          : `A ${m}-bit filter with ${k} hash functions. ${w.bAdded.length} URLs added; false positive rate now about ${fmt(est * 100, 1)}%.`}</Line1>
        <Row><Slider label="Bloom filter false positive rate" min={0.1} max={10} step={0.1} value={w.fpPct} onChange={v => set('fpPct', v)} show={`${fmt(w.fpPct)}%`} /></Row>
        <Line1>For {big(N)} URLs: full URLs in a hash table {fmtBytes(mem.full)}, 8-byte fingerprints {fmtBytes(mem.prints)}, Bloom filter {fmtBytes(mem.bloom)}. At {fmt(w.fpPct)}%, about {big(skipped)} new URLs a month are wrongly skipped.</Line1>
      </div>,
      chartTitle:'Memory for URL Seen? (GB) against URLs remembered (log scales)',
      chart: <LineChart data={seenSeries(fp)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} scale="log" type="number" domain={['auto', 'auto']} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Hash table of URLs" dataKey="full" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="8-byte fingerprints [4]" dataKey="prints" stroke={C.soft} dot={false} isAnimationActive={false} /><Line name="Bloom filter [8]" dataKey="bloom" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Bloom filter at web scale', v:fmtBytes(mem.bloom) }, { k:'Theory at this size', v:`${fmt(bloomFp(m / Math.max(1, w.bAdded.length), k) * 100, 1)}% false positives` }],
      note:'Bloom bits per URL = −ln p ÷ (ln 2)² [8]. 60 billion URLs = 5 years of pages; URL length CH9.urlBytes and table overhead CH9.hashOverhead are assumptions; fingerprints CH9.fingerprintBytes [4].',
    };
  }

  case 'wc-flow': {
    const s = w.mini, next = miniNext(s);
    const onePage = () => { let x = s, i = 0; do { x = miniStep(x); i++; } while (!x.done && i < 20 && !(x.step === 11 || ((x.step === 4 || x.step === 6) && x.drop))); set('mini', x); };
    const runAll = () => { let x = s, i = 0; while (!x.done && i < 200) { x = miniStep(x); i++; } set('mini', x); };
    return {
      ...std, focus:MINI_FOCUS[s.step] ?? ['frontier'],
      panel: <div className="space-y-3">
        <Row><Btn disabled={s.done} onClick={() => set('mini', miniStep(s))}>{s.done ? 'Finished' : `Run step ${next}`}</Btn><Btn disabled={s.done} onClick={onePage}>Crawl one page</Btn>
          <Btn disabled={s.done} onClick={runAll}>Run to the end</Btn><Btn onClick={() => set('mini', miniStart())}>Reset</Btn></Row>
        <div className="grid max-w-3xl gap-3 text-xs md:grid-cols-3">
          <div><div className="text-muted">URL Frontier</div>{s.frontier.length ? s.frontier.map(u => <div key={u} className="font-mono">{u}</div>) : <div className="text-muted">empty</div>}</div>
          <div><div className="text-muted">Content Storage</div>{s.stored.length ? s.stored.map(u => <div key={u} className="font-mono">{u}</div>) : <div className="text-muted">empty</div>}</div>
          <div><div className="text-muted">URL Storage (seen)</div><div>{s.seen.length} URLs</div><div className="text-muted">Pages on this web: {Object.keys(MINI_WEB).length}</div></div>
        </div>
        <div className="max-w-3xl space-y-0.5 rounded border border-line bg-paper px-3 py-2 text-xs" aria-live="polite">{s.log.length ? s.log.map((l, i) => <div key={i} className={i === 0 ? 'font-medium' : 'text-muted'}>{l}</div>) : <span className="text-muted">Press “Run step 1” to add the seed URL.</span>}</div>
      </div>,
      metrics:[{ k:'Downloaded', v:`${s.fetched}` }, { k:'Stored', v:`${s.stored.length}` }, { k:'In frontier', v:`${s.frontier.length}` }],
      note:`Six-page web in lib/model.ts (MINI_WEB). Content Seen? compares SHA-1 fingerprints; URL Filter uses the stage 12 rules. ${FLEET_NOTE}`,
    };
  }

  case 'wc-bfs': {
    const v = traverse(w.order, w.visits), wiki = v.filter(x => x.host === 'wikipedia.com').length, maxD = Math.max(...v.map(x => x.depth));
    return {
      ...std, capRps:CH9_FLEET_CAP,
      panel: <div className="space-y-3">
        <Row><Seg label="Traversal" value={w.order} options={[{ v:'bfs' as const, t:'Breadth-first (FIFO queue)' }, { v:'dfs' as const, t:'Depth-first (stack)' }]} onChange={v2 => set('order', v2)} />
          <Slider label="Pages downloaded" min={10} max={60} step={5} value={w.visits} onChange={x => set('visits', x)} show={`${w.visits}`} /></Row>
        <div className="flex max-w-3xl flex-wrap gap-1 text-[10px]">{v.map(x => <span key={x.k} title={x.url} className={`rounded border px-1 ${x.host === 'wikipedia.com' ? 'border-line' : 'border-good text-good'}`}>{x.k}. {x.url.length > 26 ? `…${x.url.slice(-24)}` : x.url}</span>)}</div>
        <Line1 tone="bad">{w.order === 'dfs' ? `Depth-first dives ${maxD} links deep down one branch before trying anything else.` : `Breadth-first stays shallow (depth ${maxD}), but ${wiki} of the first ${w.visits} downloads hit wikipedia.com, up to ${longestRun(v)} in a row.`}</Line1>
      </div>,
      chartTitle:'Link depth of each page downloaded, in order',
      chart: <LineChart data={traverseSeries(w.visits)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} allowDecimals={false} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="DFS" dataKey="dfs" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="BFS" dataKey="bfs" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Deepest page', v:`${maxD} links` }, { k:'wikipedia.com share', v:`${fmt(wiki / v.length * 100, 0)}%`, tone:'bad' }, { k:'Longest run on one host', v:`${longestRun(v)}` }],
      note:`Generated site shaped like the book’s example (lib/model.ts webKids): 3 then 2 internal links per page, one external link on each depth-1 page. ${FLEET_NOTE}`,
    };
  }

  case 'wc-polite': {
    const p = politeness({ rate:load, share:w.bigShare, multiple:w.multiple, polite:w.polite });
    return {
      ...std, admitted:p.fetched, hot: w.polite && p.waiting > 0 ? ['b1'] : !w.polite && w.bigShare > 0 ? ['w1'] : undefined,
      overrides:{ b1:{ label:'b1 · wikipedia.com' }, b2:{ label:'b2 · apple.com' }, bn:{ label:'bn · nike.com' } },
      panel: <div className="space-y-3">
        <Row><Check label="Politeness: one host per queue, a delay between downloads" value={w.polite} onChange={v => set('polite', v)} />
          <Slider label="wikipedia.com’s share of URLs" min={0} max={1} step={0.05} value={w.bigShare} onChange={v => set('bigShare', v)} show={`${fmt(w.bigShare * 100, 0)}%`} />
          <Slider label="Delay" min={0} max={20} value={w.multiple} onChange={v => set('multiple', v)} show={`${w.multiple}× fetch time`} /></Row>
        <div className="flex flex-wrap items-start gap-6"><Table91 rows={[['wikipedia.com', 'b1'], ['apple.com', 'b2'], ['…', '…'], ['nike.com', 'bn']]} />
          <div className="min-w-0 flex-1 space-y-2">
            <Line1 tone={w.polite ? 'good' : 'bad'}>{w.polite
              ? <>wikipedia.com gets at most {fmt(p.hostMax, 2)} requests/s: one download at a time, then a wait of {w.multiple}× {fmtInt(CH9_FETCH_MS)} ms. Workers spend the rest on other hosts.</>
              : <>wikipedia.com gets <b>{fmt(p.busiest, 0)} requests/s</b> from parallel workers. That looks like a denial-of-service attack.</>}</Line1>
            {w.polite && p.waiting > 0 && <Line1>{ps(p.waiting)} of wikipedia.com URLs wait in b1. They are crawled slowly instead of all at once.</Line1>}
          </div></div>
      </div>,
      chartTitle:'Requests per second to the busiest host against its share of the frontier (log scale)',
      chart: <LineChart data={politeSeries(load, w.multiple)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="share" fontSize={11} unit="%" /><YAxis fontSize={11} scale="log" domain={[0.01, 'auto']} allowDataOverflow tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.round(w.bigShare * 10) * 10} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="FIFO, no politeness" dataKey="fifo" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Per-host queues" dataKey="polite" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Busiest host', v:`${fmt(p.busiest, p.busiest < 10 ? 2 : 0)} req/s`, tone: w.polite ? 'good' : 'bad' }, { k:'Waiting for politeness', v:ps(p.waiting) }],
      note:`Delay rule after [5]; default CH9.politeMultiple. Other hosts: CH9.otherHosts (assumption). “To servers” is pages actually downloaded. ${FLEET_NOTE}`,
    };
  }

  case 'wc-priority': {
    const q = priorityQueues(w.queues, w.bias);
    return {
      ...std, capRps:CH9_FLEET_CAP, overrides:{ fn:{ label:`f${w.queues}` } }, hide: w.queues < 3 ? ['f2'] : [],
      panel: <div className="space-y-3">
        <Row><Slider label="Front queues" min={2} max={5} value={w.queues} onChange={v => set('queues', v)} show={`${w.queues}`} />
          <Slider label="Bias toward high priority" min={1} max={4} step={0.5} value={w.bias} onChange={v => set('bias', v)} show={w.bias === 1 ? 'none' : `${w.bias}× per level`} /></Row>
        <Tbl caption="PageRank [10] of a small web, computed live, and the queue each page goes to" head={['Page', 'PageRank', 'Queue', 'Chance its queue is picked']}
          rows={q.order.map(p => [p.url, fmt(q.pr[p.id], 3), `f${q.queueOf[p.id] + 1}`, `${fmt(q.pick[q.queueOf[p.id]] * 100, 0)}%`])} />
        <Line1>The Apple home page ranks above the forum post: more pages, and more important ones, link to it.</Line1>
      </div>,
      chartTitle:'Share of f1 URLs downloaded (%) against share of all URLs downloaded (%)',
      chart: <LineChart data={prioritySeries(w.queues, w.bias)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="done" fontSize={11} unit="%" /><YAxis fontSize={11} domain={[0, 100]} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="FIFO" dataKey="fifo" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Biased queue selector" dataKey="biased" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'f1 picked', v:`${fmt(q.pick[0] * 100, 0)}% of the time` }],
      note:`PageRank by power iteration, damping 0.85 [10]. Queue weights bias^(n − i) are an assumption. ${FLEET_NOTE}`,
    };
  }

  case 'wc-frontier': {
    const s = w.fsim, workers = !alive('bsel') ? 0 : Math.max(0, w.workers - (alive('w1') ? 0 : 1));
    const tick = (k:number) => { let x = s; for (let i = 0; i < k; i++) x = fsimTick(x, { bias:w.fbias, delay:w.delay, workers }); set('fsim', x); };
    const gap = minGapSec(s.log), polite = gap >= w.delay + 1, first = s.log.slice(0, 6);
    const series = Array.from({ length:s.t + 1 }, (_, t) => { const upTo = s.log.filter(l => l.t < t); return { t, p1:upTo.filter(l => l.prio === 1).length, p2:upTo.filter(l => l.prio === 2).length, p3:upTo.filter(l => l.prio === 3).length }; });
    const left = s.front.flat().length + s.back.reduce((a, b) => a + b.urls.length, 0);
    return {
      ...std,
      overrides:{ b1:{ label:`b1 · ${s.back[0].host ?? 'empty'}` }, b2:{ label:`b2 · ${s.back[1].host ?? 'empty'}` }, bn:{ label:`bn · ${s.back[2].host ?? 'empty'}` } },
      hide:['w1', 'w2', 'w3'].filter((_, i) => i >= w.workers),
      panel: <div className="space-y-3">
        <Row><Btn disabled={!left} onClick={() => tick(1)}>Step 1 second</Btn><Btn disabled={!left} onClick={() => tick(10)}>Run 10 seconds</Btn><Btn onClick={() => set('fsim', fsimStart(3))}>Reset</Btn>
          <Slider label="Delay per host" min={0} max={5} value={w.delay} onChange={v => set('delay', v)} show={`${w.delay} s`} />
          <Slider label="Workers" min={1} max={3} value={w.workers} onChange={v => set('workers', v)} show={`${w.workers}`} />
          <Slider label="Priority bias" min={1} max={4} value={w.fbias} onChange={v => set('fbias', v)} show={`${w.fbias}×`} /></Row>
        <div className="grid max-w-3xl gap-3 text-xs md:grid-cols-2">
          <div><div className="text-muted">Front queues (t = {s.t} s)</div>{s.front.map((q, i) => <div key={i}><b>f{i + 1}</b> {q.length ? q.join(', ') : <span className="text-muted">empty</span>}</div>)}</div>
          <div><div className="text-muted">Back queues</div>{s.back.map((b, i) => <div key={i}><b>b{i + 1}</b> {b.host ?? <span className="text-muted">no host</span>}{b.urls.length ? `: ${b.urls.length} URL${b.urls.length > 1 ? 's' : ''}` : ''}{b.host ? <span className="text-muted"> · ready at {b.next} s</span> : ''}</div>)}</div>
        </div>
        <Tbl caption="Downloads so far (latest last)" head={['Second', 'Worker', 'URL', 'Priority', 'Back queue']} rows={s.log.slice(-8).map(l => [`${l.t}`, `${l.worker}`, l.url, `f${l.prio}`, `b${l.queue}`])} />
        {!alive('bsel') && <Line1 tone="bad">The back queue selector is down: no worker gets a URL. Restore it to continue.</Line1>}
      </div>,
      chartTitle:'Pages downloaded by priority over time',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit=" s" /><YAxis fontSize={11} allowDecimals={false} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="f1 (high)" dataKey="p1" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="f2" dataKey="p2" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="f3 (low)" dataKey="p3" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Downloaded', v:`${s.log.length} of 14` }, { k:'Fastest repeat to one host', v: isFinite(gap) ? `${gap} s` : 'none yet', tone: polite ? 'good' : 'bad' },
        { k:'High priority in first 6', v:`${first.filter(l => l.prio === 1).length} of ${first.length}` }],
      note:`Simulation in lib/model.ts (fsimTick): a fetch takes 1 s, then its host waits the delay. Front selection is random with weights bias^(2 − i), seeded per second so runs repeat. ${FLEET_NOTE}`,
    };
  }

  case 'wc-fresh': {
    const budget = BUDGET_STOPS[w.budgetStop], plan = recrawlPlan(budget, w.policy);
    const names: Record<RecrawlPolicy, string> = { uniform:'Same for every page', history:'By update history', importance:'By importance' };
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Slider label="Recrawls per day" min={0} max={BUDGET_STOPS.length - 1} value={w.budgetStop} onChange={v => set('budgetStop', v)} show={fmtInt(budget)} />
          <Seg label="Strategy" value={w.policy} options={(Object.keys(names) as RecrawlPolicy[]).map(p => ({ v:p, t:names[p] }))} onChange={v => set('policy', v)} />
          <Check label="Weight freshness by importance" value={w.weighted} onChange={v => set('weighted', v)} /></Row>
        <Tbl caption="1,000 stored pages, 250 of each kind" head={['Kind', 'Changes per day', 'Importance', 'Recrawled every', 'Fresh']}
          rows={plan.rows.map(r => [r.name, fmt(r.perDay, 3), `${r.weight}`, r.days < 1 ? `${fmt(r.days * 24, 1)} hours` : `${fmt(r.days, 1)} days`, `${fmt(r.fresh * 100, 1)}%`])} />
        <Line1>Average freshness: <b>{fmt(plan.avg * 100, 1)}%</b> of pages; <b>{fmt(plan.weighted * 100, 1)}%</b> weighted by importance.</Line1>
      </div>,
      chartTitle:`${w.weighted ? 'Importance-weighted' : 'Average'} freshness (%) against recrawls per day`,
      chart: <LineChart data={freshSeries(w.weighted)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="budget" fontSize={11} scale="log" type="number" domain={['auto', 'auto']} ticks={BUDGET_STOPS} tickFormatter={kfmt} /><YAxis fontSize={11} domain={[0, 100]} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={budget} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Uniform" dataKey="uniform" stroke={C.muted} dot={false} isAnimationActive={false} /><Line name="By update history" dataKey="history" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="By importance" dataKey="importance" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Fresh', v:`${fmt(plan.avg * 100, 1)}%` }, { k:'Weighted', v:`${fmt(plan.weighted * 100, 1)}%` }],
      note:'Freshness (1 − e^(−λI)) ÷ (λI) as summarized in [5]. Page kinds, change rates and weights are assumptions (lib/model.ts FRESH_CLASSES).',
    };
  }

  case 'wc-fstore': {
    const buf = BUFFER_STOPS[w.bufStop], s = frontierStore({ mode:w.fmode, buffer:buf, rate:load }), cap = Math.min(CH9_FLEET_CAP, s.pageCap);
    return {
      ...std, capRps:cap, hide: w.fmode === 'memory' ? ['disk'] : w.fmode === 'disk' ? ['buf1', 'buf2'] : [],
      edges: w.fmode === 'disk' ? [{ id:'in-disk', source:'in', target:'disk', label:'one seek per URL' }, { id:'disk-dl', source:'disk', target:'dl', label:'one seek per URL' }]
        : w.fmode === 'memory' ? [{ id:'in-buf1', source:'in', target:'buf1' }, { id:'buf1-buf2', source:'buf1', target:'buf2', label:'all in memory' }, { id:'buf2-dl', source:'buf2', target:'dl' }] : undefined,
      overrides: w.fmode === 'memory' ? { buf1:{ label:'Frontier in memory' }, buf2:{ label:'Frontier in memory' } } : {},
      kill: w.fmode === 'memory' ? {} : { disk:[true, 'The buffers fill within seconds. Then no URL can be added or handed out until the disk returns.'] },
      panel: <div className="space-y-3">
        <Row><Seg label="Keep the frontier" value={w.fmode} options={[{ v:'memory' as const, t:'All in memory' }, { v:'disk' as const, t:'All on disk' }, { v:'hybrid' as const, t:'Disk + memory buffers' }]} onChange={v => set('fmode', v)} />
          {w.fmode === 'hybrid' && <Slider label="URLs per buffer" min={0} max={BUFFER_STOPS.length - 1} value={w.bufStop} onChange={v => set('bufStop', v)} show={fmtInt(buf)} />}</Row>
        <Line1 tone={s.opsCap >= s.need ? 'good' : 'bad'}>The frontier must handle {ps(s.need)} operations: one dequeue per page plus {fmt(NEW_PER_PAGE, 2)} new URLs. It can do {s.opsCap > 1e6 ? 'millions' : ps(s.opsCap)}{s.opsCap < s.need ? `, so the crawl is limited to ${ps(s.pageCap)} pages.` : '.'}</Line1>
        <Line1 tone={s.lost > 1e6 ? 'bad' : undefined}>RAM: {fmtBytes(s.ram)}. URLs lost if the server crashes: <b>{big(s.lost)}</b>{w.fmode === 'memory' ? `, the whole frontier of ${big(CH9.frontierUrls)}.` : '.'}</Line1>
      </div>,
      chartTitle:'Frontier operations per second and URLs at risk on a crash, against buffer size (log scales)',
      chart: <LineChart data={bufferSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="buffer" fontSize={11} scale="log" type="number" domain={['auto', 'auto']} ticks={BUFFER_STOPS} tickFormatter={kfmt} /><YAxis yAxisId="o" fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><YAxis yAxisId="l" orientation="right" fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="o" y={s.need} stroke={C.soft} strokeDasharray="4 4" />
        <Line yAxisId="o" name="Operations per second" dataKey="ops" stroke={C.good} dot={false} isAnimationActive={false} /><Line yAxisId="l" name="URLs lost on a crash" dataKey="lost" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Frontier ops needed', v:ps(s.need) }, { k:'RAM', v:fmtBytes(s.ram) }, { k:'At risk on a crash', v:big(s.lost), tone: s.lost > 1e6 ? 'bad' : undefined }],
      note:`Disk: one seek 10 ms, 30 ms per MB (book ch. 2 Table 2-2). Frontier size CH9.frontierUrls [4], URL size CH9.urlBytes. Dashed line: operations needed.`,
    };
  }

  case 'wc-robots': {
    const r = robotsCheck(w.robots, w.agent, w.rpath), cached = w.rcache && alive('cache'), extraReq = robotsLoad(load, cached);
    /** Each robots.txt download costs a fetch like a page: capacity in pages = fleet ÷ (1 + robots downloads per page). */
    const cap = CH9_FLEET_CAP / (1 + extraReq / Math.max(load, 1));
    const tests = ['/creatorhub/new', '/rss/people/123/reviews', '/gp/cart/view', '/dp/B017V4NTFA'];
    return {
      ...std, capRps:Math.round(cap),
      panel: <div className="space-y-3">
        <div className="grid max-w-3xl gap-3 md:grid-cols-[1fr_1fr]"><Area label="robots.txt" value={w.robots} onChange={v => set('robots', v)} rows={9} />
          <div className="space-y-2"><Text label="User agent" value={w.agent} onChange={v => set('agent', v)} /><Text label="Path" value={w.rpath} onChange={v => set('rpath', v)} />
            <div className="flex flex-wrap gap-1">{tests.map(t => <Btn key={t} on={w.rpath === t} onClick={() => set('rpath', t)}>{t}</Btn>)}</div>
            <Line1 tone={r.allowed ? 'good' : 'bad'}>{r.allowed ? <b>Allowed.</b> : <b>Disallowed.</b>} {r.rule ? `Line ${r.rule.line}: ${r.rule.allow ? 'Allow' : 'Disallow'}: ${r.rule.path}` : r.group ? 'No rule matches this path.' : 'No group applies to this user agent.'}</Line1></div></div>
        <Row><Check label="Cache robots.txt (refresh daily)" value={w.rcache} onChange={v => set('rcache', v)} /></Row>
        <Line1 tone={cached ? 'good' : 'bad'}>{cached ? `${fmt(extraReq, 1)} robots.txt downloads per second: ${fmtInt(CH9.activeHosts / 1e6)} million hosts once every ${CH9.robotsRefreshH} hours.` : `One robots.txt download per page: ${ps(extraReq)} extra requests, and half the downloaders’ work is spent on them.`}</Line1>
      </div>,
      chartTitle:'robots.txt downloads per second against pages per second',
      chart: <LineChart data={robotsSeries(2500)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="rate" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="No cache" dataKey="none" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Cached, refreshed daily" dataKey="cached" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'robots.txt requests', v:`${fmt(extraReq, 1)}/s`, tone: cached ? 'good' : 'bad' }, { k:'Verdict', v: r.allowed ? 'Allowed' : 'Disallowed', tone: r.allowed ? 'good' : 'bad' }],
      note:`Rules from book p.14 (amazon.com/robots.txt); matching per RFC 9309. Active hosts CH9.activeHosts and refresh CH9.robotsRefreshH are assumptions. Capacity counts robots.txt downloads against the fleet.`,
    };
  }

  case 'wc-dist': {
    const ids = Array.from({ length:w.servers }, (_, k) => `d${k + 1}`);
    const assign = DIST_HOSTS.map(h => { const s = ids[hash32(h) % w.servers]; return { h, s, up:alive(s) }; });
    const series = Array.from({ length:8 }, (_, k) => ({ n:k + 1, cap:(k + 1) * CH9_PER_SERVER }));
    return {
      ...std, hide:Array.from({ length:8 }, (_, k) => `d${k + 1}`).filter((_, k) => k >= w.servers),
      kill:Object.fromEntries(ids.map(id => [id, [false, `Hosts on ${id.replace('d', 'HTML Downloader ')} wait until reassigned. Capacity drops by ${fmtInt(CH9_PER_SERVER)} pages/s.`] as [boolean, string]])),
      panel: <div className="space-y-3">
        <Row><Slider label="Downloader servers" min={1} max={8} value={w.servers} onChange={v => set('servers', v)} show={`${w.servers}`} /></Row>
        <Tbl caption="Partition by host: hash(host) mod servers" head={['Host', 'Downloader']} rows={assign.map(a => [a.h, a.up ? a.s.replace('d', 'HTML Downloader ') : <Mark ok={false}>{a.s.replace('d', 'HTML Downloader ')} is down: waiting</Mark>])} />
      </div>,
      chartTitle:'Capacity (pages/s) against downloader servers',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><ReferenceLine y={load} stroke={C.soft} strokeDasharray="4 4" /><Line name="Capacity" dataKey="cap" stroke={C.good} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Servers up', v:`${ids.filter(alive).length} of ${w.servers}` }],
      note:`Each server: CH9_PER_SERVER = ${fmtInt(CH9_PER_SERVER)} pages/s. Dashed line: current traffic. Base latency: one fetch, ${fmtInt(CH9_FETCH_MS)} ms.`,
    };
  }

  case 'wc-dns': {
    const cache = w.dnsCache && alive('cache'), resolver = alive('dns');
    const d = downloader({ dnsMs:w.dnsMs, dnsCache:cache, dnsHitPct:w.dnsHit, syncDns:w.syncDns });
    const outage = !resolver && !cache, onlyCached = !resolver && cache;
    const capPer = onlyCached ? downloader({ dnsMs:w.dnsMs, dnsCache:true, dnsHitPct:100, syncDns:w.syncDns }).cap : d.cap;
    return {
      baseMs:d.fetchMs, capRps:CH9_SERVERS * capPer, outage, admitted: onlyCached ? load * w.dnsHit / 100 : undefined,
      kill:{ cache:[false, 'Every lookup goes to the resolver. With a synchronous interface that caps each server at 1000 ÷ lookup ms pages per second.'],
        dns: cache ? [false, `Only hosts in the cache can be crawled (${w.dnsHit}% of URLs). The rest wait in the frontier.`] : [true, 'No cache and no resolver: no URL becomes an IP address, so all downloads stop.'] },
      panel: <div className="space-y-3">
        <Row><Check label="DNS cache" value={w.dnsCache} onChange={v => set('dnsCache', v)} /><Check label="Synchronous DNS interface (blocks other threads)" value={w.syncDns} onChange={v => set('syncDns', v)} /></Row>
        <Row><Slider label="DNS response time" min={CH9.dnsMinMs} max={CH9.dnsMaxMs} step={5} value={w.dnsMs} onChange={v => set('dnsMs', v)} show={`${w.dnsMs} ms`} />
          <Slider label="Cache hit rate" min={0} max={99.9} step={0.1} value={w.dnsHit} onChange={v => set('dnsHit', v)} show={`${fmt(w.dnsHit)}%`} /></Row>
        <Line1 tone={d.bottleneck.startsWith('DNS') ? 'bad' : 'good'}>Per server: <b>{fmt(capPer, 1)} pages/s</b>, limited by {onlyCached ? 'cached hosts only' : d.bottleneck}.{w.syncDns && isFinite(d.dnsCap) ? ` One lookup at a time: 1000 ÷ ${w.dnsMs} ms${cache ? ` ÷ ${fmt(100 - w.dnsHit, 1)}% misses` : ''} = ${fmt(d.dnsCap, 1)} pages/s.` : ''}</Line1>
      </div>,
      chartTitle:'Pages per second per server against DNS response time (synchronous interface)',
      chart: <LineChart data={dnsSeries(w.dnsHit)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="ms" fontSize={11} unit=" ms" /><YAxis fontSize={11} scale="log" domain={[1, 'auto']} allowDataOverflow /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.round(w.dnsMs / 25) * 25} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="No cache" dataKey="none" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name={`Cache, ${fmt(w.dnsHit)}% hits`} dataKey="cached" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Per server', v:`${fmt(capPer, 1)} pages/s` }, { k:'Average DNS time', v:`${fmt(d.dnsPart, 2)} ms` }],
      note:`DNS 10–200 ms and the blocking interface: book p.15. Cache hit: one memory reference (book ch. 2). Hit rate CH9.dnsHitPct is an assumption. Capacity = ${CH9_SERVERS} servers × per server.`,
    };
  }

  case 'wc-local': {
    const l = locality({ distributed:w.distributed, threads:w.lthreads });
    const rtt = (k:number) => w.distributed || k === 1 ? CH9.nearRttMs : CH9.farRttMs;
    return {
      baseMs:l.fetchMs, capRps:4 * l.cap,
      hide: w.distributed ? [] : ['c2', 'c3', 'c4'], overrides:{ c1:{ label: w.distributed ? 'Crawler: US' : 'Crawlers: US (×4)' } },
      edges:[1, 2, 3, 4].map(k => ({ id:`c${w.distributed ? k : 1}-h${k}`, source:`c${w.distributed ? k : 1}`, target:`h${k}`, label:`${fmtInt(rtt(k))} ms round trip` })),
      kill: w.distributed ? Object.fromEntries([1, 2, 3, 4].map(k => [`c${k}`, [false, 'Its region’s hosts move to a farther crawler: slower, but still crawled.'] as [boolean, string]])) : { c1:[true, 'All four crawlers are in one place. Losing that site stops the whole crawl.'] },
      panel: <div className="space-y-3">
        <Row><Seg label="Four crawl servers" value={w.distributed ? 'local' : 'central'} options={[{ v:'central', t:'All in the US' }, { v:'local', t:'One per region' }]} onChange={v => set('distributed', v === 'local')} />
          <Slider label="Threads per server" min={25} max={400} step={25} value={w.lthreads} onChange={v => set('lthreads', v)} show={`${w.lthreads}`} /></Row>
        <Line1 tone={w.distributed ? 'good' : 'bad'}>A fetch near the host takes {fmtInt(l.nearMs)} ms; across an ocean {fmtInt(l.farMs)} ms ({CH9.roundTrips} round trips of {fmtInt(CH9.farRttMs)} ms). Average here: <b>{fmtInt(l.fetchMs)} ms</b>, so each server fetches {fmtInt(l.cap)} pages/s.</Line1>
      </div>,
      chartTitle:'Pages per second per server against threads',
      chart: <LineChart data={localitySeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="threads" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.lthreads} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Central" dataKey="central" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="One per region" dataKey="local" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Average fetch', v:`${fmtInt(l.fetchMs)} ms` }, { k:'Per server', v:`${fmtInt(l.cap)} pages/s` }],
      note:'Far round trip CH9.farRttMs = CA → Netherlands → CA, 150 ms (book ch. 2 Table 2-2). Near round trip CH9.nearRttMs and an even spread of hosts over 4 regions are assumptions.',
    };
  }

  case 'wc-timeout': {
    const t = TIMEOUT_STOPS[w.toStop], m = timeoutModel(t);
    return {
      baseMs: isFinite(m.perAttempt) ? m.perAttempt * 1000 : CH9_FETCH_MS, capRps:CH9_SERVERS * m.perServer, hot: !isFinite(t) ? ['dead'] : undefined,
      panel: <div className="space-y-3">
        <Row><Slider label="Timeout" min={0} max={TIMEOUT_STOPS.length - 1} value={w.toStop} onChange={v => set('toStop', v)} show={isFinite(t) ? `${t} s` : 'none'} /></Row>
        <Line1 tone={!isFinite(t) || m.missed > 0.1 ? 'bad' : 'good'}>{!isFinite(t)
          ? `No timeout: every host that never answers holds a thread forever. ${CH9.deadPct}% of fetches are such hosts, so all ${CH9.threads} threads are soon stuck and the crawl stops.`
          : <>Each attempt holds a thread {fmt(m.perAttempt, 2)} s on average: {fmtInt(m.perServer)} pages/s per server. {fmt(m.missed * 100, 1)}% of pages are given up{t < 1 ? ', including normal ones: the timeout is shorter than a normal fetch' : ''}.</>}</Line1>
      </div>,
      chartTitle:'Pages per second per server and pages given up (%) against the timeout',
      chart: <LineChart data={timeoutSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit=" s" /><YAxis yAxisId="c" fontSize={11} /><YAxis yAxisId="m" orientation="right" fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line yAxisId="c" name="Pages/s per server" dataKey="cap" stroke={C.good} dot={false} isAnimationActive={false} /><Line yAxisId="m" name="Given up (%)" dataKey="missed" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Per server', v:`${fmtInt(m.perServer)} pages/s` }, { k:'Given up', v:`${fmt(m.missed * 100, 1)}%`, tone: m.missed > 0.1 ? 'bad' : undefined }],
      note:`Response mix CH9.slowPct (2–30 s), CH9.deadPct (never) and normal fetch CH9_FETCH_MS are assumptions. Per server = min(CH9.threads ÷ seconds per attempt, network card).`,
    };
  }

  case 'wc-ring': {
    const ids = Array.from({ length:w.ringN }, (_, k) => `d${k + 1}`), up = ids.filter(alive), owner = crawlOwner(w.ringHost.trim() || 'wikipedia.com', up), mv = hostMoves(w.ringN);
    return {
      ...std, hide:Array.from({ length:8 }, (_, k) => `d${k + 1}`).filter((_, k) => k >= w.ringN), focus:['ring', ...(owner ? [owner] : [])],
      kill:Object.fromEntries(ids.map(id => [id, [false, 'Its hosts move to the next downloaders on the ring; every other host stays where it is.'] as [boolean, string]])),
      outage:up.length === 0,
      panel: <div className="space-y-3">
        <Row><Slider label="Downloaders" min={2} max={8} value={w.ringN} onChange={v => set('ringN', v)} show={`${w.ringN}`} /><Text label="Host" value={w.ringHost} onChange={v => set('ringHost', v)} /></Row>
        <Line1>{w.ringHost.trim() || 'wikipedia.com'} → <b>{owner ? owner.replace('d', 'Downloader ') : 'nobody: every downloader is down'}</b>. Kill that downloader and its hosts move to the next one on the ring.</Line1>
        <Line1 tone="good">Adding a downloader to {w.ringN} moves {fmt(mv.ring * 100, 1)}% of 2,000 sample hosts on the ring, against {fmt(mv.mod * 100, 1)}% with hash mod N.</Line1>
      </div>,
      chartTitle:'Hosts that change downloader when one is added (%), measured on 2,000 hosts',
      chart: <LineChart data={movesSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} label={{ value:'Downloaders before adding one', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} unit="%" domain={[0, 100]} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.ringN} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="hash mod N" dataKey="mod" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Consistent hashing" dataKey="ring" stroke={C.good} dot={false} isAnimationActive={false} />
        <Line name="Theory 1 ÷ (N + 1)" dataKey="ringTheory" stroke={C.soft} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Hosts moved on add', v:`${fmt(mv.ring * 100, 1)}%`, tone:'good' }, { k:'With mod N', v:`${fmt(mv.mod * 100, 1)}%`, tone:'bad' }],
      note:'Ring with 100 virtual nodes per downloader (chapter 5); hash32 from lib/model.ts. Each downloader: CH9_PER_SERVER pages/s.',
    };
  }

  case 'wc-state': {
    const mins = CHECKPOINT_STOPS[w.ckptStop], c = checkpoint({ intervalMin:mins, rate:load }), cr = crashModel({ handled:w.handled, badPct:CH9.malformedPct, perServer:CH9_PER_SERVER });
    const junk = w.validate ? 0 : load * CH9.malformedPct / 100 * CH9.pageBytes * 86400;
    return {
      ...std, capRps:CH9_SERVERS * cr.perServer * (1 - c.overheadPct / 100),
      panel: <div className="space-y-3">
        <Row><Slider label="Checkpoint every" min={0} max={CHECKPOINT_STOPS.length - 1} value={w.ckptStop} onChange={v => set('ckptStop', v)} show={`${mins} min`} />
          <Check label="Exception handling" value={w.handled} onChange={v => set('handled', v)} /><Check label="Data validation" value={w.validate} onChange={v => set('validate', v)} /></Row>
        <Line1>Each checkpoint writes {CH9.checkpointGB} GB in {fmtInt(c.writeS)} s: {fmt(c.overheadPct, 1)}% of the time. A crash loses about {fmtInt(c.lostPages)} pages of work, downloaded again after the restart.</Line1>
        <Line1 tone={w.handled ? 'good' : 'bad'}>{w.handled ? 'Bad pages raise exceptions that are caught: the page is skipped and the thread moves on.' : `Each of the ${CH9.malformedPct}% bad pages crashes the process: ${fmtInt(cr.crashesPerHour)} restarts an hour, ${fmt(cr.perServer, 1)} pages/s per server.`}</Line1>
        <Line1 tone={w.validate ? 'good' : 'bad'}>{w.validate ? 'Invalid data is rejected before it is stored.' : `Without validation, about ${fmtBytes(junk)} of malformed pages reach storage each day.`}</Line1>
      </div>,
      chartTitle:'Time spent checkpointing (%) and pages lost per crash (thousands) against the interval',
      chart: <LineChart data={checkpointSeries(load)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="min" fontSize={11} unit=" min" /><YAxis yAxisId="o" fontSize={11} unit="%" /><YAxis yAxisId="l" orientation="right" fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line yAxisId="o" name="Checkpoint overhead" dataKey="overhead" stroke={C.bad} dot={false} isAnimationActive={false} /><Line yAxisId="l" name="Lost per crash (k pages)" dataKey="lostK" stroke={C.accent} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Lost per crash', v:`${fmtInt(c.lostPages)} pages` }, { k:'Checkpoint overhead', v:`${fmt(c.overheadPct, 1)}%` }],
      note:`Checkpoint size CH9.checkpointGB and restart CH9.restartS are assumptions; disk speed CH9.diskMBps from book ch. 2 (1 MB in 30 ms). ${FLEET_NOTE}`,
    };
  }

  case 'wc-extend': {
    const perServer = Math.min(downloader().threadCap, extensionCap(w.png && alive('png'), w.pngPer));
    return {
      ...std, capRps:CH9_SERVERS * perServer, hide:[...(w.png ? [] : ['png']), ...(w.monitor ? [] : ['monitor'])],
      panel: <div className="space-y-3">
        <Row><Check label="PNG Downloader module" value={w.png} onChange={v => set('png', v)} /><Check label="Web Monitor module" value={w.monitor} onChange={v => set('monitor', v)} />
          {w.png && <Slider label="PNGs per page" min={0} max={10} value={w.pngPer} onChange={v => set('pngPer', v)} show={`${w.pngPer} × ${fmtBytes(CH9.pngBytes)}`} />}</Row>
        <Line1 tone="good">Core components changed: 0. Each module hangs off Content Seen? in the extension slot.</Line1>
        <Line1 tone={w.png ? 'bad' : undefined}>{w.png ? <>PNGs share the network card: each page now brings {fmtBytes(CH9.pageBytes + w.pngPer * CH9.pngBytes)}, so HTML capacity per server falls to {fmtInt(perServer)} pages/s.</> : <>HTML only: {fmtInt(perServer)} pages/s per server.</>} The Web Monitor only reads stored content, so it adds no downloads.</Line1>
      </div>,
      chartTitle:'HTML pages per second per server against PNG images per page',
      chart: <LineChart data={extensionSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="png" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.pngPer} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="HTML only" dataKey="html" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="With PNG Downloader" dataKey="withPng" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'PNG downloads', v: w.png ? ps(load * w.pngPer) : '0/s' }, { k:'HTML per server', v:`${fmtInt(perServer)} pages/s` }],
      note:`PNG count and size (CH9.pngPerPage, CH9.pngBytes) are assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'wc-problems': {
    const maxLen = w.useLen && alive('filter') ? w.maxLen : null, cap = w.useCap ? w.hostCap : null, trap = trapCrawled(maxLen, cap);
    const noise = PAGE_PARTS.filter(p => w.strip.includes(p.id)).reduce((a, p) => a + p.pct, 0);
    return {
      ...std, hot: w.prob === 'trap' && !isFinite(trap) ? ['trap'] : undefined, focus:[w.prob === 'dup' ? 'cseen' : w.prob === 'trap' ? 'filter' : 'noise'],
      panel: <div className="space-y-3">
        <Row><Seg label="Problem" value={w.prob} options={[{ v:'dup' as const, t:'1. Redundant content' }, { v:'trap' as const, t:'2. Spider traps' }, { v:'noise' as const, t:'3. Data noise' }]} onChange={v => set('prob', v)} /></Row>
        {w.prob === 'dup' && <Line1 tone="good">Nearly 30% of pages are duplicates. Hashing each page (stage 9) drops {ps(f.dups)} at this rate: {fmtBytes(f.dups * CH9.pageBytes * 86400 * 30)} of storage a month.</Line1>}
        {w.prob === 'trap' && <>
          <Row><Check label="Maximum URL length" value={w.useLen} onChange={v => set('useLen', v)} />{w.useLen && <Slider label="Limit" min={100} max={8000} step={100} value={w.maxLen} onChange={v => set('maxLen', v)} show={`${w.maxLen} characters`} />}
            <Check label="Flag hosts with too many pages" value={w.useCap} onChange={v => set('useCap', v)} />{w.useCap && <Slider label="Pages per host" min={100} max={100000} step={100} value={w.hostCap} onChange={v => set('hostCap', v)} show={fmtInt(w.hostCap)} />}</Row>
          <div className="max-w-3xl rounded border border-line bg-paper px-3 py-2 font-mono text-xs">{[1, 2, 3, 4].map(d => <div key={d} className="break-all">{trapUrl(d)}</div>)}<div>…</div></div>
          <Line1 tone={isFinite(trap) ? 'good' : 'bad'}>{isFinite(trap) ? <>The crawler stops after <b>{fmtInt(trap)}</b> trap pages ({fmtBytes(trap * CH9.pageBytes)} downloaded for nothing). Each level adds 4 characters to {TRAP_BASE}.</> : 'No defence: the trap generates a new URL on every page, forever, and eats a worker’s whole share of the crawl.'}</Line1></>}
        {w.prob === 'noise' && <>
          <Tbl caption="What an average page is made of" head={['Part', 'Share of bytes', 'Exclude']} rows={PAGE_PARTS.map(p => [p.name, `${p.pct}%`, <input key={p.id} type="checkbox" aria-label={`Exclude ${p.name}`} disabled={!p.noise} checked={w.strip.includes(p.id)} onChange={() => set('strip', flip(w.strip, p.id))} />])} />
          <Line1 tone={noise ? 'good' : undefined}>Excluding {noise}% of each page saves {fmtBytes(CH9.bookMonthTB * 1e12 * (1 - CH9.dupShare) * noise / 100)} of storage a month.</Line1></>}
      </div>,
      ...(w.prob === 'trap' ? { chartTitle:'Trap pages downloaded against the maximum URL length',
        chart: <LineChart data={trapSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="len" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><ReferenceLine x={w.maxLen} stroke={C.soft} strokeDasharray="4 4" /><Line name="Trap pages" dataKey="pages" stroke={C.bad} isAnimationActive={false} /></LineChart> } : {}),
      metrics:[{ k:'Trap pages downloaded', v: isFinite(trap) ? fmtInt(trap) : 'unlimited', tone: isFinite(trap) ? 'good' : 'bad' }],
      note:`Trap URL from book p.16. Page composition PAGE_PARTS is an assumption. ${FLEET_NOTE}`,
    };
  }

  case 'wc-render': {
    const mode = alive('render') ? w.rmode : 'none', r = rendering({ mode, rate:load, jsPct:w.jsPct });
    return {
      ...std, hide: w.rmode === 'none' ? ['render'] : [],
      edges: w.rmode === 'none' ? [{ id:'dl-parser', source:'dl', target:'parser', label:'every page, unrendered' }, { id:'parser-extract', source:'parser', target:'extract' }] : undefined,
      panel: <div className="space-y-3">
        <Row><Seg label="Render" value={w.rmode} options={[{ v:'none' as const, t:'No pages' }, { v:'js' as const, t:'Only pages with scripts' }, { v:'all' as const, t:'Every page' }]} onChange={v => set('rmode', v)} />
          <Slider label="Pages that build links with JavaScript" min={0} max={80} value={w.jsPct} onChange={v => set('jsPct', v)} show={`${w.jsPct}%`} /></Row>
        <Line1 tone={r.linksFound < 1 ? 'bad' : 'good'}>{r.linksFound < 1 ? `Links on ${w.jsPct}% of pages are missed: their part of the web is never discovered.` : 'Every link is found.'}</Line1>
        <Line1>{fmtInt(r.rendered)} pages/s rendered at {fmt(CH9.renderMs / 1000)} s each: <b>{r.servers} render server{r.servers === 1 ? '' : 's'}</b> of {CH9.coresPerServer} cores, against {CH9_SERVERS} downloaders.</Line1>
      </div>,
      chartTitle:'Render servers needed against pages per second',
      chart: <LineChart data={renderSeries(w.jsPct)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="rate" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.round(load / 200) * 200} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Render every page" dataKey="all" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Only pages with scripts" dataKey="js" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Links found', v:`${fmt(r.linksFound * 100, 0)}%`, tone: r.linksFound < 1 ? 'bad' : 'good' }, { k:'Render servers', v:`${r.servers}` }],
      note:`Dynamic rendering [12]. JS share CH9.jsPagePct and render time CH9.renderMs are assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'wc-wrapup': {
    const shards = Math.ceil(CH9.bookTotalPB * 1000 / MODEL.shardStorageTB), servers = Math.max(1, Math.ceil(load / (CH9_PER_SERVER * MODEL.targetUtilization)));
    const a = MODEL.slaAvailability, single = serial([a, a, a, a]), redundant = serial([parallel(a, 2), parallel(a, CH9_SERVERS), parallel(a, w.replicas), parallel(a, 2)]);
    const names: Record<Talk, string> = { spam:'Anti-spam', shard:'Replication and sharding', scale:'Horizontal scaling', avail:'Availability', analytics:'Analytics' };
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Seg label="Talking point" value={w.talk} options={(Object.keys(names) as Talk[]).map(t => ({ v:t, t:names[t] }))} onChange={v => set('talk', v)} /></Row>
        {w.talk === 'spam' && <><Row><Slider label="Spam caught" min={0} max={100} value={w.recall} onChange={v => set('recall', v)} show={`${w.recall}%`} /></Row>
          <Line1 tone="good">If {CH9.spamPct}% of pages are spam, catching {w.recall}% saves {fmtBytes(CH9.bookMonthTB * 1e12 * CH9.spamPct / 100 * w.recall / 100)} of storage a month, and their links are never followed.</Line1></>}
        {w.talk === 'shard' && <><Row><Slider label="Copies of each shard" min={1} max={3} value={w.replicas} onChange={v => set('replicas', v)} show={`${w.replicas}`} /></Row>
          <Line1>30 PB at {MODEL.shardStorageTB} TB per shard: <b>{fmtInt(shards)} shards</b>, {fmtInt(shards * w.replicas)} storage nodes with {w.replicas} cop{w.replicas === 1 ? 'y' : 'ies'} each.</Line1></>}
        {w.talk === 'scale' && <Line1>At {fmtInt(load)} pages/s: {servers} stateless downloader servers at {fmt(MODEL.targetUtilization * 100, 0)}% load. Any server can take any host’s queue after a failure because crawl state lives in shared storage. For scale: IRLbot [14] averaged {fmtInt(IRLBOT_RATE)} pages/s ({fmt(CH9.irlbotPages / 1e9)} billion pages in {CH9.irlbotDays} days).</Line1>}
        {w.talk === 'avail' && <><Row><Slider label="Copies of storage" min={1} max={3} value={w.replicas} onChange={v => set('replicas', v)} show={`${w.replicas}`} /></Row>
          <Line1>Frontier, downloaders, storage and DNS in series, each {(a * 100).toFixed(1)}% available: {fmt(ninesOf(1 - single), 1)} nines alone. With 2 frontiers, {CH9_SERVERS} downloaders, {w.replicas} storage copies and 2 resolvers: <b>{fmt(ninesOf(1 - redundant), 1)} nines</b>.</Line1></>}
        {w.talk === 'analytics' && <Tbl head={['Metric to collect', 'Now']} rows={[['Pages downloaded per second', fmtInt(load)], ['Frontier growth per second', ps(f.growth)], ['Duplicate share', `${fmt(CH9.dupShare * 100, 0)}%`],
          ['Malformed pages', `${CH9.malformedPct}%`], ['DNS cache hit rate', `${CH9.dnsHitPct}%`], ['Storage added per day', fmtBytes(f.storedBps * 86400)]]} />}
      </div>,
      metrics:[{ k:'Downloaders needed', v:`${servers}` }],
      note:`Availability per component MODEL.slaAvailability (book ch. 2); spam share CH9.spamPct is an assumption; IRLbot figures [14]. ${FLEET_NOTE}`,
    };
  }

  case 'wc-recap': {
    const x = crawlEstimate(CRAWL_EST_DEFAULTS);
    const checks: [string, boolean, string][] = [
      ['1 billion pages per month', CH9_FLEET_CAP >= x.peak, `${fmtInt(CH9_FLEET_CAP)} pages/s modeled vs ${fmtInt(x.peak)} at peak`],
      ['HTML only', true, 'URL Filter drops other types; modules can add them later'], ['New and edited pages', true, 'recrawl by update history and importance'],
      ['Store 5 years', true, `${fmtBytes(x.totalBytes)} on disk, popular pages in memory`], ['Ignore duplicates', true, 'Content Seen? compares hashes'],
      ['Polite', true, 'one host per back queue, with a delay'], ['Robust', true, 'timeouts, saved state, exception handling, consistent hashing'],
    ];
    return {
      ...std,
      panel: <Tbl caption="The book’s requirements, checked against this design" head={['Requirement', 'Met', 'How']} rows={checks.map(([k, ok, why]) => [k, <Mark key={k} ok={ok} />, why])} />,
      metrics:[{ k:'Requirements met', v:`${checks.filter(c => c[1]).length} of ${checks.length}`, tone: checks.every(c => c[1]) ? 'good' : 'bad' }],
      note:FLEET_NOTE,
    };
  }

  default: return null;
  }
}
