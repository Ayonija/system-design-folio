'use client';
// Chapter 15 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine, Cell } from 'recharts';
import { Folder, FileText, HardDrive, Image as ImageIcon, FileType } from 'lucide-react';
import type { Extra, E } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import {
  MODEL, CH15, CH15_PEAK, CH15_SERVERS, CH15_FLEET_CAP, CH15_UPLOAD_MS, CH15_META_WRITES, type FileKind, type DriveEstInput, DRIVE_EST_DEFAULTS,
  driveEstimate, driveStorageSeries, fillDays, fillSeries, uploadCost, uploadSeries, UPLOAD_SIZES_MB, lossAB, replAvailability, replSeries,
  fastSyncS, conflictPct, conflictSeries, blockPipeline, insertChanged, signatureBytes, deltaSeries, staleReadPct, staleSeries, metaRows,
  uploadTiming, downloadTiming, longPollPerHour, longPollBytes, wsBytes, notifySeries, notifServers, reconnectS, reconnectSeries,
  type Keep, versionsKept, SAVE_STOPS, versionSeries, storageBill, billSeries, uploadPath, pathSeries, movedModN, movedRing,
  hashHex, ninesOf, fmt, fmtInt, fmtBytes, fmtDuration,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf', ink:'#1f2a37', line:'#dfe3e8', faint:'#cfd5dc' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

type Repl4 = 'none'|'same'|'cross'|'both';
type Req = 'download'|'revisions';
type DMode = 'edit'|'fixed'|'rolling';
type Comp = 'user'|'bs'|'cloud'|'cold'|'lb'|'api'|'mdb'|'cache'|'notif'|'queue';
export type W15 = {
  added:number; asked:number[]; est:DriveEstInput;
  expanded:boolean; path:string;
  session:boolean; acked:number; netUp:boolean; lost:boolean; upLog:string[]; sizeStop:number; drops:number; chunkKiB:number;
  req:Req; rPath:string; limit:number; https:boolean; auth:boolean;
  fullUsersK:number; days:number;
  uid:number; fifth:boolean;
  repl:Repl4;
  cStep:number; first:1|2; resolve:''|'merge'|'server'|'local'; savesHr:number;
  comp:Comp;
  bSize:number; kind:FileKind;
  changed:number[]; dMode:DMode; insertAt:number;
  inval:boolean; saved:boolean; tRead:number;
  ver:number;
  uStep:number; uSize:number;
  dStep:number; online:boolean; dChangedMB:number;
  chHr:number; lpS:number;
  uploaded:number[]; scope:'account'|'global';
  saveStop:number; keep:Keep; vLimit:number; recent:number;
  coldPct:number; readBack:number;
  rateStop:number;
  path2:'via'|'direct'; pSize:number; pKind:FileKind;
  presOut:boolean;
};
const SIZE_STOPS = [1, 4, 10, 40, 100, 500, 1000, 4000, 10240];
const RATE_STOPS = [1000, 2000, 5000, 10_000, 20_000, 50_000];
const CH_STOPS = [0.5, 1, 2, 5, 10, 30, 60, 300, 1000, 3600];
export const W15_0: W15 = {
  added:0, asked:[], est:DRIVE_EST_DEFAULTS,
  expanded:true, path:'user2/sports.txt',
  session:false, acked:0, netUp:true, lost:false, upLog:[], sizeStop:UPLOAD_SIZES_MB.indexOf(1000), drops:CH15.dropsPerGB, chunkKiB:8192,
  req:'revisions', rPath:'/recipes/soup/best_soup.txt', limit:CH15.revisionLimit, https:true, auth:true,
  fullUsersK:10, days:90,
  uid:42, fifth:false,
  repl:'same',
  cStep:1, first:1, resolve:'', savesHr:10,
  comp:'bs',
  bSize:SIZE_STOPS.indexOf(10), kind:'text',
  changed:[2, 5], dMode:'edit', insertAt:2,
  inval:true, saved:false, tRead:5,
  ver:2,
  uStep:0, uSize:SIZE_STOPS.indexOf(10),
  dStep:0, online:true, dChangedMB:2,
  chHr:CH_STOPS.indexOf(CH15.changesPerHour), lpS:CH15.longPollS,
  uploaded:[], scope:'account',
  saveStop:SAVE_STOPS.indexOf(CH15.heavySaves), keep:'valuable', vLimit:50, recent:10,
  coldPct:CH15.coldPct, readBack:CH15.readBackPct,
  rateStop:RATE_STOPS.indexOf(CH15.reconnectsPerSec),
  path2:'via', pSize:SIZE_STOPS.indexOf(100), pKind:'text',
  presOut:true,
};

type Setter = <K extends keyof W15>(k:K, v:W15[K]) => void;
type Args = { extra:Extra; w:W15; set:Setter; dead:string[]; load:number; jump:(x:Extra) => void };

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
const Text = ({ label, value, onChange }: { label:string; value:string; onChange:(v:string) => void }) =>
  <label className="flex min-w-0 items-center gap-2">{label} <input value={value} onChange={e => onChange(e.target.value)} spellCheck={false} className="w-64 rounded border border-line px-2 py-1 font-mono text-xs" /></label>;
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Btn = ({ children, onClick, on, disabled }: { children:ReactNode; onClick:() => void; on?:boolean; disabled?:boolean }) =>
  <button onClick={onClick} aria-pressed={on} disabled={disabled} className={`rounded border px-2.5 py-1 text-xs disabled:opacity-30 ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{children}</button>;
const Mark = ({ ok, children }: { ok:boolean; children?:ReactNode }) => <span className={ok ? 'text-good' : 'text-bad'}>{children ?? (ok ? 'Yes' : 'No')}</span>;
const Tbl = ({ caption, head, rows }: { caption?:string; head:string[]; rows:ReactNode[][] }) =>
  <table className="w-full max-w-3xl border border-line text-left text-xs">{caption && <caption className="pb-1 text-left text-muted">{caption}</caption>}
    <thead><tr className="border-b border-line text-muted">{head.map(h => <th key={h} className="px-2 py-1 font-normal">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{r.map((c, j) => <td key={j} className={`px-2 py-1 ${j > 0 ? 'tabular-nums' : ''}`}>{c}</td>)}</tr>)}</tbody></table>;
const Code = ({ children }: { children:ReactNode }) => <pre className="max-w-3xl overflow-x-auto whitespace-pre-wrap rounded border border-line bg-paper px-3 py-2 font-mono text-xs leading-relaxed">{children}</pre>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const kfmt = (v:number) => v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : `${fmt(v, 2)}`;
const mb = (v:number) => fmtBytes(v * 1e6);
const sec = (s:number) => s < 1 ? `${fmtInt(s * 1000)} ms` : fmtDuration(s);
const sizeT = (s:number) => s >= 1000 ? `${fmt(s / 1024, 1)} GB` : `${s} MB`;
const usd = (v:number) => `$${fmtInt(v)}`;
const KINDS: { v:FileKind; t:string }[] = [{ v:'text', t:'Text' }, { v:'doc', t:'Office file' }, { v:'image', t:'Photo' }, { v:'video', t:'Video' }];
const FLEET_NOTE = `Block servers: ${CH15_SERVERS} × CH15.filesPerBlockServer (${CH15.filesPerBlockServer} uploads/s each, an assumption) = ${fmtInt(CH15_FLEET_CAP)} uploads/s, sized for the ${fmtInt(CH15_PEAK)}/s peak (book p.4) at MODEL.targetUtilization. Base latency: one average upload, ${fmtInt(CH15_UPLOAD_MS)} ms (CH15.rttMs + 500 KB at MODEL.internetMBps).`;
const std = { baseMs:CH15_UPLOAD_MS };

// ---------- Drawings of the book's figures ----------

/** A sequence diagram with any number of lifelines (Figures 15-14 and 15-15). Messages before `at` are done; the one at `at` is current. */
type Msg = { from:number; to:number; label:string; dashed?:boolean };
function SeqN({ lanes, msgs, at, failFrom, caption }: { lanes:string[]; msgs:Msg[]; at:number; failFrom?:number; caption:string }) {
  const W = 780, pad = 62, gap = (W - 2 * pad) / (lanes.length - 1), x = (i:number) => pad + i * gap, top = 48, rowH = 30, H = top + msgs.length * rowH + 24;
  const tone = (i:number) => failFrom !== undefined && i >= failFrom && i < at ? C.bad : i < at - 1 ? C.ink : i === at - 1 ? C.accent : C.faint;
  return (
    <figure className="max-w-3xl">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={caption}>
        <defs>{[C.ink, C.accent, C.faint, C.bad].map(c => <marker key={c} id={`sq15-${c.slice(1)}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill={c} /></marker>)}</defs>
        {lanes.map((l, i) => { const parts = l.split('\n');
          return <g key={l}><rect x={x(i) - 50} y={4} width={100} height={34} rx={5} fill="#fff" stroke={C.accent} />
            {parts.map((p, k) => <text key={p} x={x(i)} y={parts.length === 1 ? 25 : 18 + k * 13} textAnchor="middle" fontSize={11} fill={C.ink}>{p}</text>)}
            <line x1={x(i)} x2={x(i)} y1={38} y2={H - 6} stroke={C.soft} strokeDasharray="3 4" /></g>; })}
        {msgs.map((m, i) => { const y = top + 18 + i * rowH, c = tone(i), failed = c === C.bad;
          return <g key={i}><line x1={x(m.from)} x2={x(m.to)} y1={y} y2={y} stroke={c} strokeWidth={i === at - 1 ? 2.2 : 1.5} strokeDasharray={m.dashed || failed ? '6 4' : undefined} markerEnd={`url(#sq15-${c.slice(1)})`} />
            <text x={(x(m.from) + x(m.to)) / 2} y={y - 6} textAnchor="middle" fontSize={11} fill={c === C.faint ? C.soft : c}>{m.label}{failed ? ' (failed)' : ''}</text></g>; })}
      </svg>
      <figcaption className="text-xs text-muted">{caption}</figcaption>
    </figure>);
}

