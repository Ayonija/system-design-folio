'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { Node, Edge } from '@xyflow/react';
import { nextChapter, prevChapter, chapterHref } from '@/lib/chapters';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, ReferenceDot, CartesianGrid, Legend } from 'recharts';
import { Canvas } from './Canvas';
import { stages as chapter1 } from '@/content/chapter1';
import type { Stage, Extra } from '@/content/types';
import { MODEL, latencyMs, maxLatencyMs, roundMs, capacity, dbLoadAfterCache, fmtInt } from '@/lib/model';
import { chapter2Sandbox, W0, type W } from './chapter2/sandbox';
import { chapter3Sandbox, W3_0, type W3 } from './chapter3/sandbox';
import { chapter4Sandbox, W4_0, type W4 } from './chapter4/sandbox';
import { chapter7Sandbox, W7_0, type W7 } from './chapter7/sandbox';
import { chapter5Sandbox, W5_0, type W5 } from './chapter5/sandbox';
import { chapter6Sandbox, W6_0, type W6 } from './chapter6/sandbox';
import { chapter8Sandbox, W8_0, type W8 } from './chapter8/sandbox';
import { chapter9Sandbox, W9_0, type W9 } from './chapter9/sandbox';
import { chapter10Sandbox, W10_0, type W10 } from './chapter10/sandbox';
import { chapter11Sandbox, W11_0, type W11 } from './chapter11/sandbox';
import { chapter12Sandbox, W12_0, type W12 } from './chapter12/sandbox';
import { chapter15Sandbox, W15_0, type W15 } from './chapter15/sandbox';
import { chapter13Sandbox, W13_0, type W13 } from './chapter13/sandbox';
import { chapter14Sandbox, W14_0, type W14 } from './chapter14/sandbox';
import { chapter16Sandbox, W16_0, type W16 } from './chapter16/sandbox';

const DEFAULT_LOAD_MAX = 6000; // chapter 1 traffic slider range
const kfmt = (v:number) => v >= 1000 ? `${v / 1000}k` : `${v}`;

