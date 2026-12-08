'use client';
// Chapter 10 sandbox widgets. Pure render blocks: state lives in Chapter.tsx; every number comes from lib/model.ts.
import type { ReactNode } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import type { Extra, E } from '@/content/types';
import type { Sandbox } from '@/components/chapter2/sandbox';
import { md5 } from '@/lib/hashes';
import {
  MODEL, CH8, CH10, NT_CHANNELS, NT_NAMES, NT_QUEUE, NT_PROVIDER, NT_SHARE, NT_TOTAL_DAY, NT_AVG_RPS, NT_PEAK_RPS, NT_WORKERS, NT_EST_DEFAULTS,
  type NtChannel, type NtWorkers, type NtEstInput, type NtMode, ntPerDay, ntWorkerCap, ntHandoffMs, ntBaseMs, ntSingleCap, ntPipeline, ntDesignSeries, ntBacklog,
  ntEstimate, utf8Bytes, smsParts, smsPartsSeries, ntRender, ntCrashLoss, ntDelivery, ntDeliverySeries, ntRetry, ntRetrySeries, ntOptInShare, ntUserCap, ntCapSeries,
  ntAuth, ntAuthSeries, ntMonitor, ntFunnel, latencyMs, fmt, fmtInt, fmtBytes,
} from '@/lib/model';

