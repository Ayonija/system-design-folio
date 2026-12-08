'use client';
// Chapter 11 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import type { Extra } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import {
  MODEL, CH3, CH11, NF_READ, NF_WRITE, NF_PEAK, NF_USERS, NF_EST_DEFAULTS, NF_CONTENT_POSTS, NF_THRESHOLDS, NF_LAYERS, NF_WEB_GROUP_CAP,
  type NfEstInput, type NfConsistency, nfEstimate, nfPipeline, nfFanoutSec, nfPushWrites, nfPushSeries, nfReadMs, nfDailyWork,
  nfHybrid, nfHybridSeries, nfTraversal, nfTraversalSeries, nfRecommend, nfMissPct, nfFeedCacheBytes, nfLimitSeries, nfRetrieve, nfHitSeries,
  nfLayerLoads, nfHotShare, nfHotSeries, nfDb, nfScaleSeries, nfDiurnal, feedReadSeries, fanoutQueue, latencyMs, roundMs, fmt, fmtInt, fmtBytes,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf', ink:'#1f2a37' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

type Story = 'status'|'photo'|'video'|'link'|'app'|'like';
type ApiLog = { req:string; status:string; body:string; ok:boolean };
export type W11 = {
  types:Record<Story, boolean>; order:'time'|'close';
  asked:number[]; est:NfEstInput;
  method:'POST'|'GET'; token:'valid'|'expired'|'missing'; content:string; apiLog:ApiLog[]; nextId:number; postTimes:number[];
  pubStep:number; page:number; deepStep:number;
  authOn:boolean; limitOn:boolean; limit:number; bots:number; botRate:number; badPct:number;
  friends:number; active:number; workers:number;
  mergeStep:number; threshold:number; fanStep:number;
  me:string; travFriends:number;
  muted:string[]; hidden:string[]; mutedPct:number; hiddenPct:number;
  burst:number; qWorkers:number;
  rows:[number, number][]; demoLimit:number; limit2:number;
  retStep:number; hit:number; cdn:number;
  hotPct:number;
  shards:number; replicas:number; model:NfConsistency; lag:number;
  stateless:boolean; twoDc:boolean; queueOn:boolean;
};
const ROWS0: [number, number][] = [[9008, 2], [9007, 5], [9006, 3], [9005, 2], [9004, 6], [9003, 3], [9002, 5], [9001, 1]];
export const W11_0: W11 = {
  types:{ status:true, photo:true, video:true, link:true, app:true, like:true }, order:'time',
  asked:[], est:NF_EST_DEFAULTS,
  method:'POST', token:'valid', content:'Hello', apiLog:[], nextId:9101, postTimes:[],
  pubStep:0, page:0, deepStep:0,
  authOn:true, limitOn:true, limit:CH11.postLimitPerMin, bots:CH11.bots, botRate:CH11.botPostsPerMin, badPct:CH11.badTokenPct,
  friends:CH11.avgFriends, active:CH11.activeShare * 100, workers:CH11.workers,
  mergeStep:0, threshold:CH11.celebAbove, fanStep:0,
  me:'Alice', travFriends:CH11.avgFriends,
  muted:['Bob'], hidden:['Dan'], mutedPct:CH11.mutedPct, hiddenPct:CH11.hiddenPct,
  burst:1, qWorkers:CH11.workers,
  rows:ROWS0, demoLimit:8, limit2:CH11.feedLimit,
  retStep:0, hit:CH11.hitPct, cdn:CH11.cdnPct,
  hotPct:CH11.hotPct,
  shards:CH11.shards, replicas:CH11.replicas, model:'eventual', lag:CH11.lagMs,
  stateless:true, twoDc:true, queueOn:true,
};

type Set = <K extends keyof W11>(k:K, v:W11[K]) => void;
type Args = { extra:Extra; w:W11; set:Set; dead:string[]; load:number };