export function Chapter({ stages = chapter1 }: { stages?: Stage[] }) {
  const [i, setI] = useState(0); const [load, setLoad] = useState(1500); const [dead, setDead] = useState<string[]>([]);
  const [hit, setHit] = useState(80); const [uid, setUid] = useState(42); const [celeb, setCeleb] = useState(false);
  const [w, setW] = useState<W>(W0);
  const set = <K extends keyof W>(k:K, v:W[K]) => setW(p => ({ ...p, [k]:v }));
  const [w3, setW3] = useState<W3>(W3_0);
  const set3 = <K extends keyof W3>(k:K, v:W3[K]) => setW3(p => ({ ...p, [k]:v }));
  const [w4, setW4] = useState<W4>(W4_0);
  const set4 = <K extends keyof W4>(k:K, v:W4[K]) => setW4(p => ({ ...p, [k]:v }));
  const [w7, setW7] = useState<W7>(W7_0);
  const set7 = <K extends keyof W7>(k:K, v:W7[K]) => setW7(p => ({ ...p, [k]:v }));
  const [w5, setW5] = useState<W5>(W5_0);
  const set5 = <K extends keyof W5>(k:K, v:W5[K]) => setW5(p => ({ ...p, [k]:v }));
  const [w6, setW6] = useState<W6>(W6_0);
  const set6 = <K extends keyof W6>(k:K, v:W6[K]) => setW6(p => ({ ...p, [k]:v }));
  const [w8, setW8] = useState<W8>(W8_0);
  const set8 = <K extends keyof W8>(k:K, v:W8[K]) => setW8(p => ({ ...p, [k]:v }));
  const [w9, setW9] = useState<W9>(W9_0);
  const set9 = <K extends keyof W9>(k:K, v:W9[K]) => setW9(p => ({ ...p, [k]:v }));
  const [w10, setW10] = useState<W10>(W10_0);
  const set10 = <K extends keyof W10>(k:K, v:W10[K]) => setW10(p => ({ ...p, [k]:v }));
  const [w11, setW11] = useState<W11>(W11_0);
  const set11 = <K extends keyof W11>(k:K, v:W11[K]) => setW11(p => ({ ...p, [k]:v }));
  const [w12, setW12] = useState<W12>(W12_0);
  const set12 = <K extends keyof W12>(k:K, v:W12[K]) => setW12(p => ({ ...p, [k]:v }));
  const [w13, setW13] = useState<W13>(W13_0);
  const set13 = <K extends keyof W13>(k:K, v:W13[K]) => setW13(p => ({ ...p, [k]:v }));
  const [w14, setW14] = useState<W14>(W14_0);
  const set14 = <K extends keyof W14>(k:K, v:W14[K]) => setW14(p => ({ ...p, [k]:v }));
  const [w15, setW15] = useState<W15>(W15_0);
  const set15 = <K extends keyof W15>(k:K, v:W15[K]) => setW15(p => ({ ...p, [k]:v }));
  const [w16, setW16] = useState<W16>(W16_0);
  const set16 = <K extends keyof W16>(k:K, v:W16[K]) => setW16(p => ({ ...p, [k]:v }));
  const s = stages[i];
  useEffect(() => { setDead([]); if (s.loadInit) setLoad(s.loadInit); }, [i]); // eslint-disable-line
  // On the last stage, "Next" leads to the next chapter (or back to the chapter list after the last one).
  const router = useRouter(); const pathname = usePathname();
  const last = i === stages.length - 1;
  const nextCh = nextChapter(pathname ?? '');
  const nextHref = nextCh ? chapterHref(nextCh.slug) : '/';
  // On the first stage, "Previous" leads to the previous chapter (none on chapter 1).
  const first = i === 0;
  const prevCh = prevChapter(pathname ?? '');
  const prevHref = prevCh ? chapterHref(prevCh.slug) : null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return; // sliders and fields keep their arrow keys
      if (e.key === 'ArrowLeft') { if (!first) { e.preventDefault(); setI(i - 1); } else if (prevHref) { e.preventDefault(); router.push(prevHref); } }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (last) router.push(nextHref); else setI(i + 1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [i, first, last, prevHref, nextHref, router]);
  const jump = (x:Extra) => { const k = stages.findIndex(st => st.extra === x); if (k >= 0) setI(k); };

  const box = s.extra ? (chapter2Sandbox({ extra:s.extra, w, set, dead, hit, setHit, jump })
    ?? chapter3Sandbox({ extra:s.extra, w:w3, set:set3, dead, hit, setHit, load, setLoad, loadMax:s.loadMax ?? DEFAULT_LOAD_MAX })
    ?? chapter4Sandbox({ extra:s.extra, w:w4, set:set4, dead, load, loadMax:s.loadMax ?? DEFAULT_LOAD_MAX })
    ?? chapter7Sandbox({ extra:s.extra, w:w7, set:set7, dead, load })
    ?? chapter5Sandbox({ extra:s.extra, w:w5, set:set5, dead, hit, setHit, load })
    ?? chapter6Sandbox({ extra:s.extra, w:w6, set:set6, dead, load, setLoad, loadMax:s.loadMax ?? DEFAULT_LOAD_MAX, jump })
    ?? chapter8Sandbox({ extra:s.extra, w:w8, set:set8, dead, load, hit, setHit })
    ?? chapter9Sandbox({ extra:s.extra, w:w9, set:set9, dead, load })
    ?? chapter10Sandbox({ extra:s.extra, w:w10, set:set10, dead, load })
    ?? chapter11Sandbox({ extra:s.extra, w:w11, set:set11, dead, load })
    ?? chapter12Sandbox({ extra:s.extra, w:w12, set:set12, dead, load })
    ?? chapter13Sandbox({ extra:s.extra, w:w13, set:set13, dead, load })
    ?? chapter14Sandbox({ extra:s.extra, w:w14, set:set14, dead, load })
    ?? chapter15Sandbox({ extra:s.extra, w:w15, set:set15, dead, load, jump })
    ?? chapter16Sandbox({ extra:s.extra, w:w16, set:set16, dead, load, jump })) : null;
  const kill = box?.kill ?? s.kill;
  const synced = box?.syncLoad ?? null;
  useEffect(() => { if (synced !== null) setLoad(synced); }, [synced, i]);

  const vis = s.nodes.filter(n => (!n.minLoad || load >= n.minLoad) && !box?.hide?.includes(n.id)).map(n => ({ ...n, ...box?.overrides?.[n.id] }));
  const units = vis.filter(n => (n.unit ?? (n.kind === 'server' || n.kind === 'dc')) && !dead.includes(n.id));
  // Chapter 5 sets capacity from the busiest server on the hash ring; every other chapter sums server capacities.
  const cap = Math.round(box?.capRps ?? capacity(units, { mult:s.mult, multAlive:!dead.includes(s.focus?.[0] ?? '') }));
  const base = box?.baseMs ?? MODEL.baseLatencyMs;
  const notes = dead.map(d => kill?.[d]).filter(Boolean) as [boolean, string][];
  // Load that reaches the servers: the traffic slider, unless a rate limiter (chapter 4) admits less.
  const flow = box?.admitted ?? load;
  const outage = units.length === 0 || notes.some(k => k[0]) || !!box?.outage;
  const latency = outage ? null : roundMs(latencyMs(flow, cap, base));
  // Zero capacity with traffic flowing (e.g. chapter 16 with compaction stopped) is over capacity, not 0%.
  const util = cap > 0 ? flow / cap : flow > 0 ? Infinity : 0;
  const dbLoad = s.extra === 'cache' ? Math.round(dbLoadAfterCache(load, hit, !dead.includes('cache'))) : null;
  const shard = uid % 4;
  const focus = box?.focus ?? s.focus ?? [];
  // Nodes marked unit:true glow brick, with brick pulses into them, while the stage is overloaded (chapter 7 opts in; earlier chapters are unchanged).
  const hot = [...(box?.hot ?? []), ...(!outage && flow > cap ? units.filter(n => n.unit).map(n => n.id) : [])];

  const nodes: Node[] = useMemo(() => vis.map(n => ({ id:n.id, type:'arch', position:{ x:n.x, y:n.y }, ...(n.kind === 'ring' ? { draggable:false, selectable:false } : {}),
    data:{ label:n.label, kind:n.kind, dead:dead.includes(n.id), focus:focus.includes(n.id) || (s.extra === 'shard' && n.id === `sh${shard}`), hot:(s.extra === 'shard' && celeb && n.id === 'sh2') || hot.includes(n.id), ring: n.kind === 'ring' ? box?.ring : undefined } })),
    [s, load, dead, uid, celeb, focus.join(), hot.join(), vis.map(n => `${n.id}:${n.label}`).join(), box?.ring]); // eslint-disable-line
  const edges: Edge[] = useMemo(() => (box?.edges ?? s.edges).filter(e => vis.some(n => n.id === e.source) && vis.some(n => n.id === e.target)).map(e => ({
    id:e.id, source:e.source, target:e.target, type:'pulse', label:e.label,
    data:{ dead:dead.includes(e.source) || dead.includes(e.target), load: vis.find(n => n.id === e.target)?.kind === 'server' ? flow : load, hot:(s.extra === 'shard' && celeb && e.target === 'sh2') || (box !== null && !outage && flow > cap && e.target === 'web') || hot.includes(e.target) } })),
    [s, load, flow, dead, celeb, outage, cap, box !== null, hot.join(), box?.edges?.map(e => `${e.id}:${e.label ?? ''}`).join(), vis.map(n => n.id).join()]); // eslint-disable-line
  const toggle = (id: string) => kill?.[id] && setDead(d => d.includes(id) ? d.filter(x => x !== id) : [...d, id]);
  const label = (id: string) => vis.find(n => n.id === id)?.label ?? s.nodes.find(n => n.id === id)?.label ?? id;

  const loadMax = s.loadMax ?? DEFAULT_LOAD_MAX;
  const loadStep = Math.max(100, Math.round(loadMax / 60 / 100) * 100);
  const curveMax = s.loadMax ?? 12000; const curveStep = curveMax / 12;
  const curve = Array.from({ length: 13 }, (_, k) => ({ load:k * curveStep, ms: outage ? null : roundMs(latencyMs(k * curveStep, cap, base)) }));
  const vh = Array.from({ length: 12 }, (_, k) => ({ cost:k + 1, up: Math.min(k + 1, 8), out: k + 1 }));
  const dotX = Math.min(curveMax, Math.round(flow / curveStep) * curveStep);

  const latencyChart = (
    <LineChart data={curve}><CartesianGrid stroke="#eef0f3" /><XAxis dataKey="load" fontSize={11} tickFormatter={curveMax > 12000 ? kfmt : undefined} /><YAxis fontSize={11} unit="ms" /><Tooltip />
      <Line name="Latency" dataKey="ms" stroke="#2f5d7c" dot={false} connectNulls={false} />{latency && <ReferenceDot x={dotX} y={Math.min(latency, roundMs(maxLatencyMs(base)))} r={5} fill="#2f5d7c" />}</LineChart>);

  return (
    <div className="grid min-h-screen lg:h-screen lg:grid-cols-[minmax(380px,5fr)_7fr]">
      <section className="overflow-y-auto border-r border-line bg-white px-8 py-8">
        <nav className="mb-8 flex flex-wrap gap-1.5" aria-label="Stages">
          {stages.map((st, k) => (
            <button key={st.id} onClick={() => setI(k)} title={st.name} aria-label={`Stage ${k + 1}: ${st.name}`} aria-current={k === i}
              className={`h-7 w-7 rounded border text-xs ${k === i ? 'border-accent bg-accent text-white' : 'border-line text-muted hover:border-accent'}`}>{k + 1}</button>))}
        </nav>
        <h1 className="font-serif text-3xl leading-tight">{s.title}</h1>
        <ul className="mt-5 space-y-3 text-[15px] leading-relaxed">{s.points.map(p => <li key={p} className="border-l-2 border-line pl-3">{p}</li>)}</ul>
        {s.groups?.map(g => (
          <section key={g.title} className="mt-7">
            <h2 className="font-serif text-xl">{g.title}</h2>
            <ul className="mt-3 space-y-3 text-[15px] leading-relaxed">{g.points.map(p => <li key={p} className="border-l-2 border-line pl-3">{p}</li>)}</ul>
          </section>))}
        {(s.pros.length > 0 || s.cons.length > 0) && (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div><h2 className="mb-2 font-serif text-lg text-good">Advantages</h2>{s.pros.map(p => <div key={p} className="mb-1.5 border-l-4 border-good/70 bg-good/5 px-3 py-1.5 text-sm">{p}</div>)}</div>
            <div><h2 className="mb-2 font-serif text-lg text-bad">Trade-offs</h2>{s.cons.map(p => <div key={p} className="mb-1.5 border-l-4 border-bad/70 bg-bad/5 px-3 py-1.5 text-sm">{p}</div>)}</div>
          </div>)}
        {s.sources && s.sources.length > 0 && (
          <div className="mt-8 text-sm"><h2 className="mb-2 font-serif text-lg">Sources</h2>
            <ul className="space-y-1">{s.sources.map(r => <li key={r.href}><a href={r.href} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">{r.label}</a></li>)}</ul></div>)}
        <div className="mt-10 flex justify-between text-sm">
          {!first
            ? <button onClick={() => setI(i - 1)} title="Previous (←)" className="rounded border border-line px-4 py-2">Previous</button>
            : prevCh && prevHref
              ? <Link href={prevHref} title="Previous (←)" className="rounded border border-line px-4 py-2">Previous: Chapter {prevCh.num}</Link>
              : <span />}
          {last
            ? <Link href={nextHref} title="Next (→)" className="rounded bg-accent px-4 py-2 text-white">{nextCh ? `Next: Chapter ${nextCh.num}` : 'All chapters'}</Link>
            : <button onClick={() => setI(i + 1)} title="Next (→)" className="rounded bg-accent px-4 py-2 text-white">Next stage</button>}
        </div>
      </section>

      <section className="flex min-h-[80vh] flex-col lg:min-h-0">
        <div className="relative min-h-[320px] flex-1">{(box?.figure ?? s.figure) && <p className="pointer-events-none absolute left-4 top-3 z-10 text-xs text-muted">{box?.figure ?? s.figure}</p>}<Canvas key={`${s.id}:${box?.canvasKey ?? ''}`} nodes={nodes} edges={edges} onNodeClick={toggle} /></div>
        <div className="space-y-4 border-t border-line bg-white px-6 py-4 text-sm lg:max-h-[62vh] lg:overflow-y-auto">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <label className="flex items-center gap-3">Traffic <input type="range" min={100} max={loadMax} step={loadStep} value={load} onChange={e => setLoad(+e.target.value)} className="accent-[#2f5d7c]" /><span className="min-w-24 tabular-nums">{loadMax >= 1_000_000 ? fmtInt(load) : load} req/s</span></label>
            {synced !== null && <span className="text-xs text-muted">Set from the estimate below; drag to override.</span>}
            {s.extra === 'cache' && <label className="flex items-center gap-3">Cache hit rate <input type="range" min={0} max={99} value={hit} onChange={e => setHit(+e.target.value)} className="accent-[#2f5d7c]" /><span className="tabular-nums">{hit}%</span></label>}
            {s.extra === 'shard' && <>
              <label className="flex items-center gap-2">user_id <input type="number" value={uid} min={0} onChange={e => setUid(Math.max(0, +e.target.value || 0))} className="w-24 rounded border border-line px-2 py-1" /> % 4 = <b>shard {shard}</b></label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={celeb} onChange={e => setCeleb(e.target.checked)} />Three celebrities land on shard 2</label></>}
          </div>
          {box?.panel}
          {Object.keys(kill ?? {}).length > 0 && (
            <div className="flex flex-wrap items-center gap-2"><span className="text-muted">Fail a component:</span>
              {Object.keys(kill!).map(id => <button key={id} onClick={() => toggle(id)} aria-pressed={dead.includes(id)} className={`rounded border px-2.5 py-1 text-xs ${dead.includes(id) ? 'border-bad bg-bad/10 text-bad' : 'border-line hover:border-accent'}`}>{dead.includes(id) ? 'Restore ' : 'Kill '}{label(id)}</button>)}
              <span className="text-xs text-muted">or click a node</span></div>)}
          <div className="flex flex-wrap gap-x-10 gap-y-1" aria-live="polite">
            <div><span className="text-muted">Status </span><b className={outage ? 'text-bad' : flow > cap ? 'text-bad' : 'text-good'}>{outage ? 'Outage' : flow > cap ? 'Overloaded' : 'Healthy'}</b></div>
            {box?.admitted !== undefined && <div><span className="text-muted">To servers </span><b className="tabular-nums">{Math.round(flow)} req/s</b></div>}
            <div><span className="text-muted">Capacity </span><b className="tabular-nums">{cap} req/s</b></div>
            <div><span className="text-muted">Utilization </span><b className={`tabular-nums ${!outage && util > 1 ? 'text-bad' : ''}`}>{outage ? 'n/a' : util === Infinity ? 'over capacity' : `${Math.round(util * 100)}%`}</b></div>
            <div><span className="text-muted">Latency </span><b className="tabular-nums">{latency ? `${latency} ms` : 'n/a'}</b></div>
            {dbLoad !== null && <div><span className="text-muted">Database load </span><b className="tabular-nums">{dbLoad} req/s</b></div>}
            {box?.metrics.map(m => <div key={m.k}><span className="text-muted">{m.k} </span><b className={`tabular-nums ${m.tone === 'good' ? 'text-good' : m.tone === 'bad' ? 'text-bad' : ''}`}>{m.v}</b></div>)}
          </div>
          {notes.map(([, t]) => <p key={t} className="border-l-2 border-accent pl-3">{t}</p>)}
          {box?.chart ? (
            <div className={`grid gap-4 ${box.wide ? '' : 'md:grid-cols-2'}`}>
              <div><div className="mb-1 text-xs text-muted">{box.admitted !== undefined ? 'Latency against load on the API servers (req/s)' : 'Latency against load (req/s)'}</div><div className="h-40"><ResponsiveContainer width="100%" height="100%">{latencyChart}</ResponsiveContainer></div></div>
              <div><div className="mb-1 text-xs text-muted">{box.chartTitle}</div><div className={box.wide ? 'h-80' : 'h-40'}><ResponsiveContainer width="100%" height="100%">{box.chart}</ResponsiveContainer></div></div>
            </div>
          ) : (
            <div className="h-36">
              <ResponsiveContainer width="100%" height="100%">
                {s.extra === 'vh' ? (
                  <LineChart data={vh}><CartesianGrid stroke="#eef0f3" /><XAxis dataKey="cost" fontSize={11} label={{ value:'Cost (relative)', fontSize:11, position:'insideBottom', offset:-2 }} /><YAxis fontSize={11} /><Tooltip /><Legend verticalAlign="top" height={20} />
                    <Line name="Scale up (hits hardware limit)" dataKey="up" stroke="#a0524a" dot={false} /><Line name="Scale out" dataKey="out" stroke="#4f7f6b" dot={false} /></LineChart>
                ) : latencyChart}
              </ResponsiveContainer>
            </div>)}
          <p className="text-xs text-muted">
            Modeled values, not benchmarks: latency = {roundMs(base)} ms ÷ (1 − utilization), capped at MODEL.maxUtilization ({MODEL.maxUtilization}); {box?.capRps === undefined ? <>each server adds MODEL.rpsPerServer ({MODEL.rpsPerServer.toLocaleString('en-US')} req/s).</> : <>capacity comes from the widget model below.</>} See lib/model.ts.
            {box?.note && <> {box.note}</>}
          </p>
        </div>
      </section>
    </div>
  );
}