const C = { grid:'#eef0f3', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785', soft:'#9fb0bf', ink:'#1f2a37' };
const tip = { contentStyle:{ fontSize:12, borderColor:'#dfe3e8' } };
const CH_TONE: Record<NtChannel, string> = { ios:C.accent, android:C.good, sms:C.muted, email:C.bad };

type Fmt = 'push'|'sms'|'email';
type Device = { id:number; os:'iOS'|'Android'; days:number };
type ApiLog = { status:string; body:string; ok:boolean };
export type W10 = {
  fmt:Fmt; asked:number[]; est:NtEstInput;
  pay:{ title:string; body:string; action:string; badge:number };
  ch:'android'|'sms'|'email'; smsText:string; emailKB:number;
  signedUp:boolean; devices:Device[]; skipStale:boolean; staleDays:number; pushed:number|null;
  provMs:number; market:'global'|'china'; jpush:boolean;
  split:boolean; scale:boolean; queues:boolean;
  caller:'internal'|'unknown'; userId:string; from:string; subject:string; body:string; apiLog:ApiLog[]; eventNo:number;
  wk:NtWorkers; outCh:NtChannel; outMin:number; step:number;
  logOn:boolean; crashes:number; crashMsg:string|null;
  mode:NtMode; ackLost:number; redeliver:number; tg:number; tgChoice:'retry'|'giveup'|null;
  tplItem:string; tplDate:string; tplHyphen:boolean;
  opt:Record<Fmt, boolean>; optOut:Record<Fmt, number>; setTry:Fmt; setMsg:string|null;
  cap:number; mean:number; exempt:boolean;
  fail:number; retries:number; backoff:number; outageSec:number;
  authOn:boolean; secCaller:'svc'|'app'|'none'|'wrong'; spamPct:number;
  monWorkers:number; alertAt:number;
  path:'click'|'unsub'|'errPending'|'errSent'; errPendingPct:number; errSentPct:number; clickPct:number; unsubPct:number;
  uAuth:boolean; uOpt:boolean; uCap:boolean; uFails:number;
};
const BOOK_PAY = { title:CH10.apnsPayload.aps.alert.title, body:CH10.apnsPayload.aps.alert.body, action:CH10.apnsPayload.aps.alert['action-loc-key'], badge:CH10.apnsPayload.aps.badge };
const BOOK_API = { userId:'123456', from:'from_address@example.com', subject:'Hello, World!', body:'Hello, World!' };
export const W10_0: W10 = {
  fmt:'push', asked:[], est:NT_EST_DEFAULTS,
  pay:BOOK_PAY, ch:'sms', smsText:CH10.smsExample, emailKB:CH10.emailKB,
  signedUp:false, devices:[], skipStale:true, staleDays:90, pushed:null,
  provMs:CH10.providerMs, market:'global', jpush:false,
  split:false, scale:false, queues:false,
  caller:'internal', ...BOOK_API, apiLog:[], eventNo:1,
  wk:NT_WORKERS, outCh:'ios', outMin:10, step:0,
  logOn:true, crashes:CH10.crashesPerDay, crashMsg:null,
  mode:'dedupe', ackLost:CH10.ackLostPct, redeliver:CH10.redeliverPct, tg:0, tgChoice:null,
  tplItem:'The Pumpkin Spice Latte', tplDate:'October 31', tplHyphen:false,
  opt:{ push:true, sms:true, email:true }, optOut:CH10.optOutPct, setTry:'push', setMsg:null,
  cap:CH10.capPerDay, mean:CH10.sentPerUser, exempt:true,
  fail:CH10.providerFailPct, retries:CH10.maxRetries, backoff:CH10.backoffSec, outageSec:5,
  authOn:true, secCaller:'svc', spamPct:30,
  monWorkers:1, alertAt:300,
  path:'click', errPendingPct:CH10.errPendingPct, errSentPct:CH10.errSentPct, clickPct:CH10.clickPct, unsubPct:CH10.unsubPct,
  uAuth:true, uOpt:true, uCap:true, uFails:1,
};

type Set = <K extends keyof W10>(k:K, v:W10[K]) => void;
type Args = { extra:Extra; w:W10; set:Set; dead:string[]; load:number };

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
const Check = ({ label, value, onChange, disabled }: { label:string; value:boolean; onChange:(v:boolean) => void; disabled?:boolean }) =>
  <label className={`flex items-center gap-2 ${disabled ? 'text-muted' : ''}`}><input type="checkbox" checked={value} disabled={disabled} onChange={e => onChange(e.target.checked)} />{label}</label>;
const Text = ({ label, value, onChange, wide }: { label:string; value:string; onChange:(v:string) => void; wide?:boolean }) =>
  <label className={`flex min-w-0 items-center gap-2 ${wide ? 'w-full max-w-2xl' : ''}`}>{label} <input value={value} onChange={e => onChange(e.target.value)} spellCheck={false}
    className={`${wide ? 'min-w-0 flex-1' : 'w-44'} rounded border border-line px-2 py-1 font-mono text-xs`} /></label>;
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
const big = (v:number) => v >= 1e9 ? `${fmt(v / 1e9, 2)} billion` : v >= 1e6 ? `${fmt(v / 1e6, 2)} million` : fmtInt(v);
const ps = (v:number) => `${v < 10 ? fmt(v, 1) : fmtInt(v)}/s`;
const ms = (v:number) => `${v < 10 ? fmt(v, 1) : fmtInt(v)} ms`;
const isEmail = (s:string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
const pct = (v:number, d = 1) => `${fmt(v * 100, d)}%`;

const SINGLE_NOTE = `One server, by Little’s law: CH10.threads ÷ (CH10.serverMs + render + CH10.providerMs) = ${fmtInt(ntSingleCap())}/s at ${CH10.providerMs} ms (assumptions).`;
const PIPE_NOTE = `Each worker sends CH10.workerConcurrency ÷ (render + CH10.providerMs) per second (Little’s law). Traffic splits by the book’s 10 : 1 : 5 million a day, push halved between iOS and Android (CH10.iosShare). Capacity = the first channel, or the notification servers (MODEL.rpsPerServer each), to saturate.`;

/** Channels whose provider or workers are killed on the canvas. Their queues buffer; they leave the capacity calculation. */
const downOf = (dead:string[]) => NT_CHANNELS.filter(c => dead.includes(`p_${c}`) || dead.includes(`w_${c}`));
const pipeOf = (load:number, dead:string[], o:{ workers?:NtWorkers; servers?:number } = {}) =>
  ntPipeline({ load, workers:o.workers, servers:(o.servers ?? CH10.servers) - (dead.includes('ns') ? 1 : 0), down:downOf(dead) });

// ---------- Book figures drawn as components ----------

/** The book's opening figure: one push, one SMS, one email. Text from the book; brand names replaced with generic senders. */
function Fig101({ sel, caption }: { sel:Fmt; caption:string }) {
  const card = (f:Fmt) => `rounded-md border p-2 ${sel === f ? 'border-accent ring-2 ring-accent/20' : 'border-line'}`;
  return <figure className="max-w-3xl text-xs">
    <div className="grid gap-3 sm:grid-cols-3">
      <div className={card('push')}>
        <div className="rounded bg-ink px-2 py-3 text-center text-white"><div className="font-serif text-2xl">12:43</div><div className="text-[10px] opacity-80">Wednesday, January 8</div></div>
        <div className="mt-2 rounded border border-line bg-paper p-1.5"><div className="text-[10px] text-muted">Trading app · 2h ago</div>GOOG mixed spread alert</div>
        <div className="mt-1 rounded border border-line bg-paper p-1.5"><div className="text-[10px] text-muted">Shopping app · Yesterday, 4:01 PM</div>Hi Alex, your package was delivered.</div>
        <div className="mt-1 text-center text-muted">Push notification</div>
      </div>
      <div className={card('sms')}>
        <div className="text-center text-[10px] text-muted">Tue, Dec 10, 2:32 PM</div>
        <div className="mt-1 whitespace-pre-line rounded-lg bg-line/70 p-2">{CH10.smsExample}</div>
        <div className="mt-1 text-center text-muted">SMS</div>
      </div>
      <div className={card('email')}>
        <div className="font-medium">Make your screen time count and #Make2020</div>
        <div className="text-[10px] text-muted">Web hosting company · Jan 6 · to me</div>
        <div className="mt-2 rounded bg-accent p-3 text-center font-serif text-sm text-white">Hey, it’s time for New Year’s resolutions again!</div>
        <div className="mt-1 text-center text-muted">Email</div>
      </div>
    </div>
    <figcaption className="mt-1 text-muted">{caption}</figcaption>
  </figure>;
}

/** The contact info figure: the user and device tables, one user to many devices. */
function Fig108({ caption }: { caption:string }) {
  const table = (name:string, rows:[string, string, boolean?][]) => <div className="w-56 overflow-hidden rounded-md border border-line">
    <div className="bg-accent px-2 py-1 font-medium text-white">{name}</div>
    {rows.map(([k, t, key]) => <div key={k} className={`flex justify-between border-t border-line px-2 py-1 ${key ? 'bg-accent/10' : ''}`}><span>{k}</span><span className="text-muted">{t}</span></div>)}
  </div>;
  return <figure className="text-xs">
    <div className="flex flex-wrap items-center gap-3">
      {table('user', [['user_id', 'bigint', true], ['email', 'varchar'], ['country_code', 'integer'], ['phone_number', 'integer'], ['created_at', 'timestamp']])}
      <div className="text-center text-muted">1 ─── *</div>
      {table('device', [['id', 'bigint'], ['device_token', 'varchar'], ['user_id', 'bigint', true], ['last_logged_in_at', 'timestamp']])}
    </div>
    <figcaption className="mt-1 text-muted">{caption}</figcaption>
  </figure>;
}

/** Book p.2: the clarifying questions, and which requirement each one settles. */
const QA = [
  { q:'What types of notifications does the system support?', a:'Push notification, SMS message and email.' },
  { q:'Is it a real-time system?', a:'Soft real-time: as soon as possible, but a slight delay is acceptable under high workload.' },
  { q:'What are the supported devices?', a:'iOS devices, Android devices and laptop/desktop.' },
  { q:'What triggers notifications?', a:'Client applications, or schedules on the server side.' },
  { q:'Will users be able to opt out?', a:'Yes. Users who opt out no longer receive notifications.' },
  { q:'How many notifications are sent out each day?', a:'10 million mobile push notifications, 1 million SMS messages and 5 million emails.' },
];
const REQS = ['Push, SMS and email', 'Soft real-time: a slight delay is fine under load', 'iOS, Android, laptop and desktop', 'Triggered by clients or server-side schedules', 'Opted-out users get nothing', '16 million notifications a day'];

const FMT_INFO: Record<Fmt, { addr:string; limit:string; day:number; via:string }> = {
  push:{ addr:'Device token', limit:`Payload up to ${fmtInt(CH10.pushMaxBytes)} bytes (APNs, FCM)`, day:CH10.pushPerDay, via:'APNs or FCM' },
  sms:{ addr:'Phone number', limit:`${CH10.smsGsm7} characters per part (${CH10.smsUcs2} with emoji) [1]`, day:CH10.smsPerDay, via:'An SMS service [1] [2]' },
  email:{ addr:'Email address', limit:'No fixed limit; HTML pages are large', day:CH10.emailPerDay, via:'An email service [3] [4]' },
};

/** One user's day of notifications for the rate limit demo. Transactional ones are a payment due or a delivery. */
const DAY = [
  { t:'08:00', what:'Payment due tomorrow', trans:true }, { t:'09:30', what:'Flash sale starts now', trans:false }, { t:'11:00', what:'New items you may like', trans:false },
  { t:'12:15', what:'Your package ships today', trans:true }, { t:'14:00', what:'Price drop on a saved item', trans:false }, { t:'16:30', what:'Weekend deals', trans:false },
  { t:'18:00', what:'Your package was delivered', trans:true }, { t:'20:00', what:'Last chance: the sale ends tonight', trans:false },
];

const TG = ['The worker holds event e-42 for an iOS push.', '1. The worker sends e-42 to APNs.', '2. APNs delivers it to the phone and answers 200 OK.',
  '3. The 200 OK is lost on the way back. The worker’s call times out.', '4. The worker cannot tell “delivered, answer lost” from “never arrived”. It has to choose.'];

const fig10Edges = (queued:boolean, split:boolean): E[] => [
  ...['s1', 's2', 'sn'].map(s => ({ id:`${s}-ns`, source:s, target:'ns', label: s === 's1' ? '1' : undefined })),
  ...(split ? [{ id:'ns-cache', source:'ns', target:'cache', label:'2' }, { id:'cache-db', source:'cache', target:'db' }] : []),
  ...NT_CHANNELS.flatMap(c => queued
    ? [{ id:`ns-q_${c}`, source:'ns', target:`q_${c}`, label: c === 'ios' ? '3' : undefined }, { id:`q_${c}-w_${c}`, source:`q_${c}`, target:`w_${c}`, label: c === 'ios' ? '4' : undefined },
      { id:`w_${c}-p_${c}`, source:`w_${c}`, target:`p_${c}`, label: c === 'ios' ? '5' : undefined }, { id:`p_${c}-d_${c}`, source:`p_${c}`, target:`d_${c}`, label: c === 'ios' ? '6' : undefined }]
    : [{ id:`ns-p_${c}`, source:'ns', target:`p_${c}` }, { id:`p_${c}-d_${c}`, source:`p_${c}`, target:`d_${c}` }]),
  ...(queued ? [{ id:'w_ios-q_ios', source:'w_ios', target:'q_ios', label:'retry on error' }] : []),
];

// ---------- The widgets ----------

export function chapter10Sandbox({ extra, w, set, dead, load }: Args): Sandbox | null {
  const alive = (id:string) => !dead.includes(id);
  const single = { capRps:ntSingleCap(), baseMs:ntBaseMs() };

  switch (extra) {
  case 'nt-formats': {
    const info = FMT_INFO[w.fmt];
    return {
      ...single, focus:[w.fmt],
      panel: <div className="space-y-3">
        <Row><Seg label="Format" value={w.fmt} options={[{ v:'push' as const, t:'Push notification' }, { v:'sms' as const, t:'SMS message' }, { v:'email' as const, t:'Email' }]} onChange={v => set('fmt', v)} /></Row>
        <Fig101 sel={w.fmt} caption="Figure 10-1, redrawn: a push notification, an SMS and an email." />
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <thead><tr className="border-b border-line text-muted"><Th>Format</Th><Th>Needs</Th><Th>Delivered by</Th><Th>Size</Th><Th>Per day (book)</Th></tr></thead>
          <tbody>{(['push', 'sms', 'email'] as Fmt[]).map(f => <tr key={f} className={`border-b border-line last:border-0 ${f === w.fmt ? 'bg-accent/10' : ''}`}>
            <Td>{f === 'push' ? 'Push' : f === 'sms' ? 'SMS' : 'Email'}</Td><Td>{FMT_INFO[f].addr}</Td><Td>{FMT_INFO[f].via}</Td><Td>{FMT_INFO[f].limit}</Td><Td cls="tabular-nums">{big(FMT_INFO[f].day)}</Td></tr>)}</tbody>
        </table>
      </div>,
      metrics:[{ k:'This format per day', v:big(info.day) }, { k:'All formats per day', v:big(NT_TOTAL_DAY) }],
      note:`Volumes from book p.2; size limits from Apple and Firebase docs and 3GPP TS 23.038 [1]. ${SINGLE_NOTE}`,
    };
  }

  case 'nt-scope': {
    const known = w.asked.length;
    return {
      ...single,
      panel: <div className="space-y-3">
        <div className="space-y-2">{QA.map((x, k) => { const on = w.asked.includes(k);
          return <div key={x.q} className="grid grid-cols-[64px_1fr] items-baseline gap-2">
            <Btn on={on} onClick={() => set('asked', flip(w.asked, k))}>{on ? 'Asked' : 'Ask'}</Btn>
            <div className="min-w-0 break-words">{x.q} {on ? <b>{x.a}</b> : <span className="text-muted">Not asked yet.</span>}</div></div>; })}</div>
        <table className="w-full max-w-xl border border-line text-left text-xs">
          <caption className="pb-1 text-left text-muted">Requirements found so far</caption>
          <tbody>{REQS.map((r, k) => <tr key={r} className="border-b border-line last:border-0"><Td>{w.asked.includes(k) ? r : <span className="text-muted">Unknown: ask, or write an assumption</span>}</Td></tr>)}</tbody>
        </table>
        {w.asked.includes(5) && <Line1>16 million a day is {fmt(NT_AVG_RPS, 0)} per second on average and about {fmt(NT_PEAK_RPS, 0)} at peak. The next stage works it out.</Line1>}
      </div>,
      metrics:[{ k:'Requirements known', v:`${known} of ${REQS.length}`, tone: known === REQS.length ? 'good' : undefined }],
      note:`Questions and answers from book p.2. ${SINGLE_NOTE}`,
    };
  }

  case 'nt-estimate': {
    const x = ntEstimate(w.est), setE = <K extends keyof NtEstInput>(k:K, v:NtEstInput[K]) => set('est', { ...w.est, [k]:v });
    const workers = Object.fromEntries(x.rows.map(r => [r.c, Math.max(r.workers, CH10.workersPerQueue)])) as NtWorkers, servers = Math.max(x.servers, CH10.servers);
    const p = ntPipeline({ load:x.peak, workers, servers, down:downOf(dead) });
    const bars = x.rows.map(r => ({ k:NT_NAMES[r.c], peak:Math.round(r.peak), one:Math.round(ntWorkerCap(r.c) * MODEL.targetUtilization) }));
    return {
      capRps:p.cap, baseMs:p.baseMs, syncLoad:Math.max(1, Math.round(x.peak)),
      overrides:{ ...Object.fromEntries(NT_CHANNELS.map(c => [`w_${c}`, { label:`Workers ×${workers[c]} · ${NT_NAMES[c]}` }])), ns:{ label:`Notification servers ×${servers}` } },
      panel: <div className="space-y-3">
        <Row>
          <Slider label="Push a day" min={1} max={100} value={w.est.pushM} onChange={v => setE('pushM', v)} show={`${w.est.pushM} million`} />
          <Slider label="SMS a day" min={0} max={20} step={0.5} value={w.est.smsM} onChange={v => setE('smsM', v)} show={`${w.est.smsM} million`} />
          <Slider label="Emails a day" min={0} max={50} value={w.est.emailM} onChange={v => setE('emailM', v)} show={`${w.est.emailM} million`} />
        </Row>
        <Row>
          <Slider label="Log row" min={200} max={5000} step={100} value={w.est.logBytes} onChange={v => setE('logBytes', v)} show={fmtBytes(w.est.logBytes)} />
          <Slider label="Email size" min={5} max={200} step={5} value={w.est.emailKB} onChange={v => setE('emailKB', v)} show={`${w.est.emailKB} KB`} />
          <Slider label="Keep the log" min={1} max={5} value={w.est.years} onChange={v => setE('years', v)} show={`${w.est.years} year${w.est.years > 1 ? 's' : ''}`} />
          <Btn onClick={() => set('est', NT_EST_DEFAULTS)}>Book values</Btn>
        </Row>
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <thead><tr className="border-b border-line text-muted"><Th>Channel</Th><Th>Per day</Th><Th>Average</Th><Th>Peak (×{MODEL.peakFactor})</Th><Th>One worker sends</Th><Th>Workers at {pct(MODEL.targetUtilization, 0)}</Th></tr></thead>
          <tbody>{x.rows.map(r => <tr key={r.c} className="border-b border-line last:border-0 tabular-nums"><Td>{NT_NAMES[r.c]}</Td><Td>{big(r.perDay)}</Td><Td>{ps(r.avg)}</Td><Td>{ps(r.peak)}</Td><Td>{ps(ntWorkerCap(r.c))}</Td><Td cls="font-medium">{r.workers}</Td></tr>)}
            <tr className="font-medium tabular-nums"><Td>All</Td><Td>{big(x.total)}</Td><Td>{ps(x.avg)}</Td><Td>{ps(x.peak)}</Td><Td>–</Td><Td>{x.rows.reduce((a, r) => a + r.workers, 0)}</Td></tr></tbody>
        </table>
        <Line1>Notification log: {fmtBytes(x.logDay)} a day, <b>{fmtBytes(x.logTotal)}</b> over {w.est.years} year{w.est.years > 1 ? 's' : ''} ({fmt(x.logTotal / 1e12 / MODEL.shardStorageTB, 2)} database nodes at {MODEL.shardStorageTB} TB).
          {' '}Outbound: {fmtBytes(x.wireDay)} a day, {fmt(x.wireMbps, 1)} Mbps on average; email is {pct(x.emailWireShare, 0)} of it.</Line1>
        <Line1>The table rounds workers up. The canvas runs at least {CH10.workersPerQueue} per queue so one can fail.</Line1>
      </div>,
      chartTitle:'Peak sends per second against what one worker sends at 70%',
      chart: <BarChart data={bars}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar dataKey="peak" name="Peak per second" fill={C.accent} isAnimationActive={false} /><Bar dataKey="one" name="One worker at 70%" fill={C.soft} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Average', v:ps(x.avg) }, { k:'Peak', v:ps(x.peak) }, { k:'Log a year', v:fmtBytes(x.logDay * 365) }, { k:'Outbound a day', v:fmtBytes(x.wireDay) }],
      note:`Volumes from book p.2; peak MODEL.peakFactor (book ch. 2). Row size CH10.logRowBytes, email CH10.emailKB, push request CH10.pushWireBytes and an SMS's CH10.smsBytes (3GPP). Workers = ⌈peak ÷ (one worker × MODEL.targetUtilization)⌉. ${PIPE_NOTE}`,
    };
  }

  case 'nt-ios': {
    const payload = { aps:{ alert:{ title:w.pay.title, body:w.pay.body, 'action-loc-key':w.pay.action }, badge:w.pay.badge } };
    const bytes = utf8Bytes(JSON.stringify(payload)), over = bytes > CH10.pushMaxBytes, token = md5('device-1') + md5('device-2');
    const setP = <K extends keyof W10['pay']>(k:K, v:W10['pay'][K]) => set('pay', { ...w.pay, [k]:v });
    return {
      ...single, hot: over ? ['p_ios'] : undefined,
      edges:[{ id:'ns-p_ios', source:'ns', target:'p_ios', label: over ? `${fmtInt(bytes)} bytes: rejected` : `token + ${fmtInt(bytes)}-byte payload` }, { id:'p_ios-d_ios', source:'p_ios', target:'d_ios', label: over ? undefined : 'push' }],
      panel: <div className="space-y-3">
        <Row><Text label="title" value={w.pay.title} onChange={v => setP('title', v)} /><Text label="action-loc-key" value={w.pay.action} onChange={v => setP('action', v)} />
          <Slider label="badge" min={0} max={99} value={w.pay.badge} onChange={v => setP('badge', v)} show={`${w.pay.badge}`} /></Row>
        <Row><Text wide label="body" value={w.pay.body} onChange={v => setP('body', v)} /></Row>
        <Row><Btn onClick={() => set('pay', BOOK_PAY)}>The book’s payload</Btn><Btn onClick={() => setP('body', `${BOOK_PAY.body}. `.repeat(180))}>Paste a very long body</Btn></Row>
        <div className="grid max-w-3xl gap-3 md:grid-cols-2">
          <pre className="overflow-x-auto rounded border border-line bg-paper px-3 py-2 font-mono text-[11px]">{JSON.stringify(payload, null, 2).slice(0, 600)}{JSON.stringify(payload, null, 2).length > 600 ? '\n…' : ''}</pre>
          <div className="space-y-2 text-xs"><div><span className="text-muted">Device token </span><span className="break-all font-mono">{token}</span></div>
            <div className="h-3 w-full rounded bg-line"><div className={`h-3 rounded ${over ? 'bg-bad' : 'bg-accent'}`} style={{ width:`${Math.min(100, bytes / CH10.pushMaxBytes * 100)}%` }} /></div>
            <div className="tabular-nums">{fmtInt(bytes)} of {fmtInt(CH10.pushMaxBytes)} bytes</div></div>
        </div>
        <Line1 tone={over ? 'bad' : 'good'}>{over ? <>APNs rejects this request with 413 Payload Too Large. Shorten the body, or send a short alert and let the app fetch the rest.</>
          : <>The provider sends the token and this {fmtInt(bytes)}-byte payload to APNs, which delivers it to the device. {fmt(bytes / CH10.pushMaxBytes * 100, 0)}% of the limit used.</>}</Line1>
      </div>,
      metrics:[{ k:'Payload', v:`${fmtInt(bytes)} bytes`, tone: over ? 'bad' : 'good' }, { k:'Limit', v:`${fmtInt(CH10.pushMaxBytes)} bytes` }],
      note:`Payload from book p.3; size is the compact JSON in UTF-8. Limit CH10.pushMaxBytes from Apple's APNs docs. The token is a stand-in (two MD5 digests). ${SINGLE_NOTE}`,
    };
  }

  case 'nt-channels': {
    const figs = { android:'Figure 10-3: provider, FCM and an Android device, drawn live', sms:'Figure 10-4: provider, SMS service and a phone, drawn live', email:'Figure 10-5: provider, email service and a laptop, drawn live' };
    const others = (['android', 'sms', 'email'] as const).filter(c => c !== w.ch);
    const s = smsParts(w.smsText), androidBytes = utf8Bytes(JSON.stringify(CH10.apnsPayload)), emailDay = CH10.emailPerDay * w.emailKB * 1000;
    const pv = `p_${w.ch}`;
    return {
      ...single, figure:figs[w.ch], hide:others.flatMap(c => [`p_${c}`, `d_${c}`]), focus:[pv],
      kill:{ ns:[true,'Nothing builds notification requests.'], [pv]:[true, `${NT_PROVIDER[w.ch]} is down, so ${NT_NAMES[w.ch]} cannot be delivered. Queue and retry them later; other channels are unaffected.`] },
      panel: <div className="space-y-3">
        <Row><Seg label="Channel" value={w.ch} options={[{ v:'android' as const, t:'Android push (Figure 10-3)' }, { v:'sms' as const, t:'SMS (Figure 10-4)' }, { v:'email' as const, t:'Email (Figure 10-5)' }]} onChange={v => set('ch', v)} /></Row>
        {w.ch === 'android' && <Line1>FCM works like APNs: the provider sends a registration token and a JSON payload of at most {fmtInt(CH10.pushMaxBytes)} bytes. The book’s payload is {androidBytes} bytes. Where FCM is unavailable, the provider plugs in another service (stage 8).</Line1>}
        {w.ch === 'sms' && <>
          <label className="block max-w-2xl"><span className="text-xs text-muted">SMS text</span>
            <textarea value={w.smsText} onChange={e => set('smsText', e.target.value)} rows={4} className="mt-1 w-full rounded border border-line px-2 py-1 font-mono text-xs" /></label>
          <Row><Btn onClick={() => set('smsText', CH10.smsExample)}>The book’s outage alert</Btn><Btn onClick={() => set('smsText', `${w.smsText} 🚨`)}>Add an emoji</Btn>
            <Btn onClick={() => set('smsText', [...w.smsText].slice(0, CH10.smsGsm7).join(''))}>Cut to 160 characters</Btn></Row>
          <Line1 tone={s.parts > 1 ? 'bad' : 'good'}>{s.encoding}: {s.units} of {s.single} characters in one SMS. {s.parts > 1 ? <>It goes out as <b>{s.parts} parts</b> of up to {s.part}, each billed as one SMS.</> : <>It fits in <b>one SMS</b>.</>}
            {s.offenders.length > 0 && <> {s.offenders.join(' ')} is not in the GSM-7 alphabet, so the whole text switches to UCS-2 and the limit drops to {CH10.smsUcs2}.</>}
            {' '}At {big(CH10.smsPerDay)} a day like this: {big(CH10.smsPerDay * s.parts)} billed parts.</Line1></>}
        {w.ch === 'email' && <>
          <Row><Slider label="Average email size" min={5} max={200} step={5} value={w.emailKB} onChange={v => set('emailKB', v)} show={`${w.emailKB} KB`} /></Row>
          <Line1>{big(CH10.emailPerDay)} emails a day at {w.emailKB} KB is {fmtBytes(emailDay)} a day, {fmt(emailDay * 8 / MODEL.secondsPerDay / 1e6, 1)} Mbps on average, sent to Sendgrid [3] or Mailchimp [4], which add delivery and open analytics.</Line1></>}
      </div>,
      ...(w.ch === 'sms' ? {
        chartTitle:'SMS parts against message length (characters)',
        chart: <LineChart data={smsPartsSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="len" type="number" domain={[0, 400]} fontSize={11} /><YAxis fontSize={11} allowDecimals={false} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
          <ReferenceLine x={Math.min(400, s.units)} stroke={C.soft} strokeDasharray="4 4" />
          <Line name="GSM-7 only" dataKey="gsm" type="stepAfter" stroke={C.good} dot={false} isAnimationActive={false} /><Line name="With one emoji (UCS-2)" dataKey="ucs" type="stepAfter" stroke={C.bad} dot={false} isAnimationActive={false} /></LineChart>,
      } : {}),
      metrics: w.ch === 'sms' ? [{ k:'Encoding', v:s.encoding }, { k:'Parts', v:`${s.parts}`, tone: s.parts > 1 ? 'bad' : 'good' }] : w.ch === 'email' ? [{ k:'Email data a day', v:fmtBytes(emailDay) }] : [{ k:'Payload', v:`${androidBytes} bytes` }],
      note:`SMS sizes: CH10.smsGsm7, smsGsm7Part, smsUcs2, smsUcs2Part (3GPP TS 23.038/23.040, as [1] documents). Dashed line: your text. ${SINGLE_NOTE}`,
    };
  }

  case 'nt-providers': {
    const down = NT_CHANNELS.filter(c => !alive(`p_${c}`)), perDay = ntPerDay(), lost = down.reduce((a, c) => a + perDay[c], 0);
    const need: Record<NtChannel, string> = { ios:'Device token', android:'Device token', sms:'Phone number', email:'Email address' };
    return {
      ...single, hot:down.map(c => `d_${c}`),
      panel: <div className="space-y-3">
        <table className="w-full max-w-3xl border border-line text-left text-xs">
          <thead><tr className="border-b border-line text-muted"><Th>Channel</Th><Th>Third-party service</Th><Th>Needs</Th><Th>Per day</Th><Th>Delivering</Th></tr></thead>
          <tbody>{NT_CHANNELS.map(c => <tr key={c} className="border-b border-line last:border-0"><Td>{NT_NAMES[c]}</Td><Td>{NT_PROVIDER[c]}{c === 'sms' ? ' (Twilio [1], Nexmo [2])' : c === 'email' ? ' (Sendgrid [3], Mailchimp [4])' : ''}</Td><Td>{need[c]}</Td>
            <Td cls="tabular-nums">{big(perDay[c])}</Td><Td><Mark ok={alive(`p_${c}`)} /></Td></tr>)}</tbody>
        </table>
        <Line1 tone={down.length ? 'bad' : 'good'}>{down.length ? <>{down.map(c => NT_PROVIDER[c]).join(' and ')} down: {big(lost)} notifications a day ({pct(lost / NT_TOTAL_DAY, 1)}) cannot be delivered. The other channels are unaffected. Without a queue, these are retried by the caller or lost (stage 11 fixes that).</>
          : 'All four services are up. Kill one to see which users it cuts off.'}</Line1>
      </div>,
      metrics:[{ k:'Channels delivering', v:`${4 - down.length} of 4`, tone: down.length ? 'bad' : 'good' }, { k:'Undeliverable a day', v:big(lost), tone: lost ? 'bad' : undefined }],
      note:`Volumes from book p.2, push split by CH10.iosShare (assumption). ${SINGLE_NOTE}`,
    };
  }

  case 'nt-contact': {
    const targets = w.devices.filter(d => !w.skipStale || d.days <= w.staleDays), dbUp = alive('db');
    const install = (os:Device['os']) => { if (!dbUp) return; set('devices', [...w.devices, { id:w.devices.length + 1, os, days:0 }]); set('pushed', null); };
    return {
      focus: dbUp ? ['db'] : undefined,
      panel: <div className="space-y-3">
        <div className="flex flex-wrap items-start gap-6"><Fig108 caption="Figure 10-8: contact info tables. One user row, many device rows." />
          <div className="min-w-0 flex-1 space-y-2 text-xs">
            <Row><Btn on={w.signedUp} disabled={!dbUp} onClick={() => set('signedUp', true)}>Sign up</Btn><Btn disabled={!w.signedUp || !dbUp} onClick={() => install('iOS')}>Install on an iPhone</Btn>
              <Btn disabled={!w.signedUp || !dbUp} onClick={() => install('Android')}>Install on an Android phone</Btn><Btn disabled={!w.devices.length} onClick={() => set('devices', w.devices.map(d => ({ ...d, days:d.days + 60 })))}>60 days pass</Btn>
              <Btn onClick={() => { set('signedUp', false); set('devices', []); set('pushed', null); }}>Reset</Btn></Row>
            {!dbUp && <Line1 tone="bad">The database is down: sign-ups and installs cannot be stored. Restore it and try again.</Line1>}
            {w.signedUp && <div className="font-mono text-[11px]"><div>user: 123456 · alex@example.com · +1 · 6505550100 · created now</div>
              {w.devices.map(d => <div key={d.id} className={w.skipStale && d.days > w.staleDays ? 'text-muted line-through' : ''}>device {d.id}: {md5(`token-${d.id}`).slice(0, 16)}… · {d.os} · last logged in {d.days} days ago</div>)}</div>}
          </div></div>
        <Row><Check label="Skip devices not logged in for" value={w.skipStale} onChange={v => set('skipStale', v)} />
          <Slider label="" min={30} max={365} step={15} value={w.staleDays} onChange={v => set('staleDays', v)} show={`${w.staleDays} days`} />
          <Btn disabled={!w.signedUp} onClick={() => set('pushed', targets.length)}>Send one push to user 123456</Btn></Row>
        {w.pushed !== null && <Line1 tone={w.pushed ? 'good' : 'bad'}>{w.pushed ? `One notification became ${w.pushed} provider call${w.pushed > 1 ? 's' : ''}: one per device token.` : 'No device to reach: install the app on a device first.'}</Line1>}
        <Line1>At the book’s volume, {big(CH10.pushPerDay)} pushes × {CH10.devicesPerUser} devices per user = <b>{big(CH10.pushPerDay * CH10.devicesPerUser)}</b> calls to APNs and FCM a day.</Line1>
      </div>,
      metrics:[{ k:'Devices', v:`${w.devices.length}` }, { k:'Provider calls for one push', v:`${targets.length}` }],
      note:`Tables from book p.6. Traffic is sign-ups per second; each API server adds MODEL.rpsPerServer. Devices per user CH10.devicesPerUser is an assumption.`,
    };
  }

  case 'nt-initial': {
    const china = w.market === 'china', fcmGone = china && !w.jpush, cap = ntSingleCap(w.provMs), wait = ntBaseMs(w.provMs);
    return {
      capRps:cap, baseMs:wait, hot: fcmGone ? ['p_android', 'd_android'] : undefined,
      overrides:{ p_android:{ label: !china ? 'FCM' : w.jpush ? 'JPush (plugged in)' : 'FCM: unavailable in China' } },
      panel: <div className="space-y-3">
        <Row><Slider label="Third-party response time" min={50} max={2000} step={50} value={w.provMs} onChange={v => set('provMs', v)} show={`${w.provMs} ms`} />
          <Seg label="Market" value={w.market} options={[{ v:'global' as const, t:'Global' }, { v:'china' as const, t:'China' }]} onChange={v => set('market', v)} />
          <Check label="Plug in JPush for Android" value={w.jpush} disabled={!china} onChange={v => set('jpush', v)} /></Row>
        <Line1 tone={alive('ns') ? undefined : 'bad'}>Single point of failure: {alive('ns') ? 'one notification server carries every service and channel. Kill it to see.' : 'the only notification server is down, so nothing is sent.'}</Line1>
        <Line1 tone={load > cap ? 'bad' : undefined}>Performance bottleneck: each of {CH10.threads} threads waits {ms(wait)} per notification (render plus the third-party call), so the server tops out at <b>{ps(cap)}</b>. {load > cap ? 'Traffic is above that: requests queue up and callers time out.' : `Traffic uses ${pct(load / cap, 0)} of it.`}</Line1>
        <Line1>Hard to scale: the database and cache live on the same server, so the only way to grow is a bigger machine.</Line1>
        {china && <Line1 tone={fcmGone ? 'bad' : 'good'}>{fcmGone ? `FCM is unavailable in China: ${big(ntPerDay().android)} Android pushes a day cannot be delivered. Plug in JPush or PushY.` : 'JPush replaces FCM for Android in China. Nothing else changed: that is extensibility.'}</Line1>}
      </div>,
      chartTitle:'Capacity (notifications/s) against third-party response time (ms)',
      chart: <LineChart data={ntDesignSeries()}><CartesianGrid stroke={C.grid} /><XAxis dataKey="ms" type="number" domain={[0, 2000]} fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.provMs} stroke={C.soft} strokeDasharray="4 4" /><ReferenceLine y={NT_PEAK_RPS} stroke={C.muted} strokeDasharray="2 4" />
        <Line name="One server, synchronous (this design)" dataKey="single" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Queues and workers (stage 9)" dataKey="queued" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Caller waits', v:ms(wait), tone: wait > 500 ? 'bad' : undefined }, { k:'Single point of failure', v:'Yes', tone:'bad' }],
      note:`Dotted line: the book’s peak, ${fmt(NT_PEAK_RPS, 0)}/s. ${SINGLE_NOTE} The queued line uses CH10.servers servers and CH10.workersPerQueue workers per queue.`,
    };
  }

  case 'nt-improve': {
    const steps = [w.split, w.split && w.scale, w.queues].filter(Boolean).length, scale = w.split && w.scale, down = downOf(dead);
    const per = w.queues ? MODEL.rpsPerServer : ntSingleCap();
    const k = scale ? Math.max(2, Math.ceil(load / (per * MODEL.targetUtilization))) : 1;
    const kAlive = k - (dead.includes('ns') ? 1 : 0);
    const cap = kAlive <= 0 ? 0 : w.queues ? ntPipeline({ load, servers:kAlive, down }).cap : kAlive * ntSingleCap();
    const capAt = (split:boolean, sc:boolean, q:boolean) => { const kk = sc && split ? Math.max(2, Math.ceil(load / ((q ? MODEL.rpsPerServer : ntSingleCap()) * MODEL.targetUtilization))) : 1;
      return Math.round(q ? ntPipeline({ load, servers:kk }).cap : kk * ntSingleCap()); };
    const series = [{ k:'Initial', cap:capAt(false, false, false) }, { k:'+ DB and cache out', cap:capAt(true, false, false) }, { k:'+ more servers', cap:capAt(true, true, false) }, { k:'+ queues', cap:capAt(true, true, true) }]
      .map(x => ({ ...x, load:Math.round(load) }));
    const spof = k === 1;
    return {
      capRps:cap, baseMs:ntBaseMs(),
      figure: steps === 3 ? 'Figure 10-10: the improved high-level design, drawn live' : `Figure 10-10, built step by step from Figure 10-9: ${steps} of 3 changes made`,
      hide:[...(w.split ? [] : ['cache', 'db']), ...(w.queues ? [] : NT_CHANNELS.flatMap(c => [`q_${c}`, `w_${c}`]))],
      overrides:{ ns:{ label: !w.split ? 'Notification server · DB and cache inside' : scale ? `Notification servers ×${k} (autoscaled)` : 'Notification server ×1' } },
      edges:fig10Edges(w.queues, w.split), hot: spof && alive('ns') ? ['ns'] : undefined,
      kill:{ ns: spof ? [true,'The only notification server is down: nothing is sent. Add servers (change 2).'] : [false, `${k - 1} other notification server${k > 2 ? 's take' : ' takes'} the traffic.`],
        ...(w.split ? { cache:[false,'Lookups fall through to the database.'] as [boolean, string] } : {}),
        ...(w.queues ? Object.fromEntries(NT_CHANNELS.map(c => [`p_${c}`, [false, `${NT_QUEUE[c]} buffers until ${NT_PROVIDER[c]} returns.`] as [boolean, string]])) : Object.fromEntries(NT_CHANNELS.map(c => [`p_${c}`, [false, `Only ${NT_NAMES[c]} stops, and the server’s threads wait on it.`] as [boolean, string]]))) },
      panel: <div className="space-y-3">
        <Row><Check label="1. Move the database and cache out" value={w.split} onChange={v => { set('split', v); if (!v) set('scale', false); }} />
          <Check label="2. More servers, autoscaled" value={w.scale} disabled={!w.split} onChange={v => set('scale', v)} />
          <Check label="3. Message queues" value={w.queues} onChange={v => set('queues', v)} /></Row>
        {!w.split && <Line1>Change 2 needs change 1 first: each copy of a server with its own database would hold different data.</Line1>}
        <table className="w-full max-w-2xl border border-line text-left text-xs">
          <tbody>
            <tr className="border-b border-line"><Td>Single point of failure</Td><Td><Mark ok={!spof}>{spof ? 'Yes: one notification server' : `No: ${k} servers`}</Mark></Td></tr>
            <tr className="border-b border-line"><Td>Scale tiers independently</Td><Td><Mark ok={w.split}>{w.split ? 'Yes: database and cache are separate' : 'No: one box holds everything'}</Mark></Td></tr>
            <tr><Td>Caller waits for the third party</Td><Td><Mark ok={w.queues}>{w.queues ? `No: ${ms(CH10.serverMs)} to enqueue` : `Yes: ${ms(ntBaseMs())}`}</Mark></Td></tr>
          </tbody>
        </table>
      </div>,
      chartTitle:'Capacity after each change at the current traffic (notifications/s)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={10} interval={0} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Line name="Capacity" dataKey="cap" stroke={C.good} isAnimationActive={false} /><Line name="Traffic" dataKey="load" stroke={C.bad} strokeDasharray="4 4" dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Notification servers', v:`${k}` }, { k:'Caller waits', v:ms(w.queues ? CH10.serverMs : ntBaseMs()), tone: w.queues ? 'good' : undefined }, { k:'Changes made', v:`${steps} of 3`, tone: steps === 3 ? 'good' : undefined }],
      note:`Autoscaling adds servers to stay under MODEL.targetUtilization. Without queues each server sends synchronously (${fmtInt(ntSingleCap())}/s); with them it only enqueues (MODEL.rpsPerServer). ${PIPE_NOTE}`,
    };
  }

  case 'nt-api': {
    const serversUp = CH10.servers - (dead.includes('ns') ? 1 : 0), cacheUp = alive('cache'), dbUp = alive('db');
    const lookupMs = cacheUp ? CH8.cacheReadMs : CH8.dbOpMs, callerMs = CH10.serverMs + lookupMs;
    const reqBody = { to:[{ user_id: /^\d+$/.test(w.userId) ? Number(w.userId) : w.userId }], from:{ email:w.from }, subject:w.subject, content:[{ type:'text/plain', value:w.body }] };
    const send = () => {
      const log = (status:string, body:string, ok:boolean) => set('apiLog', [{ status, body, ok }, ...w.apiLog].slice(0, 5));
      if (w.caller === 'unknown') return log('401 Unauthorized', 'Only internal services or verified clients can call this API. Send the appKey and appSecret.', false);
      if (!/^\d+$/.test(w.userId.trim())) return log('400 Bad Request', 'to.user_id must be a number, such as 123456.', false);
      if (w.userId.trim() !== BOOK_API.userId) return log('404 Not Found', `No user ${w.userId.trim()}. Check the user_id.`, false);
      if (!isEmail(w.from)) return log('400 Bad Request', 'from.email is not a valid email address. Fix it and send again.', false);
      if (!w.subject.trim() || !w.body.trim()) return log('400 Bad Request', 'subject and content cannot be empty.', false);
      if (!cacheUp && !dbUp) return log('503 Service Unavailable', 'Cannot look up user 123456: cache and database are down. Retry later.', false);
      if (!alive('q_email')) return log('503 Service Unavailable', 'The email queue is down, so nothing was accepted. Retry later; nothing was lost.', false);
      log('202 Accepted', `Queued on the email queue as event e-${w.eventNo}. User 123456 resolved to alex@example.com from the ${cacheUp ? 'cache' : 'database'}.`, true);
      set('eventNo', w.eventNo + 1);
    };
    return {
      capRps:serversUp * MODEL.rpsPerServer, baseMs:callerMs,
      panel: <div className="space-y-3">
        <Row><Seg label="Caller" value={w.caller} options={[{ v:'internal' as const, t:'Billing service (verified)' }, { v:'unknown' as const, t:'Unknown client' }]} onChange={v => set('caller', v)} />
          <Btn onClick={() => { set('caller', 'internal'); set('userId', BOOK_API.userId); set('from', BOOK_API.from); set('subject', BOOK_API.subject); set('body', BOOK_API.body); }}>The book’s request</Btn></Row>
        <Row><Text label="to.user_id" value={w.userId} onChange={v => set('userId', v)} /><Text label="from.email" value={w.from} onChange={v => set('from', v)} /></Row>
        <Row><Text label="subject" value={w.subject} onChange={v => set('subject', v)} /><Text label="content" value={w.body} onChange={v => set('body', v)} /><Btn onClick={send}>POST /v/email/send</Btn></Row>
        <div className="grid max-w-3xl gap-3 md:grid-cols-2">
          <pre className="overflow-x-auto rounded border border-line bg-paper px-3 py-2 font-mono text-[11px]">POST https://api.example.com/v/email/send{'\n'}{JSON.stringify(reqBody, null, 2)}</pre>
          <div className="space-y-1 rounded border border-line bg-paper px-3 py-2 font-mono text-xs" aria-live="polite">
            {w.apiLog.length ? w.apiLog.map((l, k) => <div key={k} className="break-words"><b className={l.ok ? 'text-good' : 'text-bad'}>{l.status}</b> {l.body}</div>) : <div className="text-muted">Send the request to see the response.</div>}</div>
        </div>
      </div>,
      metrics:[{ k:'Caller waits', v:ms(callerMs), tone:'good' }, { k:'Notification servers up', v:`${serversUp} of ${CH10.servers}` }],
      note:`Request body from book p.9; the printed path (/v/sms/send) is corrected to /v/email/send. Caller wait = CH10.serverMs + a cache read (CH8.cacheReadMs) or, on a miss, a database read (CH8.dbOpMs), both from book ch. 2 Table 2-2. Capacity: CH10.servers × MODEL.rpsPerServer.`,
    };
  }

  case 'nt-queues': {
    const down = downOf(dead), p = ntPipeline({ load, workers:w.wk, down }), out = w.outCh;
    const runs = NT_CHANNELS.map(c => ({ c, r:ntBacklog({ arr:load * NT_SHARE[c], cap: down.includes(c) ? 0 : w.wk[c] * ntWorkerCap(c), downMin: c === out ? w.outMin : 0 }) }));
    const series = runs[0].r.series.map((pt, i) => ({ t:pt.t, ...Object.fromEntries(runs.map(x => [x.c, x.r.series[i].backlog])) }));
    const o = runs.find(x => x.c === out)!.r, growing = runs.filter(x => x.r.growing).map(x => x.c);
    return {
      capRps:p.cap, baseMs:p.baseMs, hot:growing.map(c => `q_${c}`),
      overrides:Object.fromEntries(NT_CHANNELS.map(c => [`w_${c}`, { label:`Workers ×${w.wk[c]} · ${NT_NAMES[c]}` }])),
      panel: <div className="space-y-3">
        <Row>{NT_CHANNELS.map(c => <Slider key={c} label={NT_NAMES[c]} min={0} max={6} value={w.wk[c]} onChange={v => set('wk', { ...w.wk, [c]:v })} show={`${w.wk[c]} worker${w.wk[c] === 1 ? '' : 's'}`} />)}</Row>
        <Row><Seg label="Stop a service" value={out} options={NT_CHANNELS.map(c => ({ v:c, t:NT_PROVIDER[c] }))} onChange={v => set('outCh', v)} />
          <Slider label="for" min={0} max={20} value={w.outMin} onChange={v => set('outMin', v)} show={`${w.outMin} min`} /></Row>
        <Line1 tone={o.growing ? 'bad' : undefined}>{o.growing ? `${NT_QUEUE[out]} receives ${ps(load * NT_SHARE[out])} but its workers send ${ps(down.includes(out) ? 0 : w.wk[out] * ntWorkerCap(out))}: the backlog never drains. Add workers.`
          : w.outMin ? <>While {NT_PROVIDER[out]} is down for {w.outMin} minutes, {NT_QUEUE[out]} holds up to <b>{fmtInt(o.peak)}</b> notifications. They drain {fmt(o.drainMin, 1)} minutes after it returns. Nothing is lost.</> : 'No outage: every queue stays near empty.'}</Line1>
        <Line1 tone={growing.filter(c => c !== out).length ? 'bad' : 'good'}>{growing.filter(c => c !== out).length ? `${growing.filter(c => c !== out).map(c => NT_QUEUE[c]).join(', ')} also grow${growing.length > 2 ? '' : 's'}: too few workers for the traffic.` : 'The other queues are untouched by the outage: each notification type has its own queue.'}</Line1>
      </div>,
      chartTitle:'Notifications waiting in each queue over 30 minutes (outage starts at minute 5)',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} unit=" min" /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => fmtInt(v)} /><Legend verticalAlign="top" height={20} />
        {NT_CHANNELS.map(c => <Line key={c} name={NT_QUEUE[c]} dataKey={c} stroke={CH_TONE[c]} dot={false} isAnimationActive={false} />)}</LineChart>,
      metrics:[{ k:`Peak in ${NT_QUEUE[out]}`, v:fmtInt(o.peak), tone: o.peak > 0 ? 'bad' : undefined }, { k:'Drain time', v: isFinite(o.drainMin) ? `${fmt(o.drainMin, 1)} min` : 'never', tone: isFinite(o.drainMin) ? undefined : 'bad' },
        { k:'Queues growing now', v:`${growing.length}`, tone: growing.length ? 'bad' : 'good' }],
      note:`Backlog grows by (arrivals − worker capacity) × 60 each minute; drain time = peak ÷ (capacity − arrivals). ${PIPE_NOTE}`,
    };
  }

  case 'nt-flow': {
    const p = pipeOf(load, dead), queueMs = Math.max(0, latencyMs(load, p.cap, p.baseMs) - p.baseMs);
    const F: string[][] = [['s1', 'ns'], ['s1', 's2', 'sn', 'ns'], ['ns', 'cache', 'db'], ['ns', 'q_ios'], ['q_ios', 'w_ios'], ['w_ios', 'p_ios'], ['p_ios', 'd_ios']];
    const rows: [number, string, string][] = [[1, 'Service 1 calls the notification servers’ API', ms(CH10.serverMs)], [2, `Metadata from the ${alive('cache') ? 'cache' : 'database'}`, ms(alive('cache') ? CH8.cacheReadMs : CH8.dbOpMs)],
      [3, 'Event goes on the iOS PN queue', 'caller is answered here'], [4, 'A worker pulls the event', `${ms(queueMs)} waiting (modeled)`], [5, 'Worker renders and calls APNs', ms(ntHandoffMs('ios'))], [6, 'APNs delivers to the iPhone', 'outside this system']];
    return {
      capRps:p.cap, baseMs:p.baseMs, focus:F[w.step],
      panel: <div className="space-y-3">
        <Row><Seg label="Step" value={w.step} options={[0, 1, 2, 3, 4, 5, 6].map(k => ({ v:k, t: k === 0 ? 'All' : `${k}` }))} onChange={v => set('step', v)} />
          <Btn onClick={() => set('step', (w.step + 1) % 7)}>Next step</Btn></Row>
        <table className="w-full max-w-2xl border border-line text-left text-xs">
          <tbody>{rows.map(([k, t, v]) => <tr key={k} className={`border-b border-line last:border-0 ${w.step === k ? 'bg-accent/10' : ''}`}><Td>{k}</Td><Td>{t}</Td><Td cls="tabular-nums text-muted">{v}</Td></tr>)}</tbody>
        </table>
        <Line1>The caller waits {ms(CH10.serverMs + (alive('cache') ? CH8.cacheReadMs : CH8.dbOpMs))} (steps 1 to 3). The push reaches APNs about {ms(CH10.serverMs + queueMs + ntHandoffMs('ios'))} after the call, at this traffic.</Line1>
      </div>,
      metrics:[{ k:'Caller waits', v:ms(CH10.serverMs + (alive('cache') ? CH8.cacheReadMs : CH8.dbOpMs)), tone:'good' }, { k:'Queue wait', v:ms(queueMs), tone: queueMs > 1000 ? 'bad' : undefined }],
      note:`Steps from book p.9. Queue wait = modeled latency − base latency at this traffic. Cache and database reads: CH8.cacheReadMs, CH8.dbOpMs (book ch. 2 Table 2-2). ${PIPE_NOTE}`,
    };
  }

  case 'nt-log': {
    const logOn = w.logOn && alive('log'), x = ntCrashLoss({ crashesPerDay:w.crashes, logOn, rate:load / MODEL.peakFactor });
    const held = Math.max(1, Math.round(ntCrashLoss({ crashesPerDay:1, logOn:false, rate:load }).perWorker)), p = pipeOf(load, dead);
    const series = [0, 2, 4, 6, 8, 12, 16, 20, 24].map(c => ({ c, without:Math.round(ntCrashLoss({ crashesPerDay:c, logOn:false, rate:load / MODEL.peakFactor }).lostYear), with:0 }));
    const crash = () => set('crashMsg', logOn ? `A worker crashed holding ${held} notifications. All ${held} are in the notification log as “pending”, so another worker re-sends them. Delayed, not lost.`
      : `A worker crashed holding ${held} notifications. Nothing recorded them, so all ${held} are lost. Turn the log on.`);
    return {
      capRps:p.cap, baseMs:p.baseMs + (logOn ? CH8.dbOpMs : 0), hot: !logOn ? ['w_ios'] : undefined,
      kill:{ w_ios: logOn ? [false,'Its in-flight notifications are re-sent from the log by another worker. Delayed, not lost.'] : [false,'Its in-flight notifications are lost: nothing recorded them.'],
        log:[false,'Sends continue unrecorded: a crash now loses notifications.'] },
      panel: <div className="space-y-3">
        <Row><Check label="Notification log" value={w.logOn} onChange={v => set('logOn', v)} /><Slider label="Worker crashes a day" min={0} max={24} value={w.crashes} onChange={v => set('crashes', v)} show={`${w.crashes}`} />
          <Btn onClick={crash}>Crash a worker now</Btn></Row>
        {w.crashMsg && <Line1 tone={w.crashMsg.includes('lost.') ? 'bad' : 'good'}>{w.crashMsg}</Line1>}
        <Line1 tone={logOn ? 'good' : 'bad'}>{logOn ? 'Each worker records a notification before sending and marks it sent after. A crash leaves “pending” rows that are retried.'
          : <>Each crash loses about {fmt(x.perWorker, 1)} notifications at the average rate: <b>{fmtInt(x.lostDay)} a day, {fmtInt(x.lostYear)} a year</b>. The requirement is zero.</>}</Line1>
      </div>,
      chartTitle:'Notifications lost a year against worker crashes a day',
      chart: <LineChart data={series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="c" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => fmtInt(v)} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.crashes} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Without the log" dataKey="without" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="With the log and retry" dataKey="with" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Lost a day', v:fmtInt(x.lostDay), tone: x.lostDay > 0 ? 'bad' : 'good' }, { k:'Held per worker at this traffic', v:`${held}` }],
      note:`Held = arrival rate × hand-off time ÷ workers (Little’s law), at the average rate (traffic ÷ MODEL.peakFactor) for the yearly total. Crash rate CH10.crashesPerDay is an assumption. The log adds one database write (CH8.dbOpMs) to the hand-off. ${PIPE_NOTE}`,
    };
  }

  case 'nt-dedupe': {
    const mode: NtMode = w.mode === 'dedupe' && !alive('seen') ? 'least' : w.mode, d = ntDelivery({ mode, ackLostPct:w.ackLost, redeliverPct:w.redeliver }), p = pipeOf(load, dead);
    const outcome = w.tgChoice === 'retry' ? 'Retry: the phone shows the notification twice. Nothing is lost, but this is a duplicate. That is at-least-once delivery.'
      : w.tgChoice === 'giveup' ? 'Give up: here the phone did get it. But had the send itself been lost, the notification would be gone. That is at-most-once delivery.' : null;
    const tgFocus = [['w_ios'], ['w_ios', 'p_ios'], ['p_ios', 'd_ios'], ['p_ios', 'w_ios'], ['w_ios']][w.tg];
    return {
      capRps:p.cap, baseMs:p.baseMs + (mode === 'dedupe' ? CH8.cacheReadMs : 0), focus:tgFocus, hot: w.tg === 3 ? ['p_ios'] : undefined,
      edges:[{ id:'q_ios-w_ios', source:'q_ios', target:'w_ios' }, { id:'w_ios-seen', source:'w_ios', target:'seen', label:'event ID seen?' }, { id:'w_ios-p_ios', source:'w_ios', target:'p_ios', label: w.tg === 3 ? '200 OK lost' : 'send' }, { id:'p_ios-d_ios', source:'p_ios', target:'d_ios' }],
      panel: <div className="space-y-3">
        <div className="text-xs text-muted">One send, step by step [5]</div>
        <Row><Btn onClick={() => { set('tg', Math.min(4, w.tg + 1)); set('tgChoice', null); }} disabled={w.tg === 4}>Next step</Btn><Btn onClick={() => { set('tg', 0); set('tgChoice', null); }}>Reset</Btn>
          {w.tg === 4 && <><Btn on={w.tgChoice === 'retry'} onClick={() => set('tgChoice', 'retry')}>Retry</Btn><Btn on={w.tgChoice === 'giveup'} onClick={() => set('tgChoice', 'giveup')}>Give up</Btn></>}</Row>
        <Line1 tone={w.tg === 3 ? 'bad' : undefined}>{TG[w.tg]}</Line1>
        {outcome && <Line1 tone="bad">{outcome} No third option exists [5], which is why exactly-once delivery is impossible.</Line1>}
        <div className="border-t border-line pt-3 text-xs text-muted">At the book’s 16 million a day</div>
        <Row><Seg label="Delivery" value={w.mode} options={[{ v:'most' as const, t:'At most once' }, { v:'least' as const, t:'At least once' }, { v:'dedupe' as const, t:'At least once + dedupe' }]} onChange={v => set('mode', v)} /></Row>
        <Row><Slider label="Acknowledgments lost" min={0} max={2} step={0.05} value={w.ackLost} onChange={v => set('ackLost', v)} show={`${fmt(w.ackLost, 2)}%`} />
          <Slider label="Events handed over twice" min={0} max={5} step={0.5} value={w.redeliver} onChange={v => set('redeliver', v)} show={`${fmt(w.redeliver, 1)}%`} /></Row>
        <Line1 tone={d.lost > 0 ? 'bad' : d.dup > 0 ? undefined : 'good'}>{mode === 'most' ? <>Never retrying loses every failed send: <b>{fmtInt(d.lost)} a day</b> at {CH10.providerFailPct}% failures. That breaks “never lost”.</>
          : <>Nothing is lost; <b>{fmtInt(d.dup)} duplicates a day</b> ({pct(d.dup / NT_TOTAL_DAY, 2)}). {mode === 'dedupe' ? 'All of them come from lost acknowledgments, which no event ID check can catch.' : 'Dedupe by event ID would remove the ones handed over twice.'}</>}
          {w.mode === 'dedupe' && !alive('seen') && ' The seen-ID store is down, so dedupe is off.'}</Line1>
      </div>,
      chartTitle:'Duplicates a day against the share of acknowledgments lost (%)',
      chart: <LineChart data={ntDeliverySeries(w.redeliver)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="ack" type="number" domain={[0, 2]} fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} formatter={(v:number) => fmtInt(v)} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={w.ackLost} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="At least once" dataKey="least" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="At least once + dedupe" dataKey="dedupe" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Lost a day', v:fmtInt(d.lost), tone: d.lost > 0 ? 'bad' : 'good' }, { k:'Duplicates a day', v:fmtInt(d.dup), tone: d.dup > 0 ? 'bad' : 'good' }],
      note:`At most once: lost = sends × CH10.providerFailPct. At least once: duplicates = sends × (acks lost + events handed over twice); dedupe removes the second term. Rates CH10.ackLostPct and redeliverPct are assumptions. The ID check adds one cache read (CH8.cacheReadMs). ${PIPE_NOTE}`,
    };
  }

  case 'nt-template': {
    const params = { 'ITEM NAME':w.tplItem, DATE:w.tplDate }, b = ntRender(CH10.templateBody, params), cta = ntRender(CH10.templateCta, params);
    const missing = [...new Set([...b.missing, ...cta.missing])], bytes = utf8Bytes(JSON.stringify({ aps:{ alert:{ body:b.text }, category:cta.text } }));
    const smsText = w.tplHyphen ? b.text.replace(/—/g, '-') : b.text, s = smsParts(smsText), p = pipeOf(load, dead), tplUp = alive('tpl');
    return {
      capRps:p.cap, baseMs:p.baseMs + (tplUp ? CH8.cacheReadMs : CH8.dbOpMs), hot: missing.length ? ['tpl'] : undefined,
      panel: <div className="space-y-3">
        <Row><Text label="[ITEM NAME]" value={w.tplItem} onChange={v => set('tplItem', v)} /><Text label="[DATE]" value={w.tplDate} onChange={v => set('tplDate', v)} /></Row>
        <div className="grid max-w-3xl gap-3 md:grid-cols-2 text-xs">
          <div className="rounded border border-line bg-paper p-2 font-mono"><div className="text-muted">Template</div><div>BODY: {CH10.templateBody}</div><div>CTA: {CH10.templateCta}</div></div>
          <div className={`rounded border p-2 ${missing.length ? 'border-bad' : 'border-line'}`}><div className="text-[10px] text-muted">Shopping app · now</div><div>{b.text}</div><div className="mt-1 text-accent">{cta.text}</div></div>
        </div>
        <Line1 tone={missing.length ? 'bad' : 'good'}>{missing.length ? <>Refused: [{missing.join('], [')}] {missing.length > 1 ? 'are' : 'is'} empty. Sending would show the raw placeholder to users. Fill it in and send again.</>
          : <>Rendered: {fmtInt(bytes)} bytes as a push, well under {fmtInt(CH10.pushMaxBytes)}. Every user sees the same format; only the parameters change.</>}</Line1>
        <Row><Check label="Use a plain hyphen for SMS" value={w.tplHyphen} onChange={v => set('tplHyphen', v)} /></Row>
        <Line1 tone={s.encoding === 'UCS-2' ? 'bad' : 'good'}>As an SMS: {s.encoding}, {s.units} characters, {s.parts} part{s.parts > 1 ? 's' : ''}.{s.offenders.length ? ` The “${s.offenders.join('')}” in the template is not GSM-7, so the limit drops to ${CH10.smsUcs2}. A per-channel template avoids that.` : ''}</Line1>
      </div>,
      metrics:[{ k:'Placeholders left', v:`${missing.length}`, tone: missing.length ? 'bad' : 'good' }, { k:'SMS parts', v:`${s.parts}` }, { k:'Template from', v: tplUp ? 'cache' : 'database' }],
      note:`Template from book p.11. SMS sizes from 3GPP TS 23.038 [1]. Reading the template adds a cache read (CH8.cacheReadMs), or a database read if the store is down. ${PIPE_NOTE}`,
    };
  }

  case 'nt-settings': {
    const share = ntOptInShare(w.optOut), p = pipeOf(load, dead), setUp = alive('set'), skipped = NT_TOTAL_DAY * (1 - share);
    const perDay = ntPerDay(), dayOf = (f:Fmt) => f === 'push' ? perDay.ios + perDay.android : perDay[f];
    const bars = (['push', 'sms', 'email'] as Fmt[]).map(f => ({ k:f === 'push' ? 'Push' : f === 'sms' ? 'SMS' : 'Email', sent:+(dayOf(f) * (1 - w.optOut[f] / 100) / 1e6).toFixed(2), skipped:+(dayOf(f) * w.optOut[f] / 100 / 1e6).toFixed(2) }));
    return {
      capRps:p.cap, baseMs:p.baseMs + CH8.cacheReadMs, admitted: setUp ? load * share : 0, outage: !setUp,
      panel: <div className="space-y-3">
        <div className="flex flex-wrap items-start gap-6">
          <table className="border border-line text-left text-xs">
            <caption className="pb-1 text-left text-muted">notification setting table</caption>
            <thead><tr className="border-b border-line text-muted"><Th>user_id bigInt</Th><Th>channel varchar</Th><Th>opt_in boolean</Th></tr></thead>
            <tbody>{(['push', 'email', 'sms'] as Fmt[]).map(f => <tr key={f} className="border-b border-line last:border-0"><Td cls="tabular-nums">123456</Td><Td>{f === 'push' ? 'push notification' : f}</Td>
              <Td><Check label={w.opt[f] ? 'true' : 'false'} value={w.opt[f]} onChange={v => set('opt', { ...w.opt, [f]:v })} /></Td></tr>)}</tbody>
          </table>
          <div className="space-y-2">
            <Row><Seg label="Send user 123456" value={w.setTry} options={[{ v:'push' as const, t:'a push' }, { v:'email' as const, t:'an email' }, { v:'sms' as const, t:'an SMS' }]} onChange={v => set('setTry', v)} />
              <Btn onClick={() => set('setMsg', !setUp ? 'The setting table is down, so the server cannot check. It holds the send rather than risk messaging someone who opted out.'
                : w.opt[w.setTry] ? 'Opted in: the event goes on its queue.' : 'Opted out: skipped before the queue. No worker, third-party or user is bothered.')}>Send</Btn></Row>
            {w.setMsg && <Line1 tone={w.setMsg.startsWith('Opted in') ? 'good' : 'bad'}>{w.setMsg}</Line1>}
          </div>
        </div>
        <div className="border-t border-line pt-3 text-xs text-muted">Across all users</div>
        <Row>{(['push', 'sms', 'email'] as Fmt[]).map(f => <Slider key={f} label={`Opted out of ${f === 'push' ? 'push' : f === 'sms' ? 'SMS' : 'email'}`} min={0} max={80} value={w.optOut[f]} onChange={v => set('optOut', { ...w.optOut, [f]:v })} show={`${w.optOut[f]}%`} />)}</Row>
        <Line1>{big(skipped)} notifications a day ({pct(1 - share, 1)}) are skipped at the notification servers, so only {ps(load * share)} of {ps(load)} reach the queues.</Line1>
      </div>,
      chartTitle:'Notifications a day by channel: sent and skipped (millions)',
      chart: <BarChart data={bars}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <Bar dataKey="sent" name="Sent" stackId="a" fill={C.accent} isAnimationActive={false} /><Bar dataKey="skipped" name="Skipped: opted out" stackId="a" fill={C.soft} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Skipped a day', v:big(skipped) }],
      note:`Table fields from book p.11. Opt-out rates CH10.optOutPct are assumptions. The check adds a cache read (CH8.cacheReadMs). ${PIPE_NOTE}`,
    };
  }

  case 'nt-limit': {
    const on = alive('rl'), r = ntUserCap({ mean:w.mean, cap: on ? w.cap : 1e6, transPct:CH10.transactionalPct, exempt:w.exempt }), p = pipeOf(load, dead);
    let used = 0;
    const day = DAY.map(x => { const free = w.exempt && x.trans, ok = !on || free || used < w.cap; if (ok && !free) used++; return { ...x, ok, free }; });
    return {
      capRps:p.cap, baseMs:p.baseMs + CH8.cacheReadMs, admitted:load * r.passShare,
      panel: <div className="space-y-3">
        <Row><Slider label="Cap per user a day" min={1} max={10} value={w.cap} onChange={v => set('cap', v)} show={`${w.cap}`} /><Check label="Let transactional notifications through" value={w.exempt} onChange={v => set('exempt', v)} /></Row>
        <ol className="grid max-w-3xl gap-1 text-xs sm:grid-cols-2">{day.map(x => <li key={x.t} className={`border-l-2 pl-3 ${x.ok ? 'border-good' : 'border-bad text-muted line-through'}`}>
          {x.t} {x.what} <span className="text-muted">({x.trans ? 'transactional' : 'marketing'})</span></li>)}</ol>
        <Line1 tone={day.some(x => x.trans && !x.ok) ? 'bad' : undefined}>{day.filter(x => x.ok).length} of {DAY.length} reach this user today.{day.some(x => x.trans && !x.ok) ? ' A payment or delivery notice was dropped: exempt transactional notifications.' : ''}{!on ? ' The rate limiter is down, so nothing is capped.' : ''}</Line1>
        <div className="border-t border-line pt-3 text-xs text-muted">Across all users</div>
        <Row><Slider label="Notifications sent per user a day (average)" min={0} max={20} step={0.5} value={w.mean} onChange={v => set('mean', v)} show={fmt(w.mean, 1)} /></Row>
        <Line1>An average user is sent {fmt(w.mean, 1)} and receives {fmt(r.delivered, 2)}: {pct(1 - r.passShare, 1)} are dropped, which also cuts traffic to {ps(load * r.passShare)}.</Line1>
      </div>,
      chartTitle:'Notifications a user receives a day against notifications sent to them',
      chart: <LineChart data={ntCapSeries(on ? w.cap : 1e6, CH10.transactionalPct, w.exempt)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.round(w.mean / 2) * 2} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="Sent (no cap)" dataKey="sent" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name={`Received with a cap of ${w.cap}`} dataKey="delivered" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Received per user', v:fmt(r.delivered, 2) }, { k:'Dropped', v:pct(1 - r.passShare, 1), tone: r.passShare < 1 ? 'good' : undefined }],
      note:`Each user is sent Poisson(average) notifications a day; received = transactional + E[min(other, cap)]. Transactional share CH10.transactionalPct and the defaults are assumptions. The counter check adds a cache read. ${PIPE_NOTE}`,
    };
  }

  case 'nt-retry': {
    const f = alive('p_ios') ? w.fail : 100, r = ntRetry({ failPct:f, retries:w.retries, backoffSec:w.backoff, outageSec:w.outageSec }), p = pipeOf(load, dead.filter(d => d !== 'p_ios'));
    const alerts = NT_TOTAL_DAY * r.giveUp;
    return {
      capRps:p.cap / r.attempts, baseMs:p.baseMs * r.attempts, hot: r.giveUp > 0.01 ? ['alert'] : undefined,
      panel: <div className="space-y-3">
        <Row><Slider label="Third-party failures" min={0} max={50} step={0.5} value={w.fail} onChange={v => set('fail', v)} show={`${fmt(w.fail, 1)}%`} />
          <Slider label="Retries" min={0} max={6} value={w.retries} onChange={v => set('retries', v)} show={`${w.retries}`} />
          <Slider label="First backoff" min={0.5} max={10} step={0.5} value={w.backoff} onChange={v => set('backoff', v)} show={`${fmt(w.backoff, 1)} s`} /></Row>
        <Line1 tone={r.giveUp > 1e-4 ? 'bad' : 'good'}>{fmt(r.delivered * 100, 6)}% delivered, at {fmt(r.attempts, 3)} attempts each. {fmtInt(alerts)} a day use up all retries and alert developers{!alive('p_ios') ? ': APNs is down, so every send fails' : ''}.</Line1>
        <Row><Slider label="APNs outage" min={0} max={120} step={5} value={w.outageSec} onChange={v => set('outageSec', v)} show={`${w.outageSec} s`} /></Row>
        <Line1 tone={r.survivesOutage ? 'good' : 'bad'}>Backoff waits {Array.from({ length:w.retries }, (_, k) => `${fmt(w.backoff * 2 ** k, 1)} s`).join(' + ') || 'nothing'} = {fmt(r.windowSec, 1)} s in all. {r.survivesOutage
          ? `A ${w.outageSec}-second outage is ridden out: the last retry lands after it.` : `A ${w.outageSec}-second outage outlasts the retries: notifications sent at its start fail for good and alert developers. Add a retry or a longer backoff.`}</Line1>
      </div>,
      chartTitle:`Delivered (%) and attempts per notification against retries, at ${fmt(f, 1)}% failures`,
      chart: <LineChart data={ntRetrySeries(f)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="R" fontSize={11} label={{ value:'Retries', fontSize:11, position:'insideBottom', offset:-2 }} />
        <YAxis yAxisId="d" fontSize={11} domain={[Math.max(0, Math.floor(100 - f)), 100]} /><YAxis yAxisId="a" orientation="right" fontSize={11} domain={[1, 'auto']} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine yAxisId="d" x={w.retries} stroke={C.soft} strokeDasharray="4 4" />
        <Line yAxisId="d" name="Delivered (%)" dataKey="delivered" stroke={C.good} isAnimationActive={false} /><Line yAxisId="a" name="Attempts per notification" dataKey="attempts" stroke={C.bad} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Delivered', v:`${fmt(r.delivered * 100, 6)}%`, tone: r.giveUp > 1e-4 ? 'bad' : 'good' }, { k:'Alerts a day', v:fmtInt(alerts), tone: alerts >= 1 ? 'bad' : 'good' }, { k:'Attempts each', v:fmt(r.attempts, 3) }],
      note:`Independent failures (an assumption; real outages are correlated, hence backoff). Delivered = 1 − f^(R+1); attempts = (1 − f^(R+1)) ÷ (1 − f); retries divide worker capacity and multiply hand-off time. Defaults CH10.providerFailPct, maxRetries, backoffSec are assumptions. ${PIPE_NOTE}`,
    };
  }

  case 'nt-security': {
    const on = w.authOn && alive('ns'), a = ntAuth({ load, spamPct:w.spamPct, on }), p = pipeOf(load, dead);
    const res = { svc:['202 Accepted', 'The appKey and appSecret match: the billing service is a verified client.', true],
      app:['202 Accepted', 'The secret is valid, because it was copied out of the mobile app. Anyone with the app can now send as you. Keep secrets on servers and rotate this one.', false],
      none:['401 Unauthorized', 'No appKey or appSecret. Rejected before the queue.', true], wrong:['401 Unauthorized', 'The appKey is known but the appSecret does not match. Rejected before the queue.', true] }[w.secCaller] as [string, string, boolean];
    const shown: [string, string, boolean] = !on && (w.secCaller === 'none' || w.secCaller === 'wrong') ? ['202 Accepted', 'Authentication is off: anyone can send. This request goes to users as spam.', false] : res;
    return {
      capRps:p.cap, baseMs:p.baseMs + (on ? CH8.cacheReadMs : 0), admitted:a.admitted, hot: !on && w.spamPct > 0 ? ['bad'] : undefined,
      edges:[{ id:'svc-ns', source:'svc', target:'ns', label:'appKey + appSecret' }, { id:'bad-ns', source:'bad', target:'ns', label:`${ps(a.spam)} spam` }, { id:'ns-q_ios', source:'ns', target:'q_ios', label: on ? 'verified only' : 'everything' }],
      panel: <div className="space-y-3">
        <Row><Check label="Authentication" value={w.authOn} onChange={v => set('authOn', v)} />
          <Seg label="Caller" value={w.secCaller} options={[{ v:'svc' as const, t:'Billing service' }, { v:'app' as const, t:'Secret copied from an app' }, { v:'none' as const, t:'No credentials' }, { v:'wrong' as const, t:'Wrong secret' }]} onChange={v => set('secCaller', v)} /></Row>
        <Line1 tone={shown[2] ? 'good' : 'bad'}><b>{shown[0]}</b> {shown[1]}</Line1>
        <Row><Slider label="Spam share of traffic" min={0} max={90} step={5} value={w.spamPct} onChange={v => set('spamPct', v)} show={`${w.spamPct}%`} /></Row>
        <Line1 tone={on ? 'good' : 'bad'}>{on ? <>{ps(a.rejected)} of spam rejected at the notification servers: it never reaches a queue, a third-party quota or a user.</> : <>{ps(a.spam)} of spam goes to users and uses up third-party quota.</>}</Line1>
      </div>,
      chartTitle:'Requests reaching the queues (per second) against the spam share (%)',
      chart: <LineChart data={ntAuthSeries(load)}><CartesianGrid stroke={C.grid} /><XAxis dataKey="spamPct" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine x={Math.round(w.spamPct / 10) * 10} stroke={C.soft} strokeDasharray="4 4" />
        <Line name="No authentication" dataKey="off" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="appKey + appSecret" dataKey="on" stroke={C.good} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Spam rejected', v:ps(a.rejected), tone: on ? 'good' : undefined }, { k:'Spam reaching users', v:ps(on ? 0 : a.spam), tone: on ? 'good' : 'bad' }],
      note:`Credentials as described in book p.11 and [6]. Spam share is a what-if slider. Checking a credential adds a cache read (CH8.cacheReadMs). ${PIPE_NOTE}`,
    };
  }

  case 'nt-monitor': {
    const workers = alive('w_ios') ? w.monWorkers : 0, m = ntMonitor({ arrAvg:load * NT_SHARE.ios, workers }), fired = m.peak > w.alertAt && alive('mon');
    return {
      capRps:workers * ntWorkerCap('ios') / NT_SHARE.ios, baseMs:ntBaseMs(), hot: m.ready > 0 ? ['q_ios'] : undefined, wide:true,
      overrides:{ w_ios:{ label:`Workers ×${workers} · iOS push` } },
      panel: <div className="space-y-3">
        <Row><Slider label="iOS workers" min={1} max={6} value={w.monWorkers} onChange={v => set('monWorkers', v)} show={`${w.monWorkers} × ${fmtInt(ntWorkerCap('ios'))}/s`} />
          <Slider label="Alert when queued messages exceed" min={50} max={1000} step={50} value={w.alertAt} onChange={v => set('alertAt', v)} show={fmtInt(w.alertAt)} /></Row>
        <Line1 tone={m.peak > w.alertAt ? 'bad' : 'good'}>Average arrivals {ps(load * NT_SHARE.ios)}; the biggest burst is {ps(m.peakArr)} against {ps(m.cap)} of workers. Peak queued: <b>{fmtInt(m.peak)}</b>.
          {' '}{!alive('mon') ? 'The monitor is down, so no alert fires.' : fired ? `Alert fired. ${m.needed} worker${m.needed > 1 ? 's' : ''} would absorb the burst.` : 'No alert.'}</Line1>
      </div>,
      chartTitle:'Figure 10-12, redrawn live: queued messages in the iOS PN queue over one minute',
      chart: <LineChart data={m.series}><CartesianGrid stroke={C.grid} /><XAxis dataKey="t" fontSize={11} /><YAxis fontSize={11} tickFormatter={kfmt} /><Tooltip {...tip} /><Legend verticalAlign="top" height={20} />
        <ReferenceLine y={w.alertAt} stroke={C.muted} strokeDasharray="4 4" />
        <Line name="Total" dataKey="total" stroke={C.bad} dot={false} isAnimationActive={false} /><Line name="Ready" dataKey="ready" stroke={C.accent} dot={false} isAnimationActive={false} /><Line name="Unacked" dataKey="unacked" stroke={C.soft} dot={false} isAnimationActive={false} /></LineChart>,
      metrics:[{ k:'Peak queued', v:fmtInt(m.peak), tone: m.peak > w.alertAt ? 'bad' : 'good' }, { k:'Left waiting at the end', v:fmtInt(m.ready), tone: m.ready > 0 ? 'bad' : undefined }, { k:'Workers for the burst', v:`${m.needed}` }],
      note:`Arrivals follow the shape of the book’s figure (CH10.burst, average 1). Ready = waiting in the queue; unacked = throughput × hand-off time, at most workers × CH10.workerConcurrency (prefetch) [7]. Dashed line: alert threshold. ${PIPE_NOTE}`,
    };
  }

  case 'nt-tracking': {
    const f = ntFunnel({ errPendingPct:w.errPendingPct, errSentPct:w.errSentPct, clickPct:w.clickPct, unsubPct:w.unsubPct }), p = pipeOf(load, dead);
    const paths: Record<W10['path'], string[]> = { click:['start', 'pending', 'sent', 'deliver', 'click'], unsub:['start', 'pending', 'sent', 'deliver', 'unsub'], errPending:['start', 'pending', 'error'], errSent:['start', 'pending', 'sent', 'error'] };
    const bars = [['start', f.start], ['pending', f.pending], ['sent', f.sent], ['deliver', f.deliver], ['click', f.click], ['unsubscribe', f.unsub], ['error', f.error]].map(([k, v]) => ({ k, v:+((v as number) / 1e6).toFixed(3) }));
    return {
      capRps:p.cap, baseMs:p.baseMs, focus:paths[w.path], hot: w.path.startsWith('err') ? ['error'] : undefined,
      panel: <div className="space-y-3">
        <Row><Seg label="Follow one notification" value={w.path} options={[{ v:'click' as const, t:'Delivered, clicked' }, { v:'unsub' as const, t:'Delivered, unsubscribed' }, { v:'errPending' as const, t:'Error before sending' }, { v:'errSent' as const, t:'Error after sending' }]} onChange={v => set('path', v)} /></Row>
        <Line1>Events sent to analytics: {paths[w.path].join(' → ')}.</Line1>
        <Row><Slider label="Error at pending" min={0} max={5} step={0.1} value={w.errPendingPct} onChange={v => set('errPendingPct', v)} show={`${fmt(w.errPendingPct, 1)}%`} />
          <Slider label="Error at sent" min={0} max={10} step={0.1} value={w.errSentPct} onChange={v => set('errSentPct', v)} show={`${fmt(w.errSentPct, 1)}%`} />
          <Slider label="Click" min={0} max={20} step={0.5} value={w.clickPct} onChange={v => set('clickPct', v)} show={`${fmt(w.clickPct, 1)}%`} />
          <Slider label="Unsubscribe" min={0} max={3} step={0.1} value={w.unsubPct} onChange={v => set('unsubPct', v)} show={`${fmt(w.unsubPct, 1)}%`} /></Row>
        <Line1>Of {big(f.start)} a day, {big(f.deliver)} are delivered ({pct(f.deliveryRate, 2)}), {big(f.click)} clicked ({pct(f.clickRate, 1)} click rate) and {big(f.error)} end in error. Analytics receives {big(f.events)} events a day, <b>{ps(f.eventsPerSec)}</b> on average.</Line1>
      </div>,
      chartTitle:'Notifications reaching each state a day (millions)',
      chart: <BarChart data={bars}><CartesianGrid stroke={C.grid} /><XAxis dataKey="k" fontSize={10} interval={0} /><YAxis fontSize={11} /><Tooltip {...tip} /><Bar dataKey="v" name="Millions a day" fill={C.accent} isAnimationActive={false} /></BarChart>,
      metrics:[{ k:'Delivery rate', v:pct(f.deliveryRate, 2) }, { k:'Click rate', v:pct(f.clickRate, 1) }, { k:'Events to analytics', v:ps(f.eventsPerSec) }],
      note:`States from book p.12. Funnel rates (CH10.errPendingPct, errSentPct, clickPct, unsubPct) are assumptions. Events = one per state reached. ${PIPE_NOTE}`,
    };
  }

  case 'nt-updated': {
    const p = pipeOf(load, dead), retries = CH10.maxRetries, provUp = alive('p_ios'), fails = provUp ? w.uFails : retries + 1;
    const trace: [string, 'good'|'bad'|undefined][] = [['1. Service N calls POST /v/push/send for user 123456.', undefined]];
    let end = 'ns', focus = ['sn', 'ns'];
    if (!w.uAuth) trace.push(['Authentication: no valid appKey and appSecret. 401 Unauthorized. Stop.', 'bad']);
    else {
      trace.push(['Authentication: appKey and appSecret verified.', 'good'], [`2. User info, device token and setting from the ${alive('cache') ? 'cache' : 'database'}.`, undefined]);
      if (!w.uOpt) trace.push(['Setting: user 123456 opted out of push. Skipped; nothing queued.', 'bad']);
      else if (!w.uCap) trace.push(['Rate limit: the user already got today’s cap. Dropped.', 'bad']);
      else {
        trace.push(['Analytics ← send pending.', undefined], ['3. Event e-42 goes on the iOS PN queue.', undefined], ['4. A worker pulls it, fills the template and writes the notification log.', undefined]);
        let k = 0; for (; k < Math.min(fails, retries + 1); k++) trace.push([`5. Attempt ${k + 1}: APNs error.${k < retries ? ` Back on the queue; retry in ${fmt(CH10.backoffSec * 2 ** k, 1)} s.` : ''}`, 'bad']);
        if (fails > retries) { trace.push([`Retries used up after ${retries + 1} attempts: the log marks it error and developers are alerted.`, 'bad']); end = 'alert'; focus = ['w_ios', 'log']; }
        else { trace.push([`5. Attempt ${k + 1}: APNs accepted. Analytics ← sent.`, 'good'], ['6. The iPhone shows it. A tap sends click tracking to analytics.', 'good']); end = 'done'; focus = ['w_ios', 'p_ios', 'd_ios', 'an']; }
      }
    }
    const attempts = end === 'done' ? fails + 1 : end === 'alert' ? retries + 1 : 0;
    const backoff = Array.from({ length:Math.min(fails, retries) }, (_, k) => CH10.backoffSec * 2 ** k).reduce((a, b) => a + b, 0);
    const total = CH10.serverMs + attempts * ntHandoffMs('ios') + backoff * 1000;
    return {
      capRps:p.cap, baseMs:p.baseMs, focus, hot: end === 'alert' ? ['w_ios'] : undefined,
      panel: <div className="space-y-3">
        <Row><Check label="Caller authenticated" value={w.uAuth} onChange={v => set('uAuth', v)} /><Check label="User opted in" value={w.uOpt} onChange={v => set('uOpt', v)} />
          <Check label="Under the user’s daily cap" value={w.uCap} onChange={v => set('uCap', v)} />
          <Slider label="APNs fails the first" min={0} max={5} value={w.uFails} onChange={v => set('uFails', v)} show={`${w.uFails} attempt${w.uFails === 1 ? '' : 's'}`} /></Row>
        <ol className="max-w-3xl space-y-1 text-xs" aria-live="polite">{trace.map(([t, tone], k) => <li key={k} className={`border-l-2 pl-3 ${tone === 'good' ? 'border-good' : tone === 'bad' ? 'border-bad' : 'border-line'}`}>{t}</li>)}</ol>
        {end === 'done' && <Line1>Handed to APNs about {total >= 1000 ? `${fmt(total / 1000, 1)} s` : ms(total)} after the call ({attempts} attempt{attempts > 1 ? 's' : ''}{backoff ? `, ${fmt(backoff, 1)} s of backoff` : ''}), before any queue wait.</Line1>}
      </div>,
      metrics:[{ k:'Outcome', v: end === 'done' ? 'Delivered' : end === 'alert' ? 'Failed, alerted' : 'Stopped at the server', tone: end === 'done' ? 'good' : 'bad' }, { k:'Attempts', v:`${attempts}` }],
      note:`Retries CH10.maxRetries with backoff CH10.backoffSec doubling (assumptions). Time = CH10.serverMs + attempts × (render + CH10.providerMs) + backoff. ${PIPE_NOTE}`,
    };
  }

  case 'nt-recap': {
    const p = ntPipeline({ load, down:downOf(dead) }), r = ntRetry({ failPct:CH10.providerFailPct, retries:CH10.maxRetries, backoffSec:CH10.backoffSec });
    const handoff = latencyMs(NT_PEAK_RPS, p.cap, p.baseMs);
    const checks: [string, boolean, string][] = [
      ['Push, SMS and email', true, 'one queue, worker pool and third-party service per channel'],
      ['iOS, Android, laptop and desktop', true, 'APNs, FCM, SMS service, email service'],
      ['Soft real-time', handoff < 1000, `${ms(handoff)} to hand-off at the book’s peak, modeled`],
      ['16 million a day', p.cap > NT_PEAK_RPS, `${ps(p.cap)} capacity against a ${ps(NT_PEAK_RPS)} peak`],
      ['Triggered by clients or schedules', true, 'any service calls the notification servers’ API'],
      ['Opted-out users get nothing', true, 'setting checked before the queue'],
      ['Never lost', true, `notification log + ${CH10.maxRetries} retries: ${fmt(r.delivered * 100, 6)}% delivered, the rest alert developers`],
      ['Only verified clients send', true, 'appKey/appSecret at the notification servers'],
      ['Not too many per user', true, 'per-user rate limit, transactional exempt'],
      ['Tracked and monitored', true, 'events to analytics; alert on queued messages'],
    ];
    return {
      capRps:p.cap, baseMs:p.baseMs,
      panel: <table className="w-full max-w-3xl border border-line text-left text-xs">
        <caption className="pb-1 text-left text-muted">The book’s requirements, checked against this design</caption>
        <tbody>{checks.map(([k, ok, why]) => <tr key={k} className="border-b border-line last:border-0"><Td>{k}</Td><Td><Mark ok={ok} /></Td><Td cls="text-muted">{why}</Td></tr>)}</tbody>
      </table>,
      metrics:[{ k:'Requirements met', v:`${checks.filter(c => c[1]).length} of ${checks.length}`, tone: checks.every(c => c[1]) ? 'good' : 'bad' }],
      note:`Delivered share from ntRetry at CH10.providerFailPct. ${PIPE_NOTE}`,
    };
  }

  default: return null;
  }
}