// ---------- Small UI primitives, styled like the chapter 2–10 controls ----------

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
const Text = ({ label, value, onChange }: { label:string; value:string; onChange:(v:string) => void }) =>
  <label className="flex min-w-0 items-center gap-2">{label} <input value={value} onChange={e => onChange(e.target.value)} spellCheck={false} className="w-56 rounded border border-line px-2 py-1 font-mono text-xs" /></label>;
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Btn = ({ children, onClick, on, disabled }: { children:ReactNode; onClick:() => void; on?:boolean; disabled?:boolean }) =>
  <button onClick={onClick} aria-pressed={on} disabled={disabled} className={`rounded border px-2.5 py-1 text-xs disabled:opacity-40 ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{children}</button>;
const Mark = ({ ok, children }: { ok:boolean; children?:ReactNode }) => <span className={ok ? 'text-good' : 'text-bad'}>{children ?? (ok ? 'Yes' : 'No')}</span>;
const Th = ({ children }: { children:ReactNode }) => <th className="px-2 py-1 font-normal">{children}</th>;
const Td = ({ children, cls = '' }: { children:ReactNode; cls?:string }) => <td className={`px-2 py-1 ${cls}`}>{children}</td>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const kfmt = (v:number) => v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : `${fmt(v, 2)}`;
const ps = (v:number) => `${v < 10 ? fmt(v, 1) : fmtInt(v)}/s`;
const ms = (v:number) => v >= 1000 ? `${fmt(v / 1000, 2)} s` : `${v < 10 ? fmt(v, 1) : fmtInt(v)} ms`;
const pct = (v:number, d = 1) => `${fmt(v, d)}%`;
const big = (v:number) => v >= 1e9 ? `${fmt(v / 1e9, 2)} billion` : v >= 1e6 ? `${fmt(v / 1e6, 2)} million` : fmtInt(v);

/** A numbered walkthrough: the current step is highlighted, earlier ones are done. */
function Steps({ steps, at, set, reset }: { steps:string[]; at:number; set:(k:number) => void; reset?:() => void }) {
  return <div className="space-y-2">
    <Row><Btn onClick={() => set(Math.min(at + 1, steps.length - 1))} disabled={at >= steps.length - 1}>Next step</Btn><Btn onClick={() => { set(0); reset?.(); }}>Start over</Btn>
      <span className="text-xs text-muted">Step {at + 1} of {steps.length}</span></Row>
    <ol className="max-w-3xl space-y-1 text-xs" aria-live="polite">{steps.map((t, k) => <li key={t} className={`border-l-2 pl-3 ${k === at ? 'border-accent font-medium' : k < at ? 'border-good text-muted' : 'border-line text-muted/60'}`}>{t}</li>)}</ol>
  </div>;
}

const PIPE_NOTE = 'Capacity = the first tier to saturate (nfPipeline): each web server MODEL.rpsPerServer, each cache CH11.cacheNodes × CH3.cacheOpsPerNode, each database MODEL.dbQpsPerNode, each fanout worker CH11.workerWritesPerSec. A request is a feed load or a post, 10 : 2 (CH11.loadsPerUser, postsPerUser); a load reads CH11.pageSize posts.';

/** The stage's capacity, overloaded nodes and bottleneck, from the tier model. */
function pipe(load:number, dead:string[], o:Parameters<typeof nfPipeline>[1] = {}) {
  const p = nfPipeline(load, { dead, ...o });
  return { capRps:p.cap, hot:p.hot.length ? p.hot : undefined, p,
    bottleneck:{ k:'Bottleneck', v:`${p.bottleneck.label} (${fmt(p.bottleneck.util * 100, 0)}%)`, tone:(p.bottleneck.util > 1 ? 'bad' : undefined) as 'bad'|undefined } };
}
/** Load against capacity for each tier, as a utilization bar chart. */
const tierChart = (tiers:ReturnType<typeof nfPipeline>['tiers']) => <BarChart data={tiers.map(t => ({ k:t.label, u:Math.min(200, Math.round(t.util * 100)) }))}>
  <CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={10} interval={0} angle={-20} textAnchor="end" height={40} /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} />
  <ReferenceLine y={100} stroke={C.bad} strokeDasharray="4 4" /><Bar dataKey="u" name="Utilization" fill={C.accent} isAnimationActive={false} /></BarChart>;

// ---------- Book figures drawn as components ----------

const STORIES: { who:string; type:Story; min:number; close:number; text:string }[] = [
  { who:'Maya', type:'status', min:2, close:0.4, text:'Hello' },
  { who:'Leo', type:'video', min:9, close:0.9, text:'Our trip, in 40 seconds' },
  { who:'Hiking group', type:'photo', min:15, close:0.3, text:'Sunday’s summit' },
  { who:'City library (page)', type:'link', min:31, close:0.1, text:'Summer reading list' },
  { who:'Sam', type:'app', min:48, close:0.7, text:'Sam finished a 5 km run' },
  { who:'Ana', type:'like', min:60, close:0.95, text:'Ana liked Leo’s video' },
];
const STORY_NAME: Record<Story, string> = { status:'Status updates', photo:'Photos', video:'Videos', link:'Links', app:'App activity', like:'Likes' };

/** The book's opening figure: a phone with a text post, a video post and the next post below. */
function Fig111({ items, caption }: { items:typeof STORIES; caption:string }) {
  return <figure className="text-xs">
    <div className="w-60 rounded-[28px] border-4 border-ink bg-paper p-2">
      <div className="mb-2 h-6 rounded-t-[20px] border-b-2 border-ink" />
      <div className="max-h-72 space-y-2 overflow-y-auto">
        {items.length === 0 && <p className="p-3 text-center text-muted">Nothing to show. Turn a story type on.</p>}
        {items.map(s => <div key={s.who} className="rounded border border-dashed border-line bg-white p-2">
          <div className="flex items-center gap-2"><span className="h-5 w-5 rounded-sm bg-accent/60" /><div><div className="font-medium">{s.who}</div><div className="text-[10px] text-muted">{s.min} min ago · {STORY_NAME[s.type].toLowerCase()}</div></div></div>
          <div className="mt-1">{s.text}</div>
          {(s.type === 'video' || s.type === 'photo') && <div className="mt-1 flex h-14 items-center justify-center rounded bg-good/70 text-white">{s.type === 'video' ? '▶' : 'photo'}</div>}
        </div>)}
      </div>
      <div className="mt-2 h-6 rounded-b-[20px] border-t-2 border-ink" />
    </div>
    <figcaption className="mt-1 text-muted">{caption}</figcaption>
  </figure>;
}

/** The book's <post_id, user_id> table. */
function Fig116({ rows, limit, caption }: { rows:[number, number][]; limit:number; caption:string }) {
  return <figure className="text-xs">
    <table className="w-56 border border-line text-left tabular-nums">
      <thead><tr className="border-b border-line bg-paper"><Th>post_id</Th><Th>user_id</Th></tr></thead>
      <tbody>{rows.slice(0, limit).map(([p, u], k) => <tr key={p} className={`border-b border-line last:border-0 ${k === 0 ? 'bg-accent/10' : ''}`}><Td>{p}</Td><Td>{u}</Td></tr>)}</tbody>
    </table>
    <figcaption className="mt-1 text-muted">{caption}</figcaption>
  </figure>;
}

/** The book's five cache layers. */
function Fig118({ dead, hotPct, caption }: { dead:string[]; hotPct:number; caption:string }) {
  return <figure className="max-w-3xl text-xs">
    <div className="border-2 border-dashed border-ink/60">{NF_LAYERS.map(l => <div key={l.id} className={`grid grid-cols-[110px_1fr] items-center border-b border-dashed border-ink/40 last:border-0 ${dead.includes(l.id) ? 'opacity-40' : ''}`}>
      <div className="px-2 py-2 text-right font-medium">{l.name}</div>
      <div className="flex flex-wrap gap-2 border-l border-dashed border-ink/40 px-2 py-2">{l.boxes.map(b => <span key={b} className={`rounded-md border px-3 py-1 ${dead.includes(l.id) ? 'border-dashed border-bad text-bad' : 'border-accent/50'}`}>{b}{b === 'hot cache' ? ` · top ${hotPct}%` : ''}</span>)}
        {dead.includes(l.id) && <span className="text-bad">offline</span>}</div>
    </div>)}</div>
    <figcaption className="mt-1 text-muted">{caption}</figcaption>
  </figure>;
}

/** A small social graph for friend-of-friend recommendations [2]. */
const PEOPLE: Record<string, [number, number]> = { Alice:[150, 110], Bob:[60, 40], Carol:[250, 40], Dan:[60, 180], Erin:[250, 180], Frank:[360, 110], Grace:[360, 20], Hana:[360, 200], Ivan:[0, 110] };
const LINKS: [string, string][] = [['Alice','Bob'], ['Alice','Carol'], ['Alice','Dan'], ['Alice','Erin'], ['Bob','Ivan'], ['Dan','Ivan'], ['Carol','Frank'], ['Erin','Frank'], ['Carol','Grace'], ['Erin','Hana'], ['Frank','Grace'], ['Frank','Hana'], ['Bob','Carol']];
const ADJ = Object.fromEntries(Object.keys(PEOPLE).map(p => [p, LINKS.flatMap(([a, b]) => a === p ? [b] : b === p ? [a] : [])]));
function SocialGraph({ me, onPick }: { me:string; onPick:(p:string) => void }) {
  const friends = new Set(ADJ[me]), recs = new Map(nfRecommend(ADJ, me).map(r => [r.id, r.via.length]));
  return <svg viewBox="-20 0 420 230" className="w-full max-w-md" role="img" aria-label={`Friend graph centred on ${me}`}>
    {LINKS.map(([a, b]) => { const hot = (a === me && friends.has(b)) || (b === me && friends.has(a));
      return <line key={a + b} x1={PEOPLE[a][0]} y1={PEOPLE[a][1]} x2={PEOPLE[b][0]} y2={PEOPLE[b][1]} stroke={hot ? C.accent : C.soft} strokeWidth={hot ? 2 : 1} />; })}
    {Object.entries(PEOPLE).map(([p, [x, y]]) => { const fill = p === me ? C.accent : friends.has(p) ? '#fff' : recs.has(p) ? '#fff' : '#f7f8fa';
      const stroke = p === me ? C.accent : friends.has(p) ? C.accent : recs.has(p) ? C.good : C.soft;
      return <g key={p} onClick={() => onPick(p)} className="cursor-pointer">
        <circle cx={x} cy={y} r={17} fill={fill} stroke={stroke} strokeWidth={2} strokeDasharray={recs.has(p) ? '4 3' : undefined} />
        <text x={x} y={y + 3} textAnchor="middle" fontSize={9} fill={p === me ? '#fff' : C.ink}>{p}</text>
        {recs.has(p) && <text x={x} y={y + 30} textAnchor="middle" fontSize={8} fill={C.good}>{recs.get(p)} mutual</text>}
      </g>; })}
  </svg>;
}

/** The book's scoping dialogue (p.2). */
const QA = [
  { q:'Is this a mobile app, a web app or both?', a:'Both.' },
  { q:'What are the important features?', a:'A user can publish a post and see friends’ posts on the news feed page.' },
  { q:'Is the feed sorted by reverse chronological order or by something like topic scores?', a:'Reverse chronological, to keep things simple.' },
  { q:'How many friends can a user have?', a:'5,000.' },
  { q:'What is the traffic volume?', a:'10 million DAU.' },
  { q:'Can the feed contain images, videos or just text?', a:'Media files, both images and videos.' },
];
const REQS = ['Web and mobile clients', 'Publish posts; read friends’ posts', 'Newest first', 'Up to 5,000 friends', '10 million DAU', 'Text, images and videos'];

/** Four friends' recent posts (minutes ago) for the pull merge. */
const TIMELINES: { who:string; posts:number[] }[] = [
  { who:'Bob', posts:[3, 40, 95] }, { who:'Carol', posts:[12, 18, 70] }, { who:'Dan', posts:[55] }, { who:'Erin', posts:[1, 26, 61] },
];
const MERGED = TIMELINES.flatMap(t => t.posts.map(m => ({ who:t.who, m }))).sort((a, b) => a.m - b.m);
const TONE: Record<string, string> = { Bob:C.accent, Carol:C.good, Dan:C.muted, Erin:C.bad };

/** Alice's post through the fanout service (book p.8). Friends and their settings. */
const ALICE_FRIENDS = [{ name:'Bob', id:2 }, { name:'Carol', id:3 }, { name:'Dan', id:4 }, { name:'Erin', id:5 }, { name:'Frank', id:6 }];

// ---------- The widgets ----------

export function chapter11Sandbox({ extra, w, set, dead, load }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);
  const base = pipe(load, dead);

  switch (extra) {
  case 'nf-feed': {
    const items = STORIES.filter(s => w.types[s.type]).sort((a, b) => w.order === 'time' ? a.min - b.min : b.close - a.close);
    return {
      capRps:base.capRps, hot:base.hot,
      panel: <div className="space-y-3">
        <Row>{(Object.keys(STORY_NAME) as Story[]).map(t => <Check key={t} label={STORY_NAME[t]} value={w.types[t]} onChange={v => set('types', { ...w.types, [t]:v })} />)}</Row>
        <Row><Seg label="Order" value={w.order} options={[{ v:'time' as const, t:'Reverse chronological (the book’s choice)' }, { v:'close' as const, t:'Close friends first (a score)' }]} onChange={v => set('order', v)} /></Row>
        <div className="flex flex-wrap items-start gap-6"><Fig111 items={items} caption="Figure 11-1, redrawn: a news feed on a phone." />
          <div className="max-w-xs space-y-2 text-xs"><Line1>Stories come from people, pages and groups you follow [1]: status updates, photos, videos, links, app activity and likes.</Line1>
            <Line1>{w.order === 'time' ? 'Newest first: Maya’s post from 2 minutes ago leads. No score to compute.' : 'Ranked by closeness: Ana’s like of a video outranks Maya’s new post. A score must be computed and kept for every story.'}</Line1></div></div>
      </div>,
      metrics:[{ k:'Stories shown', v:`${items.length} of ${STORIES.length}` }, base.bottleneck],
      note:`Story types from [1]. Stories are illustrative. ${PIPE_NOTE}`,
    };
  }

  case 'nf-scope': {
    const known = w.asked.length;
    return {
      capRps:base.capRps, hot:base.hot,
      panel: <div className="space-y-3">
        <div className="space-y-2">{QA.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2"><Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div className="min-w-0">{x.q} {on ? <b>{x.a}</b> : <span className="text-muted">Not asked yet.</span>}</div></div>; })}</div>
        <table className="w-full max-w-xl border border-line text-left text-xs"><caption className="pb-1 text-left text-muted">Requirements found so far</caption>
          <tbody>{REQS.map((r, k) => <tr key={r} className="border-b border-line last:border-0"><Td>{w.asked.includes(k) ? r : <span className="text-muted">Unknown: ask, or write an assumption</span>}</Td></tr>)}</tbody></table>
        {w.asked.includes(4) && <Line1>10 million DAU is about {fmtInt(NF_PEAK)} requests a second at peak, with assumed habits. The estimation stage works it out.</Line1>}
      </div>,
      metrics:[{ k:'Requirements known', v:`${known} of ${REQS.length}`, tone: known === REQS.length ? 'good' : undefined }],
      note:`Questions and answers from book p.2. ${PIPE_NOTE}`,
    };
  }

  case 'nf-estimate': {
    const x = nfEstimate(w.est), setE = <K extends keyof NfEstInput>(k:K, v:NfEstInput[K]) => set('est', { ...w.est, [k]:v });
    const half = Math.ceil(x.servers / 2);
    const bars = [{ k:'Web servers', n:x.servers }, { k:'Fanout workers', n:x.workers }, { k:'Feed cache, IDs', n:x.feedCacheNodes }, { k:'Feed cache, objects', n:x.objectNodes }];
    return {
      capRps:x.servers * MODEL.rpsPerServer, syncLoad:Math.max(1, Math.round(x.peak)),
      overrides:{ wa:{ label:`Web servers ×${half}` }, wb:{ label:`Web servers ×${x.servers - half}` }, fw:{ label:`Fanout workers ×${x.workers}` }, fc:{ label:`News feed cache ×${x.feedCacheNodes}` } },
      panel: <div className="space-y-3">
        <Row><Slider label="DAU" min={1} max={50} value={w.est.dauM} onChange={v => setE('dauM', v)} show={`${w.est.dauM} million`} />
          <Slider label="Feed loads a day" min={1} max={30} value={w.est.loads} onChange={v => setE('loads', v)} show={`${w.est.loads}`} />
          <Slider label="Posts a day" min={0.5} max={5} step={0.5} value={w.est.posts} onChange={v => setE('posts', v)} show={`${w.est.posts}`} /></Row>
        <Row><Slider label="Average friends" min={50} max={CH11.maxFriends} step={50} value={w.est.friends} onChange={v => setE('friends', v)} show={fmtInt(w.est.friends)} />
          <Slider label="Posts with media" min={0} max={50} value={w.est.mediaPct} onChange={v => setE('mediaPct', v)} show={pct(w.est.mediaPct, 0)} />
          <Slider label="Media size" min={1} max={20} value={w.est.mediaMB} onChange={v => setE('mediaMB', v)} show={`${w.est.mediaMB} MB`} />
          <Slider label="IDs kept per user" min={50} max={1000} step={50} value={w.est.limit} onChange={v => setE('limit', v)} show={fmtInt(w.est.limit)} />
          <Btn onClick={() => set('est', NF_EST_DEFAULTS)}>Book values</Btn></Row>
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <thead><tr className="border-b border-line text-muted"><Th>Quantity</Th><Th>Working</Th><Th>Result</Th></tr></thead>
          <tbody className="tabular-nums">
            <tr className="border-b border-line"><Td>Feed loads</Td><Td>{w.est.dauM} M × {w.est.loads} ÷ 86,400 s, × {MODEL.peakFactor} at peak</Td><Td cls="font-medium">{ps(x.readAvg)} · peak {ps(x.readPeak)}</Td></tr>
            <tr className="border-b border-line"><Td>Posts</Td><Td>{w.est.dauM} M × {w.est.posts} ÷ 86,400 s, × {MODEL.peakFactor}</Td><Td cls="font-medium">{ps(x.writeAvg)} · peak {ps(x.writePeak)}</Td></tr>
            <tr className="border-b border-line"><Td>Fanout writes</Td><Td>peak posts × {fmtInt(w.est.friends)} friends</Td><Td cls="font-medium">{ps(x.fanoutPeak)}</Td></tr>
            <tr className="border-b border-line"><Td>News feed cache</Td><Td>{big(x.users)} users × {w.est.limit} × {CH11.feedEntryBytes} B</Td><Td cls="font-medium">{fmtBytes(x.feedCacheBytes)} (whole objects: {fmtBytes(x.objectBytes)})</Td></tr>
            <tr className="border-b border-line"><Td>Post text</Td><Td>{big(x.postsDay)} posts × {CH11.postRowBytes} B</Td><Td cls="font-medium">{fmtBytes(x.textDay)} a day</Td></tr>
            <tr className="border-b border-line"><Td>Media stored</Td><Td>{pct(w.est.mediaPct, 0)} of posts × {w.est.mediaMB} MB</Td><Td cls="font-medium">{fmtBytes(x.mediaDay)} a day</Td></tr>
            <tr><Td>Media served at peak</Td><Td>peak loads × {CH11.pageSize} posts × {pct(w.est.mediaPct, 0)} × {w.est.mediaMB} MB</Td><Td cls="font-medium">{fmt(x.mediaEgressBps / 1e9, 1)} Gbps</Td></tr>
          </tbody></table>
        <Line1>Reads outnumber posts {fmt(w.est.loads / w.est.posts, 1)} to 1, but fanout turns each post into {fmtInt(w.est.friends)} writes. Storing IDs needs {x.feedCacheNodes} cache node{x.feedCacheNodes > 1 ? 's' : ''} of {MODEL.cacheServerGB} GB; whole objects would need {fmtInt(x.objectNodes)}.</Line1>
      </div>,
      chartTitle:'Machines needed at peak (log scale)',
      chart: <BarChart data={bars}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={10} /><YAxis fontSize={11} scale="log" domain={[1, 'auto']} allowDataOverflow /><Tooltip {...tip} />
        <Bar dataKey="n" name="Machines" fill={C.accent} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Peak', v:ps(x.peak) }, { k:'Fanout at peak', v:ps(x.fanoutPeak) }, { k:'Feed cache', v:fmtBytes(x.feedCacheBytes) }, { k:'Media a day', v:fmtBytes(x.mediaDay) }],
      note:'Scale from book p.2. Peak MODEL.peakFactor, users = DAU ÷ CH11.activeShare, entries CH11.feedEntryBytes, objects CH11.postObjectBytes + userObjectBytes, nodes of MODEL.cacheServerGB. Servers and workers sized at MODEL.targetUtilization. Habits are assumptions shared with chapter 3.',
    };
  }

  case 'nf-api': {
    const now = Date.now(), recent = w.postTimes.filter(t => now - t < 60_000);
    const send = () => {
      const req = `${w.method} /v1/me/feed${w.method === 'POST' ? `?content=${encodeURIComponent(w.content)}` : ''}${w.token === 'missing' ? '' : '&auth_token=…'}`.replace('feed&', 'feed?');
      let r: ApiLog;
      if (w.token === 'missing') r = { req, status:'401 Unauthorized', body:'auth_token is required. Sign in, then retry.', ok:false };
      else if (w.token === 'expired') r = { req, status:'401 Unauthorized', body:'auth_token has expired. Sign in again to get a new one.', ok:false };
      else if (w.method === 'POST' && !w.content.trim()) r = { req, status:'400 Bad Request', body:'content is empty. Write something to post.', ok:false };
      else if (w.method === 'POST' && recent.length >= CH11.postLimitPerMin) r = { req, status:'429 Too Many Requests', body:`Limit is ${CH11.postLimitPerMin} posts a minute. Retry-After: ${Math.ceil((60_000 - (now - recent[0])) / 1000)} s`, ok:false };
      else if (w.method === 'POST') { r = { req, status:'201 Created', body:JSON.stringify({ post_id:w.nextId }), ok:true }; set('nextId', w.nextId + 1); set('postTimes', [...recent, now]); }
      else { const mine = Array.from({ length:w.nextId - 9101 }, (_, k) => w.nextId - 1 - k); r = { req, status:'200 OK', body:JSON.stringify({ feed:[...mine, 9008, 9007, 9006].slice(0, 3).map(id => ({ post_id:id })) }), ok:true }; }
      set('apiLog', [r, ...w.apiLog].slice(0, 5));
    };
    return {
      capRps:base.capRps, hot:base.hot, focus:[w.method === 'POST' ? 'ps' : 'nfs'],
      panel: <div className="space-y-3">
        <Row><Seg label="Method" value={w.method} options={[{ v:'POST' as const, t:'POST: publish' }, { v:'GET' as const, t:'GET: retrieve' }]} onChange={v => set('method', v)} />
          <Seg label="auth_token" value={w.token} options={[{ v:'valid' as const, t:'Valid' }, { v:'expired' as const, t:'Expired' }, { v:'missing' as const, t:'Missing' }]} onChange={v => set('token', v)} /></Row>
        {w.method === 'POST' && <Row><Text label="content" value={w.content} onChange={v => set('content', v)} /></Row>}
        <Row><Btn onClick={send}>Send request</Btn><span className="text-xs text-muted">Posts in the last minute: {recent.length} of {CH11.postLimitPerMin}</span></Row>
        <div className="max-w-3xl space-y-1 font-mono text-[11px]" aria-live="polite">{w.apiLog.length === 0 ? <p className="text-muted">No request sent yet.</p> : w.apiLog.map((l, k) =>
          <div key={k} className={`border-l-2 pl-3 ${l.ok ? 'border-good' : 'border-bad'}`}><div>{l.req}</div><div className={l.ok ? 'text-good' : 'text-bad'}>{l.status} · {l.body}</div></div>)}</div>
      </div>,
      metrics:[{ k:'Last response', v:w.apiLog[0]?.status ?? 'none', tone:w.apiLog[0] ? (w.apiLog[0].ok ? 'good' : 'bad') : undefined }, base.bottleneck],
      note:`Endpoints and parameters from book p.3. Status codes follow HTTP conventions; the limit is CH11.postLimitPerMin (assumption). ${PIPE_NOTE}`,
    };
  }

  case 'nf-publish': {
    const steps = ['The user posts “Hello”: POST /v1/me/feed?content=Hello&auth_token={auth_token}.', 'DNS resolves the domain to the load balancer.', 'The load balancer picks a web server.',
      'The web server sends the request to three internal services.', 'Post service: writes the post to the post cache and the post DB.', 'Fanout service: adds the post ID to each friend’s news feed cache.',
      'Notification service: tells friends new content is available.'];
    const focus = [['u'], ['dns'], ['lb'], ['wa','wb'], ['ps','pc','pdb'], ['fs','fc'], ['ns']][w.pubStep];
    const posts = load * NF_WRITE;
    return {
      capRps:base.capRps, hot:base.hot, focus,
      panel: <div className="space-y-3"><Steps steps={steps} at={w.pubStep} set={k => set('pubStep', k)} />
        <Line1>At {fmtInt(load)} req/s, {ps(posts)} are posts: {ps(posts)} post DB writes, {ps(posts * CH11.avgFriends)} news feed cache writes ({CH11.avgFriends} friends each) and {ps(posts * CH11.avgFriends)} notifications to consider.</Line1></div>,
      metrics:[{ k:'Posts', v:ps(posts) }, { k:'Feed cache writes', v:ps(posts * CH11.avgFriends) }, base.bottleneck],
      note:`Flow from book p.4. ${PIPE_NOTE}`,
    };
  }

  case 'nf-build': {
    const ids = Array.from({ length:60 }, (_, k) => 9060 - k), from = w.page * CH11.pageSize, onPage = ids.slice(from, from + CH11.pageSize);
    return {
      capRps:base.capRps, hot:base.hot, baseMs:nfReadMs(!alive('fc'), CH11.avgFriends),
      panel: <div className="space-y-3">
        <Row><Seg label="Page" value={w.page} options={[0, 1, 2].map(p => ({ v:p, t:`${p + 1}` }))} onChange={v => set('page', v)} /><span className="text-xs text-muted">GET /v1/me/feed{w.page ? `?page=${w.page + 1}` : ''}</span></Row>
        <div className="flex max-w-3xl flex-wrap gap-1 font-mono text-[11px]">{ids.map((id, k) => <span key={id} className={`rounded border px-1.5 ${k >= from && k < from + CH11.pageSize ? 'border-accent bg-accent/10' : 'border-line text-muted'}`}>{id}</span>)}</div>
        <Line1 tone={alive('fc') ? 'good' : 'bad'}>{alive('fc') ? <>One cache read returns IDs {onPage[0]} to {onPage[onPage.length - 1]}, already newest first: new IDs were appended at write time. The newsfeed service adds no sorting.</>
          : <>The news feed cache is down: the service must fetch {CH11.avgFriends} friends’ recent posts and merge them, {ms(nfReadMs(true, CH11.avgFriends))} instead of {ms(nfReadMs(false, 0))}.</>}</Line1>
      </div>,
      metrics:[{ k:'Feed read', v:ms(nfReadMs(!alive('fc'), CH11.avgFriends)), tone: alive('fc') ? 'good' : 'bad' }, { k:'Feed loads', v:ps(load * NF_READ) }, base.bottleneck],
      note:`Flow from book p.5. Read time = MODEL.baseLatencyMs + CH11.cacheReadMs, or + friends × CH11.perFriendFetchMs when pulled (chapter 3 assumptions). ${PIPE_NOTE}`,
    };
  }

  case 'nf-pubdeep': {
    const steps = ['Web servers authenticate the request and check the rate limit.', 'Post service stores the post (post cache, then post DB).',
      '1. Fanout service gets friend IDs from the graph DB.', '2. It gets friends’ data from the user cache (user DB on a miss).', '3. It sends the friends list and post ID to the message queue.',
      '4. Fanout workers take jobs from the queue.', '5. Workers write <post_id, user_id> into the news feed cache.'];
    const focus = [['wa','wb'], ['ps','pc','pdb'], ['fs','gdb'], ['uc','udb'], ['mq'], ['fw'], ['fc']][w.deepStep];
    return {
      capRps:base.capRps, hot:base.hot, focus,
      panel: <div className="space-y-3"><Steps steps={steps} at={w.deepStep} set={k => set('deepStep', k)} />
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <thead><tr className="border-b border-line text-muted"><Th>Tier</Th><Th>Work per request</Th><Th>Load</Th><Th>Capacity</Th><Th>Max traffic</Th></tr></thead>
          <tbody className="tabular-nums">{base.p.tiers.map(t => <tr key={t.id} className={`border-b border-line last:border-0 ${t.util > 1 ? 'text-bad' : t.id === base.p.bottleneck.id ? 'font-medium' : ''}`}>
            <Td>{t.label}</Td><Td>{fmt(t.per, 2)}</Td><Td>{ps(t.load)}</Td><Td>{isFinite(t.cap) ? ps(t.cap) : 'offline: work moves on'}</Td><Td>{isFinite(t.maxRps) ? ps(t.maxRps) : '–'}</Td></tr>)}</tbody></table>
        <Line1 tone={load > base.capRps ? 'bad' : 'good'}>The {base.p.bottleneck.label.toLowerCase()} saturates first, at {ps(base.capRps)}. Fail a cache and watch the database behind it become the bottleneck.</Line1>
      </div>,
      chartTitle:'Utilization of each tier at the current traffic',
      chart:tierChart(base.p.tiers),
      metrics:[base.bottleneck],
      note:`Components from book p.6. ${PIPE_NOTE}`,
    };
  }

  case 'nf-web': {
    const botRps = w.bots * w.botRate / 60, offered = load + botRps;
    const legitIn = load * (w.authOn ? 1 - w.badPct / 100 : 1);
    const botIn = w.limitOn ? w.bots * Math.min(w.botRate, w.limit) / 60 : botRps;
    const admitted = legitIn + botIn, rejected = offered - admitted;
    const series = [0, 10, 20, 30, 60, 90, 120].map(r => ({ r, off:Math.round(w.bots * r / 60), on:Math.round(w.bots * Math.min(r, w.limit) / 60) }));
    return {
      capRps:base.capRps, hot:base.hot, admitted,
      panel: <div className="space-y-3">
        <Row><Check label="Authentication" value={w.authOn} onChange={v => set('authOn', v)} /><Check label="Rate limit" value={w.limitOn} onChange={v => set('limitOn', v)} />
          <Slider label="Limit" min={1} max={30} value={w.limit} onChange={v => set('limit', v)} show={`${w.limit} posts/min`} /></Row>
        <Row><Slider label="Spam accounts" min={0} max={10000} step={100} value={w.bots} onChange={v => set('bots', v)} show={fmtInt(w.bots)} />
          <Slider label="Each tries" min={1} max={120} value={w.botRate} onChange={v => set('botRate', v)} show={`${w.botRate} posts/min`} />
          <Slider label="Bad tokens" min={0} max={20} value={w.badPct} onChange={v => set('badPct', v)} show={pct(w.badPct, 0)} /></Row>
        <Line1 tone={w.limitOn ? 'good' : 'bad'}>Spam offers {ps(botRps)}; {ps(botIn)} get through. Each admitted spam post fans out to about {CH11.avgFriends} feeds: <b>{ps(botIn * CH11.avgFriends)}</b> wasted cache writes.
          {!w.limitOn && ' Authentication alone does not help: spam accounts are signed in.'}</Line1>
        <Line1 tone={w.authOn ? 'good' : 'bad'}>{w.authOn ? `${ps(load * w.badPct / 100)} requests without a valid auth_token get 401: sign in again.` : 'Without authentication, anyone can post as anyone.'}</Line1>
      </div>,
      chartTitle:`Spam posts admitted per second, ${fmtInt(w.bots)} accounts`,
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="r" fontSize={11} unit="/min" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.botRate} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="No rate limit" dataKey="off" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name={`Limit ${w.limit}/min`} dataKey="on" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Offered', v:ps(offered) }, { k:'Rejected', v:`${ps(rejected)} (${pct(offered ? rejected / offered * 100 : 0)})`, tone: rejected > 0 ? 'good' : undefined }],
      note:`Checks from book pp.6–7. Spam accounts CH11.bots × CH11.botPostsPerMin, bad tokens CH11.badTokenPct, limit CH11.postLimitPerMin (assumptions). Traffic slider = legitimate requests. ${PIPE_NOTE}`,
    };
  }

  case 'nf-push': {
    const pw = nfPushWrites(w.friends, w.active / 100), t = nfFanoutSec(w.friends, w.workers), act = Math.round(4 * w.active / 100);
    const p = pipe(load, dead, { friends:w.friends, workers:w.workers });
    const day = nfDailyWork(w.friends);
    return {
      capRps:p.capRps, hot:p.hot, overrides:{ ...Object.fromEntries([1, 2, 3, 4].map(k => [`f${k}`, { label:`Friend ${k} · ${k <= act ? 'active today' : 'inactive'}` }])), fw:{ label:`Fanout workers ×${w.workers}` } },
      panel: <div className="space-y-3">
        <Row><Slider label="Poster’s friends" min={50} max={CH11.maxFriends} step={50} value={w.friends} onChange={v => set('friends', v)} show={fmtInt(w.friends)} />
          <Slider label="Friends active today" min={5} max={100} step={5} value={w.active} onChange={v => set('active', v)} show={pct(w.active, 0)} />
          <Slider label="Fanout workers" min={1} max={20} value={w.workers} onChange={v => set('workers', v)} show={`${w.workers}`} /></Row>
        <Line1>One post: {fmtInt(w.friends)} cache writes, done in {ms(t * 1000)} with an idle queue. {fmtInt(pw.wasted)} of them ({pct(100 - w.active, 0)}) go to friends who will not open the app today.</Line1>
        <Line1 tone={p.p.tiers.find(x => x.id === 'fw')!.util > 1 ? 'bad' : 'good'}>At this traffic: {ps(load * NF_WRITE * w.friends)} fanout writes against {ps(w.workers * CH11.workerWritesPerSec)} worker capacity. A day of push: {big(day.push)} writes.</Line1>
        <Line1 tone="good">Reading stays one cache lookup: {ms(nfReadMs(false, w.friends))}, whatever the friend count.</Line1>
      </div>,
      chartTitle:'Writes per post: friends who read today against wasted',
      chart: <BarChart data={nfPushSeries(w.active / 100)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="friends" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar dataKey="useful" stackId="a" name="Read today" fill={C.good} isAnimationActive={false} /><Bar dataKey="wasted" stackId="a" name="Wasted (inactive)" fill={C.bad} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'One post fans out in', v:ms(t * 1000) }, { k:'Wasted writes', v:pct(100 - w.active, 0), tone:'bad' }, p.bottleneck],
      note:`Pros and cons from book p.7. Fanout time = friends ÷ (workers × CH11.workerWritesPerSec); active share default CH11.activeShare (assumptions). ${PIPE_NOTE}`,
    };
  }

  case 'nf-pull': {
    const shown = MERGED.slice(0, w.mergeStep);
    const readMs = nfReadMs(true, w.friends), day = nfDailyWork(w.friends);
    const p = pipe(load, dead, { friends:w.friends, pullPerRead:w.friends, pushPerPost:0 });
    return {
      capRps:p.capRps, hot:p.hot, baseMs:readMs,
      panel: <div className="space-y-3">
        <Row><Btn onClick={() => set('mergeStep', Math.min(MERGED.length, w.mergeStep + 1))} disabled={w.mergeStep >= MERGED.length}>Take the newest head</Btn><Btn onClick={() => set('mergeStep', MERGED.length)}>Merge all</Btn><Btn onClick={() => set('mergeStep', 0)}>Start over</Btn></Row>
        <div className="grid max-w-3xl gap-3 md:grid-cols-2 text-xs">
          <div className="space-y-1">{TIMELINES.map(t => <div key={t.who} className="flex items-center gap-2"><span className="w-12" style={{ color:TONE[t.who] }}>{t.who}</span>
            {t.posts.map(m => { const used = shown.some(s => s.who === t.who && s.m === m); return <span key={m} className={`rounded border px-1.5 tabular-nums ${used ? 'border-line text-muted line-through' : 'border-accent'}`}>{m} min</span>; })}</div>)}</div>
          <ol className="space-y-0.5">{shown.length === 0 ? <li className="text-muted">The feed is empty. Take the newest post among the four heads.</li> : shown.map((s, k) => <li key={k} className="tabular-nums"><span style={{ color:TONE[s.who] }}>{s.who}</span> · {s.m} min ago</li>)}</ol>
        </div>
        <Row><Slider label="Reader’s friends" min={50} max={CH11.maxFriends} step={50} value={w.friends} onChange={v => set('friends', v)} show={fmtInt(w.friends)} /></Row>
        <Line1 tone={readMs > 200 ? 'bad' : undefined}>Each load fetches {fmtInt(w.friends)} friends’ recent posts and merges them: {ms(readMs)} against {ms(nfReadMs(false, w.friends))} for a precomputed feed. A day of pull is {big(day.pull)} fetches, {fmt(day.pull / day.push, 1)}× the push writes, because loads outnumber posts.</Line1>
        <Line1 tone="good">Nothing is computed for friends who never log in, and a popular poster costs nothing extra at write time.</Line1>
      </div>,
      chartTitle:'Feed read latency against friends (ms): push against pull',
      chart: <LineChart data={feedReadSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="friends" fontSize={11} /><YAxis fontSize={11} unit="ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={CH3.friendSteps.reduce((a, b) => Math.abs(b - w.friends) < Math.abs(a - w.friends) ? b : a)} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Push (precomputed)" dataKey="pre" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="Pull (at read time)" dataKey="agg" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Feed read', v:ms(readMs), tone: readMs > 200 ? 'bad' : undefined }, p.bottleneck],
      note:`Pros and cons from book p.7. Pull time = MODEL.baseLatencyMs + friends × CH11.perFriendFetchMs; push = + CH11.cacheReadMs (chapter 3 assumptions). Capacity here assumes every feed is pulled. ${PIPE_NOTE}`,
    };
  }

  case 'nf-hybrid': {
    const h = nfHybrid(w.threshold, load, w.workers);
    const p = pipe(load, dead, { pushPerPost:h.pushPerPost, pullPerRead:h.pullPerRead, workers:w.workers });
    const accounts = CH11.classes.reduce((a, c) => a + c.accounts, 0);
    return {
      capRps:p.capRps, hot:p.hot, baseMs:h.readMs,
      panel: <div className="space-y-3">
        <Seg label="Push accounts with at most" value={w.threshold} options={NF_THRESHOLDS.map(t => ({ v:t, t: t === 0 ? '0 (pull all)' : `${fmtInt(t)} followers${t === CH11.classes[CH11.classes.length - 1].followers ? ' (push all)' : ''}` }))} onChange={v => set('threshold', v)} />
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <thead><tr className="border-b border-line text-muted"><Th>Followers</Th><Th>Accounts</Th><Th>Share of follows</Th><Th>Mode</Th><Th>One post fans out in</Th></tr></thead>
          <tbody className="tabular-nums">{CH11.classes.map(c => { const push = c.followers <= w.threshold;
            return <tr key={c.followers} className="border-b border-line last:border-0"><Td>{fmtInt(c.followers)}</Td><Td>{fmtInt(c.accounts)}</Td><Td>{pct(c.accounts * c.followers / accounts / CH11.avgFriends * 100)}</Td>
              <Td><Mark ok={push}>{push ? 'Push' : 'Pull'}</Mark></Td><Td>{push ? ms(nfFanoutSec(c.followers, w.workers) * 1000) : 'read time'}</Td></tr>; })}</tbody></table>
        <Line1>Each post writes to {fmt(h.pushPerPost, 1)} feeds on average; each feed load also pulls {fmt(h.pullPerRead, 1)} accounts’ recent posts. Read: <b>{ms(h.readMs)}</b>. Slowest push: <b>{ms(h.worstFanoutSec * 1000)}</b> for a {fmtInt(h.biggestPushed)}-follower post.</Line1>
        {h.biggestPulled > 0 && <Line1 tone="bad">Hotkey on read: a {fmtInt(h.biggestPulled)}-follower account’s posts are fetched {ps(h.hotKeyRps)}. Consistent hashing spreads the many keys evenly, but this one key lives on one node: replicate it, or cache it near readers.</Line1>}
      </div>,
      chartTitle:'Cache work per second by threshold: push writes against pull fetches',
      chart: <BarChart data={nfHybridSeries(load)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={10} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar dataKey="push" name="Push writes/s" fill={C.accent} isAnimationActive={false} /><Bar dataKey="pull" name="Pull fetches/s" fill={C.soft} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Feed read', v:ms(h.readMs) }, { k:'Slowest push', v:ms(h.worstFanoutSec * 1000), tone: h.worstFanoutSec > 1 ? 'bad' : 'good' }, p.bottleneck],
      note:`Hybrid from book p.7. Follower classes CH11.classes (assumption: 10 M accounts averaging ${CH11.avgFriends} followers). Fanout time = followers ÷ (workers × CH11.workerWritesPerSec). ${PIPE_NOTE}`,
    };
  }

  case 'nf-fanout': {
    const keep = ALICE_FRIENDS.filter(f => !w.muted.includes(f.name) && !w.hidden.includes(f.name));
    const steps = [
      'Alice publishes post 9001, “Hello”. The fanout service starts.',
      `1. Graph DB: Alice’s friends are ${ALICE_FRIENDS.map(f => `${f.name} (${f.id})`).join(', ')}.`,
      `2. User cache: ${w.muted.length ? `${w.muted.join(', ')} muted Alice` : 'nobody muted Alice'}; ${w.hidden.length ? `Alice hid the post from ${w.hidden.join(', ')}` : 'Alice hid it from nobody'}. Keep ${keep.map(f => f.name).join(', ') || 'nobody'}.`,
      `3. Message queue: { post_id: 9001, friends: [${keep.map(f => f.id).join(', ')}] }.`,
      '4. A fanout worker takes the message.',
      `5. News feed cache: append ${keep.map(f => `<9001, ${f.id}>`).join(', ') || 'nothing'}.`,
    ];
    const focus = [['fs'], ['gdb'], ['uc','udb'], ['mq'], ['fw'], ['fc']][w.fanStep];
    return {
      capRps:base.capRps, hot:base.hot, focus,
      panel: <div className="space-y-3"><Steps steps={steps} at={w.fanStep} set={k => set('fanStep', k)} />
        <Row>{ALICE_FRIENDS.map(f => <span key={f.name} className="flex gap-3 text-xs"><b>{f.name}</b>
          <Check label="muted Alice" value={w.muted.includes(f.name)} onChange={() => set('muted', flip(w.muted, f.name))} />
          <Check label="hidden" value={w.hidden.includes(f.name)} onChange={() => set('hidden', flip(w.hidden, f.name))} /></span>)}</Row>
        {w.fanStep >= 5 && <Line1 tone="good">{keep.length} rows written, {ALICE_FRIENDS.length - keep.length} skipped. Each row is two IDs, {CH11.feedEntryBytes} bytes.</Line1>}
      </div>,
      metrics:[{ k:'Rows written', v:`${keep.length} of ${ALICE_FRIENDS.length}` }, base.bottleneck],
      note:`Steps from book p.8. The friends and settings are an illustration. ${PIPE_NOTE}`,
    };
  }

  case 'nf-graph': {
    const recs = nfRecommend(ADJ, w.me), t2 = nfTraversal(2, w.travFriends);
    return {
      capRps:base.capRps, hot:base.hot,
      panel: <div className="space-y-3">
        <Row><Seg label="Person" value={w.me} options={['Alice', 'Bob', 'Frank', 'Ivan'].map(p => ({ v:p, t:p }))} onChange={v => set('me', v)} /><span className="text-xs text-muted">or click a person</span></Row>
        <div className="flex flex-wrap items-start gap-6"><SocialGraph me={w.me} onPick={p => set('me', p)} />
          <div className="space-y-1 text-xs"><div><b>Friends</b> (1 hop, fanout step 1): {ADJ[w.me].join(', ')}</div>
            <div><b>Recommendations</b> (2 hops, ranked by mutual friends [2]):</div>
            <ol className="list-decimal pl-5">{recs.map(r => <li key={r.id}>{r.id}: {r.via.length} mutual ({r.via.join(', ')})</li>)}</ol></div></div>
        <Row><Slider label="Friends per person" min={50} max={CH11.maxFriends} step={50} value={w.travFriends} onChange={v => set('travFriends', v)} show={fmtInt(w.travFriends)} /></Row>
        <Line1>At {fmtInt(w.travFriends)} friends, two hops visit {big(t2.rows)} friendships. A graph database follows {big(t2.graph)} pointers; SQL with an index needs {big(t2.indexed)} page reads (a {t2.height}-level B-tree per person); SQL hash joins scan the {big(t2.edges)}-row table each hop: {big(t2.hashJoin)} rows.</Line1>
      </div>,
      chartTitle:'Reads to walk the friend graph, by hops (log scale)',
      chart: <LineChart data={nfTraversalSeries(w.travFriends)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="depth" fontSize={11} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => big(v)} /><Legend verticalAlign="top" height={20} />
        <Line name="Graph DB (pointers)" dataKey="graph" stroke={C.good} isAnimationActive={false} /><Line name="SQL, index lookups" dataKey="indexed" stroke={C.accent} strokeDasharray="4 3" isAnimationActive={false} /><Line name="SQL, hash joins" dataKey="hash" stroke={C.bad} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Two-hop friendships', v:big(t2.rows) }, { k:'B-tree levels', v:`${t2.height}` }, base.bottleneck],
      note:`Graph DB use from book p.8 and [2]. Modeled reads: graph = friendships visited; indexed SQL adds ⌈log CH11.btreeFanout (users × friends)⌉ page reads per person expanded; hash joins scan all users × friends rows per hop. Users = NF_USERS (${big(NF_USERS)}). Not a benchmark. ${PIPE_NOTE}`,
    };
  }

  case 'nf-filter': {
    const keep = ALICE_FRIENDS.filter(f => !w.muted.includes(f.name) && !w.hidden.includes(f.name));
    const share = 1 - (w.mutedPct + w.hiddenPct) / 100, posts = load * NF_WRITE;
    const p = pipe(load, dead, { pushPerPost:CH11.avgFriends * share });
    return {
      capRps:p.capRps, hot:p.hot,
      panel: <div className="space-y-3">
        <div className="space-y-1 text-xs">{ALICE_FRIENDS.map(f => { const out = w.muted.includes(f.name) || w.hidden.includes(f.name);
          return <div key={f.name} className="flex flex-wrap items-center gap-4"><span className={`w-14 ${out ? 'text-muted line-through' : 'font-medium'}`}>{f.name}</span>
            <Check label={`${f.name} muted Alice`} value={w.muted.includes(f.name)} onChange={() => set('muted', flip(w.muted, f.name))} />
            <Check label={`Alice hides it from ${f.name}`} value={w.hidden.includes(f.name)} onChange={() => set('hidden', flip(w.hidden, f.name))} />
            <Mark ok={!out}>{out ? 'Skipped: no queue entry, no write' : 'Gets the post'}</Mark></div>; })}</div>
        <Row><Slider label="Friends who muted the poster" min={0} max={30} value={w.mutedPct} onChange={v => set('mutedPct', v)} show={pct(w.mutedPct, 0)} />
          <Slider label="Hidden by selective sharing" min={0} max={30} value={w.hiddenPct} onChange={v => set('hiddenPct', v)} show={pct(w.hiddenPct, 0)} /></Row>
        <Line1 tone="good">Across everyone: {ps(posts * CH11.avgFriends * (1 - share))} fewer cache writes at this traffic, {pct((1 - share) * 100, 0)} of fanout work saved.</Line1>
      </div>,
      metrics:[{ k:'Alice’s post reaches', v:`${keep.length} of ${ALICE_FRIENDS.length}` }, { k:'Writes saved', v:ps(posts * CH11.avgFriends * (1 - share)), tone:'good' }, p.bottleneck],
      note:`Settings from book p.8. Shares CH11.mutedPct and hiddenPct (assumptions). Friends' data is read in multi-gets of CH11.multiGetKeys. ${PIPE_NOTE}`,
    };
  }

  case 'nf-queue': {
    const up = alive('fw') && alive('fc') && alive('mq');
    const q = fanoutQueue(alive('fs') && alive('mq') ? load * NF_WRITE * w.burst : 0, w.qWorkers, CH11.avgFriends, up);
    const p = pipe(load, dead, { workers:w.qWorkers }), growing = q.backlog > 0;
    return {
      capRps:p.capRps, hot: growing ? ['mq', ...(p.hot ?? [])] : p.hot, overrides:{ fw:{ label:`Fanout workers ×${w.qWorkers}` } },
      panel: <div className="space-y-3">
        <Row><Slider label="Burst" min={1} max={10} value={w.burst} onChange={v => set('burst', v)} show={`${w.burst}× the posts for ${CH3.queueBurstSeconds} s`} />
          <Slider label="Fanout workers" min={1} max={20} value={w.qWorkers} onChange={v => set('qWorkers', v)} show={`${w.qWorkers}`} /></Row>
        <Line1 tone={growing ? 'bad' : 'good'}>{!up ? `Workers cannot write: the queue grows by ${ps(load * NF_WRITE * w.burst)} posts and drains when they return. Posting still succeeds.`
          : growing ? `The queue peaks near ${fmtInt(q.backlog)} posts, then drains in ${isFinite(q.drainSec) ? `${fmt(q.drainSec, 0)} s` : 'never at this worker count'}. ${q.needed} workers keep it empty.`
          : `${w.qWorkers} workers drain ${ps(q.drain)} posts against ${ps(load * NF_WRITE * w.burst)} arriving: the queue stays empty.`}</Line1>
      </div>,
      chartTitle:`Queue depth (posts): ${CH3.queueBurstSeconds} s burst, then ${CH3.afterBurstShare * 100}% of it`,
      chart: <LineChart data={q.series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit="s" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={CH3.queueBurstSeconds} stroke={C.muted} strokeDasharray="3 3" />
        <Line name={`${w.qWorkers} workers`} dataKey="chosen" stroke={growing ? C.bad : C.accent} dot={false} isAnimationActive={false} /><Line name={`${q.needed} workers (needed)`} dataKey="ideal" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Queue after burst', v:`${fmtInt(q.backlog)} posts`, tone: growing ? 'bad' : 'good' }, { k:'Drain time', v: q.backlog === 0 ? '0 s' : isFinite(q.drainSec) ? `${fmt(q.drainSec, 0)} s` : 'never', tone: growing ? 'bad' : 'good' }, p.bottleneck],
      note:`Steps 3–4 from book p.8. Queue model fanoutQueue (chapter 3): each worker handles CH11.workerWritesPerSec ÷ friends posts/s; burst CH3.queueBurstSeconds, then CH3.afterBurstShare. ${PIPE_NOTE}`,
    };
  }

  case 'nf-feedcache': {
    const add = () => { const top = w.rows[0][0] + 1; set('rows', [[top, [2, 3, 5, 6][top % 4]], ...w.rows].slice(0, 12) as [number, number][]); };
    const b = nfFeedCacheBytes(w.limit2), miss = nfMissPct(w.limit2);
    return {
      capRps:base.capRps, hot:base.hot,
      panel: <div className="space-y-3">
        <Row><Btn onClick={add}>A new post arrives</Btn><Slider label="Demo limit" min={3} max={8} value={w.demoLimit} onChange={v => set('demoLimit', v)} show={`${w.demoLimit} IDs`} /><Btn onClick={() => set('rows', ROWS0)}>Reset</Btn></Row>
        <div className="flex flex-wrap items-start gap-6"><Fig116 rows={w.rows} limit={w.demoLimit} caption={`Figure 11-6, redrawn live: the news feed cache, newest first, ${w.demoLimit} IDs kept.`} />
          <div className="max-w-sm space-y-2 text-xs">{w.rows.length > w.demoLimit && <Line1>{w.rows.length - w.demoLimit} older ID{w.rows.length - w.demoLimit > 1 ? 's' : ''} dropped past the limit. A user who scrolls that far is served from the post DB.</Line1>}
            <Line1>Only IDs: user names, text and media are added at read time (stage 17).</Line1></div></div>
        <Row><Slider label="Configurable limit" min={20} max={1000} step={10} value={w.limit2} onChange={v => set('limit2', v)} show={`${fmtInt(w.limit2)} IDs per user`} /></Row>
        <Line1 tone={miss < 1 ? 'good' : 'bad'}>{big(NF_USERS)} users × {fmtInt(w.limit2)} IDs × {CH11.feedEntryBytes} B = <b>{fmtBytes(b.ids)}</b> (whole objects: {fmtBytes(b.objects)}). Visits that scroll past the limit: <b>{miss < 0.01 ? '< 0.01%' : pct(miss, 2)}</b>.</Line1>
      </div>,
      chartTitle:'Configurable limit: cache size (GB) against visits that miss (%)',
      chart: <LineChart data={nfLimitSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="limit" fontSize={11} /><YAxis yAxisId="gb" fontSize={11} unit=" GB" /><YAxis yAxisId="miss" orientation="right" fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line yAxisId="gb" name="Cache size" dataKey="gb" stroke={C.accent} isAnimationActive={false} /><Line yAxisId="miss" name="Visits that miss" dataKey="miss" stroke={C.bad} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Feed cache', v:fmtBytes(b.ids) }, { k:'Miss rate', v: miss < 0.01 ? '< 0.01%' : pct(miss, 2), tone: miss < 1 ? 'good' : 'bad' }, base.bottleneck],
      note:'Table and limit from book p.8. Miss share = e^(−limit ÷ CH11.meanScrollPosts), an exponential scroll-depth assumption. Entry CH11.feedEntryBytes; objects CH11.postObjectBytes + userObjectBytes.',
    };
  }

  case 'nf-retrieve': {
    const r = nfRetrieve(load, w.hit, w.cdn, dead), p = pipe(load, dead, { hitPct:w.hit });
    const steps = ['1. The client sends GET /v1/me/feed.', '2. The load balancer sends it to a web server.', '3. The web server calls the news feed service.',
      '4. The news feed service gets post IDs from the news feed cache.', '5. It fetches the user and post objects from the user and post caches, and builds the hydrated feed.',
      '6. The hydrated feed returns as JSON. The client then loads images and videos from the CDN.'];
    const focus = [['u'], ['lb'], ['wa','wb','nfs'], ['fc'], ['uc','pc'], ['u','cdn']][w.retStep];
    const json = { feed:[{ post_id:9008, user:{ user_id:2, username:'bob', profile_picture:'https://cdn.example.com/u/2.jpg' }, content:'Hello', image:'https://cdn.example.com/p/9008.jpg', likes:12, liked_by_me:true }] };
    return {
      capRps:p.capRps, hot:p.hot, focus, baseMs:r.readMs,
      panel: <div className="space-y-3"><Steps steps={steps} at={w.retStep} set={k => set('retStep', k)} />
        <Row><Slider label="User and post cache hit rate" min={50} max={99.9} step={0.1} value={w.hit} onChange={v => set('hit', v)} show={pct(w.hit)} />
          <Slider label="CDN serves" min={0} max={99} value={w.cdn} onChange={v => set('cdn', v)} show={pct(w.cdn, 0)} /></Row>
        {w.retStep >= 4 && <pre className="max-w-3xl overflow-x-auto rounded border border-line bg-paper px-3 py-2 font-mono text-[11px]">{JSON.stringify(json, null, 2)}</pre>}
        <Line1 tone={r.pageDb > 0.5 ? 'bad' : 'good'}>A page needs {CH11.pageSize} posts and their authors. At {pct(w.hit)} per object, {pct(r.pageDb * 100, 0)} of pages touch a database at least once: misses compound per page. Post DB {ps(r.postDb)}, user DB {ps(r.userDb)}.</Line1>
        <Line1>Media: {ps(r.media)} requests, {ps(r.origin)} reach the origin; average media time {ms(r.mediaMs)}.</Line1>
      </div>,
      chartTitle:'Object hit rate against pages that touch a database (%)',
      chart: <LineChart data={nfHitSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="hit" fontSize={11} unit="%" /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Objects that miss" dataKey="item" stroke={C.accent} isAnimationActive={false} /><Line name="Pages that touch a DB" dataKey="page" stroke={C.bad} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Feed read', v:ms(r.readMs) }, { k:'Post DB', v:ps(r.postDb) }, { k:'Origin media', v:ps(r.origin) }, p.bottleneck],
      note:`Steps from book pp.9–10. Read = MODEL.baseLatencyMs + CH11.cacheReadMs × 2 + P(page touches DB) × CH11.dbReadMs; P = 1 − hit^(2 × CH11.pageSize). CDN CH3.cdnLatencyMs, origin CH3.originLatencyMs, CH3.mediaObjectsPerFeedRead per page. ${PIPE_NOTE}`,
    };
  }

  case 'nf-cache': {
    const layers = nfLayerLoads(load), hot = nfHotShare(w.hotPct);
    const contentDead = dead.includes('l_content');
    const p = pipe(load, contentDead ? [...dead, 'pc'] : dead.includes('l_feed') ? [...dead, 'fc'] : dead);
    return {
      capRps:p.capRps, hot:p.hot,
      panel: <div className="space-y-3"><Fig118 dead={dead} hotPct={w.hotPct} caption="Figure 11-8, redrawn: the cache tier in five layers." />
        <Row><Slider label="Hot cache holds the top" min={0.01} max={20} step={0.01} value={w.hotPct} onChange={v => set('hotPct', v)} show={pct(w.hotPct, 2)} /></Row>
        <Line1 tone="good">Popular content: the top {pct(w.hotPct, 2)} of {big(NF_CONTENT_POSTS)} posts ({big(NF_CONTENT_POSTS * w.hotPct / 100)}) serve <b>{pct(hot * 100, 0)}</b> of content reads.</Line1>
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <thead><tr className="border-b border-line text-muted"><Th>Layer</Th><Th>Reads per feed load</Th><Th>Writes per post</Th><Th>Operations</Th><Th>Nodes at {pct(MODEL.targetUtilization * 100, 0)}</Th></tr></thead>
          <tbody className="tabular-nums">{layers.map(l => <tr key={l.id} className={`border-b border-line last:border-0 ${dead.includes(l.id) ? 'text-bad' : ''}`}><Td>{l.name}</Td><Td>{l.perRead}</Td><Td>{l.perPost(CH11.avgFriends)}</Td><Td>{ps(l.ops)}</Td><Td>{dead.includes(l.id) ? 'offline' : l.nodes}</Td></tr>)}</tbody></table>
      </div>,
      chartTitle:'Share of content reads served by the hot cache (%)',
      chart: <LineChart data={nfHotSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="pct" fontSize={11} /><YAxis fontSize={11} unit="%" domain={[0, 100]} /><Tooltip {...tip} />
        <Line name="Reads served" dataKey="share" stroke={C.accent} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Hot cache serves', v:pct(hot * 100, 0), tone:'good' }, { k:'Cache operations', v:ps(layers.reduce((a, l) => a + l.ops, 0)) }, p.bottleneck],
      note:`Layers from book p.10. Hot share = H(top) ÷ H(N), Zipf exponent 1 over N = DAU × posts × CH11.hotDays posts (assumption). Each node CH3.cacheOpsPerNode. ${PIPE_NOTE}`,
    };
  }

  case 'nf-db': {
    const promoted = !alive('pdb') && w.replicas > 0;
    // A failed primary is replaced by a promoted replica; with no replica, writes stop.
    const d = nfDb({ load, hitPct:CH11.hitPct, shards:w.shards, replicas:w.replicas - (promoted ? 1 : 0), model:w.model, lagMs:w.lag, deadPrimary:!alive('pdb') && !promoted, deadReplica:dead.includes('r1') });
    const cap = Math.min(['wa', 'wb'].filter(alive).length * NF_WEB_GROUP_CAP, d.cap);
    const hide = ['r1', 'r2', 'r3'].slice(w.replicas);
    return {
      capRps:cap, hide, hot:[...(d.primaryUtil > 1 ? ['pdb'] : []), ...(d.replicaUtil > 1 ? ['r1', 'r2', 'r3'] : [])],
      overrides:{ pdb:{ label: promoted ? `Promoted replica · primary ×${w.shards}` : `Primary · writes ×${w.shards} shard${w.shards > 1 ? 's' : ''}` },
        ...Object.fromEntries(['r1', 'r2', 'r3'].map((r, k) => [r, { label:`Read replica ${k + 1}${w.shards > 1 ? ` ×${w.shards}` : ''}` }])) },
      kill:{ pdb:[!promoted, promoted ? 'The primary failed: a replica is promoted. Writes pause for the failover, then continue with one replica fewer.' : 'No replica to promote: no write can be accepted.'],
        ...(w.replicas > 0 ? { r1:[false, w.replicas > 1 ? 'The other replicas take its reads.' : 'No replica left: reads move to the primary.'] as [boolean, string] } : {}) },
      panel: <div className="space-y-3">
        <Row><Slider label="Shards" min={1} max={8} value={w.shards} onChange={v => set('shards', v)} show={`${w.shards}`} />
          <Slider label="Read replicas per shard" min={0} max={3} value={w.replicas} onChange={v => set('replicas', v)} show={`${w.replicas}`} />
          <Slider label="Replication lag" min={0} max={3000} step={50} value={w.lag} onChange={v => set('lag', v)} show={`${fmtInt(w.lag)} ms`} /></Row>
        <Row><Seg label="Consistency" value={w.model} options={[{ v:'strong' as const, t:'Strong: read the primary' }, { v:'eventual' as const, t:'Eventual: read replicas' }, { v:'ryw' as const, t:'Read your writes' }]} onChange={v => set('model', v)} /></Row>
        <table className="w-full max-w-2xl border border-line text-left text-xs"><tbody className="tabular-nums">
          <tr className="border-b border-line"><Td>Primaries ({w.shards})</Td><Td>{ps(d.onPrimary)} of {ps(d.primaryCap)}</Td><Td><Mark ok={d.primaryUtil <= 1}>{pct(d.primaryUtil * 100, 0)}</Mark></Td></tr>
          <tr><Td>Replicas ({w.shards * Math.max(0, w.replicas - (dead.includes('r1') ? 1 : 0))})</Td><Td>{ps(d.onReplicas)} of {ps(d.replicaCap)}</Td><Td>{d.onReplicas > 0 ? <Mark ok={d.replicaUtil <= 1}>{pct(d.replicaUtil * 100, 0)}</Mark> : '–'}</Td></tr></tbody></table>
        <Line1 tone={d.ownPostMissing ? 'bad' : 'good'}>{w.model === 'strong' || w.replicas === 0 ? 'Every read sees every write, but the primaries carry all reads.'
          : d.ownPostMissing ? `With ${fmtInt(w.lag)} ms of lag, an author who reloads within ${fmtInt(CH11.authorReloadMs)} ms does not see the post just written. Use read-your-writes.`
          : w.model === 'ryw' ? 'The author’s next load reads the primary, so their post is always there. Everyone else reads replicas.'
          : `Lag is shorter than a reload: authors see their posts. ${pct(d.staleFriendPct, 2)} of feed loads miss a friend’s post written in the last ${fmtInt(w.lag)} ms.`}</Line1>
        <Line1>SQL suits users and friendships with joins and transactions; posts, feeds and counters are simple key lookups that NoSQL stores scale out easily.</Line1>
      </div>,
      chartTitle:'Cost to serve the peak by DAU: scale up against scale out',
      chart: <LineChart data={nfScaleSeries(CH11.hitPct)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="dau" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Scale up (ends at the biggest machine)" dataKey="up" stroke={C.bad} connectNulls={false} isAnimationActive={false} /><Line name="Scale out (nodes)" dataKey="out" stroke={C.good} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'DB capacity', v:ps(d.cap) }, { k:'Primary', v:pct(d.primaryUtil * 100, 0), tone:d.primaryUtil > 1 ? 'bad' : 'good' }],
      note:'Talking points from book p.11. Each node MODEL.dbQpsPerNode; reads = feed loads × CH11.pageSize × (1 − CH11.hitPct). Scale-up cost = nodes^MODEL.scaleUpCostExponent up to MODEL.maxScaleUpFactor (chapter 1). Lag CH11.lagMs, reload CH11.authorReloadMs (assumptions).',
    };
  }

  case 'nf-other': {
    const dcs = (w.twoDc ? ['dc1', 'dc2'] : ['dc1']).filter(alive);
    const cap = dcs.length * base.capRps;
    const day = nfDiurnal(load, cap), peak = day.reduce((a, x) => x.qps > a.qps ? x : a);
    const postMs = MODEL.baseLatencyMs + (w.queueOn ? CH11.cacheReadMs : nfFanoutSec(CH11.avgFriends) * 1000 + CH11.avgFriends * CH11.cacheReadMs / CH11.multiGetKeys);
    const lostSessions = !w.stateless && dead.some(d => d === 'dc1' || d === 'dc2') ? 'Users of that data center are signed out' : 'none';
    return {
      capRps:cap, hide: w.twoDc ? undefined : ['dc2'],
      kill:{ dc1:[!w.twoDc, w.twoDc ? (w.stateless ? 'GeoDNS sends everyone to data center 2. Sessions survive: state is in a shared store.' : 'GeoDNS sends everyone to data center 2, but sessions lived on its servers: those users must sign in again.') : 'The only data center is down: outage. Add a second one.'],
        ...(w.twoDc ? { dc2:[false, 'GeoDNS sends everyone to data center 1.'] as [boolean, string] } : {}), mon:[false, 'The system runs, but nobody sees the peak coming.'] },
      panel: <div className="space-y-3">
        <Row><Check label="Stateless web tier" value={w.stateless} onChange={v => set('stateless', v)} /><Check label="Two data centers" value={w.twoDc} onChange={v => set('twoDc', v)} />
          <Check label="Message queue between post and fanout" value={w.queueOn} onChange={v => set('queueOn', v)} /></Row>
        <Line1 tone={w.queueOn ? 'good' : 'bad'}>Posting returns in {ms(postMs)} {w.queueOn ? '(enqueue and go)' : `(the request waits for ${CH11.avgFriends} fanout writes)`}.</Line1>
        <Line1 tone={peak.ms !== null && peak.ms < 200 ? 'good' : 'bad'}>Monitor: peak {ps(peak.qps)} at {peak.h}:00 against {ps(cap)} capacity; feed refresh at peak {peak.ms !== null ? ms(peak.ms) : 'n/a'}. The traffic slider sets the peak; the average is half of it.</Line1>
      </div>,
      chartTitle:'A day of traffic (req/s) against capacity',
      chart: <LineChart data={day}><CartesianGrid stroke={C.grid} /><XAxis dataKey="h" fontSize={11} unit="h" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="QPS" dataKey="qps" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Capacity" dataKey="cap" stroke={C.bad} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Peak QPS', v:ps(peak.qps) }, { k:'Refresh latency at peak', v:peak.ms !== null ? ms(peak.ms) : 'n/a', tone:peak.ms !== null && peak.ms < 200 ? 'good' : 'bad' }, { k:'Sessions lost', v:lostSessions, tone:lostSessions === 'none' ? 'good' : 'bad' }],
      note:`Talking points from book p.11. Each data center runs the full tier model (nfPipeline). Day shape nfDiurnal: average = peak ÷ MODEL.peakFactor. Synchronous post = MODEL.baseLatencyMs + nfFanoutSec. ${PIPE_NOTE}`,
    };
  }

  case 'nf-recap': {
    const r = nfRetrieve(NF_PEAK, CH11.hitPct, CH11.cdnPct), h = nfHybrid(CH11.celebAbove, NF_PEAK), e = nfEstimate(NF_EST_DEFAULTS);
    const read = roundMs(latencyMs(NF_PEAK, base.capRps, r.readMs));
    const checks: [string, boolean, string][] = [
      ['Web and mobile clients', true, 'one HTTP API: POST and GET /v1/me/feed'],
      ['Publish a post', true, 'post service, post cache, post DB'],
      ['See friends’ posts, newest first', true, 'IDs appended to the news feed cache in order'],
      ['10 million DAU', base.capRps > NF_PEAK, `${ps(base.capRps)} capacity against a ${ps(NF_PEAK)} peak`],
      ['Fast feed loads', read < 200, `${ms(read)} at the book’s peak, modeled`],
      ['Up to 5,000 friends', h.worstFanoutSec < 1, `hybrid: slowest push ${ms(h.worstFanoutSec * 1000)}; celebrities pulled`],
      ['Images and videos', true, `CDN serves ${pct(CH11.cdnPct, 0)} of media`],
      ['Only signed-in users post, no spam', true, 'auth_token and a per-user rate limit'],
      ['Feed cache fits in memory', true, `${fmtBytes(e.feedCacheBytes)} of IDs, ${e.feedCacheNodes} nodes`],
    ];
    return {
      capRps:base.capRps, hot:base.hot,
      panel: <table className="w-full max-w-3xl border border-line text-left text-xs">
        <caption className="pb-1 text-left text-muted">The book’s requirements, checked against this design</caption>
        <tbody>{checks.map(([k, ok, why]) => <tr key={k} className="border-b border-line last:border-0"><Td>{k}</Td><Td><Mark ok={ok} /></Td><Td cls="text-muted">{why}</Td></tr>)}</tbody></table>,
      metrics:[{ k:'Requirements met', v:`${checks.filter(c => c[1]).length} of ${checks.length}`, tone: checks.every(c => c[1]) ? 'good' : 'bad' }, base.bottleneck],
      note:`Requirements from book p.2. ${PIPE_NOTE}`,
    };
  }

  default: return null;
  }
}
