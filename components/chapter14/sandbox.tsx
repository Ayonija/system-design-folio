'use client';
// Chapter 14 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine, Cell } from 'recharts';
import type { Extra, E } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import {
  MODEL, CH14, CH14_VIDEO_S, CH14_PEAK_SEGS, CH14_EDGES, CH14_EDGE_CAP, CH14_SEG_BYTES, CH14_PEAK_CHUNKS, CH14_WORKERS, CH14_TX_CAP, CH14_CHUNK_MS, CH14_CHUNK_WORK_S,
  LADDER, LADDER_IDS, CODECS, type Codec, ladderBytes, encodeWorkS, type YtEstInput, YT_EST_DEFAULTS, ytEstimate, ytEstSeries,
  CF_TIERS, CF_REGIONS, DAYS_PER_MONTH, cdnTiered, cdnBlendSeries, startDownloadS, startStreamS, startSeries, type AbrMode, abrSim,
  rawGBPerHour, encodedGBPerHour, dagTasks, dagTime, dagSeries, workersFor, workerSeries, drain, tempStore,
  uploadTime, resumable, resumableSeries, UPLOAD_CENTERS, UPLOADERS, centerRtt, pipelineRate, pipelineSeries,
  topShare, hybrid, hybridSeries, savings, stillFails, ytRetrySeries, ytBackoff, liveLatencyS, liveSeries, serversNeeded,
  hashHex, fmt, fmtInt, fmtBytes, fmtDuration,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf', ink:'#1f2a37', line:'#dfe3e8', paper:'#f7f8fa' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };

type Req = 'play'|'url'|'feed'|'signup'|'meta';
type Talk = 'api'|'db'|'live'|'takedown';
type RmTask = { id:number; name:string; kind:'enc'|'thumb'|'wm'|'mg'; pri:number };
type RmWorker = { id:string; kind:RmTask['kind']; util:number };
type Signed = { path:string; exp:number; sig:string };
export type W14 = {
  est:YtEstInput; asked:number[];
  region:string; regionB:string; volStop:number;
  req:Req; part:string; step:number;
  title:string; format:string; upMbps:number; hit:number;
  bwStop:number; clients:string[]; proto:'dash'|'hls'|'smooth'|'hds'; viewer:string; edgeOn:boolean;
  res:string; fps:number; minutes:number; container:string; codec:Codec;
  tasks:string[]; dagW:number; ladder:string[]; abrMode:AbrMode; abrBw:number; comp:string;
  gopS:number; videoMin:number; oldClient:boolean; failed:boolean; cfg:string[]; cycle:boolean; schedStep:number;
  rmTasks:RmTask[]; rmWorkers:RmWorker[]; rmRunning:{ task:RmTask; worker:string }[]; rmLog:string; rmNext:number; burst:number; rmW:number;
  uploadsK:number; wcodec:Codec; pipeMin:number; freeAfter:boolean; vname:string;
  conns:number; failPct:number; linkMbps:number; far:boolean; uploader:string; multi:boolean;
  queued:boolean; kd:number; ke:number; ku:number;
  who:'alice'|'anon'; file:string; path:string; clock:number; signed:Signed|null; pLog:string;
  drm:string[]; aes:boolean; authorized:boolean; wmark:boolean;
  cdnStop:number; skew:number; popPct:number; onDemand:boolean; regional:boolean; isp:boolean;
  err:string; pFail:number; retries:number;
  talk:Talk; dauM:number; apiHit:number; segS:number; lowLat:boolean; detectH:number; atUpload:boolean;
};
const VOL_STOPS = [10, 50, 150, 500, 1024, 5120, 20_000, 100_000, 225_000, 500_000]; // TB per month
const BW_STOPS = [1, 2, 5, 10, 20, 50, 100, 200];
const CDN_STOPS = [0, 0.01, 0.1, 0.5, 1, 2, 5, 10, 20, 50, 100];
const RM_TASKS0: RmTask[] = [{ id:1, name:'Encode chunk 3 to 720p', kind:'enc', pri:5 }, { id:2, name:'Make thumbnail', kind:'thumb', pri:3 },
  { id:3, name:'Add watermark', kind:'wm', pri:2 }, { id:4, name:'Encode chunk 3 to 1080p', kind:'enc', pri:4 }, { id:5, name:'Merge chunks 1–3', kind:'mg', pri:1 }];
const RM_WORKERS0: RmWorker[] = [{ id:'encoder-1', kind:'enc', util:0.6 }, { id:'encoder-2', kind:'enc', util:0.2 }, { id:'thumbnail-1', kind:'thumb', util:0.1 },
  { id:'watermark-1', kind:'wm', util:0.5 }, { id:'merger-1', kind:'mg', util:0.3 }];
const RM_MORE: Omit<RmTask, 'id'>[] = [{ name:'Encode chunk 4 to 360p', kind:'enc', pri:3 }, { name:'Encode chunk 4 to 4K', kind:'enc', pri:1 }, { name:'Thumbnail for a trending creator', kind:'thumb', pri:6 }, { name:'Merge chunks 4–6', kind:'mg', pri:2 }];
/** Utilization a running task adds to its worker (UI step, not a measured value). */
const TASK_UTIL = 0.3;
export const W14_0: W14 = {
  est:YT_EST_DEFAULTS, asked:[],
  region:'us', regionB:'in', volStop:VOL_STOPS.indexOf(225_000),
  req:'play', part:'tx', step:0,
  title:'funny', format:'mp4', upMbps:CH14.uplinkMbps, hit:90,
  bwStop:BW_STOPS.indexOf(20), clients:['phone', 'web', 'tv'], proto:'hls', viewer:'de', edgeOn:true,
  res:'1080p', fps:60, minutes:60, container:'.mp4', codec:'h264',
  tasks:['inspect', 'transcode', 'thumb', 'audio', 'meta'], dagW:32, ladder:LADDER_IDS, abrMode:'adaptive', abrBw:10, comp:'tw',
  gopS:CH14.segmentS, videoMin:CH14_VIDEO_S / 60, oldClient:false, failed:false, cfg:[], cycle:false, schedStep:0,
  rmTasks:RM_TASKS0, rmWorkers:RM_WORKERS0, rmRunning:[], rmLog:'', rmNext:6, burst:50_000, rmW:CH14_WORKERS,
  uploadsK:CH14.dau * CH14.uploaderPct / 100 / 1000, wcodec:'h264', pipeMin:10, freeAfter:true, vname:'funny',
  conns:4, failPct:80, linkMbps:CH14.uplinkMbps, far:false, uploader:'cn', multi:true,
  queued:true, kd:4, ke:8, ku:4,
  who:'alice', file:'funny.mp4', path:'', clock:0, signed:null, pLog:'',
  drm:['widevine'], aes:true, authorized:true, wmark:true,
  cdnStop:CDN_STOPS.indexOf(10), skew:CH14.zipfS, popPct:CH14.popularPct, onDemand:false, regional:false, isp:false,
  err:'transcode', pFail:20, retries:3,
  talk:'live', dauM:CH14.dau / 1e6, apiHit:90, segS:6, lowLat:false, detectH:24, atUpload:false,
};

type Set = <K extends keyof W14>(k:K, v:W14[K]) => void;
type Args = { extra:Extra; w:W14; set:Set; dead:string[]; load:number };

// ---------- Small UI primitives, styled like the other chapters' controls ----------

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
const Check = ({ label, value, onChange, disabled }: { label:string; value:boolean; onChange:(v:boolean) => void; disabled?:boolean }) =>
  <label className={`flex items-center gap-2 ${disabled ? 'opacity-50' : ''}`}><input type="checkbox" checked={value} disabled={disabled} onChange={e => onChange(e.target.checked)} />{label}</label>;
const Text = ({ label, value, onChange, wide }: { label:string; value:string; onChange:(v:string) => void; wide?:boolean }) =>
  <label className={`flex min-w-0 items-center gap-2 ${wide ? 'w-full max-w-2xl' : ''}`}>{label} <input value={value} onChange={e => onChange(e.target.value)} spellCheck={false}
    className={`${wide ? 'min-w-0 flex-1' : 'w-48'} rounded border border-line px-2 py-1 font-mono text-xs`} /></label>;
const Pick = ({ label, value, options, onChange }: { label:string; value:string; options:{ v:string; t:string }[]; onChange:(v:string) => void }) =>
  <label className="flex items-center gap-2">{label} <select value={value} onChange={e => onChange(e.target.value)} className="rounded border border-line bg-white px-2 py-1 text-xs">
    {options.map(o => <option key={o.v} value={o.v}>{o.t}</option>)}</select></label>;
const Row = ({ children }: { children:ReactNode }) => <div className="flex flex-wrap items-center gap-x-8 gap-y-3">{children}</div>;
const Line1 = ({ children, tone }: { children:ReactNode; tone?:'good'|'bad' }) =>
  <p className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{children}</p>;
const Btn = ({ children, onClick, on, disabled }: { children:ReactNode; onClick:() => void; on?:boolean; disabled?:boolean }) =>
  <button onClick={onClick} aria-pressed={on} disabled={disabled} className={`rounded border px-2.5 py-1 text-xs disabled:opacity-30 ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line hover:border-accent'}`}>{children}</button>;
const Mark = ({ ok, children }: { ok:boolean; children?:ReactNode }) => <span className={ok ? 'text-good' : 'text-bad'}>{children ?? (ok ? 'Yes' : 'No')}</span>;
const Tbl = ({ caption, head, rows, hiCol }: { caption?:string; head:string[]; rows:ReactNode[][]; hiCol?:number }) =>
  <div className="max-w-4xl overflow-x-auto"><table className="w-full border border-line text-left text-xs">{caption && <caption className="pb-1 text-left text-muted">{caption}</caption>}
    <thead><tr className="border-b border-line text-muted">{head.map((h, j) => <th key={h + j} className={`px-2 py-1 font-normal ${j === hiCol ? 'bg-accent/10 text-accent' : ''}`}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{r.map((c, j) => <td key={j} className={`px-2 py-1 ${j > 0 ? 'tabular-nums' : ''} ${j === hiCol ? 'bg-accent/10' : ''}`}>{c}</td>)}</tr>)}</tbody></table></div>;
const flip = <T,>(arr:T[], v:T) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const kfmt = (v:number) => v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : `${fmt(v, 2)}`;
const big = (v:number) => v >= 1e9 ? `${fmt(v / 1e9, 1)} billion` : v >= 1e6 ? `${fmt(v / 1e6, 1)} million` : fmtInt(v);
const usd = (v:number) => v >= 1e6 ? `$${fmt(v / 1e6, 2)} million` : `$${fmtInt(v)}`;
const sec = (s:number) => !isFinite(s) ? 'never' : s >= 120 ? fmtDuration(s) : `${fmt(s, s < 10 ? 2 : 0)} s`;
const gbps = (v:number) => v >= 1000 ? `${fmt(v / 1000, 2)} Tbps` : `${fmt(v, 1)} Gbps`;

const EST = ytEstimate(YT_EST_DEFAULTS);
/** Streaming stages: base latency is one round trip to the nearest edge; capacity is the CDN edge fleet. */
const STREAM = { baseMs:CH14.nearRttMs };
/** Upload stages: base latency is one chunk encoded into every rung on one worker. */
const UPLOAD = { baseMs:CH14_CHUNK_MS };
const STREAM_NOTE = `Traffic: segment requests/s at the CDN. Edge fleet: ${CH14_EDGES} edges × ${fmtInt(EST.segsPerEdge)} segments/s (CH14.edgeGbps ${CH14.edgeGbps} Gbps ÷ ${fmtBytes(CH14_SEG_BYTES)} segments) = ${fmtInt(CH14_EDGE_CAP)}/s, sized for the ${fmtInt(CH14_PEAK_SEGS)}/s peak at MODEL.targetUtilization. Base latency: one edge round trip, CH14.nearRttMs.`;
const UPLOAD_NOTE = `Traffic: GOP chunks/s entering transcoding. Fleet: ${fmtInt(CH14_WORKERS)} workers ÷ ${fmt(CH14_CHUNK_WORK_S, 1)} worker-seconds per chunk (LADDER speeds, assumption) = ${fmtInt(CH14_TX_CAP)} chunks/s, sized for the ${fmtInt(CH14_PEAK_CHUNKS)}/s peak. Base latency: one chunk on one worker, ${fmt(CH14_CHUNK_MS / 1000, 1)} s.`;
const egress = (load:number) => load * CH14_SEG_BYTES * 8 / 1e9;
const streamMetric = (load:number) => ({ k:'Egress', v:gbps(egress(load)) });
const uploadMetric = (load:number) => ({ k:'Videos entering', v:`${fmt(load / EST.chunks, 1)}/s` });

// ---------- Drawings of the book's figures ----------

const Arrow = ({ id, color = C.accent }: { id:string; color?:string }) =>
  <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill={color} /></marker>;

/** The YouTube homepage as a wireframe: menu on the left, a grid of thumbnails with title lines. No logos or screenshots. */
function HomeWireframe({ caption }: { caption:string }) {
  return <figure className="max-w-xl"><svg viewBox="0 0 560 230" className="w-full" role="img" aria-label={caption}>
    <rect x={0} y={0} width={560} height={230} fill="#fff" stroke={C.line} />
    <rect x={150} y={8} width={260} height={14} rx={3} fill={C.paper} stroke={C.line} /><text x={158} y={19} fontSize={9} fill={C.muted}>Search</text>
    {Array.from({ length:10 }, (_, k) => <g key={k}><circle cx={14} cy={40 + k * 18} r={4} fill={C.soft} /><rect x={24} y={37 + k * 18} width={50} height={6} rx={2} fill={C.line} /></g>)}
    {Array.from({ length:8 }, (_, k) => { const x = 100 + (k % 4) * 113, y = 36 + Math.floor(k / 4) * 96;
      return <g key={k}><rect x={x} y={y} width={104} height={58} rx={3} fill={C.soft} opacity={0.5} /><rect x={x + 82} y={y + 47} width={18} height={8} rx={1} fill={C.ink} opacity={0.7} />
        <rect x={x} y={y + 63} width={90} height={5} rx={2} fill={C.ink} opacity={0.5} /><rect x={x} y={y + 72} width={60} height={4} rx={2} fill={C.line} /><rect x={x} y={y + 80} width={70} height={4} rx={2} fill={C.line} /></g>; })}
  </svg><figcaption className="text-xs text-muted">{caption}</figcaption></figure>;
}
/** The transcoding architecture strip (book Figures 14-10, 14-11, 14-14, 14-16, 14-18, 14-20, 14-21), one component highlighted. */
function PipelineStrip({ hi, caption }: { hi:string; caption:string }) {
  const boxes: [string, string][] = [['pre', 'Preprocessor'], ['dag', 'DAG scheduler'], ['rm', 'Resource manager'], ['tw', 'Task workers'], ['enc', 'Encoded video']];
  const bx = (k:number) => 6 + k * 120;
  const box = (id:string, t:string, x:number, y:number) => <g key={id}><rect x={x} y={y} width={100} height={30} rx={5} fill={id === hi ? C.accent : '#fff'} stroke={C.accent} />
    <text x={x + 50} y={y + 19} textAnchor="middle" fontSize={10.5} fill={id === hi ? '#fff' : C.ink}>{t}</text></g>;
  return <figure className="max-w-xl"><svg viewBox="0 0 620 120" className="w-full" role="img" aria-label={caption}><defs><Arrow id="yt-strip" /></defs>
    {boxes.slice(0, -1).map((_, k) => <line key={k} x1={bx(k) + 100} y1={95} x2={bx(k + 1) - 2} y2={95} stroke={C.accent} markerEnd="url(#yt-strip)" />)}
    <path d={`M${bx(0) + 50},80 V22 H${bx(3) - 2}`} fill="none" stroke={C.accent} markerEnd="url(#yt-strip)" />
    <line x1={bx(3) + 50} y1={80} x2={bx(3) + 50} y2={39} stroke={C.accent} markerEnd="url(#yt-strip)" />
    {boxes.map(([id, t], k) => box(id, t, bx(k), 80))}{box('temp', 'Temporary storage', bx(3), 6)}
  </svg><figcaption className="text-xs text-muted">{caption}</figcaption></figure>;
}
/** A video split into GOP chunks (book Figure 14-22). */
function GopStrip({ n, caption }: { n:number; caption:string }) {
  const shown = Math.min(n, 4);
  return <figure className="max-w-xl"><svg viewBox="0 0 600 70" className="w-full" role="img" aria-label={caption}><defs><Arrow id="yt-gop" /></defs>
    <rect x={4} y={18} width={190} height={34} fill="#fff" stroke={C.ink} /><text x={30} y={40} fontSize={11} fill={C.ink}>Original video</text>
    <line x1={194} y1={35} x2={318} y2={35} stroke={C.accent} markerEnd="url(#yt-gop)" /><text x={256} y={14} textAnchor="middle" fontSize={10} fill={C.ink}>Split by GOP alignment</text>
    {Array.from({ length:shown }, (_, k) => { const last = k === shown - 1 && n > shown, label = last ? `GOP ${n}` : `GOP ${k + 1}`;
      return <g key={k}>{last && <><rect x={320 + k * 68} y={18} width={34} height={34} fill="#fff" stroke={C.ink} /><text x={337 + k * 68} y={40} textAnchor="middle" fontSize={10}>…</text></>}
        <rect x={320 + k * 68 + (last ? 34 : 0)} y={18} width={last ? 34 : 68} height={34} fill="#fff" stroke={C.ink} /><text x={320 + k * 68 + (last ? 51 : 34)} y={40} textAnchor="middle" fontSize={9.5} fill={C.ink}>{label}</text></g>; })}
  </svg><figcaption className="text-xs text-muted">{caption}</figcaption></figure>;
}
const Code = ({ children }: { children:string }) => <pre className="overflow-x-auto rounded bg-ink px-3 py-2 font-mono text-[11px] leading-snug text-white">{children}</pre>;
/** A thumbnail with an optional visual watermark overlay. */
const Thumb = ({ mark, blocked }: { mark:boolean; blocked:boolean }) =>
  <svg viewBox="0 0 200 112" className="w-48" role="img" aria-label="Video frame">
    <rect width={200} height={112} rx={4} fill={blocked ? C.ink : C.soft} opacity={blocked ? 0.85 : 0.6} />
    {blocked ? <text x={100} y={60} textAnchor="middle" fontSize={11} fill="#fff">Encrypted: no key</text>
      : <><circle cx={70} cy={60} r={22} fill={C.good} opacity={0.6} /><rect x={100} y={40} width={60} height={40} fill={C.accent} opacity={0.5} /></>}
    {mark && !blocked && <text x={192} y={104} textAnchor="end" fontSize={10} fill="#fff" opacity={0.9}>© Studio name</text>}
  </svg>;

// ---------- Book text tables ----------

/** Book p.2: the clarifying questions and their answers. */
const QA = [
  { q:'What features are important?', a:'Ability to upload a video and watch a video.' },
  { q:'What clients do we need to support?', a:'Mobile apps, web browsers, and smart TV.' },
  { q:'How many daily active users do we have?', a:'5 million.' },
  { q:'What is the average daily time spent on the product?', a:'30 minutes.' },
  { q:'Do we need to support international users?', a:'Yes, a large percentage of users are international.' },
  { q:'What are the supported video resolutions?', a:'Most of the video resolutions and formats.' },
  { q:'Is encryption required?', a:'Yes.' },
  { q:'Any file size requirement for videos?', a:'Small and medium videos; the maximum is 1 GB.' },
  { q:'Can we leverage existing cloud infrastructure from Amazon, Google or Microsoft?', a:'Yes: building everything from scratch is unrealistic; use existing cloud services.' },
];
const FEATURES = ['Upload videos fast', 'Smooth video streaming', 'Change video quality', 'Low infrastructure cost', 'High availability, scalability, reliability', 'Mobile apps, web browser and smart TV'];
const ROUTES: Record<Req, { t:string; to:'cdn'|'api'; why:string }> = {
  play:{ t:'Play a video', to:'cdn', why:'Segments stream from the nearest CDN edge.' },
  url:{ t:'Get an upload URL', to:'api', why:'API servers generate the video upload URL (stage 28).' },
  feed:{ t:'Load the feed', to:'api', why:'Feed recommendation is served by API servers.' },
  signup:{ t:'Sign up', to:'api', why:'User signup goes through API servers.' },
  meta:{ t:'Update metadata', to:'api', why:'API servers update the metadata database and cache.' },
};
/** Book p.5: the components of Figure 14-4, with their load in this model. */
const PARTS: Record<string, [string, string, string]> = {
  user:['User', 'Watches on a computer, mobile phone or smart TV; uploads videos.', `${big(EST.uploads)} uploads a day`],
  lb:['Load balancer', 'Evenly distributes requests among API servers.', `${fmtInt(EST.peakApi)} requests/s at peak`],
  api:['API servers', 'All user requests except video streaming.', `${serversNeeded(EST.peakApi)} servers at peak`],
  db:['Metadata DB', 'Video metadata; sharded and replicated for performance and availability.', `${fmt(EST.uploadsPerS * MODEL.peakFactor, 1)} new videos/s at peak`],
  cache:['Metadata cache', 'Video metadata and user objects, cached for performance.', 'Serves most reads'],
  orig:['Original storage', 'Blob storage for original videos [6].', `${fmtBytes(EST.storageBytes)} a day, ${gbps(EST.ingressGbps)} in`],
  tx:['Transcoding servers', 'Convert video to other formats for each device and bandwidth.', `${fmtInt(CH14_WORKERS)} workers at peak`],
  tstore:['Transcoded storage', 'Blob storage for transcoded files.', `${fmtBytes(EST.uploads * ladderBytes(LADDER_IDS))} a day`],
  cdn:['CDN', 'Caches videos; plays them when you click play.', `${gbps(EST.peakGbps)} at peak`],
  cq:['Completion queue', 'A message queue of transcoding completion events.', `${fmt(EST.uploadsPerS, 1)} events/s on average`],
  ch:['Completion handler', 'Workers that pull events and update the metadata cache and database.', 'One write each to DB and cache per event'],
};
const ARCH: Record<string, [string, string]> = {
  pre:['Preprocessor', 'Splits video into GOPs, generates the DAG from configuration, and caches GOPs and metadata in temporary storage.'],
  dag:['DAG scheduler', 'Splits the DAG into stages of tasks and puts them in the resource manager’s task queue.'],
  rm:['Resource manager', 'Three queues and a task scheduler that match the highest priority task with the best worker.'],
  tw:['Task workers', 'Run the tasks: encoder, watermark, thumbnail, merger and more.'],
  temp:['Temporary storage', 'Metadata in memory, video and audio in blob storage; freed when the video is done.'],
  enc:['Encoded video', 'The output, for example funny_720p.mp4.'],
};
/** Streaming protocol support, simplified: native players or the usual web player libraries. */
const PROTOS: Record<W14['proto'], { t:string; plays:Record<string, boolean>; note:string }> = {
  dash:{ t:'MPEG-DASH', plays:{ phone:true, iphone:false, web:true, tv:true }, note:'Plays in browsers through Media Source Extensions and on Android; iPhones lack native support.' },
  hls:{ t:'Apple HLS', plays:{ phone:true, iphone:true, web:true, tv:true }, note:'Native on Apple devices; other browsers play it with a JavaScript player.' },
  smooth:{ t:'Microsoft Smooth Streaming', plays:{ phone:false, iphone:false, web:false, tv:false }, note:'Built for Silverlight; today only legacy players and some Microsoft devices.' },
  hds:{ t:'Adobe HDS', plays:{ phone:false, iphone:false, web:false, tv:false }, note:'Needed Flash Player, which reached end of life in 2020.' },
};
const CLIENTS: Record<string, string> = { phone:'Android phone', iphone:'iPhone', web:'Web browser (Chrome)', tv:'Smart TV' };
const VIEWERS: { id:string; t:string; cf:string }[] = [{ id:'us', t:'United States', cf:'us' }, { id:'de', t:'Germany', cf:'eu' }, { id:'br', t:'Brazil', cf:'sa' }, { id:'jp', t:'Japan', cf:'jp' }, { id:'in', t:'India', cf:'in' }];
const CONTAINERS: Record<string, string> = { '.mp4':'MPEG-4: the web and phone default; what HLS and DASH segments use.', '.mov':'QuickTime: common from Apple cameras; usually converted.', '.avi':'Older Windows container; few streaming players accept it.' };
const DRM_CLIENTS: { t:string; drm:string[] }[] = [{ t:'iPhone and Safari', drm:['fairplay'] }, { t:'Android', drm:['widevine'] }, { t:'Chrome and Firefox', drm:['widevine'] },
  { t:'Edge on Windows', drm:['playready', 'widevine'] }, { t:'Smart TV (most models)', drm:['playready', 'widevine'] }];
const DRMS: Record<string, string> = { fairplay:'Apple FairPlay', widevine:'Google Widevine', playready:'Microsoft PlayReady' };
/** Book p.22 playbook. node: the component it concerns. */
const PLAYBOOK: { id:string; t:string; node:string; rec:boolean; act:string }[] = [
  { id:'upload', t:'Upload error', node:'orig', rec:true, act:'Retry a few times.' },
  { id:'split', t:'Split video error', node:'user', rec:true, act:'Older clients that cannot split by GOP pass the whole video; the server splits it.' },
  { id:'transcode', t:'Transcoding error', node:'tx', rec:true, act:'Retry.' },
  { id:'malformed', t:'Malformed video format', node:'tx', rec:false, act:'Non-recoverable: stop the video’s running tasks and return a proper error code.' },
  { id:'pre', t:'Preprocessor error', node:'tx', rec:true, act:'Regenerate the DAG diagram.' },
  { id:'dag', t:'DAG scheduler error', node:'tx', rec:true, act:'Reschedule the task.' },
  { id:'rmq', t:'Resource manager queue down', node:'tx', rec:true, act:'Use a replica.' },
  { id:'worker', t:'Task worker down', node:'tx', rec:true, act:'Retry the task on a new worker.' },
  { id:'api', t:'API server down', node:'api', rec:true, act:'API servers are stateless: requests go to a different API server.' },
  { id:'cache', t:'Metadata cache server down', node:'cache', rec:true, act:'Data is replicated: read other nodes, and bring up a new cache server.' },
  { id:'master', t:'Metadata DB master down', node:'db', rec:true, act:'Promote a slave to act as the new master.' },
  { id:'slave', t:'Metadata DB slave down', node:'db', rec:true, act:'Read from another slave; bring up a replacement.' },
];
/** Flow a, step by step (book p.7). */
const FLOW: { k:string; t:string; nodes:string[] }[] = [
  { k:'1', t:'Videos are uploaded to the original storage.', nodes:['user', 'orig'] },
  { k:'2', t:'Transcoding servers fetch the video from original storage and start transcoding.', nodes:['orig', 'tx'] },
  { k:'3a · 3b', t:'In parallel: transcoded videos go to transcoded storage, and a completion event goes to the completion queue.', nodes:['tx', 'tstore', 'cq'] },
  { k:'3a.1 · 3b.1', t:'Transcoded videos are distributed to the CDN; the completion handler pulls the event.', nodes:['tstore', 'cdn', 'cq', 'ch'] },
  { k:'3b.1.a · 3b.1.b', t:'The completion handler updates the metadata database and cache.', nodes:['ch', 'db', 'cache'] },
  { k:'4', t:'API servers inform the client that the video is uploaded and ready for streaming.', nodes:['api', 'lb', 'user'] },
];
/** DAG config tasks (book Figure 14-13 plus optional ones). */
type Cfg = { name:string; type:string; input:string[]; output:string; next?:string; node:string };
const CFG_BASE: Cfg[] = [
  { name:'download-input', type:'Download', input:['url config.url'], output:'context.inputVideo = it.file', next:'transcode', node:'download' },
  { name:'transcode', type:'Transcode', input:['input context.inputVideo', 'config config.transConfig'], output:'context.file = it.outputVideo', node:'tx' },
];
const CFG_MORE: Record<string, Cfg> = {
  thumbnail:{ name:'thumbnail', type:'Thumbnail', input:['input context.file'], output:'context.thumb = it.image', node:'thumbc' },
  watermark:{ name:'watermark', type:'Watermark', input:['input context.file', 'image config.logo'], output:'context.file = it.outputVideo', node:'wmc' },
};
const cfgText = (c:Cfg) => `task {\n    name '${c.name}'\n    type '${c.type}'\n    input {\n${c.input.map(i => `        ${i}`).join('\n')}\n    }\n    output { it->\n        ${c.output}\n    }${c.next ? `\n    next '${c.next}'` : ''}\n}`;

// ---------- The widgets ----------

export function chapter14Sandbox({ extra, w, set, dead, load }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);

  switch (extra) {
  case 'yt-home': {
    const ytPerS = CH14.ytViewsPerDay / MODEL.secondsPerDay;
    return {
      ...STREAM,
      panel: <div className="space-y-3">
        <HomeWireframe caption="Figure 14-1: the YouTube homepage, redrawn as a wireframe (no screenshot or logos)" />
        <Tbl caption="YouTube in 2020 [1][2] next to this chapter’s design" head={['Measure', 'YouTube', 'This design']} rows={[
          ['Users', `${big(CH14.ytMau)} a month`, `${big(CH14.dau)} a day`], ['Videos watched', `${big(CH14.ytViewsPerDay)} a day (${fmtInt(ytPerS)}/s)`, `${big(EST.views)} a day (${fmtInt(EST.viewsPerS)}/s)`],
          ['Creators', big(CH14.ytCreators), `${big(EST.uploads)} uploads a day`], ['US adults who use it', `${CH14.ytUsAdultsPct}%`, '–'],
          ['Ad revenue 2019', `${usd(CH14.ytAdRevenue)}, up ${CH14.ytAdGrowthPct}% on 2018`, '–'], ['Share of mobile internet traffic', `${CH14.ytMobilePct}%`, gbps(EST.peakGbps) + ' at peak'],
          ['Languages', `${CH14.ytLanguages}`, 'International users']]} />
      </div>,
      metrics:[{ k:'YouTube views', v:`${fmtInt(ytPerS)}/s` }, { k:'This design', v:`${fmt(EST.views / CH14.ytViewsPerDay * 100, 1)}% of YouTube` }, streamMetric(load)],
      note:`Statistics from book p.1, citing [1][2]. ${STREAM_NOTE}`,
    };
  }

  case 'yt-scope': {
    const known = w.asked.length;
    return {
      ...STREAM,
      panel: <div className="space-y-3">
        <div className="space-y-2">{QA.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2">
            <Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div className="min-w-0">{x.q} {on ? <b>{x.a}</b> : <span className="text-muted">Not asked yet.</span>}</div></div>; })}</div>
        <Tbl caption="What the design must do (book p.2)" head={['Feature']} rows={FEATURES.map(f => [f])} />
      </div>,
      metrics:[{ k:'Answers known', v:`${known} of ${QA.length}`, tone: known === QA.length ? 'good' : undefined }, streamMetric(load)],
      note:`Questions and answers from book p.2. ${STREAM_NOTE}`,
    };
  }

  case 'yt-estimate': {
    const x = ytEstimate(w.est), setE = <K extends keyof YtEstInput>(k:K, v:YtEstInput[K]) => set('est', { ...w.est, [k]:v });
    const rows: [string, string, string][] = [
      ['Daily storage for new videos', '150 TB', fmtBytes(x.storageBytes)], ['CDN cost per day', '$150,000', usd(x.cdnPerDay)],
      ['CDN cost per year', '–', usd(x.cdnPerDay * 365)], ['Data out of the CDN per day', '–', fmtBytes(x.egressBytes)],
      ['Video length · bitrate', '–', `${fmt(x.videoS / 60, 1)} min · ${fmt(x.mbps, 2)} Mbps`],
      ['Concurrent viewers (average · peak)', '–', `${fmtInt(x.concurrent)} · ${fmtInt(x.peakConcurrent)}`],
      ['CDN bandwidth (average · peak)', '–', `${gbps(x.gbps)} · ${gbps(x.peakGbps)}`], ['Upload bandwidth into storage', '–', gbps(x.ingressGbps)],
      ['Segment requests (peak)', '–', `${fmtInt(x.peakSegs)}/s`], ['CDN edge servers', '–', `${x.edges}`],
      ['Uploads (average · peak)', '–', `${fmt(x.uploadsPerS, 1)}/s · ${fmt(x.uploadsPerS * w.est.peakX, 1)}/s`]];
    return {
      ...STREAM, syncLoad:Math.round(x.peakSegs), overrides:{ cdn:{ cap:x.edges * x.segsPerEdge, label:`CDN (×${x.edges} edge servers)` }, viewers:{ label:`${fmtInt(x.concurrent)} concurrent viewers` }, uploaders:{ label:`${big(x.uploads)} uploads a day` } },
      edges:[{ id:'viewers-cdn', source:'viewers', target:'cdn', label:`${kfmt(x.peakSegs)} segments/s at peak` }, { id:'uploaders-orig', source:'uploaders', target:'orig', label:`${fmtBytes(x.storageBytes)}/day` }],
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Daily active users" min={1} max={100} value={w.est.dauM} onChange={v => setE('dauM', v)} show={`${w.est.dauM} million`} />
          <Slider label="Videos watched per user" min={1} max={20} value={w.est.watch} onChange={v => setE('watch', v)} show={`${w.est.watch}`} />
          <Slider label="Users who upload daily" min={1} max={30} value={w.est.upPct} onChange={v => setE('upPct', v)} show={`${w.est.upPct}%`} />
          <Slider label="Average video size" min={50} max={1000} step={50} value={w.est.sizeMB} onChange={v => setE('sizeMB', v)} show={`${w.est.sizeMB} MB`} />
          <Slider label="Minutes per day" min={5} max={120} step={5} value={w.est.minutes} onChange={v => setE('minutes', v)} show={`${w.est.minutes}`} />
          <Slider label="CDN price" min={0.005} max={0.1} step={0.005} value={w.est.perGB} onChange={v => setE('perGB', v)} show={`$${w.est.perGB.toFixed(3)}/GB`} />
          <Slider label="Peak factor" min={1} max={4} step={0.5} value={w.est.peakX} onChange={v => setE('peakX', v)} show={`${w.est.peakX}×`} />
          <Btn onClick={() => set('est', YT_EST_DEFAULTS)}>Book values</Btn>
        </Row>
        <Tbl head={['Quantity', 'Book', 'Computed from the sliders']} rows={rows.map(([k, b, v]) => [k, b, <b key={k}>{v}</b>])} />
        <Line1>Cross-check: {w.est.watch} videos in {w.est.minutes} minutes means {fmt(x.videoS / 60, 1)}-minute videos, so {w.est.sizeMB} MB plays at {fmt(x.mbps, 2)} Mbps. {fmtInt(x.concurrent)} viewers × {fmt(x.mbps, 2)} Mbps = {gbps(x.gbps)}, the same as {fmtBytes(x.egressBytes)} spread over a day.</Line1>
      </div>,
      chartTitle:'Against daily active users (millions): CDN cost ($ thousand a day) and new storage (TB a day)',
      chart: <LineChart data={ytEstSeries(w.est)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="dau" fontSize={11} /><YAxis yAxisId="l" fontSize={11} tickFormatter={kfmt} /><YAxis yAxisId="r" orientation="right" fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="l" x={w.est.dauM} stroke={C.soft} strokeDasharray="4 4" />
        <Line yAxisId="l" name="CDN $k/day" dataKey="cost" stroke={C.bad} dot={false} isAnimationActive={false} /><Line yAxisId="r" name="Storage TB/day" dataKey="tb" stroke={C.accent} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Storage', v:`${fmtBytes(x.storageBytes)}/day` }, { k:'CDN', v:`${usd(x.cdnPerDay)}/day`, tone:'bad' }, { k:'Peak egress', v:gbps(x.peakGbps) }],
      note:`Book inputs (p.2–3): CH14.dau, videosPerUser, uploaderPct, avgVideoMB, minutesPerDay, cdnPerGB. Derived: length, bitrate, concurrency (DAU × minutes ÷ 1,440). Assumptions: CH14.segmentS, CH14.edgeGbps, MODEL.peakFactor (ch. 2). Year = 365 days. ${STREAM_NOTE}`,
    };
  }

  case 'yt-cdncost': {
    const tb = VOL_STOPS[w.volStop], gb = tb * 1024, a = cdnTiered(gb, w.region), b = cdnTiered(gb, w.regionB);
    const book = cdnTiered(EST.egressBytes / 1e9 * DAYS_PER_MONTH, 'us');
    const ri = CF_REGIONS.findIndex(r => r.id === w.region);
    const regions = CF_REGIONS.map(r => ({ v:r.id, t:r.t }));
    const series = cdnBlendSeries(w.region, w.regionB);
    return {
      ...STREAM,
      panel: <div className="space-y-3">
        <Tbl caption="Figure 14-2: on-demand pricing for data transfer to the internet, per GB [3]. Highlighted: the chosen region." head={['Per month', ...CF_REGIONS.map(r => r.t)]} hiCol={ri + 1}
          rows={CF_TIERS.map((t, i) => [t.t, ...CF_REGIONS.map(r => `$${r.p[i].toFixed(3)}`)])} />
        <Row><Pick label="Region" value={w.region} options={regions} onChange={v => set('region', v)} /><Pick label="Compare with" value={w.regionB} options={regions} onChange={v => set('regionB', v)} />
          <Slider label="Data out per month" min={0} max={VOL_STOPS.length - 1} value={w.volStop} onChange={v => set('volStop', v)} show={tb >= 1024 ? `${fmt(tb / 1024, 1)} PB` : `${tb} TB`} /></Row>
        <Tbl caption={`The bill for ${CF_REGIONS[ri].t}, tier by tier`} head={['Tier', 'GB billed', 'Price', 'Cost']} rows={a.rows.filter(r => r.gb > 0).map(r => [r.t, fmtInt(r.gb), `$${r.price.toFixed(3)}`, usd(r.cost)])} />
        <Line1 tone="good">The book’s volume, {fmtBytes(EST.egressBytes)} a day ({fmt(EST.egressBytes * DAYS_PER_MONTH / 1e15, 0)} PB a month), all in the United States: <b>{usd(book.cost / DAYS_PER_MONTH)} a day</b>, a blended ${book.blended.toFixed(4)} per GB. The flat $0.02 estimate gives $150,000.</Line1>
      </div>,
      chartTitle:'Blended price per GB against monthly volume (TB)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="tb" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} tickFormatter={v => `$${v}`} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={tb} stroke={C.soft} strokeDasharray="4 4" />
        <Line name={CF_REGIONS[ri].t} dataKey="a" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name={CF_REGIONS.find(r => r.id === w.regionB)?.t ?? ''} dataKey="b" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Per month', v:usd(a.cost) }, { k:'Per day', v:usd(a.cost / DAYS_PER_MONTH) }, { k:'Blended', v:`$${a.blended.toFixed(4)}/GB` }, { k:'Compared region', v:`${fmt(b.cost / Math.max(a.cost, 1), 1)}×` }],
      note:`Prices from Figure 14-2 (book p.3, [3]) in CF_REGIONS and CF_TIERS; tiers are binary (1 TB = 1,024 GB), as the 524 TB row implies. Month = DAYS_PER_MONTH (assumption). ${STREAM_NOTE}`,
    };
  }

  case 'yt-hld': {
    const r = ROUTES[w.req], apiGbps = EST.peakApi * CH14.apiBytes * 8 / 1e9, up = alive(r.to);
    return {
      ...STREAM, focus:[r.to],
      panel: <div className="space-y-3">
        <Row><Seg label="Request" value={w.req} options={(Object.keys(ROUTES) as Req[]).map(v => ({ v, t:ROUTES[v].t }))} onChange={v => set('req', v)} /></Row>
        <Line1 tone={up ? undefined : 'bad'}><b>{r.to === 'cdn' ? 'Client → CDN' : 'Client → API servers'}.</b> {r.why} {up ? '' : 'That component is down: the request fails. Restore it, or retry later.'}</Line1>
        <Tbl caption="Build or buy (book p.4)" head={['Option', 'Verdict']} rows={[['Build our own blob storage and CDN', <Mark key="b" ok={false}>Extremely complex and costly; overkill for an interview</Mark>],
          ['Use cloud CDN and blob storage', <Mark key="c" ok>What Netflix (AWS [4]) and Facebook (Akamai [5]) do</Mark>]]} />
      </div>,
      chartTitle:'Peak traffic each side carries (Gbps, log scale)',
      chart: <BarChart data={[{ k:'CDN: streaming', v:+EST.peakGbps.toFixed(1) }, { k:'API servers: everything else', v:+apiGbps.toFixed(2) }]}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} scale="log" domain={[0.1, 'auto']} allowDataOverflow tickFormatter={kfmt} /><Tooltip {...tip} />
        <Bar dataKey="v" name="Gbps" isAnimationActive={false}><Cell fill={C.accent} /><Cell fill={C.good} /></Bar></BarChart>,
      metrics:[{ k:'CDN at peak', v:gbps(EST.peakGbps) }, { k:'API at peak', v:`${gbps(apiGbps)} (${fmtInt(EST.peakApi)} req/s)` }, streamMetric(load)],
      note:`API traffic: CH14.apiPerUserPerDay × CH14.apiBytes (assumptions). ${STREAM_NOTE}`,
    };
  }

  case 'yt-parts': {
    const p = PARTS[w.part];
    return {
      ...UPLOAD, focus:[w.part],
      panel: <div className="space-y-3">
        <Row><Pick label="Component" value={w.part} options={Object.entries(PARTS).map(([v, x]) => ({ v, t:x[0] }))} onChange={v => set('part', v)} /></Row>
        <Line1><b>{p[0]}.</b> {p[1]} {alive(w.part) ? '' : <span className="text-bad">It is down now; see the failure note below.</span>}</Line1>
        <Tbl head={['Component', 'Job', 'Load in this model']} rows={Object.values(PARTS).map(([t, job, l]) => [t, job, l])} />
      </div>,
      metrics:[{ k:p[0], v:p[2] }, uploadMetric(load)],
      note:`Roles from book pp.5–6. Loads from ytEstimate and the LADDER (assumption). ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-flowa': {
    const st = FLOW[w.step], up = uploadTime({ sizeMB:CH14.avgVideoMB, linkMbps:CH14.uplinkMbps, rttMs:CH14.nearRttMs, conns:4 });
    const tx = dagTime(dagTasks(LADDER_IDS), ['inspect', 'transcode', 'thumb', 'audio', 'meta'], 32).dag;
    const stuck = (w.step >= 3 && !alive('cq')) ? 'The completion queue is down: the video is on the CDN, but no one tells the database. Switch to a queue replica.'
      : (w.step >= 3 && !alive('ch')) ? 'The completion handler is down: the event waits in the queue. The video becomes ready when handlers return.'
      : st.nodes.some(nd => !alive(nd)) ? `${st.nodes.filter(nd => !alive(nd)).map(nd => PARTS[nd]?.[0] ?? nd).join(', ')} is down: this step cannot run yet.` : '';
    return {
      ...UPLOAD, focus:st.nodes,
      panel: <div className="space-y-3">
        <Row><Btn onClick={() => set('step', Math.max(0, w.step - 1))} disabled={w.step === 0}>Previous step</Btn><Btn onClick={() => set('step', Math.min(FLOW.length - 1, w.step + 1))} disabled={w.step === FLOW.length - 1}>Next step</Btn>
          <span className="text-muted">Step {w.step + 1} of {FLOW.length}</span></Row>
        <Line1 tone={stuck ? 'bad' : undefined}><b>{st.k}.</b> {st.t} {stuck}</Line1>
        <Tbl caption="Where the time goes for one 300 MB, 6-minute video" head={['Step', 'Time']} rows={[['1. Upload (4 connections, 50 Mbps link)', sec(up.s)],
          ['2–3. Transcode (DAG, 32 workers on GOP chunks)', sec(tx)], ['3a/3b, 3a.1, 3b.1, 4: storage, queue, CDN, metadata, notify', 'about a second; 3a and 3b overlap'],
          ['Ready to stream', <b key="r">{sec(up.s + tx + 1)}</b>]]} />
      </div>,
      metrics:[{ k:'Upload', v:sec(up.s) }, { k:'Transcode', v:sec(tx) }, uploadMetric(load)],
      note:`Steps from book p.7. Upload time: Mathis model (tcpMbps) at CH14.nearRttMs, CH14.uplinkMbps. Transcode: dagTime with LADDER speeds (assumptions). ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-flowb': {
    const up = CH14.avgVideoMB * 8 / w.upMbps, metaMs = 2 * CH14.nearRttMs + CH14.dcRttMs + CH14.seekMs;
    const cacheUp = alive('cache'), reads = EST.peakApi * (cacheUp ? 1 - w.hit / 100 : 1);
    const meta = { file_name:`${w.title}.${w.format}`, size_bytes:CH14.avgVideoMB * 1e6, format:w.format, resolution:'1920x1080', duration_s:CH14_VIDEO_S, user_id:42, video_url:'(set when transcoding completes)' };
    return {
      ...UPLOAD, focus:['api', ...(cacheUp ? ['cache'] : []), 'db'],
      panel: <div className="space-y-3">
        <Row><Text label="File name" value={w.title} onChange={v => set('title', v.replace(/[^\w-]/g, ''))} /><Seg label="Format" value={w.format} options={['mp4', 'mov', 'avi'].map(v => ({ v, t:`.${v}` }))} onChange={v => set('format', v)} />
          <Slider label="Upload speed" min={5} max={200} step={5} value={w.upMbps} onChange={v => set('upMbps', v)} show={`${w.upMbps} Mbps`} />
          <Slider label="Cache hit rate" min={0} max={99} value={w.hit} onChange={v => set('hit', v)} show={`${w.hit}%`} /></Row>
        <Code>{JSON.stringify(meta, null, 2)}</Code>
        <Line1 tone="good">Metadata is saved after <b>{fmt(metaMs, 1)} ms</b>; the file finishes after <b>{sec(up)}</b>. Run in parallel, the whole upload takes {sec(Math.max(up, metaMs / 1000))}, not {sec(up + metaMs / 1000)}, and the video page has its title from the start.</Line1>
        {!cacheUp && <Line1 tone="bad">The cache is down: every metadata read reaches the database.</Line1>}
      </div>,
      chartTitle:'Metadata DB reads per second at peak, against cache hit rate (%)',
      chart: <LineChart data={[0, 20, 40, 60, 80, 90, 95, 99].map(h => ({ h, r:Math.round(EST.peakApi * (1 - h / 100)) }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="h" fontSize={11} unit="%" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} />
        <ReferenceLine x={w.hit} stroke={C.soft} strokeDasharray="4 4" /><Line name="DB reads/s" dataKey="r" stroke={C.accent} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Metadata write', v:`${fmt(metaMs, 1)} ms` }, { k:'File upload', v:sec(up) }, { k:'DB reads', v:`${fmtInt(reads)}/s`, tone: cacheUp ? undefined : 'bad' }],
      note:`Write = 2 × CH14.nearRttMs + CH14.dcRttMs + CH14.seekMs (book ch. 2 Table 2-2). Reads: ytEstimate peak API requests (assumption: one metadata read each). ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-stream': {
    const bw = BW_STOPS[w.bwStop], dl = startDownloadS(CH14.avgVideoMB, bw), st = startStreamS(LADDER[0].mbps, bw);
    return {
      ...STREAM,
      panel: <div className="space-y-3">
        <Row><Slider label="Your bandwidth" min={0} max={BW_STOPS.length - 1} value={w.bwStop} onChange={v => set('bwStop', v)} show={`${bw} Mbps`} /></Row>
        <Line1 tone="bad">Download first: copy all {CH14.avgVideoMB} MB, then play: <b>{sec(dl)}</b> before the first frame.</Line1>
        <Line1 tone="good">Stream: connect, fetch the manifest, then one {CH14.segmentS}-second segment at {LADDER[0].id}: <b>{sec(st)}</b>. The next segment loads while this one plays.</Line1>
      </div>,
      chartTitle:'Seconds before playback starts, against bandwidth (Mbps, log scales)',
      chart: <LineChart data={startSeries(CH14.avgVideoMB)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="bw" fontSize={11} scale="log" type="number" domain={['auto', 'auto']} ticks={BW_STOPS} /><YAxis fontSize={11} scale="log" domain={['auto', 'auto']} unit=" s" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={bw} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Download, then play" dataKey="download" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Stream" dataKey="stream" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Download first', v:sec(dl), tone:'bad' }, { k:'Stream', v:sec(st), tone:'good' }, streamMetric(load)],
      note:`Stream start: (CH14.handshakeRtts + 2) round trips at CH14.nearRttMs plus one segment (CH14.segmentS) at the 360p bitrate (LADDER, assumption). ${STREAM_NOTE}`,
    };
  }

  case 'yt-protocols': {
    const p = PROTOS[w.proto], covered = w.clients.filter(c => p.plays[c]).length;
    const manifest = w.proto === 'hls'
      ? `#EXTM3U\n${LADDER.slice(0, 4).map(r => `#EXT-X-STREAM-INF:BANDWIDTH=${r.mbps * 1e6},RESOLUTION=${r.w}x${r.h}\n${r.id}/index.m3u8`).join('\n')}`
      : w.proto === 'dash' ? `<MPD type="static" mediaPresentationDuration="PT6M">\n  <Period>\n    <AdaptationSet mimeType="video/mp4" segmentAlignment="true">\n${LADDER.slice(0, 4).map(r => `      <Representation id="${r.id}" bandwidth="${r.mbps * 1e6}" width="${r.w}" height="${r.h}"/>`).join('\n')}\n    </AdaptationSet>\n  </Period>\n</MPD>`
      : '(Legacy: manifest for a Silverlight or Flash player.)';
    return {
      ...STREAM,
      panel: <div className="space-y-3">
        <Row><Seg label="Protocol" value={w.proto} options={(Object.keys(PROTOS) as W14['proto'][]).map(v => ({ v, t:PROTOS[v].t }))} onChange={v => set('proto', v)} /></Row>
        <Row>{Object.entries(CLIENTS).map(([id, t]) => <Check key={id} label={t} value={w.clients.includes(id)} onChange={() => set('clients', flip(w.clients, id))} />)}</Row>
        <Tbl caption="Who plays what (typical support, simplified)" head={['Client', ...Object.values(PROTOS).map(x => x.t)]} rows={w.clients.map(c => [CLIENTS[c], ...Object.values(PROTOS).map(x => <Mark key={x.t} ok={x.plays[c]} />)])} />
        <Line1 tone={covered === w.clients.length ? 'good' : 'bad'}>{p.note} It plays on {covered} of {w.clients.length} chosen clients.</Line1>
        <div><div className="mb-1 text-xs text-muted">What the player downloads first: the manifest listing each quality</div><Code>{manifest}</Code></div>
      </div>,
      metrics:[{ k:'Clients covered', v:`${covered} of ${w.clients.length}`, tone: covered === w.clients.length ? 'good' : 'bad' }, streamMetric(load)],
      note:`Protocol names from book p.8; support simplified from [7] and vendor documentation. Bitrates in the manifest: LADDER (assumption). ${STREAM_NOTE}`,
    };
  }

  case 'yt-edge': {
    const bw = BW_STOPS[w.bwStop], v = VIEWERS.find(x => x.id === w.viewer)!;
    const rtt = (id:string, edge:boolean) => edge || id === 'us' ? CH14.nearRttMs : CH14.farRttMs;
    const cdnUp = alive('cdn'), cur = rtt(v.id, w.edgeOn);
    return {
      baseMs:cur, focus:['cdn'],
      overrides:{ client:{ label:`Client in ${v.t}` }, cdn:{ label: w.edgeOn ? `Nearest edge (${v.t})` : 'Edge in the United States only' } },
      panel: <div className="space-y-3">
        <Row><Pick label="Viewer in" value={w.viewer} options={VIEWERS.map(x => ({ v:x.id, t:x.t }))} onChange={x => set('viewer', x)} /><Check label="Edge server near the viewer" value={w.edgeOn} onChange={x => set('edgeOn', x)} />
          <Slider label="Bandwidth" min={0} max={BW_STOPS.length - 1} value={w.bwStop} onChange={x => set('bwStop', x)} show={`${bw} Mbps`} /></Row>
        <Line1 tone={cur === CH14.nearRttMs ? 'good' : 'bad'}>Round trip <b>{cur} ms</b>; playback starts after <b>{sec(startStreamS(LADDER[0].mbps, bw, cur))}</b>. {cdnUp ? '' : 'The CDN is down: nothing streams.'}</Line1>
      </div>,
      chartTitle:'Seconds to start playback by viewer location: nearest edge vs one US location',
      chart: <BarChart data={VIEWERS.map(x => ({ k:x.t, edge:+startStreamS(LADDER[0].mbps, bw, CH14.nearRttMs).toFixed(2), far:+startStreamS(LADDER[0].mbps, bw, rtt(x.id, false)).toFixed(2) }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} unit=" s" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar name="Nearest edge" dataKey="edge" fill={C.good} isAnimationActive={false} /><Bar name="US only" dataKey="far" fill={C.bad} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Round trip', v:`${cur} ms` }, { k:'Start', v:sec(startStreamS(LADDER[0].mbps, bw, cur)) }, streamMetric(load)],
      note:`Round trips: CH14.nearRttMs (assumption) and CH14.farRttMs (book ch. 2 Table 2-2). Base latency here is the viewer’s round trip. ${STREAM_NOTE}`,
    };
  }

  case 'yt-raw': {
    const r = LADDER.find(x => x.id === w.res)!, raw = rawGBPerHour(r.w, r.h, w.fps) * w.minutes / 60, enc = encodedGBPerHour(r.mbps, w.fps) * w.minutes / 60;
    return {
      ...UPLOAD,
      panel: <div className="space-y-3">
        <Row><Seg label="Resolution" value={w.res} options={LADDER.map(x => ({ v:x.id, t:x.id }))} onChange={v => set('res', v)} />
          <Seg label="Frames per second" value={w.fps} options={[24, 30, 60].map(v => ({ v, t:`${v}` }))} onChange={v => set('fps', v)} />
          <Slider label="Length" min={1} max={120} value={w.minutes} onChange={v => set('minutes', v)} show={`${w.minutes} min`} /></Row>
        <Line1 tone="bad">Raw ({r.w}×{r.h}, {w.fps} fps, 8-bit 4:2:0): <b>{fmt(raw, 1)} GB</b>. {r.id === '1080p' && w.fps === 60 && w.minutes === 60 ? 'This is the book’s “few hundred GB” hour of high definition video.' : ''}</Line1>
        <Line1 tone="good">Encoded at {fmt(r.mbps * (w.fps > 30 ? 1.5 : 1), 1)} Mbps: <b>{fmt(enc, 2)} GB</b>, {fmtInt(raw / enc)}× smaller.</Line1>
      </div>,
      chartTitle:`GB for ${w.minutes} minutes at ${w.fps} fps: raw vs encoded (log scale)`,
      chart: <BarChart data={LADDER.map(x => ({ k:x.id, raw:+(rawGBPerHour(x.w, x.h, w.fps) * w.minutes / 60).toFixed(1), enc:+(encodedGBPerHour(x.mbps, w.fps) * w.minutes / 60).toFixed(2) }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} scale="log" domain={[0.01, 'auto']} allowDataOverflow /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar name="Raw" dataKey="raw" fill={C.bad} isAnimationActive={false} /><Bar name="Encoded" dataKey="enc" fill={C.good} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Raw', v:`${fmt(raw, 1)} GB`, tone:'bad' }, { k:'Encoded', v:`${fmt(enc, 2)} GB`, tone:'good' }, uploadMetric(load)],
      note:`Raw: CH14.rawBytesPerPixel × pixels × fps. Encoded: LADDER bitrates, 1.5× at 60 fps (assumptions). ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-codec': {
    const k = CODECS[w.codec], cdn = EST.cdnPerDay * k.bits, store = EST.uploads * ladderBytes(LADDER_IDS, CH14_VIDEO_S, w.codec), workers = workersFor(EST.uploads, LADDER_IDS, w.codec);
    return {
      ...UPLOAD, overrides:{ file:{ label:`funny${w.container} (container)` }, v:{ label:`Video track: ${k.t}` } },
      panel: <div className="space-y-3">
        <Row><Seg label="Container" value={w.container} options={Object.keys(CONTAINERS).map(v => ({ v, t:v }))} onChange={v => set('container', v)} />
          <Seg label="Codec" value={w.codec} options={(Object.keys(CODECS) as Codec[]).map(v => ({ v, t:CODECS[v].t }))} onChange={v => set('codec', v)} /></Row>
        <Line1><b>{w.container}</b>: {CONTAINERS[w.container]}</Line1>
        <Line1 tone={w.codec === 'h264' ? undefined : 'good'}><b>{k.t}</b> needs {fmt(k.bits * 100, 0)}% of H.264’s bits for the same quality: CDN {usd(cdn)} a day, storage {fmtBytes(store)} a day. Plays on: {k.plays}.</Line1>
        <Line1 tone={k.encodeX > 1 ? 'bad' : undefined}>Encoding costs {k.encodeX}× H.264’s work: <b>{fmtInt(workers)}</b> workers at peak.</Line1>
      </div>,
      chartTitle:'By codec: CDN cost ($ thousand a day) vs encoding workers at peak',
      chart: <BarChart data={(Object.keys(CODECS) as Codec[]).map(c => ({ k:CODECS[c].t, cdn:Math.round(EST.cdnPerDay * CODECS[c].bits / 1000), workers:workersFor(EST.uploads, LADDER_IDS, c) }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis yAxisId="l" fontSize={11} /><YAxis yAxisId="r" orientation="right" fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar yAxisId="l" name="CDN $k/day" dataKey="cdn" fill={C.accent} isAnimationActive={false} /><Bar yAxisId="r" name="Encoding workers" dataKey="workers" fill={C.bad} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'CDN', v:`${usd(cdn)}/day` }, { k:'Workers', v:fmtInt(workers) }, uploadMetric(load)],
      note:`Codec bitrate and encode factors in CODECS are assumptions (newer codecs are commonly quoted at 30–50% fewer bits). CDN base: the book’s $150,000 a day. ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-dag': {
    const tasks = dagTasks(LADDER_IDS), d = dagTime(tasks, w.tasks, w.dagW), nodeOf: Record<string, string> = { inspect:'inspect', thumb:'thumb', watermark:'watermark', audio:'aenc', meta:'meta' };
    const toggle = (id:string) => set('tasks', flip(w.tasks, id));
    return {
      ...UPLOAD, hide:Object.entries(nodeOf).filter(([t]) => !w.tasks.includes(t)).map(([, nd]) => nd),
      panel: <div className="space-y-3">
        <Row>{tasks.filter(t => t.id !== 'transcode').map(t => <Check key={t.id} label={`${t.t} (${t.s} s)`} value={w.tasks.includes(t.id)} onChange={() => toggle(t.id)} />)}</Row>
        <Row><Btn onClick={() => set('tasks', w.tasks.filter(t => t !== 'thumb'))}>Creator uploads own thumbnail</Btn><Btn onClick={() => set('tasks', [...new Set([...w.tasks, 'watermark'])])}>Creator wants a watermark</Btn>
          <Slider label="Workers for this video" min={1} max={90} value={w.dagW} onChange={v => set('dagW', v)} show={`${w.dagW}`} /></Row>
        <Line1 tone="good">One worker, every task in a row: <b>{sec(d.seq)}</b>. The DAG, with branches in parallel and transcoding split across {Math.min(w.dagW, EST.chunks)} workers by GOP: <b>{sec(d.dag)}</b>.</Line1>
      </div>,
      chartTitle:'Seconds to process one 6-minute video against workers: sequential vs DAG',
      chart: <LineChart data={dagSeries(tasks, w.tasks)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="w" fontSize={11} /><YAxis fontSize={11} unit=" s" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.dagW} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Sequential" dataKey="seq" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="DAG + GOP parallel" dataKey="dag" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Sequential', v:sec(d.seq), tone:'bad' }, { k:'DAG', v:sec(d.dag), tone:'good' }, { k:'Speed-up', v:`${fmt(d.seq / d.dag, 1)}×` }],
      note:`Task times CH14.inspectS, thumbS, watermarkS, audioS, metaS, splitS, assembleS are assumptions; transcoding uses encodeWorkS over the LADDER. Parallel tasks as in SVE [8]. ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-ladder': {
    const on = LADDER.filter(r => w.ladder.includes(r.id)), perVideo = ladderBytes(w.ladder), work = encodeWorkS(w.ladder);
    return {
      ...UPLOAD, hide:LADDER.filter(r => !w.ladder.includes(r.id)).map(r => `r${r.id}`),
      panel: <div className="space-y-3">
        <Row>{LADDER.map(r => <Check key={r.id} label={r.file} value={w.ladder.includes(r.id)} disabled={w.ladder.length === 1 && w.ladder.includes(r.id)} onChange={() => set('ladder', flip(w.ladder, r.id))} />)}</Row>
        <Tbl head={['File', 'Size', 'Bitrate', 'Per 6-min video', 'Encode work']} rows={on.map(r => [r.file, `${r.w}×${r.h}`, `${r.mbps} Mbps`,
          `${fmtBytes(r.mbps * 1e6 / 8 * CH14_VIDEO_S)}${r.id === '4k' ? ` (${CH14.pct4k}% of uploads)` : ''}`, `${fmt(CH14_VIDEO_S / r.speed, 0)} s`])} />
        <Line1 tone={perVideo > CH14.avgVideoMB * 1e6 ? 'bad' : 'good'}>Per upload: <b>{fmtBytes(perVideo)}</b> stored and {fmtInt(work)} worker-seconds. Per day: {fmtBytes(EST.uploads * perVideo)} of transcoded storage, against {fmtBytes(EST.storageBytes)} of originals.</Line1>
      </div>,
      chartTitle:'Transcoded storage per day by encoding (TB)',
      chart: <BarChart data={on.map(r => ({ k:r.id, tb:+(EST.uploads * ladderBytes([r.id]) / 1e12).toFixed(1) }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} />
        <Bar name="TB per day" dataKey="tb" fill={C.accent} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Encodings', v:`${on.length}` }, { k:'Stored per day', v:fmtBytes(EST.uploads * perVideo) }, { k:'Workers at peak', v:fmtInt(workersFor(EST.uploads, w.ladder)) }],
      note:`Bitrates, speeds and CH14.pct4k are assumptions; the five files are Figure 14-9’s. ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-abr': {
    const sim = abrSim(w.abrMode, w.abrBw), all = (['high', 'low', 'adaptive'] as AbrMode[]).map(m => ({ m, s:abrSim(m, w.abrBw) }));
    const names: Record<AbrMode, string> = { high:'Fixed 1080p', low:'Fixed 360p', adaptive:'Adaptive' };
    return {
      ...STREAM, overrides:{ client:{ label:`Player: ${names[w.abrMode]}` } },
      panel: <div className="space-y-3">
        <Row><Seg label="Quality" value={w.abrMode} options={(Object.keys(names) as AbrMode[]).map(v => ({ v, t:names[v] }))} onChange={v => set('abrMode', v)} />
          <Slider label="Typical bandwidth" min={2} max={40} value={w.abrBw} onChange={v => set('abrBw', v)} show={`${w.abrBw} Mbps`} /></Row>
        <Tbl caption="Two minutes of a commute with tunnels" head={['Quality', 'Stalls', 'Time stalled', 'Average bitrate']} rows={all.map(({ m, s }) => [names[m],
          <Mark key="s" ok={s.stalls === 0}>{s.stalls}</Mark>, sec(s.stallS), `${fmt(s.avgMbps, 1)} Mbps`])} />
      </div>,
      chartTitle:`Network bandwidth vs video bitrate chosen, per segment (Mbps): ${names[w.abrMode]}`,
      chart: <LineChart data={sim.rows}><CartesianGrid stroke={C.grid} /><XAxis dataKey="s" fontSize={11} unit=" s" /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Bandwidth" dataKey="bw" stroke={C.soft} dot={false} isAnimationActive={false} /><Line name="Bitrate" dataKey="rate" type="stepAfter" stroke={sim.stalls ? C.bad : C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Stalls', v:`${sim.stalls}`, tone: sim.stalls ? 'bad' : 'good' }, { k:'Stalled', v:sec(sim.stallS) }, { k:'Average', v:`${fmt(sim.avgMbps, 1)} Mbps` }],
      note:`Trace ABR_TRACE, player rules CH14.abrSafety and CH14.maxBufferS, and LADDER bitrates are assumptions. ${STREAM_NOTE}`,
    };
  }

  case 'yt-arch': {
    const a = ARCH[w.comp];
    return {
      ...UPLOAD, focus:[w.comp],
      panel: <div className="space-y-3">
        <Row><Seg label="Component" value={w.comp} options={Object.entries(ARCH).map(([v, x]) => ({ v, t:x[0] }))} onChange={v => set('comp', v)} /></Row>
        <Line1><b>{a[0]}.</b> {a[1]}</Line1>
        <Tbl head={['Component', 'Job']} rows={Object.values(ARCH).map(([t, j]) => [t, j])} />
      </div>,
      metrics:[{ k:'Workers', v:fmtInt(CH14_WORKERS) }, uploadMetric(load)],
      note:UPLOAD_NOTE,
    };
  }

  case 'yt-gop': {
    const videoS = w.videoMin * 60, chunks = Math.ceil(videoS / w.gopS), work = encodeWorkS(LADDER_IDS, videoS), redo = w.failed ? work / chunks : 0;
    return {
      ...UPLOAD,
      panel: <div className="space-y-3">
        <Row><Slider label="Video length" min={1} max={20} value={w.videoMin} onChange={v => set('videoMin', v)} show={`${w.videoMin} min`} />
          <Slider label="GOP length" min={1} max={10} value={w.gopS} onChange={v => set('gopS', v)} show={`${w.gopS} s`} />
          <Check label="Old client (cannot split)" value={w.oldClient} onChange={v => set('oldClient', v)} /><Check label="Fail one encode" value={w.failed} onChange={v => set('failed', v)} /></Row>
        <Line1>{chunks} GOPs of {w.gopS} s, each independently playable. {w.oldClient ? <span className="text-bad">The client sends the whole file; the preprocessor splits it on the server.</span> : <span className="text-good">The client splits by GOP before uploading.</span>}</Line1>
        {w.failed && <Line1 tone={alive('temp') ? 'good' : 'bad'}>{alive('temp') ? <>The failed GOP is retried from temporary storage: {fmt(work / chunks, 1)} worker-seconds redone, not {fmtInt(work)}.</> : <>Temporary storage is down: the cached GOPs are unavailable, so the retry waits for it.</>}</Line1>}
      </div>,
      chartTitle:'Worker-seconds redone after one failed encode: whole video vs one GOP',
      chart: <BarChart data={[{ k:'Whole video', v:Math.round(work) }, { k:'One cached GOP', v:+(work / chunks).toFixed(1) }]}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} />
        <Bar dataKey="v" name="Worker-seconds" isAnimationActive={false}><Cell fill={C.bad} /><Cell fill={C.good} /></Bar></BarChart>,
      metrics:[{ k:'GOPs', v:`${chunks}` }, { k:'Redone', v:w.failed ? `${fmt(redo, 1)} worker-s` : '0' }, uploadMetric(load)],
      note:`GOP length default CH14.segmentS; encode work from LADDER speeds (assumptions). ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-config': {
    const cfgs = [...CFG_BASE.map(c => c.name === 'transcode' ? { ...c, next: w.cycle ? 'download-input' : w.cfg[0] } : c), ...w.cfg.map((k, i) => ({ ...CFG_MORE[k], next:w.cfg[i + 1] }))];
    const byName = new Map(cfgs.map(c => [c.name, c]));
    const seen = new Set<string>(); let cur:string|undefined = cfgs[0].name, cyc = false;
    while (cur) { if (seen.has(cur)) { cyc = true; break; } seen.add(cur); cur = byName.get(cur)?.next; }
    const edges: E[] = cfgs.filter(c => c.next && byName.has(c.next)).map(c => ({ id:`${c.node}-${byName.get(c.next!)!.node}`, source:c.node, target:byName.get(c.next!)!.node, label: c.name === 'transcode' && w.cycle ? 'next: download-input' : undefined }));
    return {
      ...UPLOAD, edges, hide:Object.values(CFG_MORE).filter(c => !w.cfg.includes(c.name)).map(c => c.node), hot:cyc ? ['download', 'tx'] : undefined,
      panel: <div className="space-y-3">
        <Row>{Object.keys(CFG_MORE).map(k => <Check key={k} label={`Add a ${k} task`} value={w.cfg.includes(k)} onChange={() => set('cfg', flip(w.cfg, k))} />)}
          <Check label="Make transcode point back to download-input" value={w.cycle} onChange={v => set('cycle', v)} /></Row>
        <div className="grid gap-3 md:grid-cols-2">{cfgs.slice(0, 2).map(c => <Code key={c.name}>{cfgText(c)}</Code>)}</div>
        <p className="text-xs text-muted">Figure 14-13: the two configuration files that generate the DAG (source: [9]){w.cfg.length ? '; the added tasks follow below' : ''}.</p>
        {w.cfg.length > 0 && <div className="grid gap-3 md:grid-cols-2">{cfgs.slice(2).map(c => <Code key={c.name}>{cfgText(c)}</Code>)}</div>}
        <Line1 tone={cyc ? 'bad' : 'good'}>{cyc ? 'Rejected: download-input → transcode → download-input is a cycle. The DAG would never finish; fix the “next” field.' : `Accepted: ${cfgs.length} nodes, ${edges.length} edge${edges.length === 1 ? '' : 's'}, no cycle.`}</Line1>
      </div>,
      metrics:[{ k:'Nodes', v:`${cfgs.length}` }, { k:'Edges', v:`${edges.length}` }, { k:'Valid DAG', v:cyc ? 'No' : 'Yes', tone:cyc ? 'bad' : 'good' }],
      outage:cyc,
      note:`Configuration format from Figure 14-13 (book p.13, [9]); extra tasks are illustrations. ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-sched': {
    const tasks = dagTasks(LADDER_IDS), enc = tasks.find(t => t.id === 'transcode')!.s / Math.min(w.dagW, EST.chunks);
    const st2 = [{ t:'Video encoding', s:enc }, { t:'Thumbnail', s:CH14.thumbS }, { t:'Audio encoding', s:CH14.audioS }];
    const queue = [...(w.schedStep >= 1 ? ['Split: video', 'Split: audio', 'Split: metadata'] : []), ...(w.schedStep >= 2 ? st2.map(x => x.t) : [])];
    const t2 = Math.max(...st2.map(x => x.s));
    return {
      ...UPLOAD, focus: w.schedStep === 0 ? ['orig'] : w.schedStep === 1 ? ['video', 'audio', 'meta'] : ['tx', 'thumb', 'aenc'],
      panel: <div className="space-y-3">
        <PipelineStrip hi="dag" caption="Figure 14-14: the transcoding architecture, DAG scheduler highlighted" />
        <Row><Btn onClick={() => set('schedStep', Math.min(2, w.schedStep + 1))} disabled={w.schedStep === 2}>{w.schedStep === 0 ? 'Run stage 1' : 'Run stage 2'}</Btn><Btn onClick={() => set('schedStep', 0)}>Reset</Btn>
          <Slider label="Encoders for this video" min={1} max={90} value={w.dagW} onChange={v => set('dagW', v)} show={`${w.dagW}`} /></Row>
        <Tbl caption="Tasks put in the resource manager’s task queue" head={['Task']} rows={queue.length ? queue.map(q => [q]) : [[<span key="e" className="text-muted">Empty: run stage 1.</span>]]} />
        <Line1>Stage 1 takes {CH14.splitS} s. Stage 2 runs its three tasks at once and takes as long as the slowest: {sec(t2)} ({st2.reduce((a, b) => a.s > b.s ? a : b).t}).</Line1>
      </div>,
      metrics:[{ k:'Stage', v:`${w.schedStep} of 2` }, { k:'Queued tasks', v:`${queue.length}` }, { k:'Total', v:sec(CH14.splitS + t2) }],
      note:`Task times are assumptions (CH14 and LADDER). ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-resmgr': {
    const tsUp = alive('ts'), tqUp = alive('tq');
    const schedule = () => {
      if (!tsUp) { set('rmLog', 'The task scheduler is down: nothing is dispatched.'); return; }
      if (!w.rmTasks.length) { set('rmLog', 'The task queue is empty.'); return; }
      const task = [...w.rmTasks].sort((a, b) => b.pri - a.pri)[0];
      const worker = w.rmWorkers.filter(x => x.kind === task.kind && x.util + TASK_UTIL <= 1).sort((a, b) => a.util - b.util)[0];
      if (!worker) { set('rmLog', `No ${task.kind === 'enc' ? 'encoder' : task.kind} worker has room for “${task.name}”: it waits in the task queue.`); return; }
      set('rmTasks', w.rmTasks.filter(t => t.id !== task.id));
      set('rmWorkers', w.rmWorkers.map(x => x.id === worker.id ? { ...x, util:+(x.util + TASK_UTIL).toFixed(2) } : x));
      set('rmRunning', [...w.rmRunning, { task, worker:worker.id }]);
      set('rmLog', `Highest priority task “${task.name}” (priority ${task.pri}) → least busy worker ${worker.id} (${fmt(worker.util * 100, 0)}% busy). Bound and put in the running queue.`);
    };
    const finish = () => {
      const [r, ...rest] = w.rmRunning; if (!r) { set('rmLog', 'Nothing is running.'); return; }
      set('rmRunning', rest); set('rmWorkers', w.rmWorkers.map(x => x.id === r.worker ? { ...x, util:Math.max(0, +(x.util - TASK_UTIL).toFixed(2)) } : x));
      set('rmLog', `“${r.task.name}” is done on ${r.worker}: removed from the running queue.`);
    };
    const add = () => { if (!tqUp) { set('rmLog', 'The task queue is down: switch to its replica before adding tasks.'); return; }
      const t = RM_MORE[(w.rmNext - 6) % RM_MORE.length]; set('rmTasks', [...w.rmTasks, { ...t, id:w.rmNext }]); set('rmNext', w.rmNext + 1); set('rmLog', `Added “${t.name}” with priority ${t.pri}.`); };
    const dr = drain(w.burst, w.rmW);
    return {
      ...UPLOAD,
      panel: <div className="space-y-3">
        <PipelineStrip hi="rm" caption="Figure 14-16: the transcoding architecture, resource manager highlighted" />
        <Row><Btn onClick={schedule}>Schedule next task</Btn><Btn onClick={finish}>Finish a job</Btn><Btn onClick={add}>Add a task</Btn>
          <Btn onClick={() => { set('rmTasks', RM_TASKS0); set('rmWorkers', RM_WORKERS0); set('rmRunning', []); set('rmNext', 6); set('rmLog', ''); }}>Reset</Btn></Row>
        {w.rmLog && <Line1>{w.rmLog}</Line1>}
        <div className="grid gap-3 md:grid-cols-3">
          <Tbl caption="Task queue (priority)" head={['Task', 'Priority']} rows={[...w.rmTasks].sort((a, b) => b.pri - a.pri).map(t => [t.name, t.pri])} />
          <Tbl caption="Worker queue (utilization)" head={['Worker', 'Busy']} rows={[...w.rmWorkers].sort((a, b) => a.util - b.util).map(x => [x.id, `${fmt(x.util * 100, 0)}%`])} />
          <Tbl caption="Running queue" head={['Task', 'Worker']} rows={w.rmRunning.length ? w.rmRunning.map(r => [r.task.name, r.worker]) : [[<span key="e" className="text-muted">Nothing running</span>, '']]} />
        </div>
        <Row><Slider label="Backlog of chunk tasks" min={10_000} max={500_000} step={10_000} value={w.burst} onChange={v => set('burst', v)} show={fmtInt(w.burst)} />
          <Slider label="Encoder workers" min={3000} max={10_000} step={100} value={w.rmW} onChange={v => set('rmW', v)} show={fmtInt(w.rmW)} /></Row>
        <Line1 tone={dr.spare > 0 ? 'good' : 'bad'}>{dr.spare > 0 ? <>With new chunks still arriving at the peak {fmtInt(CH14_PEAK_CHUNKS)}/s, the backlog drains in <b>{fmtDuration(dr.s)}</b>.</> : <>Workers handle {fmtInt(dr.rate)} chunks/s, below the {fmtInt(CH14_PEAK_CHUNKS)}/s arriving: the queue only grows. Add workers.</>}</Line1>
      </div>,
      chartTitle:`Minutes to drain ${fmtInt(w.burst)} queued tasks at peak, against encoder workers`,
      chart: <LineChart data={[3500, 4000, 4762, 5500, 6500, 8000, 10_000].map(k => { const x = drain(w.burst, k); return { k, min:isFinite(x.s) ? +(x.s / 60).toFixed(1) : null }; })}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} /><Tooltip {...tip} />
        <ReferenceLine x={w.rmW} stroke={C.soft} strokeDasharray="4 4" /><Line name="Minutes" dataKey="min" stroke={C.accent} dot={false} isAnimationActive={false} connectNulls={false} /></LineChart>,
      metrics:[{ k:'Task queue', v:`${w.rmTasks.length}` }, { k:'Running', v:`${w.rmRunning.length}` }, { k:'Drain', v:isFinite(dr.s) ? fmtDuration(dr.s) : 'never', tone:dr.spare > 0 ? undefined : 'bad' }],
      note:`Algorithm from book p.15. Drain = backlog ÷ (workers ÷ CH14_CHUNK_WORK_S − arrivals). ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-workers': {
    const uploads = w.uploadsK * 1000, need = workersFor(uploads, w.ladder, w.wcodec), peak = uploads / MODEL.secondsPerDay * MODEL.peakFactor * EST.chunks;
    const perChunk = encodeWorkS(w.ladder, CH14_VIDEO_S, w.wcodec) / EST.chunks, cap = alive('tx') ? CH14_WORKERS / perChunk : 0;
    return {
      baseMs:perChunk * 1000, syncLoad:Math.round(peak), overrides:{ tx:{ cap, label:`Encoder (×${fmtInt(CH14_WORKERS)})` } },
      panel: <div className="space-y-3">
        <PipelineStrip hi="tw" caption="Figure 14-18: the transcoding architecture, task workers highlighted" />
        <Row><Slider label="Uploads per day" min={50} max={2000} step={50} value={w.uploadsK} onChange={v => set('uploadsK', v)} show={`${fmtInt(w.uploadsK)}k`} />
          <Seg label="Codec" value={w.wcodec} options={(Object.keys(CODECS) as Codec[]).map(v => ({ v, t:CODECS[v].t }))} onChange={v => set('wcodec', v)} />
          <Check label="Include 4K" value={w.ladder.includes('4k')} onChange={() => set('ladder', flip(w.ladder, '4k'))} /></Row>
        <Line1 tone={need <= CH14_WORKERS ? 'good' : 'bad'}>The peak needs <b>{fmtInt(need)}</b> encoder workers at {fmt(MODEL.targetUtilization * 100, 0)}% load; {fmtInt(CH14_WORKERS)} are provisioned. {need > CH14_WORKERS ? 'Chunks queue up: add workers or drop work.' : ''}</Line1>
      </div>,
      chartTitle:'Encoder workers needed at peak against uploads per day (thousands)',
      chart: <LineChart data={workerSeries(w.ladder.includes('4k') ? w.ladder : [...w.ladder, '4k'], w.wcodec)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} tickFormatter={kfmt} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.uploadsK} stroke={C.soft} strokeDasharray="4 4" /><ReferenceLine y={CH14_WORKERS} stroke={C.muted} strokeDasharray="2 4" />
        <Line name="With 4K" dataKey="chosen" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Without 4K" dataKey="no4k" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Needed', v:fmtInt(need), tone:need > CH14_WORKERS ? 'bad' : undefined }, { k:'Provisioned', v:fmtInt(CH14_WORKERS) }, { k:'Per chunk', v:`${fmt(perChunk, 1)} worker-s` }],
      note:`Workers = uploads ÷ 86,400 × MODEL.peakFactor × encodeWorkS ÷ MODEL.targetUtilization. Traffic follows the uploads slider. LADDER speeds and CODECS are assumptions. ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-temp': {
    const t = tempStore({ inPipelineS:w.pipeMin * 60, freeAfter:w.freeAfter });
    return {
      ...UPLOAD,
      panel: <div className="space-y-3">
        <Row><Slider label="Time a video spends in the pipeline" min={1} max={120} value={w.pipeMin} onChange={v => set('pipeMin', v)} show={`${w.pipeMin} min`} />
          <Check label="Free data when the video is done" value={w.freeAfter} onChange={v => set('freeAfter', v)} /></Row>
        <Tbl head={['Data', 'Where', 'Why']} rows={[['Metadata', 'Memory (cache)', 'Small and read often by workers'], ['Video and audio, GOPs', 'Blob storage', 'Large; read once or twice']]} />
        <Line1 tone={w.freeAfter ? 'good' : 'bad'}>{fmt(EST.uploadsPerS * w.pipeMin * 60, 0)} videos are in flight at once (Little’s law): <b>{fmtBytes(t.live)}</b> held. {w.freeAfter ? 'Freed on completion, it stays at that size.' : `Never freed, it grows by ${fmtBytes(t.perDay)} a day.`}</Line1>
      </div>,
      chartTitle:'Temporary storage over a week (TB): freed vs never freed',
      chart: <LineChart data={t.series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="d" fontSize={11} unit=" d" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Freed when done" dataKey="freed" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="Never freed" dataKey="kept" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Held now', v:fmtBytes(t.live) }, { k:'Growth', v:w.freeAfter ? 'none' : `${fmtBytes(t.perDay)}/day`, tone:w.freeAfter ? 'good' : 'bad' }],
      note:`tempStore: uploads/s × time in pipeline × 2 copies of CH14.avgVideoMB (original and GOPs; assumption). ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-output': {
    const name = w.vname || 'video';
    return {
      ...UPLOAD,
      panel: <div className="space-y-3">
        <Row><Text label="Video name" value={w.vname} onChange={v => set('vname', v.replace(/[^\w-]/g, ''))} /></Row>
        <Tbl caption="Files the pipeline writes to transcoded storage" head={['File', 'Size (6-minute video)']} rows={LADDER.filter(r => w.ladder.includes(r.id)).map(r => [<span key={r.id} className="font-mono">{`${name}_${r.id}.mp4`}</span>, fmtBytes(r.mbps * 1e6 / 8 * CH14_VIDEO_S)])} />
        <Line1>The book’s example output is funny_720p.mp4. Encodings follow the choice in stage 15.</Line1>
      </div>,
      metrics:[{ k:'Files', v:`${w.ladder.length}` }, uploadMetric(load)],
      note:UPLOAD_NOTE,
    };
  }

  case 'yt-chunks': {
    const rtt = w.far ? CH14.farRttMs : CH14.nearRttMs, chunks = EST.chunks;
    const r = resumable({ sizeMB:CH14.avgVideoMB, linkMbps:w.linkMbps, rttMs:rtt, conns:w.conns, failPct:w.failPct, chunks });
    const one = uploadTime({ sizeMB:CH14.avgVideoMB, linkMbps:w.linkMbps, rttMs:rtt, conns:1 }), par = uploadTime({ sizeMB:CH14.avgVideoMB, linkMbps:w.linkMbps, rttMs:rtt, conns:w.conns });
    return {
      ...UPLOAD,
      panel: <div className="space-y-3">
        <GopStrip n={chunks} caption={`Figure 14-22: a ${CH14.avgVideoMB} MB video split by GOP alignment into ${chunks} chunks`} />
        <Row><Slider label="Parallel connections" min={1} max={8} value={w.conns} onChange={v => set('conns', v)} show={`${w.conns}`} />
          <Slider label="Upload link" min={5} max={200} step={5} value={w.linkMbps} onChange={v => set('linkMbps', v)} show={`${w.linkMbps} Mbps`} />
          <Slider label="Connection drops at" min={0} max={99} value={w.failPct} onChange={v => set('failPct', v)} show={`${w.failPct}%`} />
          <Check label="Storage on another continent" value={w.far} onChange={v => set('far', v)} /></Row>
        <Line1>One connection carries {fmt(one.per, 1)} Mbps at a {rtt} ms round trip; {w.conns} carry {fmt(par.mbps, 1)} Mbps{par.mbps >= w.linkMbps ? ' (the link is full)' : ''}.</Line1>
        <Line1 tone="good">Drop at {w.failPct}%: one file starts again and takes <b>{sec(r.whole)}</b>; GOP chunks resend only what was in flight: <b>{sec(r.chunked)}</b>.</Line1>
      </div>,
      chartTitle:'Total upload time (s) against where the connection drops (%)',
      chart: <LineChart data={resumableSeries({ sizeMB:CH14.avgVideoMB, linkMbps:w.linkMbps, rttMs:rtt, conns:w.conns, chunks })}><CartesianGrid stroke={C.grid} /><XAxis dataKey="f" fontSize={11} unit="%" /><YAxis fontSize={11} unit=" s" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.failPct} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Whole file, one connection" dataKey="whole" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="GOP chunks, in parallel" dataKey="chunked" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Whole file', v:sec(r.whole), tone:'bad' }, { k:'GOP chunks', v:sec(r.chunked), tone:'good' }, uploadMetric(load)],
      note:`Per-connection throughput: Mathis model (tcpMbps) with CH14.lossPct and CH14.mssBytes (assumptions). ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-centers': {
    const u = UPLOADERS.find(x => x.id === w.uploader)!;
    const t = (x:typeof u, multi:boolean) => uploadTime({ sizeMB:CH14.avgVideoMB, linkMbps:CH14.uplinkMbps, rttMs:centerRtt(x, multi), conns:1 }).s;
    const center = w.multi ? u.center : 'na', downC = !alive(center);
    const edges: E[] = UPLOADERS.map(x => { const c = w.multi ? x.center : 'na'; return { id:`${x.id}-${c}`, source:x.id, target:c, label: x.id === u.id ? `${centerRtt(x, w.multi)} ms` : undefined }; });
    return {
      ...UPLOAD, edges, focus:[u.id, center],
      panel: <div className="space-y-3">
        <Row><Seg label="Uploader in" value={w.uploader} options={UPLOADERS.map(x => ({ v:x.id, t:x.t }))} onChange={v => set('uploader', v)} />
          <Check label="Upload centers on every continent (CDN)" value={w.multi} onChange={v => set('multi', v)} /></Row>
        <Line1 tone={centerRtt(u, w.multi) === CH14.nearRttMs ? 'good' : 'bad'}>{u.t} uploads to the {UPLOAD_CENTERS.find(c => c.id === center)!.t} center at {centerRtt(u, w.multi)} ms: a {CH14.avgVideoMB} MB video takes <b>{sec(t(u, w.multi))}</b> on one connection. {downC ? 'That center is down: the upload goes to the next nearest, at the far round trip.' : ''}</Line1>
      </div>,
      chartTitle:'Seconds to upload 300 MB on one connection: one US center vs the nearest center',
      chart: <BarChart data={UPLOADERS.map(x => ({ k:x.t, one:Math.round(t(x, false)), near:Math.round(t(x, true)) }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} unit=" s" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar name="One US center" dataKey="one" fill={C.bad} isAnimationActive={false} /><Bar name="Nearest center" dataKey="near" fill={C.good} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Round trip', v:`${centerRtt(u, w.multi)} ms` }, { k:'Upload', v:sec(t(u, w.multi)) }, uploadMetric(load)],
      note:`Round trips CH14.nearRttMs (assumption) and CH14.farRttMs (book ch. 2). Throughput per connection: tcpMbps (Mathis model). Each center carries a quarter of the transcoding fleet’s intake. ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-queues': {
    const p = pipelineRate({ kd:w.kd, ke:w.ke, ku:w.ku, queued:w.queued });
    const direct: E[] = [{ id:'orig-dl', source:'orig', target:'dl', label:'download original segmented videos' }, { id:'dl-tx', source:'dl', target:'tx', label:'original segmented videos' },
      { id:'tx-up', source:'tx', target:'up', label:'encoded videos' }, { id:'up-estore', source:'up', target:'estore', label:'upload encoded videos' }, { id:'estore-cdn', source:'estore', target:'cdn', label:'upload encoded videos' }];
    return {
      ...UPLOAD, figure: w.queued ? 'Figure 14-26: message queues between the modules, drawn live' : 'Figure 14-25: each module waits for the one before it, drawn live',
      ...(w.queued ? {} : { hide:['mq1', 'mq2', 'mq3', 'mq4'], edges:direct }), focus: w.queued ? ['mq2'] : ['dl', 'tx'],
      panel: <div className="space-y-3">
        <Row><Check label="Message queues between modules" value={w.queued} onChange={v => set('queued', v)} />
          <Slider label="Download modules" min={1} max={16} value={w.kd} onChange={v => set('kd', v)} show={`${w.kd}`} />
          <Slider label="Encoding modules" min={1} max={24} value={w.ke} onChange={v => set('ke', v)} show={`${w.ke}`} />
          <Slider label="Upload modules" min={1} max={16} value={w.ku} onChange={v => set('ku', v)} show={`${w.ku}`} /></Row>
        <Line1 tone={w.queued ? 'good' : 'bad'}>{w.queued ? <>Each module takes the next job from its queue: <b>{fmt(p.perMin, 2)} videos a minute</b>, limited by the {p.bottleneck} modules. Encoders are busy {fmt(p.encBusy * 100, 0)}% of the time.</>
          : <>Each module waits for the one before it, so a chain holds one video from download to upload: <b>{fmt(p.perMin, 2)} videos a minute</b>. Encoders sit idle {fmt((1 - p.encBusy) * 100, 0)}% of the time.</>}</Line1>
      </div>,
      chartTitle:'Videos per minute against encoding modules: coupled vs message queues',
      chart: <LineChart data={pipelineSeries(w.kd, w.ku)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="ke" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.ke} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Coupled" dataKey="coupled" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Message queues" dataKey="queued" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Throughput', v:`${fmt(p.perMin, 2)}/min` }, { k:'With queues', v:`${fmt(p.queuedRate, 2)}/min`, tone:'good' }, { k:'Coupled', v:`${fmt(p.coupled, 2)}/min`, tone:'bad' }],
      note:`Module times CH14.dlS, encS, upS are assumptions. ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-presign': {
    const SECRET = 'storage-signing-key', apiUp = alive('api'), origUp = alive('orig');
    const sign = (path:string, exp:number) => hashHex(`${path}|${exp}|${SECRET}`);
    const getUrl = () => {
      if (!apiUp) { set('pLog', 'API servers are down: no URL. Retry in a moment.'); return; }
      if (w.who === 'anon') { set('pLog', '401: sign in first. Only authorized users get an upload URL.'); return; }
      const path = `/videos/alice/${w.file}`, exp = w.clock + CH14.presignExpiryS;
      set('signed', { path, exp, sig:sign(path, exp) }); set('path', path); set('pLog', `200: here is a URL for ${path}, valid for ${fmtDuration(CH14.presignExpiryS)}.`);
    };
    const upload = () => {
      if (!w.signed) { set('pLog', '403: no signature. Fetch a pre-signed URL first (step 1).'); return; }
      if (!origUp) { set('pLog', 'Original storage is down: retry the upload in a moment.'); return; }
      if (sign(w.path, w.signed.exp) !== w.signed.sig) { set('pLog', `403: the signature does not match ${w.path}. The URL only allows the object it was signed for.`); return; }
      if (w.clock > w.signed.exp) { set('pLog', '403: the URL has expired. Ask the API servers for a new one.'); return; }
      set('pLog', `200: ${w.path} stored. The ${CH14.avgVideoMB} MB went straight to storage, not through the API servers.`);
    };
    const url = w.signed ? `https://original-storage.example.com${w.path}?expires=${w.signed.exp}&signature=${w.signed.sig}` : '(none yet)';
    return {
      ...UPLOAD,
      panel: <div className="space-y-3">
        <Row><Seg label="User" value={w.who} options={[{ v:'alice' as const, t:'Signed in as alice' }, { v:'anon' as const, t:'Not signed in' }]} onChange={v => set('who', v)} />
          <Text label="File" value={w.file} onChange={v => set('file', v)} /></Row>
        <Row><Btn onClick={getUrl}>1. POST /upload</Btn><Btn onClick={upload}>3. Upload the video</Btn><Btn onClick={() => set('clock', w.clock + 300)}>Wait 5 minutes</Btn>
          <span className="text-muted tabular-nums">Clock: {fmtDuration(w.clock)}{w.signed ? ` · expires at ${fmtDuration(w.signed.exp)}` : ''}</span></Row>
        <Text label="2. URL path (try editing)" value={w.path} onChange={v => set('path', v)} wide />
        <p className="break-all font-mono text-xs text-muted">{url}</p>
        {w.pLog && <Line1 tone={w.pLog.startsWith('200') ? 'good' : 'bad'}>{w.pLog}</Line1>}
      </div>,
      metrics:[{ k:'Video bytes through API servers', v:'0', tone:'good' }, { k:'Upload traffic kept off them', v:gbps(EST.ingressGbps) }, uploadMetric(load)],
      note:`Signature: hashHex, a teaching stand-in for S3’s HMAC-SHA256 signing (Azure calls it a shared access signature [10]). Expiry CH14.presignExpiryS (assumption). ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-protect': {
    const covered = DRM_CLIENTS.filter(c => c.drm.some(d => w.drm.includes(d))).length, licUp = alive('lic');
    const blocked = w.aes && (!w.authorized || !licUp);
    return {
      ...STREAM,
      panel: <div className="space-y-3">
        <Row>{Object.entries(DRMS).map(([id, t]) => <Check key={id} label={t} value={w.drm.includes(id)} onChange={() => set('drm', flip(w.drm, id))} />)}</Row>
        <Tbl caption="Which DRM each client plays (typical)" head={['Client', 'Supported DRM', 'Covered']} rows={DRM_CLIENTS.map(c => [c.t, c.drm.map(d => DRMS[d]).join(' or '), <Mark key="c" ok={c.drm.some(d => w.drm.includes(d))} />])} />
        <Row><Check label="AES-encrypt the video" value={w.aes} onChange={v => set('aes', v)} /><Check label="Viewer is authorized by policy" value={w.authorized} onChange={v => set('authorized', v)} />
          <Check label="Visual watermark" value={w.wmark} onChange={v => set('wmark', v)} /></Row>
        <div className="flex items-center gap-4"><Thumb mark={w.wmark} blocked={blocked} />
          <Line1 tone={blocked ? 'bad' : 'good'}>{!w.aes ? 'Unencrypted: anyone with the URL can play or copy it.' : blocked ? (licUp ? 'Not authorized: the key is refused, so the video stays encrypted.' : 'The key server is down: encrypted videos cannot start.') : 'Authorized: the key is issued and the video is decrypted on playback.'}</Line1></div>
      </div>,
      metrics:[{ k:'Clients covered', v:`${covered} of ${DRM_CLIENTS.length}`, tone:covered === DRM_CLIENTS.length ? 'good' : 'bad' }, { k:'DRM systems', v:`${w.drm.length}` }, streamMetric(load)],
      note:`DRM systems from book p.20; client support is typical, not exhaustive. ${STREAM_NOTE}`,
    };
  }

  case 'yt-longtail': {
    const pct = CDN_STOPS[w.cdnStop], cdnUp = alive('cdn'), vsUp = alive('vs'), h = hybrid(pct, w.skew, undefined, cdnUp);
    const cdnCap = CH14_EDGE_CAP * 0.8, vsCap = CH14_EDGE_CAP * 0.4;
    const capRps = !vsUp ? (cdnUp ? cdnCap : 0) : Math.min(h.share > 0 && cdnUp ? cdnCap / h.share : Infinity, h.share < 1 ? vsCap / (1 - h.share) : Infinity);
    const vsLoad = load * (1 - h.share), hot = [...(cdnUp && load * h.share > cdnCap ? ['cdn'] : []), ...(vsLoad > vsCap ? ['vs'] : [])];
    return {
      ...STREAM, capRps:Math.round(capRps), hot, outage:!cdnUp && !vsUp,
      edges:[{ id:'user-cdn', source:'user', target:'cdn', label:`most popular videos: ${fmt(h.share * 100, 0)}% of views` }, { id:'user-vs', source:'user', target:'vs', label:`other videos: ${fmt((1 - h.share) * 100, 0)}%` }],
      panel: <div className="space-y-3">
        <Row><Slider label="Catalog on the CDN" min={0} max={CDN_STOPS.length - 1} value={w.cdnStop} onChange={v => set('cdnStop', v)} show={`top ${pct}%`} />
          <Slider label="Popularity skew (Zipf s)" min={0.5} max={1.2} step={0.1} value={w.skew} onChange={v => set('skew', +v.toFixed(1))} show={w.skew.toFixed(1)} /></Row>
        <Line1 tone="good">The top {pct}% of {big(CH14.catalog)} videos get <b>{fmt(topShare(pct, w.skew) * 100, 0)}%</b> of views. Serving only them from the CDN costs <b>{usd(h.cost)} a day</b> instead of $150,000; average start round trip {fmt(h.rttMs, 0)} ms.</Line1>
        <Line1>Video servers carry {fmtInt(vsLoad)} segments/s of {fmtInt(vsCap)} they can serve.{!cdnUp ? ' The CDN is down: every view lands on them.' : ''}</Line1>
      </div>,
      chartTitle:'Against % of the catalog on the CDN: cost ($ thousand a day) and average round trip (ms)',
      chart: <LineChart data={hybridSeries(w.skew)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="p" fontSize={11} unit="%" scale="log" type="number" domain={[0.01, 100]} allowDataOverflow ticks={[0.01, 0.1, 1, 10, 100]} /><YAxis yAxisId="l" fontSize={11} /><YAxis yAxisId="r" orientation="right" fontSize={11} unit=" ms" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="l" x={Math.max(0.01, pct)} stroke={C.soft} strokeDasharray="4 4" />
        <Line yAxisId="l" name="Cost $k/day" dataKey="cost" stroke={C.bad} dot={false} isAnimationActive={false} /><Line yAxisId="r" name="Round trip ms" dataKey="rtt" stroke={C.accent} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Views on CDN', v:`${fmt(h.share * 100, 0)}%` }, { k:'Cost', v:`${usd(h.cost)}/day`, tone:h.cost < EST.cdnPerDay ? 'good' : undefined }, { k:'Saved', v:`${fmt((1 - h.cost / EST.cdnPerDay) * 100, 0)}%` }, streamMetric(load)],
      note:`Popularity: Zipf over CH14.catalog videos (zipfH, topShare); [11][12] report a long tail. Own servers CH14.ownPerGB and their capacity (0.4 × the edge fleet) are assumptions; capacity is the load at which the first side saturates. ${STREAM_NOTE}`,
    };
  }

  case 'yt-saving': {
    const base = savings({ onDemand:false, regional:false, isp:false, popularPct:w.popPct }), s = savings({ onDemand:w.onDemand, regional:w.regional, isp:w.isp, popularPct:w.popPct });
    const rows = [{ k:'Transcoded storage', a:base.storage, b:s.storage, f:fmtBytes }, { k:'Pushed to CDN regions', a:base.pushed, b:s.pushed, f:fmtBytes }, { k:'Egress bill', a:base.bill, b:s.bill, f:usd }];
    return {
      ...STREAM, hide: w.isp ? [] : ['isp'],
      panel: <div className="space-y-3">
        <Row><Check label="2. Encode the tail on demand" value={w.onDemand} onChange={v => set('onDemand', v)} /><Check label="3. Keep regional videos in their region" value={w.regional} onChange={v => set('regional', v)} />
          <Check label="4. Own CDN inside ISPs" value={w.isp} onChange={v => set('isp', v)} />
          <Slider label="Popular videos" min={1} max={50} value={w.popPct} onChange={v => set('popPct', v)} show={`${w.popPct}%`} /></Row>
        <Tbl caption="Per day, before and after" head={['Cost', 'Before', 'After', 'Saved']} rows={rows.map(r => [r.k, r.f(r.a), <b key="b">{r.f(r.b)}</b>, <Mark key="s" ok={r.b < r.a}>{fmt((1 - r.b / r.a) * 100, 0)}%</Mark>])} />
        {w.onDemand && <Line1 tone="bad">The first viewer of a tail video in another quality waits for an on-demand encode: about {sec(dagTime(dagTasks(['1080p']), ['transcode'], EST.chunks).dag)} for 1080p across {EST.chunks} workers.</Line1>}
      </div>,
      chartTitle:'Each cost after the chosen optimizations, as % of before',
      chart: <BarChart data={rows.map(r => ({ k:r.k, v:+(r.b / r.a * 100).toFixed(0) }))}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} unit="%" domain={[0, 100]} /><Tooltip {...tip} />
        <Bar dataKey="v" name="% of before" isAnimationActive={false}>{rows.map(r => <Cell key={r.k} fill={r.b < r.a ? C.good : C.soft} />)}</Bar></BarChart>,
      metrics:[{ k:'Egress bill', v:`${usd(s.bill)}/day`, tone:s.bill < base.bill ? 'good' : undefined }, { k:'Storage', v:`${fmtBytes(s.storage)}/day` }],
      note:`Assumptions: CH14.popularPct (tail keeps 720p only), CH14.regionalPct and cdnRegions, CH14.ispPct and ispPerGB (Open Connect works this way [13]). ${STREAM_NOTE}`,
    };
  }

  case 'yt-errors': {
    const e = PLAYBOOK.find(x => x.id === w.err)!, p = w.pFail / 100, fail = e.rec ? stillFails(p, w.retries) : 1, waits = ytBackoff(w.retries);
    return {
      ...UPLOAD, focus:[e.node],
      panel: <div className="space-y-3">
        <Row><Pick label="Error" value={w.err} options={PLAYBOOK.map(x => ({ v:x.id, t:x.t }))} onChange={v => set('err', v)} /></Row>
        <Line1 tone={e.rec ? 'good' : 'bad'}><b>{e.rec ? 'Recoverable' : 'Non-recoverable'}.</b> {e.act}</Line1>
        <Row><Slider label="Chance one try fails" min={1} max={90} value={w.pFail} onChange={v => set('pFail', v)} show={`${w.pFail}%`} />
          <Slider label="Retries" min={0} max={6} value={w.retries} onChange={v => set('retries', v)} show={`${w.retries}`} /></Row>
        <Line1 tone={fail < 0.01 ? 'good' : 'bad'}>{e.rec ? <>After {w.retries} retries, {fmt(fail * 100, 3)}% of tasks still fail and get an error code. Waits between tries: {waits.length ? waits.map(x => `${x} s`).join(', ') : 'none'}.</> : <>Retrying cannot fix it: every retry fails. Stop at once and return the error, saving {w.retries} wasted tries.</>}</Line1>
      </div>,
      chartTitle:'% of tasks still failing against retries, for a 5%, 20% and 50% failure chance (log scale)',
      chart: <LineChart data={ytRetrySeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="n" fontSize={11} /><YAxis fontSize={11} scale="log" domain={[0.0001, 100]} allowDataOverflow unit="%" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.retries} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="5%" dataKey="p5" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="20%" dataKey="p20" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="50%" dataKey="p50" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Still failing', v:`${fmt(fail * 100, 3)}%`, tone:fail < 0.01 ? 'good' : 'bad' }, { k:'Kind', v:e.rec ? 'Recoverable' : 'Non-recoverable' }],
      note:`Playbook from book pp.21–22. Independent tries and backoff from CH14.retryBaseS are assumptions. ${UPLOAD_NOTE}`,
    };
  }

  case 'yt-wrapup': {
    const names: Record<Talk, string> = { api:'Scale the API tier', db:'Scale the database', live:'Live streaming', takedown:'Video takedowns' };
    const x = ytEstimate({ ...YT_EST_DEFAULTS, dauM:w.dauM }), servers = serversNeeded(x.peakApi), reads = x.peakApi * (1 - w.apiHit / 100), replicas = Math.max(1, Math.ceil(reads / (MODEL.dbQpsPerNode * MODEL.targetUtilization)));
    const live = liveLatencyS(w.segS, w.lowLat ? 1 : CH14.liveBufferSegs), views = w.atUpload ? 0 : CH14.badViewsPerHour * w.detectH;
    return {
      ...STREAM, focus:[{ api:'api', db:'db', live:'live', takedown:'api' }[w.talk]], overrides:{ api:{ label:`API servers (×${servers}, stateless)` } },
      panel: <div className="space-y-3">
        <Row><Seg label="Talking point" value={w.talk} options={(Object.keys(names) as Talk[]).map(v => ({ v, t:names[v] }))} onChange={v => set('talk', v)} /></Row>
        {(w.talk === 'api' || w.talk === 'db') && <Row><Slider label="Daily active users" min={1} max={500} value={w.dauM} onChange={v => set('dauM', v)} show={`${w.dauM} million`} />
          {w.talk === 'db' && <Slider label="Metadata cache hit rate" min={0} max={99} value={w.apiHit} onChange={v => set('apiHit', v)} show={`${w.apiHit}%`} />}</Row>}
        {w.talk === 'api' && <Line1 tone="good">{fmtInt(x.peakApi)} API requests/s at peak need <b>{servers}</b> servers. They are stateless, so add servers behind the load balancer as users grow.</Line1>}
        {w.talk === 'db' && <Line1>{fmtInt(reads)} metadata reads/s reach the database: <b>{replicas}</b> read replica{replicas > 1 ? 's' : ''}. Writes ({fmt(x.uploadsPerS * MODEL.peakFactor, 1)} new videos/s) stay on the master; shard by video_id when one master is not enough.</Line1>}
        {w.talk === 'live' && <><Row><Slider label="Segment length" min={1} max={10} value={w.segS} onChange={v => set('segS', v)} show={`${w.segS} s`} /><Check label="Low-latency protocol (buffer 1 segment)" value={w.lowLat} onChange={v => set('lowLat', v)} /></Row>
          <Line1 tone={live < 10 ? 'good' : 'bad'}>Camera to screen: <b>{fmt(live, 1)} s</b>. Live needs lower latency, so short segments or a different protocol; less parallelism, since chunks are processed as they arrive; and error handling that never takes long.</Line1></>}
        {w.talk === 'takedown' && <><Row><Check label="Detect during upload" value={w.atUpload} onChange={v => set('atUpload', v)} />
          <Slider label="Hours until flagged and reviewed" min={1} max={72} value={w.detectH} onChange={v => set('detectH', v)} show={w.atUpload ? 'not needed' : `${w.detectH} h`} /></Row>
          <Line1 tone={views ? 'bad' : 'good'}>A violating video is seen <b>{fmtInt(views)}</b> times before removal. {w.atUpload ? 'Caught by the system at upload.' : 'Found through user flagging.'}</Line1></>}
      </div>,
      ...(w.talk === 'live' ? { chartTitle:'Live latency (s) against segment length: standard vs low-latency buffering',
        chart: <LineChart data={liveSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="s" fontSize={11} unit=" s" /><YAxis fontSize={11} unit=" s" /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
          <ReferenceLine x={w.segS} stroke={C.soft} strokeDasharray="4 4" />
          <Line name="Buffer 3 segments" dataKey="std" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Buffer 1 segment" dataKey="low" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart> } : {}),
      metrics:[{ k:'API servers', v:`${servers}` }, { k:'Live latency', v:`${fmt(live, 1)} s` }, streamMetric(load)],
      note:`Live: CH14.liveEncodeS, liveBufferSegs; takedown: CH14.badViewsPerHour; API: CH14.apiPerUserPerDay; DB: MODEL.dbQpsPerNode. All assumptions. ${STREAM_NOTE}`,
    };
  }

  case 'yt-recap': {
    const book = cdnTiered(EST.egressBytes / 1e9 * DAYS_PER_MONTH, 'us'), abr = abrSim('adaptive', 10), lt = hybrid(10, CH14.zipfS);
    const checks: [string, boolean, string][] = [
      ['Upload videos fast', true, `GOP chunks in parallel, nearby upload centers; ${sec(uploadTime({ sizeMB:CH14.avgVideoMB, linkMbps:CH14.uplinkMbps, rttMs:CH14.nearRttMs, conns:4 }).s)} for 300 MB`],
      ['Smooth streaming', abr.stalls === 0, `Nearest edge; adaptive quality had ${abr.stalls} stalls on the commute`],
      ['Change video quality', true, `${LADDER.length} encodings, 360p to 4K`],
      ['Low infrastructure cost', lt.cost < EST.cdnPerDay, `${usd(book.cost / DAYS_PER_MONTH)}/day at list price; ${usd(lt.cost)} with the top 10% on the CDN`],
      ['Highly available, scalable, reliable', true, 'Stateless API, replicated cache and DB, queues, retries'],
      ['Mobile, web and smart TV', true, 'HLS or DASH; FairPlay, Widevine or PlayReady'],
      ['5M DAU', CH14_EDGE_CAP >= CH14_PEAK_SEGS && CH14_TX_CAP >= CH14_PEAK_CHUNKS, `${CH14_EDGES} edges, ${fmtInt(CH14_WORKERS)} encoders for the peak`],
      ['Encryption', true, 'Pre-signed uploads; AES or DRM for playback'],
    ];
    return {
      ...UPLOAD,
      panel: <Tbl caption="The book’s requirements, checked against this design" head={['Requirement', 'Met', 'How']} rows={checks.map(([k, ok, why]) => [k, <Mark key={k} ok={ok} />, why])} />,
      metrics:[{ k:'Requirements met', v:`${checks.filter(c => c[1]).length} of ${checks.length}`, tone:checks.every(c => c[1]) ? 'good' : 'bad' }, { k:'Storage', v:`${fmtBytes(EST.storageBytes)}/day` }, { k:'CDN', v:`${usd(EST.cdnPerDay)}/day` }],
      note:UPLOAD_NOTE,
    };
  }

  default: return null;
  }
}