/** Figure 15-8: three panels, user 1 and user 2 saving the same file. */
function ConflictFig({ step, first }: { step:number; first:1|2 }) {
  const P = 250, second = first === 1 ? 2 : 1;
  const person = (x:number, y:number, label:string) => <g><circle cx={x} cy={y} r={7} fill="none" stroke={C.ink} /><line x1={x} y1={y + 7} x2={x} y2={y + 26} stroke={C.ink} />
    <line x1={x - 9} y1={y + 14} x2={x + 9} y2={y + 14} stroke={C.ink} /><line x1={x} y1={y + 26} x2={x - 8} y2={y + 38} stroke={C.ink} /><line x1={x} y1={y + 26} x2={x + 8} y2={y + 38} stroke={C.ink} />
    <text x={x} y={y + 52} textAnchor="middle" fontSize={10} fill={C.ink}>{label}</text><rect x={x + 16} y={y - 4} width={16} height={22} fill="#fff" stroke={C.ink} /></g>;
  return (
    <figure className="max-w-3xl">
      <svg viewBox={`0 0 ${P * 3} 190`} className="w-full" role="img" aria-label="Figure 15-8: a sync conflict in three steps">
        <defs>{[C.ink, C.good, C.bad].map(c => <marker key={c} id={`cf-${c.slice(1)}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill={c} /></marker>)}</defs>
        {[1, 2, 3].map(p => { const ox = (p - 1) * P, on = step >= p, sy = (u:number) => u === 1 ? 30 : 120;
          return <g key={p} opacity={on ? 1 : 0.25}>
            {person(ox + 24, 20, 'User 1')}{person(ox + 24, 110, 'User 2')}
            <rect x={ox + 140} y={72} width={92} height={36} rx={6} fill="#fff" stroke={C.accent} /><text x={ox + 186} y={94} textAnchor="middle" fontSize={11} fill={C.ink}>Our system</text>
            <line x1={ox + 60} y1={sy(1) + 2} x2={ox + 138} y2={82} stroke={C.ink} markerEnd={`url(#cf-${C.ink.slice(1)})`} />
            <line x1={ox + 60} y1={sy(2) + 2} x2={ox + 138} y2={100} stroke={C.ink} markerEnd={`url(#cf-${C.ink.slice(1)})`} />
            {p >= 2 && <><line x1={ox + 138} y1={sy(first) === 30 ? 78 : 104} x2={ox + 62} y2={sy(first) + 12} stroke={C.good} markerEnd={`url(#cf-${C.good.slice(1)})`} />
              <text x={ox + 92} y={sy(first) === 30 ? 50 : 132} fontSize={10} fill={C.good}>synced</text></>}
            {p >= 3 && <><line x1={ox + 138} y1={sy(second) === 30 ? 78 : 104} x2={ox + 62} y2={sy(second) + 12} stroke={C.bad} markerEnd={`url(#cf-${C.bad.slice(1)})`} />
              <text x={ox + 92} y={sy(second) === 30 ? 50 : 132} fontSize={10} fill={C.bad}>conflict</text></>}
            <text x={ox + 125} y={182} textAnchor="middle" fontSize={10} fill={C.muted}>{p === 1 ? 'Both save' : p === 2 ? `User ${first} processed first` : `User ${second} gets a conflict`}</text>
          </g>; })}
      </svg>
      <figcaption className="text-xs text-muted">Figure 15-8: a sync conflict, redrawn. The first version processed wins.</figcaption>
    </figure>);
}

/** A table drawn the way the book draws its schema: name bar, then column and type. */
function SchemaFig({ name, cols }: { name:string; cols:[string, string][] }) {
  return <div className="w-56 text-xs"><div className="rounded-t bg-accent px-3 py-1 font-serif text-sm text-white">{name}</div>
    <table className="w-full border border-t-0 border-line bg-paper"><tbody>{cols.map(([c, t], i) => <tr key={c} className="border-b border-line last:border-0">
      <td className={`px-2 py-0.5 font-mono ${i === 0 ? 'font-semibold text-ink' : 'text-muted'}`}>{c}</td><td className="px-2 py-0.5 text-right font-mono text-muted">{t}</td></tr>)}</tbody></table></div>;
}

// ---------- Data from the book ----------

/** Book pp.1–2: what the two screenshots list. */
const WEB_ROWS: [string, boolean, string, string][] = [['Recipes', true, 'Alex', '1:41 PM Alex'], ['Salad', true, 'Alex', '1:31 PM Alex'], ['Soup', true, 'Alex', '1:32 PM Alex'],
  ['Apple cake', false, 'me', '1:52 PM me'], ['BBQ', false, 'me', '1:55 PM me']];
const PHONE_ROWS: [string, 'folder'|'pdf'|'doc'|'image', string][] = [['Recipes', 'folder', 'Dec 23, 2019'], ['Salad', 'folder', 'Dec 23, 2019'], ['Soup', 'folder', 'Dec 23, 2019'],
  ['Getting started', 'pdf', 'Nov 12, 2019'], ['Lemon shortbread', 'doc', 'Dec 23, 2019'], ['Pasta.JPG', 'image', 'Dec 23, 2019'], ['Pizza', 'doc', 'Dec 23, 2019'], ['Potato latkes', 'doc', 'Dec 23, 2019']];
/** Book p.3: the clarifying questions and their answers. */
const QA = [
  { q:'What are the most important features?', a:'Upload and download files, file sync, and notifications.' },
  { q:'Is this a mobile app, a web app, or both?', a:'Both.' },
  { q:'What are the supported file formats?', a:'Any file type.' },
  { q:'Do files need to be encrypted?', a:'Yes, files in the storage must be encrypted.' },
  { q:'Is there a file size limit?', a:'Yes, files must be 10 GB or smaller.' },
  { q:'How many users does the product have?', a:'10M DAU.' },
];
const REQS = ['Upload, download, sync, notifications', 'Web and mobile clients', 'Any file type', 'Encrypted at rest', '10 GB per file at most', '10M DAU'];
/** Book p.5, Figure 15-3: the drive/ directory. */
const TREE: Record<string, string[]> = { user1:['recipes/', 'chicken_soup.txt'], user2:['football.mov', 'sports.txt'], user3:['best_pic_ever.png'] };
/** Resumable demo file: 2 MiB in 512 KiB chunks (multiples of 256 KiB, reference [2]). */
const DEMO_TOTAL = 2 * 1024 * 1024, DEMO_CHUNK = 512 * 1024, UPLOAD_ID = 'xa298sd_sdlkj2';
const REVISIONS = Array.from({ length:28 }, (_, k) => ({ id:28 - k, at:`2026-12-${String(8 - Math.floor(k / 5)).padStart(2, '0')}T${String(17 - (k % 5) * 2).padStart(2, '0')}:00:00Z`, device:k % 3 === 0 ? 'phone' : 'laptop' }));
const HLD_TEXT: Record<Comp, [string, string]> = {
  user:['User', 'Uses the application through a browser or a mobile app.'],
  bs:['Block servers', 'Upload blocks to cloud storage: split files into blocks (at most 4 MB [6]), compress, encrypt. Each block has a unique hash stored in the metadata DB.'],
  cloud:['Cloud storage', 'Holds the blocks as independent objects in S3; a file is rebuilt by joining them in order.'],
  cold:['Cold storage', 'Holds inactive data: files not accessed for a long time.'],
  lb:['Load balancer', 'Evenly distributes requests among API servers.'],
  api:['API servers', 'Almost everything except uploading: authentication, user profiles, file metadata.'],
  mdb:['Metadata DB', 'Metadata of users, files, blocks and versions. Never the file bytes.'],
  cache:['Metadata cache', 'Caches some metadata for fast retrieval.'],
  notif:['Notification service', 'Publisher/subscriber: tells clients a file was added, edited or removed elsewhere, so they pull changes.'],
  queue:['Offline backup queue', 'Keeps changes for offline clients until they come back online.'],
};
/** Figure 15-13 columns, as printed (including “lastest_version”). */
const SCHEMA: { name:string; cols:[string, string][] }[] = [
  { name:'user', cols:[['user_id', 'bigint'], ['user_name', 'varchar'], ['created_at', 'timestamp']] },
  { name:'device', cols:[['device_id', 'uuid'], ['user_id', 'bigint'], ['last_logged_in_at', 'timestamp']] },
  { name:'workspace', cols:[['id', 'bigint'], ['owner_id', 'bigint'], ['is_shared', 'boolean'], ['created_at', 'timestamp']] },
  { name:'file', cols:[['id', 'bigint'], ['file_name', 'varchar'], ['relative_path', 'varchar'], ['is_directory', 'boolean'], ['lastest_version', 'bigint'], ['checksum', 'bigint'],
    ['workspace_id', 'bigint'], ['created_at', 'timestamp'], ['last_modified', 'timestamp']] },
  { name:'file_version', cols:[['id', 'bigint'], ['file_id', 'bigint'], ['device_id', 'uuid'], ['version_number', 'bigint'], ['last_modified', 'timestamp']] },
  { name:'block', cols:[['block_id', 'bigint'], ['file_version_id', 'bigint'], ['block_order', 'int']] },
];
/** Sample rows for best_soup.txt: version 2 changed block 2; version 3 appended block 4. */
const VERSIONS = [{ v:1, id:501, device:'laptop', blocks:[101, 102, 103] }, { v:2, id:502, device:'phone', blocks:[101, 204, 103] }, { v:3, id:503, device:'laptop', blocks:[101, 204, 103, 305] }];
/** De-duplication demo: block contents are named; equal names hash equal. */
const DUP_FILES = [
  { who:'A', name:'trip.jpg', blocks:['trip-1', 'trip-2', 'trip-3'] }, { who:'A', name:'trip (copy).jpg', blocks:['trip-1', 'trip-2', 'trip-3'] },
  { who:'A', name:'report-v1.docx', blocks:['rep-1', 'rep-2', 'rep-3', 'rep-4'] }, { who:'A', name:'report-v2.docx', blocks:['rep-1', 'rep-2b', 'rep-3', 'rep-4'] },
  { who:'B', name:'trip.jpg (User B)', blocks:['trip-1', 'trip-2', 'trip-3'] },
];
const UP_LANES = [':Client 1', ':Client 2', ':Block\nservers', ':Cloud\nstorage', ':API\nservers', ':Metadata DB', ':Notification\nservice'];
const UP_MSGS: Msg[] = [{ from:0, to:4, label:'1. add file metadata' }, { from:4, to:5, label:'2. upload status: pending' }, { from:5, to:6, label:'3. notify change' },
  { from:6, to:1, label:'4. notify changes', dashed:true }, { from:0, to:2, label:'2.1 upload file' }, { from:2, to:3, label:'2.2 upload file' },
  { from:3, to:4, label:'2.3 update file metadata' }, { from:4, to:5, label:'2.4 upload status: uploaded' }, { from:5, to:6, label:'2.5 notify change' }, { from:6, to:1, label:'2.6 notify changes', dashed:true }];
const UP_FOCUS = [['c1', 'api'], ['api', 'mdb'], ['mdb', 'notif'], ['notif', 'c2'], ['c1', 'bs'], ['bs', 'cloud'], ['cloud', 'api'], ['api', 'mdb'], ['mdb', 'notif'], ['notif', 'c2']];
const DN_LANES = [':Client 2', ':Block\nservers', ':Cloud\nstorage', ':API\nservers', ':Metadata DB', ':Notification\nservice'];
const DN_MSGS: Msg[] = [{ from:5, to:0, label:'1. notify changes', dashed:true }, { from:0, to:3, label:'2. get changes' }, { from:3, to:4, label:'3. get changes' },
  { from:4, to:3, label:'4. return changes', dashed:true }, { from:3, to:0, label:'5. return changes', dashed:true }, { from:0, to:1, label:'6. download blocks' },
  { from:1, to:2, label:'7. download blocks' }, { from:2, to:1, label:'8. blocks', dashed:true }, { from:1, to:0, label:'9. blocks', dashed:true }];
const DN_FOCUS = [['notif', 'c2'], ['c2', 'api'], ['api', 'mdb'], ['mdb', 'api'], ['api', 'c2'], ['c2', 'bs'], ['bs', 'cloud'], ['cloud', 'bs'], ['bs', 'c2']];

// ---------- The widgets ----------

export function chapter15Sandbox({ extra, w, set, dead, load, jump }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);

  switch (extra) {
  case 'gd-drive': {
    const extraRow = w.added > 0;
    const icon = (k:string) => k === 'folder' ? <Folder size={14} className="text-muted" /> : k === 'image' ? <ImageIcon size={14} className="text-accent" /> : k === 'pdf' ? <FileType size={14} className="text-bad" /> : <FileText size={14} className="text-accent" />;
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Btn onClick={() => set('added', w.added + 1)}>Drop “Pancakes” into the browser</Btn>{extraRow && <Btn onClick={() => set('added', 0)}>Delete it on the phone</Btn>}</Row>
        <div className="flex flex-wrap items-start gap-6">
          <figure className="w-[440px] max-w-full text-xs">
            <div className="rounded-t border border-line bg-ink px-3 py-1 font-mono text-[11px] text-white/80">drive / my-drive</div>
            <div className="grid grid-cols-[110px_1fr] border border-t-0 border-line bg-white">
              <ul className="space-y-1 border-r border-line p-2 text-muted"><li className="mb-2 rounded border border-line px-2 py-1 text-ink">+ New</li>
                {['My Drive', 'Shared with me', 'Recent', 'Starred', 'Trash', 'Backups'].map((t, i) => <li key={t} className={i === 0 ? 'font-medium text-accent' : ''}>{t}</li>)}</ul>
              <table className="w-full"><thead><tr className="border-b border-line text-muted"><th className="px-2 py-1 text-left font-normal">Name ↑</th><th className="font-normal">Owner</th><th className="font-normal">Last modified</th></tr></thead>
                <tbody>{[...WEB_ROWS, ...(extraRow ? [['Pancakes', false, 'me', 'just now'] as [string, boolean, string, string]] : [])].map(([n, f, o, t]) =>
                  <tr key={n} className={`border-b border-line last:border-0 ${n === 'Pancakes' ? 'bg-accent/5' : ''}`}><td className="flex items-center gap-1.5 px-2 py-1">{icon(f ? 'folder' : 'doc')}{n}</td><td className="text-center text-muted">{o}</td><td className="text-center text-muted">{t}</td></tr>)}</tbody></table>
            </div>
            <figcaption className="mt-1 text-muted">Figure 15-1: Google Drive in a browser, redrawn</figcaption>
          </figure>
          <figure className="w-56 text-xs">
            <div className="rounded-2xl border-2 border-ink/70 bg-white p-2">
              <div className="mb-1 rounded border border-line px-2 py-1 text-muted">Search Drive</div>
              <div className="mb-1 flex justify-around border-b border-line pb-1"><span className="text-accent">My Drive</span><span className="text-muted">Computers</span></div>
              <ul>{[...PHONE_ROWS, ...(extraRow ? [['Pancakes', 'doc', 'just now'] as [string, 'doc', string]] : [])].map(([n, k, d]) =>
                <li key={n} className={`flex items-center gap-2 border-b border-line py-1 last:border-0 ${n === 'Pancakes' ? 'bg-accent/5' : ''}`}>{icon(k)}<div><div>{n}</div><div className="text-[10px] text-muted">Modified {d}</div></div></li>)}</ul>
            </div>
            <figcaption className="mt-1 text-muted">Figure 15-2: the mobile app, redrawn</figcaption>
          </figure>
        </div>
        <Line1 tone={extraRow ? 'good' : undefined}>{extraRow ? 'Added in the browser, it appears on the phone as well: that is the sync this chapter designs.' : 'The two screenshots show the same service on two devices. Drop a file to see it reach both.'}</Line1>
      </div>,
      metrics:[{ k:'Devices showing the new file', v:extraRow ? '2 of 2' : '–', tone:extraRow ? 'good' : undefined }],
      note:`Book pp.1–2: screenshots redrawn as wireframes; logos are not reproduced. ${FLEET_NOTE}`,
    };
  }

  case 'gd-scope': {
    const known = w.asked.length;
    return {
      ...std,
      panel: <div className="space-y-3">
        <div className="space-y-2">{QA.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2">
            <Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div className="min-w-0">{x.q} {on ? <b>{x.a}</b> : <span className="text-muted">Not asked yet.</span>}</div></div>; })}</div>
        <Tbl caption="Requirements found so far" head={['Requirement']} rows={REQS.map((q, k) => [w.asked.includes(k) ? q : <span className="text-muted">Unknown: ask, or write an assumption</span>])} />
        <Line1>Out of scope: Google Doc editing and collaboration (several people editing one document at once).</Line1>
      </div>,
      metrics:[{ k:'Requirements known', v:`${known} of ${QA.length}`, tone: known === QA.length ? 'good' : undefined }],
      note:`Questions and answers from book p.3. ${FLEET_NOTE}`,
    };
  }

  case 'gd-nfr': {
    const nines = ninesOf(lossAB(4, 3)), d = downloadTiming(CH15.avgFileKB / 1e3 / MODEL.compressionRatio);
    const full = 10 * CH15.blockMB / MODEL.compressionRatio, delta = 2 * CH15.blockMB / MODEL.compressionRatio, avail = replAvailability('cross');
    const rows: [string, string, Extra][] = [
      ['Reliability: no data loss', `${fmt(nines, 0)} nines of modeled durability: copies in two regions`, 'gd-s3'],
      ['Fast sync speed', `${sec(d.total)} for another device to get a 500 KB edit, once notified`, 'gd-download'],
      ['Bandwidth usage', `${fmt(delta, 0)} MB instead of ${fmt(full, 0)} MB for 2 changed blocks of a 40 MB text file (${fmt((1 - delta / (10 * CH15.blockMB)) * 100, 0)}% less than raw)`, 'gd-delta'],
      ['Scalability', `${CH15_SERVERS} block servers carry the ${fmtInt(CH15_PEAK)} uploads/s peak; add more as traffic grows`, 'gd-estimate'],
      ['High availability', `${fmt(ninesOf(1 - avail), 0)} nines of storage availability across two regions; standby load balancer; slave promotion`, 'gd-failover'],
    ];
    return {
      ...std,
      panel: <Tbl caption="Each requirement, the number this design reaches, and where it is earned" head={['Requirement', 'This design (modeled)', '']}
        rows={rows.map(([r, v, x]) => [r, v, <Btn key={x} onClick={() => jump(x)}>Go to stage</Btn>])} />,
      metrics:[{ k:'Durability', v:`${fmt(nines, 0)} nines` }, { k:'Sync of a 500 KB edit', v:sec(d.total) }],
      note:`Durability uses CH15.copyLossPerYear and CH15.regionLossPerYear (assumptions); availability uses CH15.s3Availability [3]. ${FLEET_NOTE}`,
    };
  }

  case 'gd-estimate': {
    const x = driveEstimate(w.est), setE = <K extends keyof DriveEstInput>(k:K, v:DriveEstInput[K]) => set('est', { ...w.est, [k]:v });
    const rows: [string, string, string][] = [
      ['Total space allocated', '500 PB', fmtBytes(x.allocated)],
      ['Upload QPS', '~240', fmt(x.qps, 1)], ['Peak upload QPS', '480', fmt(x.peak, 1)], ['Download QPS (1:1)', '–', fmt(x.readQps, 1)],
      ['New data per day · per year', '–', `${fmtBytes(x.dayBytes)} · ${fmtBytes(x.yearBytes)}`], [`Space used after ${w.est.years} years`, '–', fmtBytes(x.usedBytes)],
      ['Years until allocated space is used', '–', fmt(x.yearsToFill, 0)], ['Average upload bandwidth', '–', `${fmtBytes(x.ingressBps)}/s`], ['Block servers', '–', `${x.blockServers}`]];
    return {
      ...std, syncLoad:Math.round(x.peak), overrides:{ bs:{ cap:x.blockServers * CH15.filesPerBlockServer, label:`Block servers (×${x.blockServers})` } },
      panel: <div className="space-y-3">
        <Row><Slider label="Signed-up users" min={5} max={200} step={5} value={w.est.usersM} onChange={v => setE('usersM', v)} show={`${w.est.usersM}M`} />
          <Slider label="Daily users" min={1} max={50} value={w.est.dauM} onChange={v => setE('dauM', v)} show={`${w.est.dauM}M`} />
          <Slider label="Free space" min={1} max={50} value={w.est.freeGB} onChange={v => setE('freeGB', v)} show={`${w.est.freeGB} GB`} /></Row>
        <Row><Slider label="Uploads per user per day" min={1} max={10} value={w.est.uploads} onChange={v => setE('uploads', v)} show={`${w.est.uploads}`} />
          <Slider label="Average file" min={100} max={5000} step={100} value={w.est.fileKB} onChange={v => setE('fileKB', v)} show={`${w.est.fileKB} KB`} />
          <Slider label="Peak factor" min={1} max={4} step={0.5} value={w.est.peakX} onChange={v => setE('peakX', v)} show={`${w.est.peakX}×`} />
          <Slider label="Years" min={1} max={10} value={w.est.years} onChange={v => setE('years', v)} show={`${w.est.years}`} /></Row>
        <Tbl caption="Book values (p.4) and the calculation" head={['Quantity', 'Book', 'Calculated']} rows={rows} />
        <Line1>The book’s ~240 and 480 round 231.5 and 463 up. Promised space (500 PB) is not used space: at 10 TB a day it takes over a century to fill.</Line1>
      </div>,
      chartTitle:'Space used vs allocated (PB, log scale) over years',
      chart: <LineChart data={driveStorageSeries(w.est)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="year" fontSize={11} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Used" dataKey="used" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Allocated" dataKey="allocated" stroke={C.bad} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Peak uploads', v:`${fmt(x.peak, 0)}/s` }, { k:'Block servers', v:`${x.blockServers}` }],
      note:`Inputs from book pp.3–4: 50M users, 10M DAU, 10 GB, 2 uploads, 500 KB, peak = 2 × QPS. Years and block-server sizing are additions. ${FLEET_NOTE}`,
    };
  }

  case 'gd-single': {
    const [ns, ...rest] = w.path.replace(/^\/+/, '').replace(/^drive\//, '').split('/'), rel = rest.join('/');
    const found = !!TREE[ns] && TREE[ns].some(f => f.replace(/\/$/, '') === rel.replace(/\/$/, ''));
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Btn on={w.expanded} onClick={() => set('expanded', !w.expanded)}>{w.expanded ? 'Collapse' : 'Expand'} drive/</Btn><Text label="Path" value={w.path} onChange={v => set('path', v)} /></Row>
        <figure className="max-w-sm font-mono text-xs">
          <div className="flex items-center gap-1.5"><span className="text-muted">▾</span><Folder size={14} className="text-accent" />drive</div>
          {Object.entries(TREE).map(([u, files]) => <div key={u} className="ml-5">
            <div className={`flex items-center gap-1.5 ${u === ns ? 'text-accent' : ''}`}><span className="text-muted">{w.expanded ? '▾' : '▸'}</span><Folder size={14} className="text-accent" />{u}</div>
            {w.expanded && files.map(f => <div key={f} className={`ml-9 flex items-center gap-1.5 ${u === ns && f.replace(/\/$/, '') === rel.replace(/\/$/, '') ? 'font-semibold text-accent' : ''}`}>
              {f.endsWith('/') ? <Folder size={13} className="text-accent" /> : <FileText size={13} className="text-muted" />}{f.replace(/\/$/, '')}</div>)}</div>)}
          <figcaption className="mt-1 font-sans text-muted">Figure 15-3: the drive/ directory, {w.expanded ? 'expanded' : 'collapsed'}</figcaption>
        </figure>
        <Line1 tone={found ? 'good' : 'bad'}>{found ? <>Namespace <b>{ns}</b> + relative path <b>{rel}</b> = <span className="font-mono">/drive/{ns}/{rel}</span>, unique on this server.</> : `No such file: a path is namespace/relative path, for example user2/sports.txt.`}</Line1>
        <Line1>One server takes {CH15.filesPerBlockServer} uploads/s in this model; the book’s peak is {fmtInt(CH15_PEAK)}/s. Fine for a start, not for 10M users.</Line1>
      </div>,
      metrics:[{ k:'Disk', v:`${CH15.singleTB} TB` }, { k:'Namespaces', v:`${Object.keys(TREE).length}` }],
      note:`Book p.5: Apache, MySQL, drive/ with one namespace per user, 1 TB. One server = CH15.filesPerBlockServer uploads/s (assumption). Base latency: one average upload, ${fmtInt(CH15_UPLOAD_MS)} ms.`,
    };
  }

  case 'gd-upapi': {
    const size = UPLOAD_SIZES_MB[w.sizeStop], chunkMB = w.chunkKiB * 1024 / 1e6;
    const s = uploadCost(size, 'simple', w.drops, chunkMB), r = uploadCost(size, 'resumable', w.drops, chunkMB);
    const log = (line:string) => set('upLog', [...w.upLog, line].slice(-6));
    const start = () => { set('session', true); set('acked', 0); set('lost', false);
      set('upLog', [`POST https://api.example.com/files/upload?uploadType=resumable  X-Upload-Content-Length: ${DEMO_TOTAL}`, `← 200 OK  Location: …/files/upload?uploadType=resumable&upload_id=${UPLOAD_ID}`]); };
    const send = () => { const end = Math.min(w.acked + DEMO_CHUNK, DEMO_TOTAL) - 1, req = `PUT …upload_id=${UPLOAD_ID}  Content-Range: bytes ${w.acked}-${end}/${DEMO_TOTAL}`;
      if (!w.netUp) { set('lost', true); log(`${req}  ✕ connection lost: the client no longer knows what arrived`); return; }
      set('acked', end + 1); log(end + 1 === DEMO_TOTAL ? `${req}  ← 200 OK: file created` : `${req}  ← 308 Resume Incomplete  Range: bytes=0-${end}`); };
    const status = () => { set('lost', false); log(`PUT …upload_id=${UPLOAD_ID}  Content-Range: bytes */${DEMO_TOTAL}  ← 308  Range: bytes=0-${w.acked - 1}: resume at byte ${w.acked}`); };
    const done = w.acked >= DEMO_TOTAL;
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Btn onClick={start}>1. Start a resumable session</Btn><Btn disabled={!w.session || w.lost || done} onClick={send}>2. Send the next 512 KiB chunk</Btn>
          <Btn disabled={!w.lost} onClick={status}>3. Ask where to resume</Btn><Check label="Network up" value={w.netUp} onChange={v => set('netUp', v)} /></Row>
        {w.upLog.length > 0 && <Code>{w.upLog.join('\n')}</Code>}
        <Line1 tone={done ? 'good' : w.lost ? 'bad' : undefined}>{done ? 'Uploaded: no byte was sent twice.' : w.lost ? 'The connection dropped. Restore the network, then ask the server which bytes it has before sending more.' : `${fmtBytes(w.acked)} of ${fmtBytes(DEMO_TOTAL)} confirmed by the server.`}</Line1>
        <Row><Slider label="File size" min={0} max={UPLOAD_SIZES_MB.length - 1} value={w.sizeStop} onChange={v => set('sizeStop', v)} show={sizeT(size)} />
          <Slider label="Network drops" min={0} max={3} step={0.25} value={w.drops} onChange={v => set('drops', v)} show={`${w.drops} per GB`} />
          <Seg label="Chunk" value={w.chunkKiB} options={[256, 1024, 8192, 65536].map(v => ({ v, t:v >= 1024 ? `${v / 1024} MiB` : `${v} KiB` }))} onChange={v => set('chunkKiB', v)} /></Row>
        <Tbl caption={`Uploading ${sizeT(size)} from a phone (${CH15.mobileMBps} MB/s), expected values`} head={['', 'Simple', 'Resumable']}
          rows={[['Data sent', mb(s.sent), mb(r.sent)], ['Requests', fmt(s.requests, 1), fmt(r.requests, 1)], ['Time', sec(s.seconds), sec(r.seconds)],
            ['Recommended by [2]', size <= CH15.simpleMaxMB ? <Mark key="a" ok>Yes, ≤ 5 MB</Mark> : <Mark key="a" ok={false}>No</Mark>, size > CH15.simpleMaxMB ? <Mark key="b" ok>Yes</Mark> : 'Works, one extra request']]} />
      </div>,
      chartTitle:'Expected MB sent against file size (log scale)',
      chart: <LineChart data={uploadSeries(w.drops, chunkMB)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="size" fontSize={10} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Simple (restart on drop)" dataKey="simple" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Resumable" dataKey="resumable" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Simple sends', v:mb(s.sent), tone:s.sent > 1.5 * size ? 'bad' : undefined }, { k:'Resumable sends', v:mb(r.sent), tone:'good' }],
      note:`Protocol from reference [2]: session URI, 308 Resume Incomplete with a Range header, Content-Range: bytes */total to ask. Simple upload restarts after a drop: E[sent] = (e^(rS) − 1) ÷ r. Drops per GB (CH15.dropsPerGB) and phone speed (CH15.mobileMBps) are assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'gd-readapi': {
    const known = w.rPath === '/recipes/soup/best_soup.txt', list = REVISIONS.slice(0, w.limit);
    const url = w.req === 'download' ? 'files/download' : 'files/list_revisions';
    const body = w.req === 'download' ? `{\n  "path": "${w.rPath}"\n}` : `{\n  "path": "${w.rPath}",\n  "limit": ${w.limit}\n}`;
    const refused = !w.https ? 'Refused: every API uses HTTPS. Resend over https://.' : !w.auth ? '401 Unauthorized: every API requires authentication. Sign in and send the token.' : null;
    const resp = refused ?? (!known ? `404 Not Found: no file at ${w.rPath}. Check the path.` : w.req === 'download'
      ? '200 OK: metadata lists 3 blocks; the client downloads them from block servers and joins them in order.'
      : `200 OK\n${list.map(v => `revision ${v.id}  ${v.at}  from ${v.device}`).join('\n')}${REVISIONS.length > w.limit ? `\n… ${REVISIONS.length - w.limit} older revisions not returned` : ''}`);
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Seg label="API" value={w.req} options={[{ v:'download', t:'Download a file' }, { v:'revisions', t:'Get file revisions' }]} onChange={v => set('req', v)} />
          <Text label="path" value={w.rPath} onChange={v => set('rPath', v)} /></Row>
        <Row>{w.req === 'revisions' && <Slider label="limit" min={1} max={40} value={w.limit} onChange={v => set('limit', v)} show={`${w.limit}`} />}
          <Check label="HTTPS" value={w.https} onChange={v => set('https', v)} /><Check label="Authenticated" value={w.auth} onChange={v => set('auth', v)} /></Row>
        <Code>{`${w.https ? 'https' : 'http'}://api.example.com/${url}\n${body}`}</Code>
        <Code>{resp}</Code>
      </div>,
      metrics:[{ k:'Response', v:refused ? 'Refused' : known ? '200 OK' : '404', tone:refused || !known ? 'bad' : 'good' }, ...(w.req === 'revisions' && known && !refused ? [{ k:'Revisions returned', v:`${list.length} of ${REVISIONS.length}` }] : [])],
      note:`Endpoints and example params from book p.6. Revision rows are sample data. ${FLEET_NOTE}`,
    };
  }

  case 'gd-full': {
    const users = w.fullUsersK * 1000, used = Math.min(CH15.singleTB * 1e12, w.days * users * CH15.uploadsPerDay * CH15.avgFileKB * 1e3), free = CH15.singleTB * 1e12 - used;
    const alert = free <= CH15.alertFreeMB * 1e6, full = fillDays(users);
    return {
      ...std, hot:alert ? ['disk'] : undefined, outage:free <= 0,
      panel: <div className="space-y-3">
        <Row><Slider label="Users" min={1} max={100} value={w.fullUsersK} onChange={v => set('fullUsersK', v)} show={`${w.fullUsersK}k`} />
          <Slider label="Days since launch" min={0} max={365} value={w.days} onChange={v => set('days', v)} show={`${w.days}`} /></Row>
        <figure className="max-w-md">
          <div className="flex items-center gap-3"><HardDrive size={40} className="text-muted" />
            <div className="flex-1"><div className="mb-1 text-center text-sm">/drive</div>
              <div className="h-6 w-full border border-line bg-paper"><div className={`h-full ${alert ? 'bg-bad' : 'bg-accent'}`} style={{ width:`${used / (CH15.singleTB * 1e12) * 100}%` }} /></div>
              <div className="mt-1 text-center text-sm">{fmtBytes(Math.max(0, free))} free of {CH15.singleTB} TB</div></div></div>
          <figcaption className="text-xs text-muted">Figure 15-4: the space-full alert, redrawn live. The book’s alert shows 10 MB free.</figcaption>
        </figure>
        <Line1 tone={alert ? 'bad' : undefined}>{free <= 0 ? 'The disk is full: every upload fails, for every user. Shard the data across servers (next stage).' : alert ? 'Alert: under 10 MB left. Uploads will fail any minute.' : `At ${fmtInt(users)} users × 2 × 500 KB a day, the disk is full on day ${fmt(full, 0)}.`}</Line1>
      </div>,
      chartTitle:'Free space (GB) over days',
      chart: <LineChart data={fillSeries(users, Math.max(30, Math.ceil(full * 1.2)))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="day" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} />
        <ReferenceLine x={Math.round(full)} stroke={C.bad} strokeDasharray="4 4" /><Line name="Free GB" dataKey="freeGB" stroke={C.accent} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Disk full on day', v:fmt(full, 0), tone:w.days >= full ? 'bad' : undefined }, { k:'Free', v:fmtBytes(Math.max(0, free)), tone:alert ? 'bad' : undefined }],
      note:`Book p.6: 1 TB, alert at 10 MB free. Upload rate per user from book p.3. Users and days are illustrative. One server = CH15.filesPerBlockServer uploads/s.`,
    };
  }

  case 'gd-shard': {
    const n = w.fifth ? 5 : 4, k = w.uid % n, x = driveEstimate(DRIVE_EST_DEFAULTS), moved = Math.round(movedModN(4) * 100);
    return {
      ...std, hide:w.fifth ? [] : ['s5'], focus:['mod', `s${k + 1}`],
      edges:Array.from({ length:n }, (_, i) => ({ id:`mod-s${i + 1}`, source:'mod', target:`s${i + 1}`, label:i === k ? `user ${w.uid}` : undefined })),
      overrides:{ mod:{ label:`user_id % ${n}` } },
      panel: <div className="space-y-3">
        <Row><label className="flex items-center gap-2">user_id <input type="number" min={0} value={w.uid} onChange={e => set('uid', Math.max(0, Math.floor(+e.target.value || 0)))} className="w-24 rounded border border-line px-2 py-1 tabular-nums" /></label>
          <span>{w.uid} % {n} = {k} → <b>Server{k + 1}</b></span><Check label="Add Server5" value={w.fifth} onChange={v => set('fifth', v)} /></Row>
        <Line1>Each server holds {fmtInt(CH15.signedUp / n)} users and gains {fmtBytes(x.dayBytes / n)} a day.</Line1>
        {w.fifth && <Line1 tone="bad">With % 5 instead of % 4, {moved}% of users map to a different server, and all their files must move. Consistent hashing (chapter 5) would move {Math.round(movedRing(4) * 100)}%.</Line1>}
      </div>,
      chartTitle:'Share of users that move when one server is added: modulo vs consistent hashing',
      chart: <LineChart data={[2, 3, 4, 5, 6, 8, 10, 16].map(m => ({ m, mod:Math.round(movedModN(m) * 100), ring:Math.round(movedRing(m) * 100) }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={4} stroke={C.soft} strokeDasharray="4 4" /><Line name="user_id % N" dataKey="mod" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Consistent hashing" dataKey="ring" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Server', v:`Server${k + 1}` }, { k:'Users moved by adding one', v:w.fifth ? `${moved}%` : '–', tone:w.fifth ? 'bad' : undefined }],
      note:`Figure 15-5: user_id % 4 (book p.7). Moved share: N ÷ (N + 1) for modulo, 1 ÷ (N + 1) for a ring (chapter 5 model). Each server: CH15_FLEET_CAP ÷ 4 uploads/s. ${FLEET_NOTE}`,
    };
  }

  case 'gd-s3': {
    const a = w.repl === 'none' ? 1 : w.repl === 'cross' ? 1 : 4, b = w.repl === 'cross' || w.repl === 'both' ? 3 : 0;
    const regDown = !alive('rA'), bucketDown = !alive('bucket'), survivesRegion = b > 0, survivesBucket = w.repl !== 'none';
    const hide = [...(w.repl === 'same' || w.repl === 'both' ? [] : ['a1', 'a2', 'a3']), ...(b > 0 ? [] : ['b1', 'b2', 'b3'])];
    const loss = lossAB(a, b), avail = b > 0 ? replAvailability('cross') : w.repl === 'none' ? MODEL.slaAvailability : replAvailability('same');
    const offA = regDown ? Object.fromEntries(['bucket', 'a1', 'a2', 'a3'].map(id => [id, { label:id === 'bucket' ? 'Bucket (Region A, offline)' : 'Replica, Region A (offline)' }])) : {};
    return {
      ...std, hide, overrides:offA,
      kill:{ bucket:[!survivesBucket, survivesBucket ? (b > 0 && w.repl === 'cross' ? 'Region B’s replica serves the file.' : 'Another replica in Region A serves the file.') : 'The only copy is gone: data loss, and every read fails.'],
        rA:[!survivesRegion, survivesRegion ? 'Region A is down. Region B holds copies and serves every file.' : 'Region A is down and every copy is there: files are unavailable, and lost if it is a disaster.'] },
      panel: <div className="space-y-3">
        <Row><Seg label="Replication" value={w.repl} options={[{ v:'none', t:'None' }, { v:'same', t:'Same region' }, { v:'cross', t:'Cross region' }, { v:'both', t:'Both' }]} onChange={v => set('repl', v)} /></Row>
        <Line1>{w.repl === 'none' ? 'One copy on one disk: a disk failure is data loss.' : w.repl === 'same' ? 'The bucket and three replicas, all in Region A: survives disks and servers, not the region.'
          : w.repl === 'cross' ? 'The bucket in Region A, three replicas in Region B: survives losing Region A.' : 'Three replicas in each region, as the decoupled design asks: “two separate geographical regions”.'}</Line1>
        {(regDown || bucketDown) && <Line1 tone={(regDown && !survivesRegion) || (bucketDown && !survivesBucket) ? 'bad' : 'good'}>{regDown ? (survivesRegion ? 'Region A is down; Region B serves.' : 'Region A is down with every copy in it.') : (survivesBucket ? 'The bucket’s copy is lost; a replica serves.' : 'The only copy is lost.')}</Line1>}
      </div>,
      chartTitle:'Modeled durability (nines) against total copies. Dashed: S3’s 11-nines design target [3]',
      chart: <LineChart data={replSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="copies" fontSize={11} /><YAxis fontSize={11} domain={[0, 14]} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={CH15.s3DurabilityNines} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Same region" dataKey="same" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Split over two regions" dataKey="cross" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Durability', v:`${fmt(ninesOf(loss), 1)} nines`, tone:b > 0 ? 'good' : w.repl === 'none' ? 'bad' : undefined }, { k:'Availability', v:`${fmt(avail * 100, 6)}%` }, { k:'Copies', v:`${a + b}` }],
      note:`Same region plateaus at the chance of losing the whole region (CH15.regionLossPerYear); two regions multiply. Copy loss CH15.copyLossPerYear and disk AFR CH15.diskAfr are assumptions; S3 targets from reference [3]. ${FLEET_NOTE}`,
    };
  }

  case 'gd-decouple': {
    const apis = ['api1', 'api2', 'api3'].filter(alive).length;
    return {
      ...std,
      panel: <div className="space-y-3">
        <Tbl caption="What each tier fixes" head={['Tier', 'Fixes', 'Now']} rows={[
          ['Load balancer', 'Spreads traffic; reroutes around a dead server', alive('lb') ? 'Active' : <Mark key="l" ok={false}>Failed over to standby</Mark>],
          ['API servers', 'Add or remove with traffic', `${apis} of 3 up`],
          ['Metadata DB', 'Off the web server, replicated and sharded', alive('mdb') ? 'Master up' : <Mark key="m" ok={false}>Promoting a slave (≈ {CH15.promoteS} s write pause)</Mark>],
          ['File storage (S3)', 'Replicated in two regions', alive('files') ? 'Region A serving' : <Mark key="f" ok>Region B serving</Mark>]]} />
      </div>,
      metrics:[{ k:'API servers up', v:`${apis} of 3`, tone:apis < 3 ? 'bad' : undefined }],
      note:`Book p.8. Each API server = CH15_FLEET_CAP ÷ 3 uploads/s. Slave promotion CH15.promoteS (assumption). ${FLEET_NOTE}`,
    };
  }

  case 'gd-conflict': {
    const second = w.first === 1 ? 2 : 1, win = `u${w.first}`, lose = `u${second}`;
    const edges: E[] = [{ id:'u1-bs', source:'u1', target:'bs', label:'save' }, { id:'u2-bs', source:'u2', target:'bs', label:'save' },
      ...(w.cStep >= 2 ? [{ id:`bs-${win}`, source:'bs', target:win, label:'synced' }] : []), ...(w.cStep >= 3 ? [{ id:`bs-${lose}`, source:'bs', target:lose, label:'conflict' }] : [])];
    const fast = conflictPct(w.savesHr, fastSyncS()), slow = conflictPct(w.savesHr, CH15.slowPollS / 2 + fastSyncS());
    const resolved = { merge:'Merged: one file with both users’ changes; the conflicted copy is deleted.', server:`Kept the server version (user ${w.first}’s); user ${second}’s copy is discarded.`, local:`User ${second}’s copy overrides the server version and becomes the next version.` };
    return {
      ...std, edges, hot:w.cStep >= 3 ? [lose] : undefined,
      panel: <div className="space-y-3">
        <Row><Seg label="Processed first" value={w.first} options={[{ v:1 as 1|2, t:'User 1' }, { v:2 as 1|2, t:'User 2' }]} onChange={v => { set('first', v); set('resolve', ''); }} />
          <Btn disabled={w.cStep <= 1} onClick={() => set('cStep', w.cStep - 1)}>Back</Btn><Btn disabled={w.cStep >= 3} onClick={() => set('cStep', w.cStep + 1)}>Next step</Btn></Row>
        <ConflictFig step={w.cStep} first={w.first} />
        {w.cStep >= 3 && <>
          <figure className="max-w-xl space-y-1 rounded border border-line bg-white p-2 text-xs">
            <div className="flex items-center gap-2"><FileText size={14} className="text-accent" />SystemDesignInterview</div>
            {!w.resolve && <div className="flex items-center gap-2 text-bad"><FileText size={14} />SystemDesignInterview_user {second}_conflicted_copy_2019-05-01</div>}
            <figcaption className="text-muted">Figure 15-9: user {second} sees both copies, redrawn</figcaption>
          </figure>
          <Row><Btn on={w.resolve === 'merge'} onClick={() => set('resolve', 'merge')}>Merge both</Btn><Btn on={w.resolve === 'server'} onClick={() => set('resolve', 'server')}>Keep the server version</Btn>
            <Btn on={w.resolve === 'local'} onClick={() => set('resolve', 'local')}>Override with my copy</Btn></Row>
          {w.resolve && <Line1 tone="good">{resolved[w.resolve]}</Line1>}</>}
        <Row><Slider label="Saves per hour by the other user" min={1} max={120} value={w.savesHr} onChange={v => set('savesHr', v)} show={`${w.savesHr}`} /></Row>
        <Line1>A save conflicts if the other user saved while the change was still on its way. Fast sync ({sec(fastSyncS())}): <b>{fmt(fast, 2)}%</b> of saves conflict. Checking every 5 minutes: <b>{fmt(slow, 1)}%</b>.</Line1>
      </div>,
      chartTitle:'Saves that conflict (%) against the other user’s saves per hour',
      chart: <LineChart data={conflictSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="perHour" fontSize={11} /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Polling every 5 min" dataKey="slow" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Notified at once" dataKey="fast" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Conflict rate, fast sync', v:`${fmt(fast, 2)}%`, tone:'good' }, { k:'Conflict rate, 5-min polling', v:`${fmt(slow, 1)}%`, tone:'bad' }],
      note:`Book pp.8–9; file name format from Figure 15-9. Conflict chance = 1 − e^(−saves × window), the window being the sync delay (fastSyncS, CH15.slowPollS: assumptions). ${FLEET_NOTE}`,
    };
  }

  case 'gd-hld': {
    const [t, d] = HLD_TEXT[w.comp], up = load, down = load * CH15.readsPerWrite;
    return {
      ...std, focus:[w.comp],
      panel: <div className="space-y-3">
        <Row><Seg label="Component" value={w.comp} options={(Object.keys(HLD_TEXT) as Comp[]).map(v => ({ v, t:HLD_TEXT[v][0] }))} onChange={v => set('comp', v)} /></Row>
        <Line1><b>{t}.</b> {d}</Line1>
        <Tbl caption={`Work per second at ${fmtInt(load)} uploads/s (and as many downloads)`} head={['Component', 'Per second']} rows={[
          ['Block servers: files in and out', fmtInt(up + down)], ['Cloud storage: new data', `${fmtBytes(up * CH15.avgFileKB * 1e3)}/s`],
          ['Metadata DB: rows written', fmtInt(up * CH15_META_WRITES)], ['Notification service: events (pending, uploaded)', fmtInt(up * 2)]]} />
      </div>,
      metrics:[{ k:'Metadata writes', v:`${fmtInt(up * CH15_META_WRITES)}/s` }, { k:'Notifications', v:`${fmtInt(up * 2)}/s` }],
      note:`Book pp.10–11. Rows per upload CH15_META_WRITES (file, file_version, blocks). ${FLEET_NOTE}`,
    };
  }

  case 'gd-block': {
    const size = SIZE_STOPS[w.bSize], p = blockPipeline(size, w.kind), many = p.blocks > 2;
    const hide = p.blocks === 1 ? ['b2', 'c2', 'e2', 'bn', 'cn', 'en'] : p.blocks === 2 ? ['b2', 'c2', 'e2'] : [];
    return {
      ...std, hide,
      overrides:{ b1:{ label:p.blocks === 1 ? `Block 1 (${fmt(size, 1)} MB)` : `Block 1 (${CH15.blockMB} MB)` }, b2:{ label:`Block 2 (${CH15.blockMB} MB)` },
        bn:{ label:`Block ${p.blocks} (${fmt(p.lastMB, 1)} MB)${many ? `: ${p.blocks - 3} more between` : ''}` } },
      panel: <div className="space-y-3">
        <Row><Slider label="File size" min={0} max={SIZE_STOPS.length - 1} value={w.bSize} onChange={v => set('bSize', v)} show={sizeT(size)} />
          <Seg label="Type" value={w.kind} options={KINDS} onChange={v => set('kind', v)} /></Row>
        <Tbl head={['Step', 'Result']} rows={[['1. Split into 4 MB blocks', `${fmtInt(p.blocks)} blocks`],
          ['2. Compress each block', `${mb(p.compressed)} (${fmt(p.ratio, 2)}:1${w.kind === 'text' ? ', gzip or bzip2' : w.kind === 'image' || w.kind === 'video' ? ': already compressed' : ''})`],
          ['3. Encrypt each block', `+${fmtInt(p.blocks * (CH15.nonceBytes + CH15.tagBytes))} bytes of nonce and tag`], ['4. Upload to cloud storage', mb(p.encrypted)]]} />
      </div>,
      chartTitle:'MB at each step',
      chart: <BarChart data={[{ k:'Original', v:+size.toFixed(2) }, { k:'Compressed', v:+p.compressed.toFixed(2) }, { k:'Encrypted', v:+p.encrypted.toFixed(2) }]}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} />
        <Bar dataKey="v" name="MB" isAnimationActive={false}><Cell fill={C.soft} /><Cell fill={p.ratio > 1.2 ? C.good : C.bad} /><Cell fill={C.accent} /></Bar></BarChart>,
      metrics:[{ k:'Blocks', v:fmtInt(p.blocks) }, { k:'Saved by compression', v:`${fmt((1 - 1 / p.ratio) * 100, 0)}%`, tone:p.ratio > 1.2 ? 'good' : 'bad' }],
      note:`Block size 4 MB (book p.10 [6]). Compression ratios CH15.ratio are assumptions; AES-GCM nonce and tag (CH15.nonceBytes, CH15.tagBytes) per NIST SP 800-38D. ${FLEET_NOTE}`,
    };
  }

  case 'gd-delta': {
    const N = 10, ratio = MODEL.compressionRatio;
    const changed = w.dMode === 'edit' ? [...w.changed].sort((a, b) => a - b) : Array.from({ length:insertChanged(N, w.insertAt, w.dMode) }, (_, k) => w.insertAt + k);
    const fullMB = N * CH15.blockMB / ratio, sentMB = changed.length * CH15.blockMB / ratio;
    const ids = changed.map(k => `b${k}`);
    return {
      ...std, focus:ids,
      edges:ids.map(id => ({ id:`${id}-cloud`, source:id, target:'cloud', label:'changed only' })),
      overrides:{ cloud:{ label:changed.length ? `Cloud storage: ${changed.length <= 4 ? changed.map(k => `Block ${k}`).join(', ') : `${changed.length} blocks`}` : 'Cloud storage: nothing to send' } },
      panel: <div className="space-y-3">
        <Row><Seg label="Change" value={w.dMode} options={[{ v:'edit' as DMode, t:'Edit blocks' }, { v:'fixed' as DMode, t:'Insert bytes: fixed blocks' }, { v:'rolling' as DMode, t:'Insert bytes: rolling checksum [7]' }]} onChange={v => set('dMode', v)} /></Row>
        {w.dMode === 'edit'
          ? <div className="flex flex-wrap gap-1.5" role="group" aria-label="Blocks">{Array.from({ length:N }, (_, k) => k + 1).map(k =>
              <button key={k} aria-pressed={w.changed.includes(k)} onClick={() => set('changed', flip(w.changed, k))}
                className={`w-20 rounded border px-2 py-1 text-xs ${w.changed.includes(k) ? 'border-ink bg-ink text-white' : 'border-line hover:border-accent'}`}>Block {k}</button>)}</div>
          : <Row><Slider label="Insert bytes inside block" min={1} max={N} value={w.insertAt} onChange={v => set('insertAt', v)} show={`${w.insertAt}`} /></Row>}
        <Line1 tone={changed.length <= 2 ? 'good' : 'bad'}>{w.dMode === 'fixed' ? `Every block from ${w.insertAt} on now starts at a different byte, so ${changed.length} blocks look new.`
          : w.dMode === 'rolling' ? `The rolling checksum finds blocks ${w.insertAt + 1}–${N} at their new offsets: only block ${w.insertAt} is sent. The signature costs ${signatureBytes(N)} bytes (${N} × (4 + 16)).`
          : `${changed.length} of ${N} blocks changed.`} Sent: <b>{mb(sentMB)}</b> instead of {mb(fullMB)}; {sec(sentMB / CH15.mobileMBps)} on a phone instead of {sec(fullMB / CH15.mobileMBps)}.</Line1>
      </div>,
      chartTitle:'MB sent for a 40 MB text file against blocks changed',
      chart: <LineChart data={deltaSeries(N, ratio)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="changed" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={changed.length} stroke={C.soft} strokeDasharray="4 4" /><Line name="Whole file" dataKey="full" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Delta sync" dataKey="delta" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Blocks sent', v:`${changed.length} of ${N}` }, { k:'Bandwidth saved', v:`${fmt((1 - sentMB / fullMB) * 100, 0)}%`, tone:sentMB < fullMB / 2 ? 'good' : 'bad' }],
      note:`Ten 4 MB blocks, compressed 2:1 (MODEL.compressionRatio). rsync checksum sizes from reference [7]; librsync [8]. Phone speed CH15.mobileMBps (assumption). ${FLEET_NOTE}`,
    };
  }

  case 'gd-consistency': {
    const remaining = CH15.cacheTtlS * 0.75, stale = w.saved && !w.inval && w.tRead < remaining;
    return {
      ...std, hot:stale ? ['cr'] : undefined,
      edges:[{ id:'c1-api', source:'c1', target:'api' }, { id:'c2-api', source:'c2', target:'api' }, { id:'api-cm', source:'api', target:'cm', label:'read' }, { id:'api-cr', source:'api', target:'cr', label:'read' },
        { id:'api-dbm', source:'api', target:'dbm', label:'write' }, { id:'cm-cr', source:'cm', target:'cr', label:'replicate' }, { id:'dbm-dbs', source:'dbm', target:'dbs', label:'replicate' },
        ...(w.inval ? [{ id:'dbm-cm', source:'dbm', target:'cm', label:'invalidate' }] : [])],
      panel: <div className="space-y-3">
        <Row><Check label="Invalidate caches on database write" value={w.inval} onChange={v => set('inval', v)} /><Btn on={w.saved} onClick={() => set('saved', !w.saved)}>{w.saved ? 'Undo the save' : 'Client 1 saves version 2'}</Btn>
          <Slider label="Client 2 reads after" min={0} max={CH15.cacheTtlS} value={w.tRead} onChange={v => set('tRead', v)} show={`${w.tRead} s`} /></Row>
        <Tbl head={['', 'Sees']} rows={[['Client 1 (just saved)', w.saved ? 'Version 2' : 'Version 1'],
          ['Client 2 (through the cache replica)', !w.saved ? 'Version 1' : stale ? <Mark key="s" ok={false}>Version 1: stale for another {fmt(remaining - w.tRead, 0)} s</Mark> : <Mark key="s" ok>Version 2</Mark>]]} />
        <Tbl caption="Database choice" head={['', 'Relational', 'NoSQL']} rows={[['ACID [9]', <Mark key="a" ok>Native</Mark>, <Mark key="b" ok={false}>Build it into sync logic</Mark>], ['This design', <Mark key="c" ok>Chosen</Mark>, '–']]} />
      </div>,
      chartTitle:'Reads that return the old version (%) against seconds after a write',
      chart: <LineChart data={staleSeries(CH15.cacheTtlS)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit=" s" /><YAxis fontSize={11} unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="TTL only (eventual)" dataKey="ttl" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Invalidate on write" dataKey="inval" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Stale reads now', v:`${fmt(w.saved ? staleReadPct(w.tRead, w.inval) : 0, 0)}%`, tone:stale ? 'bad' : 'good' }],
      note:`Book p.13. Cache TTL CH15.cacheTtlS (assumption); a cached entry has uniform remaining life; the demo's replica had 45 s left. ${FLEET_NOTE}`,
    };
  }

  case 'gd-schema': {
    const v = VERSIONS[w.ver - 1], m = metaRows();
    return {
      ...std,
      panel: <div className="space-y-3">
        <figure><div className="flex flex-wrap gap-3">{SCHEMA.map(t => <SchemaFig key={t.name} {...t} />)}</div>
          <figcaption className="mt-1 text-xs text-muted">Figure 15-13: the metadata schema, redrawn with its printed column names</figcaption></figure>
        <Row><Seg label="Rebuild best_soup.txt at version" value={w.ver} options={VERSIONS.map(x => ({ v:x.v, t:`${x.v}` }))} onChange={x => set('ver', x)} /></Row>
        <Code>{`SELECT block_id FROM block\n WHERE file_version_id = ${v.id}   -- version ${v.v}, saved from the ${v.device}\n ORDER BY block_order;\n→ ${v.blocks.join(', ')}`}</Code>
        <Line1>Versions share unchanged blocks: version 2 rewrote block 2 only, version 3 appended one. The text says each block’s hash is stored; the figure omits that column, so add one.</Line1>
      </div>,
      metrics:[{ k:'Metadata rows a day', v:fmtInt(m.rows) }, { k:'Metadata per day', v:`${fmtBytes(m.bytes)} vs ${fmtBytes(m.dataBytes)} of files` }],
      note:`Book p.14. Rows per upload CH15_META_WRITES; bytes per row CH15.metaRowBytes (assumption). Capacity: one shard, MODEL.dbQpsPerNode ÷ ${CH15_META_WRITES} uploads/s. Sample rows are illustrative.`,
    };
  }

  case 'gd-upload': {
    const bsDown = !alive('bs'), failAt = 4, size = SIZE_STOPS[w.uSize], t = uploadTiming(size, 'text');
    const at = w.uStep, blocked = bsDown && at > failAt;
    const status = at < 2 ? 'none' : at < 8 || blocked ? 'pending' : 'uploaded';
    const c2 = at < 4 ? 'Nothing yet' : at < 10 || blocked ? 'Sees the file as being uploaded' : 'Sees the file, fully uploaded';
    return {
      ...std, focus:at > 0 ? UP_FOCUS[at - 1] : ['c1'], hot:blocked ? ['bs'] : undefined,
      panel: <div className="space-y-3">
        <Row><Btn disabled={at === 0} onClick={() => set('uStep', 0)}>Reset</Btn><Btn disabled={at >= UP_MSGS.length} onClick={() => set('uStep', at + 1)}>Next step</Btn>
          <span className="text-xs text-muted">{at === 0 ? 'Client 1 adds a file.' : UP_MSGS[at - 1].label}</span>
          <Slider label="File size" min={0} max={SIZE_STOPS.length - 1} value={w.uSize} onChange={v => set('uSize', v)} show={sizeT(size)} /></Row>
        <SeqN lanes={UP_LANES} msgs={UP_MSGS} at={at} failFrom={bsDown ? failAt : undefined} caption="Figure 15-14: the upload flow, redrawn. Steps 1–4 and 2.1–2.6 run in parallel." />
        <Tbl head={['', 'Now']} rows={[['File status in metadata DB', status === 'none' ? '–' : status === 'pending' ? <Mark key="p" ok={false}>pending</Mark> : <Mark key="u" ok>uploaded</Mark>], ['Client 2', c2]]} />
        {blocked && <Line1 tone="bad">Block servers are down: 2.1 fails, so the file stays pending. Client 1 retries; restore them to continue.</Line1>}
        <Line1>Time for {sizeT(size)} of text on a desktop link: to block servers {sec(t.toBlock)}, to cloud storage {sec(t.toCloud)}, callback and status {sec(t.callback)}: <b>{sec(t.total)}</b>.</Line1>
      </div>,
      metrics:[{ k:'Status', v:status === 'none' ? '–' : status, tone:status === 'uploaded' ? 'good' : status === 'pending' ? 'bad' : undefined }, { k:'Upload time', v:sec(t.total) }],
      note:`Book pp.14–15. Times use MODEL.internetMBps, CH15.dcMBps and CH15.rttMs (assumptions). ${FLEET_NOTE}`,
    };
  }

  case 'gd-download': {
    const at = w.dStep, t = downloadTiming(w.dChangedMB), offline = !w.online, notifDown = !alive('notif');
    return {
      ...std, focus:offline && at >= 1 ? ['queue'] : at > 0 ? DN_FOCUS[at - 1] : ['notif'],
      panel: <div className="space-y-3">
        <Row><Btn disabled={at === 0} onClick={() => set('dStep', 0)}>Reset</Btn><Btn disabled={at >= DN_MSGS.length || (offline && at >= 1)} onClick={() => set('dStep', at + 1)}>Next step</Btn>
          <Check label="Client 2 online" value={w.online} onChange={v => { set('online', v); if (!v) set('dStep', Math.min(at, 1)); }} />
          <Slider label="Changed (compressed)" min={0.5} max={40} step={0.5} value={w.dChangedMB} onChange={v => set('dChangedMB', v)} show={`${w.dChangedMB} MB`} /></Row>
        <SeqN lanes={DN_LANES} msgs={DN_MSGS} at={offline ? Math.min(at, 0) : at} caption="Figure 15-15: the download flow, redrawn" />
        {offline && <Line1 tone="bad">Client 2 is offline: the change is kept in the offline backup queue. Turn it back online and it pulls steps 2–9.</Line1>}
        {notifDown && <Line1 tone="bad">The notification service is down: step 1 never arrives. Client 2 finds the change when it reconnects.</Line1>}
        <Line1>Once notified: metadata {sec(t.meta)}, blocks {sec(t.blocks)}. File rebuilt <b>{sec(t.total)}</b> after the change was announced.</Line1>
      </div>,
      metrics:[{ k:'Sync time', v:sec(t.total) }, { k:'Client 2', v:offline ? 'Offline: queued' : at >= DN_MSGS.length ? 'Up to date' : 'Syncing', tone:offline ? 'bad' : at >= DN_MSGS.length ? 'good' : undefined }],
      note:`Book pp.15–16. Times use MODEL.internetMBps and CH15.rttMs (assumptions). ${FLEET_NOTE}`,
    };
  }

  case 'gd-notify': {
    const ch = CH_STOPS[w.chHr], lpReq = longPollPerHour(ch, w.lpS), lpB = longPollBytes(ch, w.lpS), wsB = wsBytes(ch), servers = notifServers();
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Slider label="File changes per hour" min={0} max={CH_STOPS.length - 1} value={w.chHr} onChange={v => set('chHr', v)} show={`${CH_STOPS[w.chHr]}`} />
          <Slider label="Long-poll timeout" min={30} max={480} step={30} value={w.lpS} onChange={v => set('lpS', v)} show={`${w.lpS} s`} /></Row>
        <Tbl caption="One client, per hour" head={['', 'Long polling', 'WebSocket']} rows={[['Requests or frames', fmt(lpReq, 1), fmt(ch + 2 * 3600 / CH15.wsPingS, 1)],
          ['Overhead bytes', fmtBytes(lpB), fmtBytes(wsB)], ['Direction needed', 'Server → client: enough', 'Both ways: unused'], ['Stateful connection', 'Held, but any server can answer the next one', 'Pinned to one server']]} />
        <Line1 tone={ch <= 10 ? 'good' : 'bad'}>{ch <= 10 ? `At ${ch} changes an hour, long polling costs ${fmtBytes(lpB)} an hour per client: cheap, and nothing needs to flow the other way.` : `At ${ch} changes an hour, every change is a new request with headers: this is chat territory, where WebSocket wins.`}</Line1>
        <Line1>{fmtInt(CH15.dau * CH15.onlinePct / 100)} clients online at peak need {servers} notification servers at {fmtInt(CH15.connsPerNotifServer)} connections each [6].</Line1>
      </div>,
      chartTitle:'Overhead bytes per client per hour (log) against file changes per hour (log)',
      chart: <LineChart data={notifySeries(w.lpS)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="c" fontSize={11} scale="log" domain={['auto', 'auto']} type="number" ticks={[1, 10, 100, 1000]} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={ch} stroke={C.soft} strokeDasharray="4 4" /><Line name="Long polling" dataKey="lp" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="WebSocket" dataKey="ws" stroke={C.muted} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Long-poll requests', v:`${fmt(lpReq, 1)}/h` }, { k:'Notification servers', v:`${servers}` }],
      note:`Book pp.16–17; Dropbox uses long polling [10]; 1M connections per machine [6]. Requests/h = 3600λ ÷ (1 − e^(−λT)). Header bytes CH12.httpHeaderBytes, frame CH12.wsFrameBytes, ping CH15.wsPingS, online share CH15.onlinePct (assumptions). ${FLEET_NOTE}`,
    };
  }

  case 'gd-dedupe': {
    const seen: Record<string, Set<string>> = {}; let total = 0, stored = 0;
    const rows = w.uploaded.map(i => { const f = DUP_FILES[i], key = w.scope === 'global' ? '*' : f.who; const s = (seen[key] ??= new Set<string>());
      const fresh = f.blocks.filter(b => !s.has(b)); f.blocks.forEach(b => s.add(b)); total += f.blocks.length; stored += fresh.length;
      return [f.name, f.blocks.map(b => hashHex(b).slice(0, 6)).join(' '), fresh.length ? <Mark key={f.name} ok={false}>{fresh.length} new</Mark> : <Mark key={f.name} ok>0 new: all seen</Mark>]; });
    const x = driveEstimate(DRIVE_EST_DEFAULTS), dup = CH15.dupPct + (w.scope === 'global' ? CH15.crossDupPct : 0);
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Seg label="De-duplicate within" value={w.scope} options={[{ v:'account' as const, t:'One account' }, { v:'global' as const, t:'All accounts' }]} onChange={v => set('scope', v)} />
          {DUP_FILES.map((f, i) => <Btn key={f.name} on={w.uploaded.includes(i)} onClick={() => set('uploaded', w.uploaded.includes(i) ? w.uploaded.filter(j => j !== i) : [...w.uploaded, i])}>Upload {f.name}</Btn>)}</Row>
        {rows.length > 0 ? <Tbl caption="Uploads in order: block hashes (first 6 hex digits)" head={['File', 'Block hashes', 'Stored']} rows={rows} /> : <Line1>Upload files to see which blocks are stored.</Line1>}
        {w.scope === 'global' && <Line1 tone="bad">Across accounts, User B’s trip.jpg costs nothing, and its instant upload tells User B that someone already has that exact file.</Line1>}
      </div>,
      chartTitle:'Stored per year (PB): without and with de-duplication',
      chart: <BarChart data={[{ k:'No de-duplication', v:+(x.yearBytes / 1e15).toFixed(2) }, { k:`${w.scope === 'global' ? 'All accounts' : 'One account'} (${dup}% duplicate)`, v:+(x.yearBytes * (1 - dup / 100) / 1e15).toFixed(2) }]}>
        <CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Bar dataKey="v" name="PB per year" isAnimationActive={false}><Cell fill={C.bad} /><Cell fill={C.good} /></Bar></BarChart>,
      metrics:[{ k:'Blocks uploaded', v:`${total}` }, { k:'Blocks stored', v:`${stored}`, tone:stored < total ? 'good' : undefined }],
      note:`Book p.17: identical blocks have the same hash. Hashes shown with the model's 32-bit demo hash; production uses SHA-256. Duplicate shares CH15.dupPct and CH15.crossDupPct are assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'gd-versions': {
    const saves = SAVE_STOPS[w.saveStop], kept = versionsKept(saves, w.keep, w.vLimit, w.recent), perV = CH15.blockMB / MODEL.compressionRatio;
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Seg label="Keep" value={w.keep} options={[{ v:'all' as Keep, t:'Every version' }, { v:'limit' as Keep, t:'A fixed limit' }, { v:'valuable' as Keep, t:'Valuable versions' }]} onChange={v => set('keep', v)} />
          <Slider label="Saves" min={0} max={SAVE_STOPS.length - 1} value={w.saveStop} onChange={v => set('saveStop', v)} show={fmtInt(saves)} /></Row>
        <Row><Slider label="Limit" min={5} max={200} step={5} value={w.vLimit} onChange={v => set('vLimit', v)} show={`${w.vLimit}`} />
          <Slider label="Recent versions kept in full" min={1} max={50} value={w.recent} onChange={v => set('recent', v)} show={`${w.recent}`} /></Row>
        <Line1 tone={kept < saves / 10 ? 'good' : 'bad'}>{w.keep === 'all' ? `Every one of ${fmtInt(saves)} saves is kept.` : w.keep === 'limit' ? `The newest ${w.vLimit} are kept; each new save replaces the oldest.`
          : `The newest ${w.recent} are kept, then one at each doubling of age (${w.recent * 2}, ${w.recent * 4}, ${w.recent * 8} … saves back).`} Kept: <b>{fmtInt(kept)}</b>, about {mb(kept * perV)} with delta sync (one changed block each).</Line1>
      </div>,
      chartTitle:'Versions kept against saves',
      chart: <LineChart data={versionSeries(w.vLimit, w.recent)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="saves" fontSize={11} /><YAxis fontSize={11} scale="log" domain={[1, 'auto']} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Every version" dataKey="all" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Fixed limit" dataKey="limit" stroke={C.muted} dot={false} isAnimationActive={false} /><Line name="Valuable versions" dataKey="valuable" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Versions kept', v:fmtInt(kept) }, { k:'Storage for this file', v:mb(kept * perV) }],
      note:`Book p.17: over 1,000 saves in a short period. The thinning schedule (doubling ages) is one way to “give more weight to recent versions”; the book leaves the number to experiment. ${FLEET_NOTE}`,
    };
  }

  case 'gd-cold': {
    const x = driveEstimate(DRIVE_EST_DEFAULTS), b = storageBill(x.yearBytes / 1e9, w.coldPct, w.readBack);
    return {
      ...std,
      panel: <div className="space-y-3">
        <Row><Slider label="Cold share" min={0} max={90} step={5} value={w.coldPct} onChange={v => set('coldPct', v)} show={`${w.coldPct}%`} />
          <Slider label="Cold data read back per month" min={0} max={20} value={w.readBack} onChange={v => set('readBack', v)} show={`${w.readBack}%`} /></Row>
        <Tbl caption={`A year of uploads (${fmtBytes(x.yearBytes)}), per month`} head={['', 'Cost']} rows={[['All in S3 Standard', usd(b.allHot)], ['Hot share in S3 Standard', usd(b.hotUsd)],
          ['Cold share in Glacier [11]', usd(b.coldUsd)], ['Retrievals', usd(b.retrieveUsd)], ['Tiered total', <b key="t">{usd(b.total)}</b>]]} />
        <Line1 tone={b.total < b.allHot ? 'good' : 'bad'}>Tiering saves {fmt((1 - b.total / b.allHot) * 100, 0)}% a month. A restore from Glacier’s standard tier takes {CH15.glacierRetrieveHours} hours [11].</Line1>
      </div>,
      chartTitle:'Monthly storage bill ($ thousands) over years',
      chart: <LineChart data={billSeries(x.yearBytes, w.coldPct, w.readBack)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="year" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="All in S3" dataKey="hot" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Tiered" dataKey="tiered" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Monthly bill', v:usd(b.total) }, { k:'Saved', v:`${fmt((1 - b.total / b.allHot) * 100, 0)}%`, tone:'good' }],
      note:`Prices CH15.s3UsdPerGBMonth, glacierUsdPerGBMonth, glacierRetrieveUsdPerGB: AWS list prices (us-east-1, 2024), which change. Cold share CH15.coldPct and read-back CH15.readBackPct are assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'gd-failover': {
    const pair = (a:string, b:string) => !alive(a) && !alive(b);
    const lbDown = pair('lb1', 'lb2'), apiDown = pair('api1', 'api2'), dbDown = pair('dbm', 'dbs'), s3Down = pair('s3a', 's3b');
    const bsUp = ['bs1', 'bs2', 'bs3'].filter(alive).length, detect = CH15.lbHeartbeatS * CH15.lbMissed;
    const rows: [string, ReactNode][] = [
      ['Load balancer', lbDown ? <Mark key="l" ok={false}>Both down: no traffic gets in</Mark> : !alive('lb1') ? <Mark key="l" ok>Standby active after {detect} s ({CH15.lbMissed} missed heartbeats)</Mark> : 'Active, standby listening'],
      ['Block servers', bsUp === 0 ? <Mark key="b" ok={false}>All down</Mark> : bsUp < 3 ? <Mark key="b" ok>{bsUp} of 3 up; pending jobs taken over</Mark> : '3 of 3 up'],
      ['API servers', apiDown ? <Mark key="a" ok={false}>Both down</Mark> : !alive('api1') || !alive('api2') ? <Mark key="a" ok>Stateless: traffic rerouted</Mark> : '2 of 2 up'],
      ['Metadata cache', pair('cache1', 'cache2') ? <Mark key="c" ok={false}>Both down: every read hits the database</Mark> : !alive('cache1') || !alive('cache2') ? <Mark key="c" ok>Other replica serves; replacement starting</Mark> : 'Replicated'],
      ['Metadata DB', dbDown ? <Mark key="d" ok={false}>Master and slave down</Mark> : !alive('dbm') ? <Mark key="d" ok>Slave promoted; writes paused {CH15.promoteS} s; new slave starting</Mark> : !alive('dbs') ? <Mark key="d" ok>Reads move to another slave; replacement starting</Mark> : 'Master and slave up'],
      ['Cloud storage', s3Down ? <Mark key="s" ok={false}>Both regions down</Mark> : !alive('s3a') ? <Mark key="s" ok>Fetched from Region B</Mark> : 'Region A serving'],
    ];
    const msg = (t:string):[boolean, string] => [false, t];
    return {
      ...std, outage:lbDown || apiDown || dbDown || s3Down,
      overrides:{ ...(!alive('lb1') ? { lb2:{ label:'Load balancer (now active)' } } : {}), ...(!alive('dbm') ? { dbs:{ label:'Metadata DB (promoted to master)' } } : {}) },
      kill:{ lb1:msg(`The standby misses ${CH15.lbMissed} heartbeats (${detect} s), becomes active and takes the traffic.`), lb2:msg('No effect while the active one is up; there is no standby left.'),
        bs1:msg('Other block servers pick up its unfinished and pending jobs. Capacity drops by a third.'), bs2:msg('Other block servers pick up its jobs. Capacity drops by a third.'), bs3:msg('Other block servers pick up its jobs. Capacity drops by a third.'),
        api1:msg('Stateless: the load balancer sends its traffic to API server 2.'), api2:msg('Stateless: the load balancer sends its traffic to API server 1.'),
        cache1:msg('Reads go to the other cache replica; a new cache server replaces this one.'), cache2:msg('Reads go to the other cache replica; a new cache server replaces this one.'),
        dbm:msg(`The slave is promoted to master and a new slave is brought up. Writes pause about ${CH15.promoteS} s.`), dbs:msg('Reads use another slave; a new database server replaces this one.'),
        s3a:msg('Files are fetched from the replica bucket in Region B.'), s3b:msg('No effect while Region A is up, but there is no second copy until it returns.') },
      panel: <Tbl caption="What still works" head={['Component', 'Now']} rows={rows} />,
      metrics:[{ k:'Load balancer failover', v:`${detect} s` }, { k:'Write pause on master loss', v:alive('dbm') ? '–' : `${CH15.promoteS} s`, tone:alive('dbm') ? undefined : 'bad' }],
      note:`Book pp.17–18. Heartbeat CH15.lbHeartbeatS × CH15.lbMissed and promotion CH15.promoteS are assumptions. Each block server = CH15_FLEET_CAP ÷ 3 uploads/s. Base latency ${fmtInt(CH15_UPLOAD_MS)} ms.`,
    };
  }

  case 'gd-reconnect': {
    const servers = 5, online = CH15.dau * CH15.onlinePct / 100, per = online / servers, down = ['n1', 'n2', 'n3', 'n4', 'n5'].filter(id => !alive(id)).length;
    const rate = RATE_STOPS[w.rateStop], lost = down * per, t = reconnectS(lost, servers - down, rate), perLeft = down < servers ? online / (servers - down) : Infinity;
    return {
      ...std, hot:perLeft > CH15.connsPerNotifServer ? ['n1', 'n2', 'n3', 'n4', 'n5'].filter(alive) : undefined, outage:down === servers,
      panel: <div className="space-y-3">
        <Row><Slider label="Reconnections each server accepts" min={0} max={RATE_STOPS.length - 1} value={w.rateStop} onChange={v => set('rateStop', v)} show={`${fmtInt(rate)}/s`} /></Row>
        {down === 0 ? <Line1>{fmtInt(online)} clients hold long polls, {fmtInt(per)} per server. Fail a notification server.</Line1> : <>
          <Line1 tone="bad">{fmtInt(lost)} clients lost their connection. The {servers - down} survivors accept {fmtInt(rate * (servers - down))} a second: the last client is back after <b>{Number.isFinite(t) ? fmtDuration(t) : 'never'}</b>.</Line1>
          <Line1 tone={perLeft > CH15.connsPerNotifServer ? 'bad' : undefined}>Each survivor now holds {fmtInt(perLeft)} connections{perLeft > CH15.connsPerNotifServer ? `, above the ~1 million one machine keeps open [6]: some clients cannot get back in until servers are added.` : '.'}</Line1></>}
        <Line1 tone={alive('q1') ? undefined : 'good'}>{alive('q1') ? 'The offline backup queue is replicated.' : 'The offline backup queue failed: consumers re-subscribe to its replica, and no offline change is lost.'}</Line1>
      </div>,
      chartTitle:'Seconds until all clients are back, against reconnections accepted per server per second (1M connections per failed server)',
      chart: <LineChart data={reconnectSeries(servers)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="r" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={rate} stroke={C.soft} strokeDasharray="4 4" /><Line name="One server fails" dataKey="one" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Two fail" dataKey="two" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Servers down', v:`${down} of ${servers}`, tone:down ? 'bad' : undefined }, { k:'All reconnected after', v:down ? (Number.isFinite(t) ? fmtDuration(t) : 'never') : '–', tone:down ? 'bad' : undefined }],
      note:`Book p.18: over 1 million connections per machine [6]. Online share CH15.onlinePct and accept rate CH15.reconnectsPerSec are assumptions. ${FLEET_NOTE}`,
    };
  }

  case 'gd-direct': {
    const size = SIZE_STOPS[w.pSize], u = uploadPath(size, w.pKind), direct = w.path2 === 'direct';
    return {
      ...std, hide:direct ? ['bs'] : [], capRps:direct ? CH15.s3PutPerPrefix * CH15.s3Prefixes : Math.min(CH15_FLEET_CAP, CH15.s3PutPerPrefix * CH15.s3Prefixes),
      edges:direct ? [{ id:'client-cloud', source:'client', target:'cloud', label:'compressed, encrypted, once' }] : undefined,
      panel: <div className="space-y-3">
        <Row><Seg label="Upload path" value={w.path2} options={[{ v:'via' as const, t:'Through block servers' }, { v:'direct' as const, t:'Straight to cloud storage' }]} onChange={v => set('path2', v)} />
          <Slider label="File size" min={0} max={SIZE_STOPS.length - 1} value={w.pSize} onChange={v => set('pSize', v)} show={sizeT(size)} />
          <Seg label="Type" value={w.pKind} options={KINDS} onChange={v => set('pKind', v)} /></Row>
        <Tbl head={['', 'Through block servers', 'Direct']} rows={[['Upload time', sec(u.via), sec(u.direct)],
          ['Implementations of chunk, compress, encrypt', '1 (block servers)', <Mark key="i" ok={false}>3 (iOS, Android, web)</Mark>],
          ['Where encryption runs', 'Servers you control', <Mark key="e" ok={false}>Clients that can be hacked</Mark>],
          ['Upload capacity', `${fmtInt(CH15_FLEET_CAP)}/s (${CH15_SERVERS} block servers)`, `${fmtInt(CH15.s3PutPerPrefix * CH15.s3Prefixes)}/s (S3 PUT limit × ${CH15.s3Prefixes} prefixes)`]]} />
      </div>,
      chartTitle:'Upload time (s) against file size',
      chart: <LineChart data={pathSeries(w.pKind)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="size" fontSize={10} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Through block servers" dataKey="via" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Direct" dataKey="direct" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Time saved direct', v:`${fmt((1 - u.direct / u.via) * 100, 0)}%`, tone:'good' }, { k:'Implementations', v:direct ? '3' : '1', tone:direct ? 'bad' : 'good' }],
      note:`Book p.19. Direct: the client compresses and sends once; through block servers the raw file crosses the user’s link, then the encrypted one crosses the data center (CH15.dcMBps). S3 PUT limit CH15.s3PutPerPrefix from AWS’s S3 performance guide [3]; prefixes CH15.s3Prefixes assumed. ${FLEET_NOTE}`,
    };
  }

  case 'gd-presence': {
    const out = w.presOut, users = !alive('notif');
    return {
      ...std, hide:out ? [] : ['pres'],
      edges:out ? undefined : [{ id:'clients-notif', source:'clients', target:'notif', label:'long poll + online status' }, { id:'share-notif', source:'share', target:'notif', label:'online? (no API)' }],
      kill:{ notif:[false, out ? 'Clients reconnect elsewhere. The presence service keeps everyone’s last status while they do.' : 'Presence for every client of that server vanishes with it.'],
        ...(out ? { pres:[false, 'Services cannot tell who is online. They fall back to queuing every change, which is safe but slower.'] as [boolean, string] } : {}) },
      panel: <div className="space-y-3">
        <Row><Check label="Presence as its own service" value={out} onChange={v => set('presOut', v)} /></Row>
        <Tbl head={['', 'Inside notification servers', 'Presence service']} rows={[['Services that can ask “online?”', '1: notification only', <Mark key="s" ok>Any: sharing, offline backup queue, API</Mark>],
          ['A notification server fails', <Mark key="n" ok={false}>Its clients’ status is lost</Mark>, <Mark key="p" ok>Status survives</Mark>]]} />
        {users && <Line1 tone={out ? 'good' : 'bad'}>{out ? 'Notification servers are down, but presence still answers.' : 'Notification servers are down and presence went with them.'}</Line1>}
      </div>,
      metrics:[{ k:'Services using presence', v:out ? '3' : '1', tone:out ? 'good' : undefined }],
      note:`Book p.19. ${FLEET_NOTE}`,
    };
  }

  case 'gd-recap': {
    const x = driveEstimate(DRIVE_EST_DEFAULTS), d = downloadTiming(CH15.avgFileKB / 1e3 / MODEL.compressionRatio);
    const checks: [string, boolean, string][] = [
      ['Add, download, sync files', true, 'Block servers + metadata; upload and download flows'], ['See revisions', true, 'file_version rows; list_revisions API'],
      ['Share and notify', true, 'Notification service over long polling; offline backup queue'], ['Encrypted at rest, ≤ 10 GB', true, 'Block servers encrypt every block; resumable upload for large files'],
      ['10M DAU', CH15_FLEET_CAP >= x.peak, `${fmtInt(CH15_FLEET_CAP)} uploads/s modeled vs ${fmtInt(x.peak)} at peak`],
      ['No data loss', true, `${fmt(ninesOf(lossAB(4, 3)), 0)} nines modeled: replicas in two regions`], ['Fast sync', true, `${sec(d.total)} for a 500 KB edit once notified`],
      ['Low bandwidth', true, 'Delta sync + compression'], ['Highly available', true, 'Standby load balancer, stateless API, replicas everywhere'],
    ];
    return {
      ...std,
      panel: <Tbl caption="The book’s requirements, checked against this design" head={['Requirement', 'Met', 'How']} rows={checks.map(([k, ok, why]) => [k, <Mark key={k} ok={ok} />, why])} />,
      metrics:[{ k:'Requirements met', v:`${checks.filter(c => c[1]).length} of ${checks.length}`, tone:checks.every(c => c[1]) ? 'good' : 'bad' }],
      note:FLEET_NOTE,
    };
  }

  default: return null;
  }
}
