'use client';
// Chapter 12 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine, Cell } from 'recharts';
import type { Extra } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import {
  MODEL, CH7, CH12, CH12_PEAK, CH12_SERVERS, CH12_FLEET_CAP, CH12_DELIVERY_MS, msgRowBytes, type ChatEstInput, CHAT_EST_DEFAULTS, chatEstimate, chatServerSeries,
  transport, transportSeries, TRANSPORT_STOPS, roundRobinMiss, httpSend, httpSendSeries, WS_GUID, wsAccept, connMemoryGB, connMemorySeries,
  historyRead, historySeries, type IdGen, idCapacity, idSeries, CHAT_REGIONS, regionRtt, type ChatSrv, pickServer, deliverySteps, queueBacklog, groupFanout, groupSeries, inboxSeries,
  COMMUTE_GAPS, presenceFlips, heartbeatSeries, presenceServers, presenceFanout, fanoutSeries, failover, failoverSeries, backoff, mediaLoad, cacheTransfer, bootMs,
  snowCompose, hash32, parallel, ninesOf, fmt, fmtInt, fmtBytes, fmtDuration,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf', ink:'#1f2a37' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

type Talk = 'media'|'e2e'|'cache'|'load';
type Req = 'login'|'profile'|'group'|'send'|'push';
type Row12 = { id:number; from:number; to:number; text:string; at:number };
type GRow = { ch:number; id:number; user:number; text:string };
type SyncMsg = { id:number; to:'A'|'B'; text:string };
export type W12 = {
  appKind:'one'|'office'|'game'; asked:number[]; est:ChatEstInput;
  rOnline:boolean; rHeld:number; rDelivered:number; rLog:string;
  gapS:number; keep:boolean; pollStop:number; lpStop:number; lpN:number; lpSent:number;
  wsKey:string; port:number; firewall:boolean; sendWs:boolean; req:Req;
  single:boolean; usersM:number; connKB:number; comp:string; monthStop:number;
  rows:Row12[]; draft:string; clock:number; gRows:GRow[]; gCh:number; parts:number;
  idGen:IdGen; idNodes:number; region:number; srv:ChatSrv[]; lastPick:string;
  bOnline:boolean; fStep:number; outageS:number; drainX:number;
  sMsgs:SyncMsg[]; phone:number; laptop:number; phoneUp:boolean; laptopUp:boolean; sLog:string;
  members:number; inbox:{ from:string; seq:number; text:string }[]; convs:number;
  aOnline:boolean; aLast:number; pLog:string; hbS:number; hbX:number;
  friends:number; aStatus:boolean; events:number; bigStop:number;
  talk:Talk; photoPct:number; compress:boolean; newPerOpen:number; edge:boolean; e2e:boolean;
  jitterStop:number; tries:number; resent:boolean;
};
/** Logical clock origin for the sandbox: fixed, so server and browser render the same text. */
const T0 = Date.UTC(2026, 11, 8, 9, 0, 0);
const clockText = (ms:number) => new Date(T0 + ms).toISOString().replace('T', ' ').replace('Z', '').slice(11, 23);
const isoText = (s:number) => new Date(T0 + s * 1000).toISOString().replace('.000', '');
const SRV0: ChatSrv[] = [{ id:'1', region:0, util:0.3, up:true }, { id:'2', region:0, util:0.55, up:true }, { id:'3', region:1, util:0.4, up:true },
  { id:'4', region:1, util:0.7, up:true }, { id:'5', region:2, util:0.2, up:true }, { id:'6', region:2, util:0.45, up:true }];
const SYNC0: SyncMsg[] = [{ id:653, to:'A', text:'See you at 6?' }, { id:690, to:'B', text:'Lunch?' }, { id:700, to:'A', text:'Running late' }, { id:761, to:'A', text:'Table for 4' },
  { id:810, to:'B', text:'Sure' }, { id:842, to:'A', text:'Here now' }];
const MEMBER_STOPS = [3, 5, 10, 20, 50, 100, 200, 500, 1000, 5000];
const BIG_STOPS = [4, 10, 100, 500, 1000, 10_000, 100_000];
const MONTH_STOPS = [0.1, 0.25, 0.5, 1, 3, 6, 12, 24, 36, 60];
const JITTER_STOPS = [0, 5, 10, 30, 60, 120, 300];
export const W12_0: W12 = {
  appKind:'one', asked:[], est:CHAT_EST_DEFAULTS,
  rOnline:true, rHeld:0, rDelivered:0, rLog:'',
  gapS:20, keep:true, pollStop:TRANSPORT_STOPS.indexOf(5), lpStop:TRANSPORT_STOPS.indexOf(30), lpN:3, lpSent:0,
  wsKey:'dGhlIHNhbXBsZSBub25jZQ==', port:443, firewall:true, sendWs:true, req:'login',
  single:true, usersM:1, connKB:CH12.connKB, comp:'chat', monthStop:MONTH_STOPS.indexOf(12),
  rows:[{ id:1, from:11, to:22, text:'Hi!', at:0 }, { id:2, from:22, to:11, text:'Hey, how are you?', at:1840 }, { id:3, from:11, to:22, text:'Good. Coffee later?', at:5120 }],
  draft:'Sounds great', clock:9000,
  gRows:[{ ch:7, id:1, user:11, text:'Welcome to the group' }, { ch:7, id:2, user:22, text:'Thanks!' }, { ch:12, id:1, user:33, text:'Release at 5' }], gCh:7, parts:3,
  idGen:'local', idNodes:Math.ceil(CH12_PEAK / (MODEL.dbQpsPerNode * MODEL.targetUtilization)), region:1, srv:SRV0, lastPick:'',
  bOnline:true, fStep:0, outageS:60, drainX:1.5,
  sMsgs:SYNC0, phone:CH12.phoneMaxId, laptop:CH12.laptopMaxId, phoneUp:false, laptopUp:true, sLog:'',
  members:MEMBER_STOPS.indexOf(CH12.groupDefault), inbox:[], convs:10,
  aOnline:false, aLast:0, pLog:'', hbS:CH12.heartbeatS, hbX:CH12.offlineAfterS,
  friends:3, aStatus:true, events:0, bigStop:BIG_STOPS.indexOf(100_000),
  talk:'media', photoPct:CH12.photoPct, compress:true, newPerOpen:5, edge:true, e2e:false,
  jitterStop:JITTER_STOPS.indexOf(30), tries:4, resent:false,
};

type Set = <K extends keyof W12>(k:K, v:W12[K]) => void;
type Args = { extra:Extra; w:W12; set:Set; dead:string[]; load:number };

// ---------- Small UI primitives, styled like the chapter 2–9 controls ----------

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
const Tbl = ({ caption, head, rows }: { caption?:string; head:string[]; rows:ReactNode[][] }) =>
  <table className="w-full max-w-3xl border border-line text-left text-xs">{caption && <caption className="pb-1 text-left text-muted">{caption}</caption>}
    <thead><tr className="border-b border-line text-muted">{head.map(h => <Th key={h}>{h}</Th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{r.map((c, j) => <Td key={j} cls={j > 0 ? 'tabular-nums' : ''}>{c}</Td>)}</tr>)}</tbody></table>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const kfmt = (v:number) => v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : `${fmt(v, 2)}`;
const big = (v:number) => v >= 1e9 ? `${fmt(v / 1e9, 1)} billion` : v >= 1e6 ? `${fmt(v / 1e6, 1)} million` : fmtInt(v);
const ps = (v:number) => `${fmtInt(v)}/s`;
const ms = (v:number) => v >= 1000 ? `${fmt(v / 1000, 2)} s` : `${fmt(v, 1)} ms`;
const FLEET_NOTE = `Chat servers: ${CH12_SERVERS} × CH12.msgsPerServer (${fmtInt(CH12.msgsPerServer)} messages/s, an assumption) = ${fmtInt(CH12_FLEET_CAP)} messages/s, sized for the ${fmtInt(CH12_PEAK)}/s peak and 1M connections (CH12.connsPerServer) at MODEL.targetUtilization. Base latency: one delivery, ${fmt(CH12_DELIVERY_MS, 1)} ms (2 × CH12.oneWayMs + 3 data-center round trips).`;
const std = { baseMs:CH12_DELIVERY_MS };
/** Messages each online user receives per second at this traffic. */
const perUser = (load:number) => load / CH12.concurrent;

// ---------- Sequence diagrams (the book's client/server timelines), drawn as SVG ----------

type Tone = 'ink'|'good'|'bad'|'accent'|'muted';
const TONE: Record<Tone, string> = { ink:C.ink, good:C.good, bad:C.bad, accent:C.accent, muted:C.muted };
type SeqRow =
  | { k:'msg'; dir:'cs'|'sc'|'both'; label?:string; tone?:Tone; dashed?:boolean; left?:string; leftBox?:boolean; right?:string; dot?:'good'|'bad'; slant?:boolean }
  | { k:'close' }
  | { k:'gap'; h:number; left?:string; right?:string }
  | { k:'mark'; right:string; dot:'good'|'bad' };
function SeqDiagram({ rows, caption, a = 'Client', b = 'Server' }: { rows:SeqRow[]; caption:string; a?:string; b?:string }) {
  const W = 660, xa = 180, xb = 430, out:ReactNode[] = [];
  let y = 46;
  rows.forEach((r, i) => {
    if (r.k === 'gap') {
      const y0 = y; y += r.h;
      if (r.left) out.push(<text key={i} x={xa - 12} y={(y0 + y) / 2 + 4} textAnchor="end" fontSize={11} fill={C.muted}>{r.left}</text>);
      if (r.right) out.push(<text key={`${i}r`} x={xb + 12} y={(y0 + y) / 2 + 4} fontSize={11} fill={C.muted}>{r.right}</text>);
      return;
    }
    if (r.k === 'close') {
      y += 18;
      out.push(<g key={i}><line x1={xa} x2={xb} y1={y} y2={y} stroke={C.soft} strokeDasharray="3 3" /><rect x={(xa + xb) / 2 - 54} y={y - 7} width={108} height={14} fill="#fff" />
        <text x={(xa + xb) / 2} y={y + 4} textAnchor="middle" fontSize={10} fill={C.muted}>connection closed</text></g>);
      y += 4; return;
    }
    if (r.k === 'mark') {
      y += 30;
      out.push(<g key={i}><circle cx={xb + 18} cy={y - 4} r={6} fill={TONE[r.dot]} /><text x={xb + 30} y={y} fontSize={11} fill={C.ink}>{r.right}</text></g>);
      return;
    }
    y += 32;
    const tone = r.tone ?? 'ink', dy = r.slant ? 22 : 0, [x1, x2] = r.dir === 'sc' ? [xb, xa] : [xa, xb];
    out.push(<g key={i}>
      <line x1={x1} y1={y} x2={x2} y2={y + dy} stroke={TONE[tone]} strokeWidth={1.6} strokeDasharray={r.dashed ? '6 4' : undefined}
        markerEnd={`url(#seq-${tone})`} markerStart={r.dir === 'both' ? `url(#seq-${tone})` : undefined} />
      {r.label && <text x={(xa + xb) / 2} y={y + dy / 2 - 7} textAnchor="middle" fontSize={11} fill={C.ink}>{r.label}</text>}
      {r.left && (r.leftBox
        ? <g><rect x={xa - 82} y={y - 11} width={66} height={20} rx={4} fill="#fff" stroke={C.ink} /><text x={xa - 49} y={y + 3} textAnchor="middle" fontSize={11} fill={C.ink}>{r.left}</text></g>
        : <text x={xa - 12} y={y + 4} textAnchor="end" fontSize={11} fill={C.ink}>{r.left}</text>)}
      {r.right && <>{r.dot && <circle cx={xb + 18} cy={y + dy} r={6} fill={TONE[r.dot]} />}<text x={xb + (r.dot ? 30 : 12)} y={y + dy + 4} fontSize={11} fill={C.ink}>{r.right}</text></>}
    </g>);
    y += dy;
  });
  const H = y + 26;
  return (
    <figure className="max-w-2xl">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={caption}>
        <defs>{(Object.keys(TONE) as Tone[]).map(k => <marker key={k} id={`seq-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill={TONE[k]} /></marker>)}</defs>
        {[{ x:xa, t:a }, { x:xb, t:b }].map(l => <g key={l.t}><rect x={l.x - 45} y={4} width={90} height={26} rx={5} fill="#fff" stroke={C.accent} />
          <text x={l.x} y={21} textAnchor="middle" fontSize={12} fill={C.ink}>{l.t}</text><line x1={l.x} x2={l.x} y1={30} y2={H - 6} stroke={C.accent} strokeWidth={1.4} /></g>)}
        {out}
      </svg>
      <figcaption className="text-xs text-muted">{caption}</figcaption>
    </figure>);
}
/** Fixed uniform draws, so the diagrams repeat run to run. Arrival gaps are exponential with rate r (messages at random). */
const U = [0.57, 0.3, 0.8, 0.45, 0.66, 0.2, 0.9, 0.5, 0.35, 0.75, 0.6, 0.4];
const arrivals = (r:number) => { let t = 0; return U.map(u => (t += -Math.log(u) / Math.max(r, 1e-6))); };

/** A database table drawn the way the book draws its schemas: name bar, then column and type. */
function SchemaFig({ name, cols, caption }: { name:string; cols:{ c:string; t:string; key?:boolean }[]; caption:string }) {
  return <figure className="w-64 text-xs"><div className="rounded-t bg-accent px-3 py-1.5 font-serif text-base text-white">{name}</div>
    <table className="w-full border border-t-0 border-line bg-paper"><tbody>{cols.map(c => <tr key={c.c} className="border-b border-line last:border-0">
      <td className={`px-3 py-1 font-mono ${c.key ? 'font-semibold text-ink' : 'text-muted'}`}>{c.c}</td><td className={`px-3 py-1 text-right font-mono ${c.key ? 'font-semibold' : ''} text-muted`}>{c.t}</td></tr>)}</tbody></table>
    <figcaption className="mt-1 text-muted">{caption}</figcaption></figure>;
}

const KINDS = {
  one:{ t:'One-on-one', apps:'Facebook Messenger, WeChat, WhatsApp', ids:['messenger', 'wechat', 'whatsapp'], must:'Low delivery latency between two people, and history on every device. This chapter’s case.' },
  office:{ t:'Office group chat', apps:'Slack (not in the figure)', ids:[] as string[], must:'Group channels first: many members, search over history, threads.' },
  game:{ t:'Game chat', apps:'Discord', ids:['discord'], must:'Large groups and low voice chat latency.' },
};
/** Book p.2: the clarifying questions and their answers. */
const QA = [
  { q:'What kind of chat app shall we design? 1 on 1 or group based?', a:'Both 1 on 1 and group chat.' },
  { q:'Is this a mobile app, a web app, or both?', a:'Both.' },
  { q:'What is the scale: a startup app or massive scale?', a:'50 million daily active users (DAU).' },
  { q:'For group chat, what is the group member limit?', a:'A maximum of 100 people.' },
  { q:'What features are important? Can it support attachments?', a:'1 on 1 chat, group chat, online indicator. Text messages only.' },
  { q:'Is there a message size limit?', a:'Text shorter than 100,000 characters.' },
  { q:'Is end-to-end encryption required?', a:'Not for now; discuss it if time allows.' },
  { q:'How long shall we store the chat history?', a:'Forever.' },
];
const REQS = ['One-on-one and group chat', 'Mobile and web clients', '50 million DAU', 'Groups of up to 100', 'Online indicator; text only', 'Messages under 100,000 characters', 'No end-to-end encryption (for now)', 'History kept forever'];
const ROUTES: Record<Req, { t:string; path:string[]; cat:string; proto:string; why:string }> = {
  login:{ t:'Log in', path:['user', 'lb', 'auth', 'sd'], cat:'Stateless', proto:'HTTP', why:'Authentication checks the user, then service discovery returns chat server host names.' },
  profile:{ t:'Change profile', path:['user', 'lb', 'profile'], cat:'Stateless', proto:'HTTP', why:'An ordinary request and response; any server behind the load balancer can answer.' },
  group:{ t:'Create a group', path:['user', 'lb', 'groupm'], cat:'Stateless', proto:'HTTP', why:'Group management stores members; nothing needs a live connection.' },
  send:{ t:'Send a message', path:['u1', 'chat', 'u2'], cat:'Stateful', proto:'WebSocket', why:'Both users hold a connection to a chat server, which relays the message at once.' },
  push:{ t:'Notify an offline user', path:['chat', 'push'], cat:'Third party', proto:'The push provider’s API', why:'The app is not running, so only the phone platform’s push service can wake it.' },
};
const HLD_COMPS: Record<string, [string, string]> = {
  chat:['Chat servers', 'Send and receive messages over WebSocket.'], pres:['Presence servers', 'Manage online and offline status; receive heartbeats.'],
  api:['API servers', 'Login, signup, profile changes and everything else over HTTP.'], notif:['Notification servers', 'Send push notifications to offline users.'],
  kv:['KV stores', 'Keep chat history; offline users catch up from here.'], lb:['Load balancer', 'Routes HTTP requests to API servers by path.'],
};
/** Book p.12 approaches, scored on its two requirements and on what it takes to run. */
const ID_ROWS: Record<IdGen, { t:string; unique:string; sorted:string; nosql:boolean; note:string }> = {
  auto:{ t:'auto_increment (MySQL)', unique:'Everywhere', sorted:'Yes', nosql:false, note:'One counter on one database: every message in the system waits on it.' },
  snow:{ t:'Snowflake, 64-bit [6]', unique:'Everywhere', sorted:'By millisecond', nosql:true, note:'Needs synchronized clocks and machine IDs (chapter 7). Same-millisecond IDs sort by machine, not by true order.' },
  local:{ t:'Local sequence per channel', unique:'Within a channel', sorted:'Yes, within the channel', nosql:true, note:'One small counter per channel, kept with the channel’s partition. Pair it with channel_id.' },
};
const ID_SENDS = [{ srv:1, ch:'A', dt:0 }, { srv:2, ch:'A', dt:0 }, { srv:1, ch:'B', dt:1 }, { srv:2, ch:'A', dt:3 }, { srv:2, ch:'B', dt:3 }, { srv:1, ch:'A', dt:5 }];

// ---------- The widgets ----------

export function chapter12Sandbox({ extra, w, set, dead, load }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);
  const r = perUser(load);

  switch (extra) {
  case 'cs-apps': {
    const k = KINDS[w.appKind];
    return {
      ...std, focus:[...k.ids, 'chat'],
      panel: <div className="space-y-3">
        <Row><Seg label="Kind of chat app" value={w.appKind} options={(Object.keys(KINDS) as (keyof typeof KINDS)[]).map(v => ({ v, t:KINDS[v].t }))} onChange={v => set('appKind', v)} /></Row>
        <Line1><b>{k.apps}.</b> {k.must}</Line1>
        <Line1>Scale check: Messenger and WhatsApp together process {big(CH12.industryMsgsPerDay)} messages a day [2]. This chapter’s design assumes {big(CH12.dau * CH12.msgsPerUserPerDay)} a day, about {fmt(CH12.dau * CH12.msgsPerUserPerDay / CH12.industryMsgsPerDay * 100, 1)}% of that.</Line1>
      </div>,
      metrics:[{ k:'Messages a day [2]', v:big(CH12.industryMsgsPerDay) }, { k:'This design', v:`${big(CH12.dau * CH12.msgsPerUserPerDay)} a day` }],
      note:`App names only; logos are not reproduced. Industry volume CH12.industryMsgsPerDay [2]; this design’s volume uses CH12.msgsPerUserPerDay (assumption). ${FLEET_NOTE}`,
    };
  }

  case 'cs-scope': {
    const known = w.asked.length;
    return {
      ...std,
      panel: <div className="space-y-3">
        <div className="space-y-2">{QA.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2">
            <Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div className="min-w-0">{x.q} {on ? <b>{x.a}</b> : <span className="text-muted">Not asked yet.</span>}</div></div>; })}</div>
        <Tbl caption="Requirements found so far" head={['Requirement']} rows={REQS.map((q, k) => [w.asked.includes(k) ? q : <span className="text-muted">Unknown: ask, or write an assumption</span>])} />
      </div>,
      metrics:[{ k:'Requirements known', v:`${known} of ${QA.length}`, tone: known === QA.length ? 'good' : undefined }],
      note:`Questions and answers from book p.2. ${FLEET_NOTE}`,
    };
  }

  case 'cs-estimate': {
    const x = chatEstimate(w.est), setE = <K extends keyof ChatEstInput>(k:K, v:ChatEstInput[K]) => set('est', { ...w.est, [k]:v });
    const rows: [string, string, string][] = [
      ['Concurrent users', '1M (p.8)', big(x.concurrent)], ['Memory for connections', '≈ 10 GB (p.8)', fmtBytes(x.connBytes)],
      ['Messages per day', '–', big(x.perDay)], ['Messages per second (average · peak)', '–', `${fmtInt(x.qps)} · ${fmtInt(x.peak)}`],
      ['Bytes per message row', '–', `${x.rowBytes} (32 + ${w.est.chars})`], ['Storage per day · per year', '–', `${fmtBytes(x.dayBytes)} · ${fmtBytes(x.yearBytes)}`],
      [`Storage after ${w.est.years} years (kept forever)`, '–', fmtBytes(x.totalBytes)],
      ['Chat servers: for connections · for messages', '–', `${x.byConn} · ${x.byMsg}`]];
    return {
      ...std, syncLoad:Math.round(x.peak), overrides:{ chat:{ cap:x.servers * CH12.msgsPerServer, label:`Chat servers (×${x.servers})` }, users:{ label:`${big(x.concurrent)} concurrent users` } },
      edges:[{ id:'users-chat', source:'users', target:'chat', label:`${kfmt(x.peak)} messages/s at peak` }, { id:'chat-kv', source:'chat', target:'kv', label:`${fmtBytes(x.dayBytes)}/day` }],
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Daily active users" min={1} max={500} value={w.est.dauM} onChange={v => setE('dauM', v)} show={`${w.est.dauM} million`} />
          <Slider label="Messages per user per day" min={1} max={200} value={w.est.msgs} onChange={v => setE('msgs', v)} show={`${w.est.msgs}`} />
          <Slider label="Average characters" min={10} max={1000} step={10} value={w.est.chars} onChange={v => setE('chars', v)} show={`${w.est.chars}`} />
          <Slider label="Online at once" min={0.5} max={20} step={0.5} value={w.est.concPct} onChange={v => setE('concPct', v)} show={`${fmt(w.est.concPct)}% of DAU`} />
          <Slider label="Memory per connection" min={1} max={100} value={w.est.connKB} onChange={v => setE('connKB', v)} show={`${w.est.connKB} KB`} />
          <Slider label="Peak factor" min={1} max={4} step={0.5} value={w.est.peakX} onChange={v => setE('peakX', v)} show={`${w.est.peakX}×`} />
          <Slider label="Years of history" min={1} max={10} value={w.est.years} onChange={v => setE('years', v)} show={`${w.est.years}`} />
          <Btn onClick={() => set('est', CHAT_EST_DEFAULTS)}>Book values</Btn>
        </Row>
        <Tbl head={['Quantity', 'Book', 'Computed from the sliders']} rows={rows.map(([k, b, v]) => [k, b, <b key={k}>{v}</b>])} />
        <Line1 tone={x.bound === 'connections' ? undefined : 'bad'}>The fleet is sized by <b>{x.bound}</b>: {x.servers} servers at {fmt(MODEL.targetUtilization * 100, 0)}% load. Memory for connections ({fmtBytes(x.connBytes)}) is never the problem; how many connections and messages one server can serve is.</Line1>
      </div>,
      chartTitle:'Chat servers needed against daily active users (millions)',
      chart: <LineChart data={chatServerSeries(w.est)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="dau" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.est.dauM} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="For connections" dataKey="conn" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="For messages" dataKey="msg" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Peak', v:`${fmtInt(x.peak)} messages/s` }, { k:'Connection memory', v:fmtBytes(x.connBytes) }, { k:'Storage per year', v:fmtBytes(x.yearBytes) }],
      note:'Book inputs: CH12.dau (p.2), CH12.concurrent and CH12.connKB (p.8), MODEL.peakFactor (ch. 2). Assumptions: CH12.msgsPerUserPerDay, avgChars, connsPerServer, msgsPerServer. Row size from the table columns (msgRowBytes). Years use 365 days.',
    };
  }

  case 'cs-relay': {
    const up = alive('chat');
    const send = () => {
      if (!up) { set('rLog', 'The chat service is down: the message was not accepted. Retry when it returns.'); return; }
      if (w.rOnline) { set('rDelivered', w.rDelivered + 1); set('rLog', `Stored, then relayed to the receiver in about ${fmt(CH12_DELIVERY_MS, 0)} ms.`); }
      else { set('rHeld', w.rHeld + 1); set('rLog', `Stored and held: the receiver is offline. ${w.rHeld + 1} waiting.`); }
    };
    const online = (v:boolean) => { set('rOnline', v); if (v && w.rHeld) { set('rDelivered', w.rDelivered + w.rHeld); set('rLog', `The receiver came online: ${w.rHeld} held message${w.rHeld > 1 ? 's' : ''} delivered in order.`); set('rHeld', 0); } };
    return {
      ...std, overrides:{ receiver:{ label: w.rOnline ? 'receiver (online)' : 'receiver (offline)' } },
      edges:[{ id:'sender-chat', source:'sender', target:'chat', label:'message' }, { id:'chat-receiver', source:'chat', target:'receiver', label: w.rOnline ? 'message' : `held (${w.rHeld})` }],
      panel: <div className="space-y-3">
        <Row><Btn onClick={send}>Send a message</Btn><Check label="Receiver online" value={w.rOnline} onChange={online} /></Row>
        <Line1 tone={w.rLog.startsWith('The chat service') ? 'bad' : undefined}>{w.rLog || 'Press “Send a message”. Then take the receiver offline and send again.'}</Line1>
        <Tbl head={['Chat service job', 'What it did']} rows={[['Receive messages from clients', `${w.rDelivered + w.rHeld} received`], ['Find recipients and relay', `${w.rDelivered} delivered`], ['Hold for offline recipients', `${w.rHeld} held`]]} />
      </div>,
      metrics:[{ k:'Held on server', v:`${w.rHeld}`, tone: w.rHeld ? 'bad' : undefined }, { k:'Delivered', v:`${w.rDelivered}` }],
      note:FLEET_NOTE,
    };
  }

  case 'cs-http': {
    const s = httpSend(w.gapS, w.keep), noKeep = httpSend(w.gapS, false);
    return {
      baseMs:s.ms, capRps:CH12_FLEET_CAP,
      edges:[{ id:'sender-chat', source:'sender', target:'chat', label: w.keep ? 'HTTP, keep-alive' : 'HTTP, new connection each time' }, { id:'chat-receiver', source:'chat', target:'receiver', label:'? (server cannot start a request)' }],
      panel: <div className="space-y-3">
        <Row><Check label="Keep-alive" value={w.keep} onChange={v => set('keep', v)} /><Slider label="Time between messages" min={1} max={120} value={w.gapS} onChange={v => set('gapS', v)} show={`${w.gapS} s`} /></Row>
        <Line1 tone={s.reuse ? 'good' : 'bad'}>{s.reuse ? <>The connection is reused: one round trip, <b>{ms(s.ms)}</b>, to send.</> : <>A new connection first: TCP and TLS handshakes ({CH12.handshakeRtts} round trips) plus the request, <b>{ms(s.ms)}</b>.{w.keep ? ` The gap is longer than the ${CH12.keepAliveIdleS} s idle limit, so keep-alive has already closed it.` : ''}</>}</Line1>
        <Line1>Across the system at {fmtInt(load)} messages/s: {w.keep && s.reuse ? 'handshakes only when a connection opens' : <b>{ps(load)} new TLS handshakes</b>}. Without keep-alive every message costs {ms(noKeep.ms)}.</Line1>
      </div>,
      chartTitle:'Time to send one message (ms) against seconds between messages',
      chart: <LineChart data={httpSendSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="gap" fontSize={11} unit=" s" /><YAxis fontSize={11} unit="ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.gapS} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="New connection each time" dataKey="plain" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Keep-alive" dataKey="keep" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Send time', v:ms(s.ms) }, { k:'Round trips', v:`${s.rtts}` }],
      note:`Round trip 2 × CH12.oneWayMs; handshakes CH12.handshakeRtts and idle limit CH12.keepAliveIdleS are assumptions. Base latency here is the send time. ${FLEET_NOTE}`,
    };
  }

  case 'cs-poll': {
    const I = TRANSPORT_STOPS[w.pollStop], t = transport('poll', { msgRate:load, intervalS:I }), arr = arrivals(r);
    const rows: SeqRow[] = [1, 2, 3, 4].flatMap(k => { const yes = arr.some(a => a > (k - 1) * I && a <= k * I);
      return [{ k:'msg', dir:'cs', left:`t = ${fmtInt(k * I)} s · New messages?` } as SeqRow,
        { k:'msg', dir:'sc', tone: yes ? 'good' : 'bad', right: yes ? 'Yes. Return new messages' : 'NO' } as SeqRow, { k:'close' } as SeqRow]; });
    const series = TRANSPORT_STOPS.map(s => { const x = transport('poll', { msgRate:load, intervalS:s }); return { s, req:Math.round(x.req), delay:+(x.delayMs / 1000).toFixed(2) }; });
    return {
      baseMs:t.delayMs, capRps:CH12_SERVERS * MODEL.rpsPerServer, admitted:t.req,
      edges:[{ id:'client-chat', source:'client', target:'chat', label:`New messages? every ${I} s` }],
      panel: <div className="space-y-3">
        <Row><Slider label="Poll interval" min={0} max={TRANSPORT_STOPS.length - 1} value={w.pollStop} onChange={v => set('pollStop', v)} show={`${I} s`} /></Row>
        <SeqDiagram caption={`Figure 12-3: polling, drawn live. One user receives a message every ${fmtInt(1 / r)} s on average at this traffic.`} rows={[...rows, { k:'gap', h:22, left:'…' }]} />
        <Line1 tone="bad">{fmtInt(CH12.concurrent / 1e6)}M online users × one poll every {I} s = <b>{ps(t.req)}</b> requests. <b>{fmt(t.empty * 100, 0)}%</b> of answers are “no”. A message waits {ms(t.delayMs)} on average.</Line1>
      </div>,
      chartTitle:'Polling: requests per second (log) and average delay (s) against the poll interval',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="s" fontSize={11} unit=" s" /><YAxis yAxisId="r" fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><YAxis yAxisId="d" orientation="right" fontSize={11} unit=" s" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="r" x={I} stroke={C.soft} strokeDasharray="4 4" />
        <Line yAxisId="r" name="Requests/s" dataKey="req" stroke={C.bad} dot={false} isAnimationActive={false} /><Line yAxisId="d" name="Average delay" dataKey="delay" stroke={C.accent} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Empty answers', v:`${fmt(t.empty * 100, 0)}%`, tone:'bad' }, { k:'Average delay', v:ms(t.delayMs) }, { k:'Servers needed', v:`${t.servers}`, tone: t.servers > CH12_SERVERS ? 'bad' : undefined }],
      note:`Polls cost a normal HTTP request (MODEL.rpsPerServer) on ${CH12_SERVERS} servers. Messages arrive at random (Poisson): empty share e^(−r·I), delay I ÷ 2 + CH12.oneWayMs. “To servers” counts poll requests. Base latency is the receive delay.`,
    };
  }

  case 'cs-longpoll': {
    const T = TRANSPORT_STOPS[w.lpStop], t = transport('long', { msgRate:load, timeoutS:T }), arr = arrivals(r), rt = 2 * CH12.oneWayMs / 1000;
    const rows: SeqRow[] = []; let now = 0, k = 0;
    for (let c = 0; c < 3; c++) {
      while (k < arr.length && arr[k] <= now) k++;
      const next = arr[k] ?? Infinity, yes = next <= now + T, end = yes ? next : now + T;
      rows.push({ k:'msg', dir:'cs', left:`t = ${fmt(now, 1)} s · New messages?` }, { k:'gap', h:Math.min(80, 16 + (end - now) * 1.2), right:'Wait for new messages' },
        { k:'msg', dir:'sc', tone: yes ? 'good' : 'bad', right: yes ? `Yes. Return new messages (t = ${fmt(end, 1)} s)` : `Timeout (t = ${fmt(end, 1)} s)` }, { k:'close' });
      if (yes) k++;
      now = end + rt;
    }
    const msgTo = (w.lpSent % w.lpN) + 1, hit = msgTo === 1;
    return {
      baseMs:t.delayMs, admitted:t.req,
      overrides:{ s3:{ label:`Server ${w.lpN}` }, s1:{ label:'Server 1 · holds the receiver’s request' }, ...(w.lpSent ? { [`s${Math.min(msgTo, 3)}`]:{ label: hit ? 'Server 1 · holds the request, got the message' : `Server ${msgTo} · got the message` } } : {}) },
      hide: w.lpN < 3 ? ['s3'] : [],
      panel: <div className="space-y-3">
        <Row><Slider label="Timeout" min={0} max={TRANSPORT_STOPS.length - 1} value={w.lpStop} onChange={v => set('lpStop', v)} show={`${T} s`} />
          <Slider label="Servers behind round robin" min={2} max={8} value={w.lpN} onChange={v => set('lpN', v)} show={`${w.lpN}`} />
          <Btn onClick={() => set('lpSent', w.lpSent + 1)}>Someone sends the receiver a message</Btn></Row>
        <SeqDiagram caption="Figure 12-4: long polling, drawn live from the same random messages as polling." rows={[...rows, { k:'gap', h:22, left:'…' }]} />
        {w.lpSent > 0 && <Line1 tone={hit ? 'good' : 'bad'}>Round robin sent the message to server {msgTo}. {hit ? 'Lucky: it holds the receiver’s request.' : 'The receiver’s request is held on server 1, so server ' + msgTo + ' must find it some other way.'} With {w.lpN} servers this misses {fmt(roundRobinMiss(w.lpN) * 100, 0)}% of the time.</Line1>}
        <Line1>{ps(t.req)} requests; {fmt(t.empty * 100, 0)}% end in a timeout, often for users who barely chat. A client that vanished is noticed only at its {T} s timeout: the server has no good way to tell.</Line1>
      </div>,
      chartTitle:'Receive-side requests per second against the interval or timeout (log scale)',
      chart: <LineChart data={transportSeries(load)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="s" fontSize={11} unit=" s" /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={T} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Polling" dataKey="poll" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Long polling" dataKey="long" stroke={C.accent} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Wrong server', v:`${fmt(roundRobinMiss(w.lpN) * 100, 0)}%`, tone:'bad' }, { k:'Timeouts', v:`${fmt(t.empty * 100, 0)}%` }, { k:'Held connections', v:big(t.open) }],
      note:'A request is held for (1 − e^(−rT)) ÷ r, then re-asked after one round trip (2 × CH12.oneWayMs). Requests cost MODEL.rpsPerServer each on the drawn servers. “To servers” counts long-poll requests.',
    };
  }

  case 'cs-ws': {
    const accept = wsAccept(w.wsKey), blocked = w.firewall && w.port !== 80 && w.port !== 443;
    const cmp = (['poll', 'long', 'ws'] as const).map(m => ({ m, x:transport(m, { msgRate:load, intervalS:5, timeoutS:CH12.longPollTimeoutS }) }));
    const names = { poll:'Polling (5 s)', long:`Long polling (${CH12.longPollTimeoutS} s)`, ws:'WebSocket' };
    return {
      ...std, outage:blocked,
      panel: <div className="space-y-3">
        <div className="flex flex-wrap items-start gap-6">
          <SeqDiagram caption="Figure 12-5: WebSocket, drawn live." rows={[{ k:'msg', dir:'cs', slant:true, label:'HTTP Handshake', left:'GET /ws', leftBox:true },
            { k:'msg', dir:'sc', slant:true, tone:'good', label:'Acknowledgement' }, { k:'gap', h:10 }, { k:'msg', dir:'both', dashed:true, label:'Bidirectional messages' },
            { k:'msg', dir:'sc', tone:'accent', label:'new message, pushed at once', right:`after ${fmtInt(CH12.oneWayMs)} ms` }]} />
          <div className="min-w-0 flex-1 space-y-2">
            <Text wide label="Sec-WebSocket-Key" value={w.wsKey} onChange={v => set('wsKey', v)} />
            <pre className="overflow-x-auto rounded border border-line bg-paper px-3 py-2 text-[11px] leading-snug">{`GET /ws HTTP/1.1
Host: chat.example.com:${w.port}
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: ${w.wsKey.trim()}
Sec-WebSocket-Version: 13

HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: ${accept}`}</pre>
            <p className="text-xs text-muted">Accept = base64(SHA-1(key + {WS_GUID})), computed live. The default key is RFC 6455’s own example.</p>
          </div>
        </div>
        <Row><Seg label="Port" value={w.port} options={[{ v:80, t:'80 (ws)' }, { v:443, t:'443 (wss)' }, { v:8080, t:'8080' }]} onChange={v => set('port', v)} />
          <Check label="Firewall allows only HTTP ports" value={w.firewall} onChange={v => set('firewall', v)} /></Row>
        <Line1 tone={blocked ? 'bad' : 'good'}>{blocked ? `Port ${w.port} is blocked by the firewall: the connection never opens. Use 80 or 443, like HTTP and HTTPS.` : `Port ${w.port} passes the firewall, like ordinary ${w.port === 443 ? 'HTTPS' : 'HTTP'}.`}</Line1>
        <Tbl caption={`Receiving at ${fmtInt(load)} messages/s, 1M users online`} head={['Way', 'Requests or frames/s', 'Empty answers', 'Average delay', 'Servers needed']}
          rows={cmp.map(({ m, x }) => [names[m], fmtInt(x.req), `${fmt(x.empty * 100, 0)}%`, ms(x.delayMs), <Mark key={m} ok={x.servers <= CH12_SERVERS}>{x.servers}</Mark>])} />
      </div>,
      chartTitle:'Receive-side requests per second against the interval or timeout (log scale)',
      chart: <LineChart data={transportSeries(load)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="s" fontSize={11} unit=" s" /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Polling" dataKey="poll" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Long polling" dataKey="long" stroke={C.muted} dot={false} isAnimationActive={false} />
        <Line name="WebSocket" dataKey="ws" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Handshake', v: blocked ? 'blocked' : '101 Switching Protocols', tone: blocked ? 'bad' : 'good' }, { k:'Frames', v:ps(load) }],
      note:`Handshake per RFC 6455. HTTP requests cost MODEL.rpsPerServer; frames cost CH12.msgsPerServer; held connections CH12.connsPerServer each. ${FLEET_NOTE}`,
    };
  }

  case 'cs-wsboth': {
    const keepShare = 1 - Math.exp(-r * CH12.keepAliveIdleS); // share of online users who sent within the keep-alive window
    const conns = CH12.concurrent * (w.sendWs ? 1 : 1 + keepShare), perServer = conns / CH12_SERVERS, mem = perServer * CH12.connKB * 1e3;
    const header = load * (w.sendWs ? CH12.wsFrameBytes : CH12.httpHeaderBytes);
    const series = [0.25, 0.5, 1, 2, 3, 4, 5].map(m => ({ m, http:+(m * (1 + keepShare)).toFixed(2), ws:m }));
    return {
      ...std,
      edges:[{ id:'sender-chat', source:'sender', target:'chat', label: w.sendWs ? 'ws' : 'HTTP keep-alive (send) + ws (receive)' }, { id:'receiver-chat', source:'receiver', target:'chat', label:'ws' }],
      panel: <div className="space-y-3">
        <Row><Seg label="Send with" value={w.sendWs ? 'ws' : 'http'} options={[{ v:'http', t:'HTTP keep-alive' }, { v:'ws', t:'The same WebSocket' }]} onChange={v => set('sendWs', v === 'ws')} /></Row>
        <Line1 tone={w.sendWs ? 'good' : undefined}>{w.sendWs ? 'One connection per device carries both directions.' : `Each device also keeps an HTTP connection for sending. ${fmt(keepShare * 100, 0)}% of online users sent within the ${CH12.keepAliveIdleS} s keep-alive window, so most hold two connections.`}</Line1>
        <Line1>Per chat server: <b>{big(perServer)}</b> connections × {CH12.connKB} KB = {fmtBytes(mem)} of memory, held for as long as users stay online. Header bytes for sends: {fmtBytes(header)}/s.</Line1>
      </div>,
      chartTitle:'Connections held (millions) against users online (millions)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="HTTP send + ws receive" dataKey="http" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="ws both ways" dataKey="ws" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Connections', v:big(conns) }, { k:'Per server', v:big(perServer) }, { k:'Send headers', v:`${fmtBytes(header)}/s` }],
      note:`Messages are sent at random, r = traffic ÷ 1M online per user; an HTTP connection stays open CH12.keepAliveIdleS after a send. Header sizes CH12.httpHeaderBytes (assumption) and CH12.wsFrameBytes (RFC 6455). ${FLEET_NOTE}`,
    };
  }

  case 'cs-categories': {
    const route = ROUTES[w.req], broken = route.path.filter(id => !alive(id));
    return {
      ...std, focus:route.path,
      panel: <div className="space-y-3">
        <Row><Seg label="Request" value={w.req} options={(Object.keys(ROUTES) as Req[]).map(v => ({ v, t:ROUTES[v].t }))} onChange={v => set('req', v)} /></Row>
        <Line1 tone={broken.length ? 'bad' : 'good'}><b>{route.cat}, over {route.proto}.</b> {route.why} {broken.length ? `It fails: ${broken.join(', ')} is down.` : ''}</Line1>
        <Tbl head={['Category', 'Examples', 'Keeps state?', 'Scales by']} rows={[['Stateless', 'Login, signup, profile, groups, service discovery', 'No', 'Adding servers behind the load balancer'],
          ['Stateful', 'Chat service', 'Yes: one open connection per client', 'Adding chat servers, placed by service discovery'], ['Third party', 'Push notification', 'Not yours', 'The provider']]} />
      </div>,
      metrics:[{ k:'Path', v: broken.length ? 'broken' : 'working', tone: broken.length ? 'bad' : 'good' }],
      note:FLEET_NOTE,
    };
  }

  case 'cs-single': {
    const users = w.usersM * 1e6, gb = connMemoryGB(users, w.connKB), fits = gb <= CH12.boxRamGB, a = MODEL.slaAvailability;
    const groups = ['c1', 'c2', 'c3'], up = groups.filter(alive).length;
    const avail = w.single ? (alive('box') ? a : 0) : parallel(a, up);
    return {
      ...std, hide: w.single ? groups : ['box'],
      kill: w.single ? { box:[true, 'Every user is disconnected and nothing works until it is repaired: the single point of failure.'] }
        : Object.fromEntries(groups.map(g => [g, [false, 'Its users reconnect to the other servers. Capacity drops by a third.'] as [boolean, string]])),
      panel: <div className="space-y-3">
        <Row><Seg label="Design" value={w.single ? 'one' : 'fleet'} options={[{ v:'one', t:'One big server' }, { v:'fleet', t:`A fleet of ${CH12_SERVERS}` }]} onChange={v => set('single', v === 'one')} />
          <Slider label="Concurrent users" min={0.5} max={30} step={0.5} value={w.usersM} onChange={v => set('usersM', v)} show={`${fmt(w.usersM)} million`} />
          <Slider label="Memory per connection" min={1} max={100} value={w.connKB} onChange={v => set('connKB', v)} show={`${w.connKB} KB`} /></Row>
        <Line1 tone={fits ? 'good' : 'bad'}>{fmt(w.usersM)}M connections × {w.connKB} KB = <b>{fmt(gb, 1)} GB</b>, {fits ? `which fits in one ${CH12.boxRamGB} GB server.` : `more than one ${CH12.boxRamGB} GB server holds.`}</Line1>
        <Line1 tone={w.single ? 'bad' : 'good'}>{w.single ? `One box at ${MODEL.maxScaleUpFactor}× a normal server relays ${fmtInt(MODEL.maxScaleUpFactor * CH12.msgsPerServer)} messages/s here, below the peak. And one failure stops everything: ${fmt(a * 100, 1)}% available at best.`
          : `${up} of 3 groups up: ${fmt(ninesOf(1 - avail), 1)} nines if each group is ${fmt(a * 100, 1)}% available and users can move between them.`}</Line1>
      </div>,
      chartTitle:`Memory for connections (GB) against concurrent users (millions), ${w.connKB} KB each`,
      chart: <LineChart data={connMemorySeries(w.connKB)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="users" fontSize={11} /><YAxis fontSize={11} unit=" GB" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.usersM} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Connections" dataKey="gb" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="One server’s RAM" dataKey="box" stroke={C.bad} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Connection memory', v:`${fmt(gb, 1)} GB`, tone: fits ? 'good' : 'bad' }, { k:'Availability', v: avail ? `${fmt(ninesOf(1 - avail), 1)} nines` : 'down', tone: avail ? undefined : 'bad' }],
      note:`Book p.8: 1M × 10K ≈ 10 GB. One server’s RAM CH12.boxRamGB and the big box at MODEL.maxScaleUpFactor × CH12.msgsPerServer are assumptions; availability MODEL.slaAvailability (book ch. 2).`,
    };
  }

  case 'cs-hld': {
    const beats = CH12.concurrent / CH12.heartbeatS;
    const bars = [{ k:'Messages', v:load }, { k:'Heartbeats', v:beats }, { k:'KV writes', v:load }, { k:'KV reads', v:load * CH12.readsPerWrite }].map(b => ({ ...b, v:Math.round(b.v) }));
    const [t, d] = HLD_COMPS[w.comp];
    return {
      ...std, focus:[w.comp],
      panel: <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Component">{Object.entries(HLD_COMPS).map(([id, [name]]) => <Btn key={id} on={w.comp === id} onClick={() => set('comp', id)}>{name}</Btn>)}</div>
        <Line1><b>{t}:</b> {d} {w.comp === 'chat' && `At ${ps(load)} messages, ${CH12_SERVERS} servers.`}{w.comp === 'pres' && `1M online users × one heartbeat every ${CH12.heartbeatS} s = ${ps(beats)}: ${presenceServers(CH12.concurrent, CH12.heartbeatS)} presence servers.`}{w.comp === 'kv' && `About ${ps(load)} writes and as many reads (1:1).`}</Line1>
      </div>,
      chartTitle:'Events per second, by kind',
      chart: <BarChart data={bars}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => ps(v)} /><Bar dataKey="v" name="Per second" fill={C.accent} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Heartbeats', v:ps(beats) }, { k:'KV reads + writes', v:ps(load * (1 + CH12.readsPerWrite)) }],
      note:`Heartbeats every CH12.heartbeatS (book p.18) from CH12.concurrent users (book p.8); presence servers at CH12.heartbeatsPerServer (assumption). Read/write 1:1 (book p.10). ${FLEET_NOTE}`,
    };
  }

  case 'cs-storage': {
    const m = MONTH_STOPS[w.monthStop], sql = historyRead(m, 'sql'), kv = historyRead(m, 'kv');
    return {
      ...std, overrides:{ kv:{ label:`Key-value store: chat history (${kv.nodes} node${kv.nodes > 1 ? 's' : ''})` } },
      panel: <div className="space-y-3">
        <Row><Slider label="History stored" min={0} max={MONTH_STOPS.length - 1} value={w.monthStop} onChange={v => set('monthStop', v)} show={m < 1 ? `${fmtInt(m * 30)} days` : `${m} months`} /></Row>
        <Tbl head={['Data', 'Examples', 'Pattern', 'Store']} rows={[['Generic', 'Profile, settings, friends list', 'Small, relational, read often', 'Relational, replicated and sharded'],
          ['Chat history', `${big(sql.rows)} messages so far`, `Huge, append-only, 1:1 reads to writes, recent reads hot`, 'Key-value (HBase [4], Cassandra [5])']]} />
        <Line1 tone={sql.fit < 1 ? 'bad' : 'good'}>Relational index: {fmtBytes(sql.indexBytes)} against {CH12.dbRamGB} GB of RAM ({fmt(sql.fit * 100, 0)}% fits). A random read of an old message: <b>{ms(sql.tailMs)}</b>.</Line1>
        <Line1 tone="good">Key-value store: {kv.nodes} node{kv.nodes > 1 ? 's' : ''} of {MODEL.shardStorageTB} TB, each index in memory: <b>{ms(kv.tailMs)}</b> whatever the size.</Line1>
        <Line1>Average read with {CH12.hotReadPct}% of reads on recent messages: relational {ms(sql.avgMs)}, key-value {ms(kv.avgMs)}. Recent chats are fast either way; the long tail [3] is where they differ.</Line1>
      </div>,
      chartTitle:'Random read of an old message (ms) against months of history',
      chart: <LineChart data={historySeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} scale="log" type="number" domain={['auto', 'auto']} ticks={[0.1, 1, 6, 12, 60]} /><YAxis fontSize={11} unit="ms" domain={[0, 'auto']} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={m} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="One relational node" dataKey="sql" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Key-value store" dataKey="kv" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Relational old read', v:ms(sql.tailMs), tone: sql.fit < 1 ? 'bad' : undefined }, { k:'Key-value old read', v:ms(kv.tailMs), tone:'good' }, { k:'KV nodes', v:`${kv.nodes}` }],
      note:'Seek 10 ms and data-center round trip 0.5 ms (book ch. 2 Table 2-2). Index entry CH12.indexEntryBytes, node RAM CH12.dbRamGB, CH12.btreeDiskLevels, CH12.hotReadPct and MODEL.shardStorageTB are assumptions.',
    };
  }

  case 'cs-table': {
    const sorted = [...w.rows].sort((a, b) => a.id - b.id), byTime = [...w.rows].sort((a, b) => a.at - b.at);
    const tied = new Set(w.rows.filter(x => w.rows.some(y => y !== x && y.at === x.at)).map(x => x.id));
    const nextId = Math.max(0, ...w.rows.map(x => x.id)) + 1, tooLong = w.draft.length >= CH12.maxChars;
    const add = (n:number) => { const at = w.clock + 400; set('rows', [...w.rows, ...Array.from({ length:n }, (_, k) => ({ id:nextId + k, from:k % 2 ? 22 : 11, to:k % 2 ? 11 : 22, text:k ? 'Same millisecond!' : w.draft, at }))]); set('clock', at); };
    const rowsOf = (list:Row12[]) => list.map(x => [`${x.id}`, `${x.from}`, `${x.to}`, x.text, <span key={x.id} className={tied.has(x.id) ? 'text-bad' : ''}>{clockText(x.at)}</span>]);
    return {
      ...std,
      panel: <div className="space-y-3">
        <div className="flex flex-wrap items-start gap-6">
          <SchemaFig name="message" caption="Figure 12-9: the message table, redrawn." cols={[{ c:'message_id', t:'bigint', key:true }, { c:'message_from', t:'bigint' }, { c:'message_to', t:'bigint' }, { c:'content', t:'text' }, { c:'created_at', t:'timestamp' }]} />
          <div className="min-w-0 flex-1 space-y-2">
            <Row><Text label="content" value={w.draft} onChange={v => set('draft', v)} /><Btn disabled={tooLong} onClick={() => add(1)}>Send</Btn><Btn onClick={() => add(2)}>Send two in the same millisecond</Btn>
              <Btn onClick={() => { set('rows', W12_0.rows); set('clock', W12_0.clock); }}>Reset</Btn></Row>
            <Line1 tone={tied.size ? 'bad' : 'good'}>{tied.size ? `Rows ${[...tied].join(' and ')} share a created_at, so ordering by time cannot tell which came first. message_id can.` : 'Every created_at differs, for now. Send two in the same millisecond to see why it cannot be the key.'}</Line1>
          </div></div>
        <div className="grid max-w-4xl gap-3 md:grid-cols-2">
          <Tbl caption="Ordered by message_id (the primary key)" head={['message_id', 'from', 'to', 'content', 'created_at']} rows={rowsOf(sorted)} />
          <Tbl caption="Ordered by created_at (ties in brick: order is ambiguous)" head={['message_id', 'from', 'to', 'content', 'created_at']} rows={rowsOf(byTime)} />
        </div>
      </div>,
      metrics:[{ k:'Row size', v:`${msgRowBytes(w.draft.length)} bytes` }, { k:'Rows', v:`${w.rows.length}` }, { k:'Ties on created_at', v:`${tied.size}`, tone: tied.size ? 'bad' : 'good' }],
      note:`Row size: three 8-byte bigints + an 8-byte timestamp + the text (msgRowBytes). Text limit CH12.maxChars (book p.2). Clock is simulated. ${FLEET_NOTE}`,
    };
  }

  case 'cs-gtable': {
    const part = (ch:number) => hash32(String(ch)) % w.parts, deadPart = (p:number) => !alive(`p${p + 1}`);
    const chans = [...new Set([7, 12, 31, w.gCh, ...w.gRows.map(x => x.ch)])].sort((a, b) => a - b);
    const nextId = Math.max(0, ...w.gRows.filter(x => x.ch === w.gCh).map(x => x.id)) + 1, p = part(w.gCh), down = deadPart(p);
    const latest = w.gRows.filter(x => x.ch === w.gCh).sort((a, b) => b.id - a.id).slice(0, 20);
    return {
      ...std, hide:['p1', 'p2', 'p3'].filter((_, k) => k >= w.parts), focus:[`p${p + 1}`],
      overrides:Object.fromEntries([0, 1, 2].map(k => [`p${k + 1}`, { label:`Partition ${k + 1}: channels ${chans.filter(c => part(c) === k).join(', ') || 'none'}` }])),
      panel: <div className="space-y-3">
        <div className="flex flex-wrap items-start gap-6">
          <SchemaFig name="group_message" caption="Figure 12-10: the group message table, redrawn." cols={[{ c:'channel_id', t:'bigint', key:true }, { c:'message_id', t:'bigint', key:true }, { c:'user_id', t:'bigint' }, { c:'content', t:'text' }, { c:'created_at', t:'timestamp' }]} />
          <div className="min-w-0 flex-1 space-y-2">
            <Row><Seg label="Channel" value={w.gCh} options={chans.map(c => ({ v:c, t:`${c}` }))} onChange={v => set('gCh', v)} />
              <Btn disabled={down} onClick={() => set('gRows', [...w.gRows, { ch:w.gCh, id:nextId, user:11 + (nextId % 3) * 11, text:`Message ${nextId}` }])}>Send to channel {w.gCh}</Btn>
              <Btn onClick={() => set('gCh', Math.max(...chans) + 5)}>New channel</Btn>
              <Slider label="Partitions" min={1} max={3} value={w.parts} onChange={v => set('parts', v)} show={`${w.parts}`} /></Row>
            <pre className="rounded border border-line bg-paper px-3 py-2 text-[11px]">{`SELECT * FROM group_message
WHERE channel_id = ${w.gCh}
ORDER BY message_id DESC LIMIT 20;`}</pre>
            <Line1 tone={down ? 'bad' : 'good'}>{down ? `Partition ${p + 1} is down: channel ${w.gCh} cannot be read or written. Other channels work.` : `Partition key channel_id → hash mod ${w.parts} = partition ${p + 1}. The query reads 1 partition, already sorted by message_id. Keyed by message_id alone, it would ask all ${w.parts}.`}</Line1>
          </div></div>
        <Tbl caption={`Channel ${w.gCh}, newest first`} head={['channel_id', 'message_id', 'user_id', 'content']} rows={latest.map(x => [`${x.ch}`, `${x.id}`, `${x.user}`, x.text])} />
      </div>,
      metrics:[{ k:'Partitions read', v:'1', tone:'good' }, { k:'Messages in channel', v:`${latest.length}` }],
      note:`hash32 from lib/model.ts places channels. message_id here is a local sequence per channel (stage 16). ${FLEET_NOTE}`,
    };
  }

  case 'cs-msgid': {
    const counts: Record<string, number> = {}, seqs: Record<string, number> = {};
    const ids = ID_SENDS.map((s, k) => {
      if (w.idGen === 'auto') return `${k + 1}`;
      if (w.idGen === 'local') { counts[s.ch] = (counts[s.ch] ?? 0) + 1; return `${counts[s.ch]}`; }
      const key = `${s.srv}:${s.dt}`; seqs[key] = (seqs[key] ?? 0); const id = snowCompose({ ts:CH7.figTimestamp + s.dt, dc:1, machine:s.srv, seq:seqs[key] }); seqs[key]++; return id.toString();
    });
    const capId = idCapacity(w.idGen, w.idNodes), row = ID_ROWS[w.idGen], over = load > capId;
    return {
      baseMs:CH12_DELIVERY_MS + (w.idGen === 'local' ? 0 : CH12.dcRttMs), capRps:Math.min(CH12_FLEET_CAP, capId),
      overrides:{ idgen:{ label: w.idGen === 'auto' ? 'MySQL auto_increment' : w.idGen === 'snow' ? `Snowflake generators (×${w.idNodes})` : `Local counters on ${w.idNodes} KV nodes` } },
      panel: <div className="space-y-3">
        <Row><Seg label="Generator" value={w.idGen} options={(Object.keys(ID_ROWS) as IdGen[]).map(v => ({ v, t:ID_ROWS[v].t }))} onChange={v => set('idGen', v)} />
          {w.idGen !== 'auto' && <Slider label={w.idGen === 'snow' ? 'Generators' : 'KV nodes'} min={1} max={16} value={w.idNodes} onChange={v => set('idNodes', v)} show={`${w.idNodes}`} />}</Row>
        <Tbl caption="Six messages from two chat servers into channels A and B" head={['Time (ms)', 'Server', 'Channel', 'message_id']} rows={ID_SENDS.map((s, k) => [`${s.dt}`, `${s.srv}`, s.ch, <span key={k} className="font-mono">{ids[k]}</span>])} />
        <Tbl head={['Requirement', 'Result']} rows={[['Unique', row.unique], ['Sortable by time', row.sorted], ['Available in NoSQL stores', <Mark key="n" ok={row.nosql} />], ['IDs per second', <Mark key="c" ok={!over}>{fmtInt(capId)}</Mark>]]} />
        <Line1 tone={over ? 'bad' : undefined}>{row.note}{over ? ` At ${ps(load)} it cannot keep up: messages queue for IDs.` : ''}</Line1>
      </div>,
      chartTitle:'IDs per second against generators or nodes (log scale). Dashed: current traffic',
      chart: <LineChart data={idSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={Math.max(1, load)} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="auto_increment" dataKey="auto" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Snowflake" dataKey="snow" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Local sequence" dataKey="local" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'ID capacity', v:ps(capId), tone: over ? 'bad' : 'good' }],
      note:`auto_increment and local counters at MODEL.dbQpsPerNode per node (assumption, as chapter 7’s CH7.autoIncPerSec); Snowflake 2^CH7.sequenceBits IDs per ms per generator [6]. Snowflake IDs use chapter 7’s figure timestamp. Capacity is the smaller of the ID generator and the chat fleet.`,
    };
  }

  case 'cs-discovery': {
    const srv = w.srv, pick = alive('zk') && alive('lb') ? pickServer(w.region, srv) : null;
    const login = () => { if (!pick) return; set('srv', w.srv.map(s => s.id === pick.id ? { ...s, util:Math.min(1, +(s.util + 0.1).toFixed(2)) } : s)); set('lastPick', pick.id); };
    const upCount = srv.filter(s => s.up).length, shown = w.lastPick || pick?.id || '2';
    return {
      ...std, capRps:CH12_FLEET_CAP * upCount / srv.length, focus:['zk', 'chat'],
      overrides:{ chat:{ label:`Chat server ${shown} (${CHAT_REGIONS[srv.find(s => s.id === shown)?.region ?? 0]})` }, user:{ label:`User A (${CHAT_REGIONS[w.region]})` } },
      panel: <div className="space-y-3">
        <Row><Seg label="User A is in" value={w.region} options={CHAT_REGIONS.map((t, v) => ({ v, t }))} onChange={v => set('region', v)} />
          <Btn disabled={!pick} onClick={login}>Log in 10,000 users from {CHAT_REGIONS[w.region]}</Btn><Btn onClick={() => { set('srv', SRV0); set('lastPick', ''); }}>Reset</Btn></Row>
        <Line1 tone={pick ? 'good' : 'bad'}>{!alive('zk') || !alive('lb') ? 'Service discovery cannot be reached: new logins get no server. Connected users keep chatting.'
          : pick ? <>Steps 1–3: login, authenticate, then service discovery returns <b>chat server {pick.id}</b> in {CHAT_REGIONS[pick.region]} ({regionRtt(w.region, pick.region)} ms round trip, {fmt(pick.util * 100, 0)}% full). Step 4: User A opens a WebSocket to it.</>
          : `Every server near and far is above ${fmt(CH12.discoveryMaxUtil * 100, 0)}% or down: add chat servers.`}</Line1>
        <Tbl head={['Server', 'Region', 'Connections', 'Round trip from User A', '']} rows={srv.map(s => [`Chat server ${s.id}`, CHAT_REGIONS[s.region], <Mark key="u" ok={s.util < CH12.discoveryMaxUtil}>{fmt(s.util * 100, 0)}%</Mark>, `${regionRtt(w.region, s.region)} ms`,
          <Btn key="b" on={!s.up} onClick={() => set('srv', w.srv.map(x => x.id === s.id ? { ...x, up:!x.up } : x))}>{s.up ? 'Kill' : 'Restore'}</Btn>])} />
      </div>,
      chartTitle:'Connections per chat server (% of its limit). Dashed: no new users above this',
      chart: <BarChart data={srv.map(s => ({ k:`${s.id} ${CHAT_REGIONS[s.region]}`, v:s.up ? Math.round(s.util * 100) : 0, up:s.up, mine:s.id === pick?.id }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={10} interval={0} /><YAxis fontSize={11} domain={[0, 100]} unit="%" /><Tooltip {...tip} />
        <ReferenceLine y={CH12.discoveryMaxUtil * 100} stroke={C.bad} strokeDasharray="4 4" />
        <Bar dataKey="v" name="Connections" isAnimationActive={false}>{srv.map(s => <Cell key={s.id} fill={!s.up ? C.soft : s.id === pick?.id ? C.good : C.accent} />)}</Bar></BarChart>,
      metrics:[{ k:'Next server', v: pick ? `Chat server ${pick.id}` : 'none', tone: pick ? 'good' : 'bad' }, { k:'Servers up', v:`${upCount} of ${srv.length}` }],
      note:'Pick rule (assumption, after book p.13): servers under CH12.discoveryMaxUtil, nearest first, then least loaded. Round trips: CH12.nearRttMs in region, CH12.farRttMs across (book ch. 2). Each click adds 10% of one server’s CH12.connsPerServer.',
    };
  }

  case 'cs-flow': {
    const online = w.bOnline && alive('cs2'), steps = deliverySteps(online), total = steps.filter(s => s.path).reduce((a, s) => a + s.ms, 0);
    const order = steps.map(s => s.step), cur = order[w.fStep - 1];
    const FOCUS: Record<string, string[]> = { '1':['ua', 'cs1'], '2':['cs1', 'idgen'], '3':['cs1', 'queue'], '4':['queue', 'kv'], '5.a':['queue', 'cs2'], '5.b':['queue', 'pn'], '6':['cs2', 'ub'] };
    const kvDown = !alive('kv'), q = queueBacklog(load, w.outageS, w.drainX);
    const qs = kvDown ? Array.from({ length:13 }, (_, k) => { const t = (w.outageS + (isFinite(q.drainS) ? q.drainS : w.outageS)) * k / 12;
      return { t:Math.round(t), depth:Math.round(t <= w.outageS ? load * t : Math.max(0, q.depth - load * (w.drainX - 1) * (t - w.outageS))) }; }) : [];
    return {
      ...std, baseMs:total, focus: cur ? FOCUS[cur] : ['queue'],
      overrides:{ ub:{ label: online ? 'User B (online)' : w.bOnline ? 'User B (reconnecting)' : 'User B (offline)' } },
      panel: <div className="space-y-3">
        <Row><Check label="User B online" value={w.bOnline} onChange={v => { set('bOnline', v); set('fStep', 0); }} />
          <Btn disabled={w.fStep >= order.length} onClick={() => set('fStep', w.fStep + 1)}>{w.fStep >= order.length ? 'Delivered' : `Run step ${order[w.fStep]}`}</Btn><Btn onClick={() => set('fStep', 0)}>Reset</Btn></Row>
        <Tbl head={['Step', 'What happens', 'Time', 'On the delivery path']} rows={steps.map((s, k) => [<b key={s.step} className={k < w.fStep ? 'text-accent' : ''}>{s.step}</b>, s.what, ms(s.ms), s.path ? 'Yes' : 'No, in parallel'])} />
        <Line1>{online ? <>User B sees the message <b>{ms(total)}</b> after User A sends it. Step 4 stores it in parallel, so the store never slows delivery.</> : <>User B is {w.bOnline ? 'reconnecting' : 'offline'}: a push notification arrives in about {ms(total)}. The message waits in the KV store for B’s next sync.</>}</Line1>
        {kvDown && <><Row><Slider label="KV store down for" min={10} max={600} step={10} value={w.outageS} onChange={v => set('outageS', v)} show={fmtDuration(w.outageS)} />
          <Slider label="KV write capacity" min={1} max={3} step={0.1} value={w.drainX} onChange={v => set('drainX', v)} show={`${fmt(w.drainX)}× normal`} /></Row>
          <Line1 tone={isFinite(q.drainS) ? undefined : 'bad'}>The queue buffers {big(q.depth)} messages ({fmtBytes(q.depth * msgRowBytes(CH12.avgChars))}). {isFinite(q.drainS) ? `It drains in ${fmtDuration(q.drainS)} with the spare write capacity.` : 'With no spare write capacity it never drains: add KV nodes.'} Delivery to online users never stopped.</Line1></>}
      </div>,
      ...(kvDown ? { chartTitle:'Messages waiting in the sync queue over time (s)', chart: <LineChart data={qs}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit=" s" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><ReferenceLine x={w.outageS} stroke={C.soft} strokeDasharray="4 4" /><Line name="Queue depth" dataKey="depth" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart> } : {}),
      metrics:[{ k:'Delivery', v:ms(total) }, ...(kvDown ? [{ k:'Queue depth', v:big(q.depth), tone:'bad' as const }, { k:'Drain time', v: isFinite(q.drainS) ? fmtDuration(q.drainS) : 'never', tone: isFinite(q.drainS) ? undefined : 'bad' as const }] : [])],
      note:`Step times: CH12.oneWayMs (assumption), data-center round trip CH12.dcRttMs (book ch. 2), push CH12.pushMs (assumption). Kill the KV store to see the queue fill and drain. ${FLEET_NOTE}`,
    };
  }

  case 'cs-sync': {
    const kvUp = alive('kv'), maxId = Math.max(...w.sMsgs.map(m => m.id));
    const behind = (cur:number) => w.sMsgs.filter(m => m.to === 'A' && m.id > cur).length;
    const toA = () => { const id = maxId + 1 + (maxId % 7); set('sMsgs', [...w.sMsgs, { id, to:'A', text:`Message ${id}` }]);
      if (w.phoneUp) set('phone', id); if (w.laptopUp) set('laptop', id);
      set('sLog', `Message ${id} to User A. ${[w.phoneUp && 'The phone', w.laptopUp && 'The laptop'].filter(Boolean).join(' and ') || 'No device'} got it live.`); };
    const sync = (dev:'phone'|'laptop') => { const cur = w[dev], fresh = w.sMsgs.filter(m => m.to === 'A' && m.id > cur);
      if (!kvUp) { set('sLog', 'The KV store is down: the device cannot catch up yet.'); return; }
      set('sLog', `${dev === 'phone' ? 'Phone' : 'Laptop'}: recipient = User A AND message_id > ${cur} → ${fresh.length ? fresh.map(m => m.id).join(', ') : 'nothing new'}.`);
      if (fresh.length) set(dev, Math.max(...fresh.map(m => m.id))); };
    return {
      ...std, overrides:{ phone:{ label:`User A’s phone · cur_max_message_id = ${w.phone}${w.phoneUp ? '' : ' (offline)'}` }, laptop:{ label:`User A’s laptop · cur_max_message_id = ${w.laptop}${w.laptopUp ? '' : ' (offline)'}` } },
      panel: <div className="space-y-3">
        <Row><Btn onClick={toA}>Someone messages User A</Btn><Btn onClick={() => { const id = maxId + 2; set('sMsgs', [...w.sMsgs, { id, to:'B', text:`Message ${id}` }]); set('sLog', `Message ${id} to User B. Neither of A’s devices wants it.`); }}>Someone messages User B</Btn>
          <Check label="Phone online" value={w.phoneUp} onChange={v => set('phoneUp', v)} /><Check label="Laptop online" value={w.laptopUp} onChange={v => set('laptopUp', v)} /></Row>
        <Row><Btn disabled={!w.phoneUp} onClick={() => sync('phone')}>Sync the phone</Btn><Btn disabled={!w.laptopUp} onClick={() => sync('laptop')}>Sync the laptop</Btn>
          <Btn onClick={() => { set('sMsgs', SYNC0); set('phone', CH12.phoneMaxId); set('laptop', CH12.laptopMaxId); set('sLog', ''); }}>Reset to the book’s numbers</Btn></Row>
        <Line1 tone={w.sLog.includes('down') ? 'bad' : undefined}>{w.sLog || `The phone is at ${CH12.phoneMaxId}, the laptop at ${CH12.laptopMaxId}. Bring the phone online and sync it.`}</Line1>
        <Tbl caption="KV store" head={['message_id', 'Recipient', 'content', 'New for the phone', 'New for the laptop']} rows={w.sMsgs.slice(-8).map(m => [`${m.id}`, `User ${m.to}`, m.text,
          <Mark key="p" ok={!(m.to === 'A' && m.id > w.phone)}>{m.to === 'A' && m.id > w.phone ? 'New' : '–'}</Mark>, <Mark key="l" ok={!(m.to === 'A' && m.id > w.laptop)}>{m.to === 'A' && m.id > w.laptop ? 'New' : '–'}</Mark>])} />
      </div>,
      metrics:[{ k:'Phone behind', v:`${behind(w.phone)}`, tone: behind(w.phone) ? 'bad' : 'good' }, { k:'Laptop behind', v:`${behind(w.laptop)}`, tone: behind(w.laptop) ? 'bad' : 'good' }],
      note:`Starting IDs 653 and 842 from book p.15. New IDs grow with time, as stage 16 requires. ${FLEET_NOTE}`,
    };
  }

  case 'cs-group': {
    const m = MEMBER_STOPS[w.members], g = groupFanout(load, m), over = m > CH12.groupMax;
    return {
      ...std, admitted:g.deliveries,
      overrides:{ uc:{ label: m > 3 ? `User C … and ${fmtInt(m - 3)} more` : 'User C' }, q2:{ label: m > 3 ? `Message sync queues (User C … ${fmtInt(m - 2)} queues)` : 'Message sync queue (User C)' } },
      panel: <div className="space-y-3">
        <Row><Slider label="Group size" min={0} max={MEMBER_STOPS.length - 1} value={w.members} onChange={v => set('members', v)} show={`${fmtInt(m)} members`} /></Row>
        <Line1 tone={over ? 'bad' : 'good'}>One message from User A becomes <b>{fmtInt(g.copiesPerMsg)} copies</b>, one per other member’s inbox. {over ? `Above the book’s limit of ${CH12.groupMax}${m > CH12.wechatGroupCap ? ` and WeChat’s ${CH12.wechatGroupCap} [8]` : ''}: copies cost more than they save.` : `Within the book’s limit of ${CH12.groupMax}.`}</Line1>
        <Line1>If {CH12.groupSharePct}% of messages go to groups this size: {ps(g.deliveries)} deliveries for {ps(load)} messages, and {fmtBytes(g.bytesPerDay)} of inbox copies a day.</Line1>
      </div>,
      chartTitle:'Copies written per group message against group size (log scales)',
      chart: <LineChart data={groupSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} scale="log" type="number" domain={['auto', 'auto']} ticks={[3, 10, 100, 500, 5000]} /><YAxis fontSize={11} scale="log" domain={[1, 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={CH12.groupMax} stroke={C.soft} strokeDasharray="4 4" label={{ value:'book: 100', fontSize:10, fill:C.muted }} /><ReferenceLine x={CH12.wechatGroupCap} stroke={C.soft} strokeDasharray="4 4" label={{ value:'WeChat: 500', fontSize:10, fill:C.muted }} />
        <Line name="Copy to each inbox" dataKey="inbox" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="One shared channel" dataKey="shared" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Copies per message', v:fmtInt(g.copiesPerMsg), tone: over ? 'bad' : undefined }, { k:'Inbox copies per day', v:fmtBytes(g.bytesPerDay) }],
      note:`Group share CH12.groupSharePct is an assumption; limits CH12.groupMax (book p.2) and CH12.wechatGroupCap [8]. “To servers” counts deliveries: each copy is pushed by a chat server. ${FLEET_NOTE}`,
    };
  }

  case 'cs-inbox': {
    const send = (from:string) => set('inbox', [...w.inbox, { from, seq:w.inbox.length + 1, text:`Hi from ${from}` }].slice(-8));
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Btn onClick={() => send('User A')}>User A sends to C</Btn><Btn disabled={!alive('cs2')} onClick={() => send('User B')}>User B sends to C</Btn><Btn onClick={() => set('inbox', [])}>Clear</Btn>
          <Slider label="User C’s conversations" min={1} max={100} value={w.convs} onChange={v => set('convs', v)} show={`${w.convs}`} /></Row>
        <div className="max-w-3xl rounded border border-line bg-paper px-3 py-2 text-xs" aria-live="polite"><div className="mb-1 text-muted">User C’s inbox (message sync queue), oldest first</div>
          {w.inbox.length ? w.inbox.map(x => <div key={x.seq}><span className="font-mono">{x.seq}.</span> {x.from}: {x.text}</div>) : <span className="text-muted">Empty. Send from A and B.</span>}</div>
        <Line1 tone="good">To catch up, User C reads <b>1 inbox</b>, not {w.convs} conversation{w.convs > 1 ? 's' : ''}.{!alive('q') ? ' (The inbox is down: C catches up from the KV store instead.)' : ''}</Line1>
      </div>,
      chartTitle:'Reads to catch up against conversations',
      chart: <LineChart data={inboxSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="c" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.convs} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="One read per conversation" dataKey="perChannel" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="One inbox" dataKey="inbox" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Reads to catch up', v:'1', tone:'good' }, { k:'Messages waiting', v:`${w.inbox.length}` }],
      note:FLEET_NOTE,
    };
  }

  case 'cs-login':
  case 'cs-logout': {
    const isLogin = extra === 'cs-login', via = isLogin ? 'pres' : 'api', ok = alive(via) && alive('pres') && alive('kv');
    const act = (on:boolean) => { const t = w.aLast + 37 + (w.aLast % 11);
      if (!ok) { set('pLog', `${on ? 'Login' : 'Logout'} reached the app, but the status could not be saved: a component on the path is down. Friends see the old status.`); return; }
      set('aOnline', on); set('aLast', t); set('pLog', on ? 'WebSocket open; presence saved status online and the time.' : 'Logout went User A → API servers → presence servers → KV store.'); };
    const rec = w.aOnline ? `User A: { status: online, last_active_at: ${isoText(w.aLast)} }` : `User A: { status: offline${w.aLast ? `, last_active_at: ${isoText(w.aLast)}` : ''} }`;
    return {
      ...std, edges:isLogin ? [{ id:'ua-pres', source:'ua', target:'pres', label:'ws connection' }, { id:'pres-kv', source:'pres', target:'kv', label:`status: ${w.aOnline ? 'online' : 'offline'}` }] : undefined,
      panel: <div className="space-y-3">
        <Row><Btn on={w.aOnline} onClick={() => act(true)}>Log in</Btn><Btn on={!w.aOnline} onClick={() => act(false)}>Log out</Btn></Row>
        <figure className="max-w-3xl"><div className="flex items-center gap-3 rounded border border-line bg-paper px-3 py-2 font-mono text-xs">
          <span className={`inline-block h-3 w-3 rounded-full ${w.aOnline ? 'bg-good' : 'bg-line'}`} aria-label={w.aOnline ? 'online' : 'offline'} />{rec}</div>
          <figcaption className="mt-1 text-xs text-muted">The record in the KV store, as the {isLogin ? 'login' : 'logout'} figure prints it. Times are simulated.</figcaption></figure>
        <Line1 tone={w.pLog.includes('could not') ? 'bad' : undefined}>{w.pLog || (isLogin ? 'Log in to open a WebSocket and save the status.' : 'Log in, then log out over HTTP.')}</Line1>
      </div>,
      metrics:[{ k:'Status', v: w.aOnline ? 'online' : 'offline', tone: w.aOnline ? 'good' : undefined }],
      note:`Record fields from book pp.17–18. ${FLEET_NOTE}`,
    };
  }

  case 'cs-heartbeat': {
    const h = w.hbS, x = w.hbX, p = presenceFlips(h, x), beats = CH12.concurrent / h, servers = presenceServers(CH12.concurrent, h), up = alive('pres');
    const rows: SeqRow[] = [];
    [0, 1, 2].forEach(k => { if (k) rows.push({ k:'gap', h:16, left:`${h}s` }); rows.push({ k:'msg', dir:'cs', label:'heartbeat', right:'Heartbeat received. Status is online', dot:'good' }); });
    rows.push({ k:'gap', h:70, left:`x = ${x}s` }, { k:'mark', dot:'bad', right:`No heartbeat after ${x} seconds. Change status to offline` });
    let at = 0; const strip = COMMUTE_GAPS.map((g, k) => { at += 300 + k * 37; return { at, g, shown:p.flicker || g + h / 2 > x }; });
    return {
      ...std, hot: p.flicker ? ['pres'] : undefined,
      panel: <div className="space-y-3">
        <Row><Slider label="Heartbeat every" min={1} max={30} value={h} onChange={v => set('hbS', v)} show={`${h} s`} />
          <Slider label="Offline after x" min={5} max={120} step={5} value={x} onChange={v => set('hbX', v)} show={`${x} s`} /><Btn onClick={() => { set('hbS', CH12.heartbeatS); set('hbX', CH12.offlineAfterS); }}>Book values</Btn></Row>
        <SeqDiagram caption={`Figure 12-18: heartbeats, drawn live (every ${h} s, offline after ${x} s).`} rows={rows} />
        <figure className="max-w-3xl"><div className="relative h-6 rounded border border-line bg-good/10" aria-label="An hour of commuting">
          {strip.map(s => <span key={s.at} title={`${s.g} s without signal`} className={`absolute top-0 h-full ${s.shown ? 'bg-bad/70' : 'bg-accent/30'}`} style={{ left:`${s.at / 3600 * 100}%`, width:`${Math.max(0.4, s.g / 3600 * 100)}%` }} />)}</div>
          <figcaption className="mt-1 text-xs text-muted">An hour of commuting: {COMMUTE_GAPS.length} drops from {Math.min(...COMMUTE_GAPS)} to {Math.max(...COMMUTE_GAPS)} s. Brick: friends see the user go offline.</figcaption></figure>
        <Line1 tone={p.flicker ? 'bad' : p.beat < p.naive ? 'good' : undefined}>{p.flicker ? `x is shorter than the heartbeat interval, so the user looks offline between beats: ${p.beat} status changes an hour.`
          : <>Naive: <b>{p.naive}</b> status changes an hour. Heartbeat: <b>{p.beat}</b>. A user who really leaves shows offline after about {fmt(p.detectS, 1)} s.</>}</Line1>
        <Line1>{ps(beats)} heartbeats from 1M online users: {servers} presence server{servers > 1 ? 's' : ''}.{!up ? ' Presence is down: suspend offline expiry, or everyone turns grey after x seconds.' : ''}</Line1>
      </div>,
      chartTitle:'Status changes per hour against x (s)',
      chart: <LineChart data={heartbeatSeries(h)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="x" fontSize={11} unit=" s" /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={x} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Naive: on every disconnect" dataKey="naive" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Heartbeat" dataKey="beat" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Status changes/hour', v:`${p.beat} (naive ${p.naive})`, tone: p.beat < p.naive ? 'good' : 'bad' }, { k:'Time to show offline', v:`${fmt(p.detectS, 1)} s` }, { k:'Heartbeats', v:ps(beats) }],
      note:`Book p.18: every CH12.heartbeatS, offline after CH12.offlineAfterS. The commute (COMMUTE_GAPS) and CH12.heartbeatsPerServer are assumptions. A drop shows when gap + h/2 > x (the last beat is on average h/2 before it).`,
    };
  }

  case 'cs-fanout': {
    const chans = ['ab', 'ac', 'ad'], reach = chans.filter(alive).length + Math.max(0, w.friends - 3), M = BIG_STOPS[w.bigStop], f = presenceFanout(M);
    const toggle = () => { set('aStatus', !w.aStatus); set('events', w.events + reach); };
    return {
      ...std, hot: f.push > CH12.heartbeatsPerServer ? ['pres'] : undefined,
      overrides:{ ua:{ label:`User A (${w.aStatus ? 'online' : 'offline'})` }, ud:{ label: w.friends > 3 ? `User D … and ${w.friends - 3} more` : 'User D' }, ad:{ label: w.friends > 3 ? `Channels A-D … (${w.friends - 2})` : 'Channel A-D' } },
      panel: <div className="space-y-3">
        <Row><Btn onClick={toggle}>{w.aStatus ? 'User A goes offline' : 'User A comes online'}</Btn><Slider label="User A’s friends" min={3} max={50} value={w.friends} onChange={v => set('friends', v)} show={`${w.friends}`} /></Row>
        <Line1>Each change publishes {w.friends} events, one per friend channel. Published so far: <b>{w.events}</b>.{reach < w.friends ? ` Channel A-C is down: User C misses them.` : ''}</Line1>
        <Row><Slider label="Large group" min={0} max={BIG_STOPS.length - 1} value={w.bigStop} onChange={v => set('bigStop', v)} show={`${fmtInt(M)} members`} /></Row>
        <Line1 tone={f.push > f.pull ? 'bad' : undefined}>In a group of {fmtInt(M)}, one status change makes <b>{fmtInt(f.perChange)}</b> events. With {CH12.statusChangesPerHour} changes per member per hour, pushing costs {kfmt(f.push)} events/s; fetching on entering the group ({CH12.groupOpensPerHour} times an hour, {CH12.presencePage} statuses a screen) costs {kfmt(f.pull)}/s.</Line1>
      </div>,
      chartTitle:'Presence events per second against group size: push to all vs fetch on enter (log scales)',
      chart: <LineChart data={fanoutSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} scale="log" type="number" domain={['auto', 'auto']} ticks={[10, 100, 1000, 10000, 100000]} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={M} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Publish to every member" dataKey="push" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Fetch on enter or refresh" dataKey="pull" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Events per change', v:fmtInt(f.perChange), tone: M > CH12.wechatGroupCap ? 'bad' : undefined }, { k:'Push', v:`${kfmt(f.push)}/s` }, { k:'Fetch on enter', v:`${kfmt(f.pull)}/s` }],
      note:`100,000 events per change: book p.20. Change rate CH12.statusChangesPerHour, opens CH12.groupOpensPerHour and screen size CH12.presencePage are assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'cs-wrapup': {
    const md = mediaLoad(w.photoPct, w.compress), cacheB = cacheTransfer(true, w.newPerOpen), noCacheB = cacheTransfer(false, w.newPerOpen), edgeUp = alive('edge');
    const names: Record<Talk, string> = { media:'Media files', e2e:'End-to-end encryption', cache:'Client-side cache', load:'Load time' };
    return {
      ...std, focus:[{ media:'blob', e2e:'chat', cache:'user', load:'edge' }[w.talk]],
      panel: <div className="space-y-3">
        <Row><Seg label="Talking point" value={w.talk} options={(Object.keys(names) as Talk[]).map(t => ({ v:t, t:names[t] }))} onChange={v => set('talk', v)} /></Row>
        {w.talk === 'media' && <><Row><Slider label="Messages with a photo" min={0} max={30} value={w.photoPct} onChange={v => set('photoPct', v)} show={`${w.photoPct}%`} />
          <Check label="Compress and keep a thumbnail" value={w.compress} onChange={v => set('compress', v)} /></Row>
          <Line1 tone={w.compress ? 'good' : 'bad'}>{big(md.photos)} photos a day: <b>{fmtBytes(md.photoBytes)}</b> a day in cloud storage, against {fmtBytes(md.textBytes)} for all the text. {w.compress ? `Compressed to ${fmtBytes(CH12.photoBytes)} plus a ${fmtBytes(CH12.thumbBytes)} thumbnail shown in the chat.` : `Originals of ${fmtBytes(CH12.photoRawBytes)} each.`}</Line1></>}
        {w.talk === 'e2e' && <><Row><Check label="End-to-end encryption" value={w.e2e} onChange={v => set('e2e', v)} /></Row>
          <Tbl caption="What the chat servers can read" head={['Field', 'Server sees']} rows={[['message_from, message_to, created_at', 'Yes: needed to route and order'],
            ['content', w.e2e ? <Mark key="c" ok>Ciphertext only [9]</Mark> : <Mark key="c" ok={false}>Plain text</Mark>], ['Server-side search and mentions', w.e2e ? <Mark key="s" ok={false}>Not possible: move search to the devices</Mark> : 'Possible']]} /></>}
        {w.talk === 'cache' && <><Row><Slider label="New messages per conversation opened" min={0} max={CH12.loadPerOpen} value={w.newPerOpen} onChange={v => set('newPerOpen', v)} show={`${w.newPerOpen}`} /></Row>
          <Line1 tone="good">Without a cache, each open downloads the last {CH12.loadPerOpen} messages: {fmtBytes(noCacheB)} a day. With one, only new ones: <b>{fmtBytes(cacheB)}</b>, {fmt((1 - cacheB / noCacheB) * 100, 0)}% less.</Line1></>}
        {w.talk === 'load' && <><Row><Check label="Edge cache near users" value={w.edge} onChange={v => set('edge', v)} /></Row>
          <Line1 tone={w.edge && edgeUp ? 'good' : 'bad'}>Start-up needs {CH12.bootRequests} requests for session, channels and recent messages: <b>{fmtInt(bootMs(w.edge && edgeUp))} ms</b> {w.edge && edgeUp ? 'from a nearby edge cache, as Slack’s Flannel does [10]' : 'from a data center on another continent'}.</Line1></>}
      </div>,
      ...(w.talk === 'media' ? { chartTitle:'Stored per day (GB): text vs photos',
        chart: <BarChart data={[{ k:'Text', v:Math.round(md.textBytes / 1e9) }, { k:'Photos', v:Math.round(md.photoBytes / 1e9) }]}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} />
          <Bar dataKey="v" name="GB per day" isAnimationActive={false}><Cell fill={C.accent} /><Cell fill={w.compress ? C.good : C.bad} /></Bar></BarChart> } : {}),
      metrics:[{ k:'Photo storage', v:`${fmtBytes(md.photoBytes)}/day` }, { k:'Open the app', v:`${fmtInt(bootMs(w.edge && edgeUp))} ms` }],
      note:`Photo share and sizes, opens per day, messages per open and start-up requests are assumptions (CH12.photo*, opensPerDay, loadPerOpen, bootRequests). Round trips CH12.nearRttMs and CH12.farRttMs (book ch. 2). ${FLEET_NOTE}`,
    };
  }

  case 'cs-failover': {
    const groups = ['g1', 'g2', 'g3', 'g4', 'g5'], deadG = groups.filter(g => !alive(g)).length, J = JITTER_STOPS[w.jitterStop];
    const fo = failover({ servers:CH12_SERVERS, dead:deadG * 3, jitterS:Math.max(1, J) }), b = backoff(w.tries);
    return {
      ...std, hot: fo.overload ? ['zk'] : undefined,
      panel: <div className="space-y-3">
        <Row><Slider label="Reconnect jitter" min={0} max={JITTER_STOPS.length - 1} value={w.jitterStop} onChange={v => set('jitterStop', v)} show={J ? `spread over ${J} s` : 'none'} />
          <Slider label="Retries" min={1} max={6} value={w.tries} onChange={v => set('tries', v)} show={`${w.tries}`} /></Row>
        {deadG === 0 ? <Line1>Kill a group of chat servers to see failover.</Line1> : <>
          <Line1 tone={fo.overload ? 'bad' : 'good'}>{fmtInt(fo.moved)} users lost their connection. {J ? `Spread over ${J} s` : 'All at once'}: <b>{ps(fo.rate)}</b> asking service discovery for a new server, which answers {ps(CH12.discoveryPerSec)}. {fo.overload ? 'A reconnect storm: add jitter.' : `Everyone is back in about ${fmtDuration(fo.recoverS)}.`}</Line1>
          <Line1 tone={fo.full ? 'bad' : undefined}>The {CH12_SERVERS - deadG * 3} remaining servers now hold {big(fo.perLeft)} connections each{fo.full ? `, above the ${big(CH12.connsPerServer)} limit: some users cannot reconnect until servers are added.` : '.'}</Line1></>}
        <Line1>Message resend: retries wait {b.waits.map(s => `${s} s`).join(', ')} ({fmtDuration(b.total)} in all). The client keeps unsent messages in a local queue meanwhile.</Line1>
        <Row><Btn on={w.resent} onClick={() => set('resent', !w.resent)}>Resend message 843 after a lost acknowledgement</Btn></Row>
        {w.resent && <Line1 tone="good">The server already stored message_id 843, so the copy is recognized and dropped: User B sees it once.</Line1>}
      </div>,
      chartTitle:`Reconnects per second against the jitter window (s). Dashed: discovery capacity`,
      chart: <LineChart data={failoverSeries(Math.max(3, deadG * 3), CH12_SERVERS)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="j" fontSize={11} unit=" s" /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={J} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Reconnects per second" dataKey="rate" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Discovery capacity" dataKey="cap" stroke={C.good} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Servers down', v:`${deadG * 3} of ${CH12_SERVERS}`, tone: deadG ? 'bad' : undefined }, { k:'Reconnects', v:ps(deadG ? fo.rate : 0), tone: fo.overload && deadG ? 'bad' : undefined }],
      note:`Book p.21: “hundreds of thousands” of connections per server (CH12.connsPerServer). Discovery capacity CH12.discoveryPerSec and backoff CH12.retryBaseS are assumptions. The chart assumes at least one group of three servers fails. ${FLEET_NOTE}`,
    };
  }

  case 'cs-recap': {
    const x = chatEstimate(CHAT_EST_DEFAULTS), lp = transport('poll', { msgRate:CH12_PEAK, intervalS:5 }), ws = transport('ws', { msgRate:CH12_PEAK });
    const checks: [string, boolean, string][] = [
      ['50M DAU', CH12_FLEET_CAP >= x.peak, `${fmtInt(CH12_FLEET_CAP)} messages/s modeled vs ${fmtInt(x.peak)} at peak; ${CH12_SERVERS} servers for 1M connections`],
      ['Low delivery latency', true, `WebSocket push: about ${fmt(CH12_DELIVERY_MS, 0)} ms end to end (polling every 5 s: ${ms(lp.delayMs)})`],
      ['One-on-one and small groups (≤ 100)', true, 'message_id ordering; group copies to each member’s inbox'], ['Online presence', true, 'Login, logout, heartbeats, pub-sub fanout'],
      ['Multiple devices', true, 'cur_max_message_id per device'], ['Push notifications', true, 'PN servers for offline recipients'],
      ['History forever', true, `Key-value store, ${fmtBytes(x.yearBytes)} a year`], ['Survives a chat server failure', true, 'Service discovery reassigns its users'],
    ];
    return {
      ...std,
      panel: <Tbl caption="The book’s requirements, checked against this design" head={['Requirement', 'Met', 'How']} rows={checks.map(([k, ok, why]) => [k, <Mark key={k} ok={ok} />, why])} />,
      metrics:[{ k:'Requirements met', v:`${checks.filter(c => c[1]).length} of ${checks.length}`, tone: checks.every(c => c[1]) ? 'good' : 'bad' }, { k:'Receive requests saved vs polling', v:`${fmt((1 - ws.req / lp.req) * 100, 0)}%` }],
      note:FLEET_NOTE,
    };
  }

  default: return null;
  }
}
