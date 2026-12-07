// Performance and estimation model shared by every chapter.
import { sha1 } from './sha1';
import { crc32, crc32Num, md5 } from './hashes';
// Every value here is a MODELED DEFAULT for teaching. None is a measured benchmark.
// "Book" = System Design Interview, 2nd edition. Page numbers refer to the chapter PDF pages.

export const MODEL = {
  /** Assumption: one commodity web server handles about 1,000 req/s. House default used since chapter 1. */
  rpsPerServer: 1000,
  /** Unloaded response time in ms. Book ch. 1, Figure 1-9: 40 ms from a nearby CDN. Also ≈ one disk seek (10 ms) + 1 MB disk read (30 ms), book ch. 2 p.3. */
  baseLatencyMs: 40,
  /** Assumption: utilization is clamped here so the latency curve stays finite at and past saturation. */
  maxUtilization: 0.97,
  /** Assumption: size fleets to run at 70% of capacity at peak, leaving headroom for spikes and failover. */
  targetUtilization: 0.7,
  /** Book ch. 2 p.6: peak QPS = 2 × average QPS. */
  peakFactor: 2,
  /** Book ch. 2 p.6: 24 hours × 3,600 seconds. */
  secondsPerDay: 86400,
  /** Average year length (365.25 days). Reproduces book ch. 2 Table 2-3 (e.g. 99.9% → 8.77 hours per year). */
  daysPerYear: 365.25,
  /** Book ch. 2 p.6: tweet_id is 64 bytes. */
  tweetIdBytes: 64,
  /** Book ch. 2 p.6: tweet text is 140 bytes. */
  tweetTextBytes: 140,
  /** Book ch. 2 p.6: one media item is 1 MB (decimal, as the book's 30 TB/day arithmetic uses). */
  mediaBytes: 1e6,
  /** Book ch. 2 p.5: Amazon, Google and Microsoft set SLAs at 99.9% or above. Used per data center and per component. */
  slaAvailability: 0.999,
  /** Assumption: typical text compresses about 2:1 with a simple, fast compressor. */
  compressionRatio: 2,
  /** Assumption: 10 MB/s effective internet throughput to one user (≈ 80 Mbps). */
  internetMBps: 10,
  /** Assumption: 80/20 rule, the hottest 20% of a day's items get most reads and are worth caching. */
  cacheHotFraction: 0.2,
  /** Assumption: RAM usable for cache per cache server, in GB. */
  cacheServerGB: 64,
  /** Assumption: one database node (or shard) serves about 5,000 queries/s. */
  dbQpsPerNode: 5000,
  /** Assumption: comfortable data size per database shard, in TB. */
  shardStorageTB: 10,
  /** Assumption: one media worker processes 50 jobs/s (resize, thumbnail). */
  jobsPerWorker: 50,
  /** Assumption: reads (timeline views) per daily user per day, for the sizing exercise. */
  readsPerUserPerDay: 20,
  /** Assumption: price of one big machine grows as capacity^1.6, so scaling up costs more per unit than scaling out. */
  scaleUpCostExponent: 1.6,
  /** Assumption: the biggest single machine is about 8× a standard node. Echoes the hard hardware limit in book ch. 1. */
  maxScaleUpFactor: 8,
} as const;

// ---------- Queueing curve ----------

/** Modeled latency: base ÷ (1 − utilization), utilization capped at MODEL.maxUtilization. */
export function latencyMs(loadRps:number, capacityRps:number, baseMs:number = MODEL.baseLatencyMs) {
  return baseMs / (1 - Math.min(loadRps / Math.max(capacityRps, 1), MODEL.maxUtilization));
}
/** Highest value latencyMs can return for a given base. */
export const maxLatencyMs = (baseMs:number = MODEL.baseLatencyMs) => baseMs / (1 - MODEL.maxUtilization);
/** Whole ms at and above 10 ms, one decimal below. Matches chapter 1 rounding for its ≥ 40 ms values. */
export const roundMs = (ms:number) => ms >= 10 ? Math.round(ms) : Math.round(ms * 10) / 10;

/** Sum of per-node capacity (default MODEL.rpsPerServer). The stage multiplier (CDN, cache) applies only while that component is alive. */
export function capacity(units:{ cap?:number }[], opts:{ mult?:number; multAlive?:boolean } = {}) {
  const sum = units.reduce((a, u) => a + (u.cap ?? MODEL.rpsPerServer), 0);
  return opts.mult && opts.multAlive ? sum * opts.mult : sum;
}
/** Database load after cache hits. A dead cache sends every read to the database. */
export const dbLoadAfterCache = (load:number, hitPct:number, cacheAlive:boolean) => load * (cacheAlive ? 1 - hitPct / 100 : 1);
/** Servers needed to carry a peak at the target utilization. */
export const serversNeeded = (peakRps:number, target:number = MODEL.targetUtilization) => Math.max(1, Math.ceil(peakRps / (MODEL.rpsPerServer * target)));

// ---------- Formatting ----------

export const fmtInt = (v:number) => Math.round(v).toLocaleString('en-US');
export const fmt = (v:number, d = 1) => v.toLocaleString('en-US', { maximumFractionDigits:d });
const DEC = ['B','KB','MB','GB','TB','PB','EB'];
/** Decimal units (×1,000), as estimation uses them. */
export function fmtBytes(b:number) { let i = 0; while (b >= 1000 && i < DEC.length - 1) { b /= 1000; i++; } return `${fmt(b, b < 10 ? 2 : 1)} ${DEC[i]}`; }
/** Binary units (×1,024): KiB, MiB… */
export function fmtBytesBinary(b:number) { const u = ['B','KiB','MiB','GiB','TiB','PiB','EiB']; let i = 0; while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; } return `${fmt(b, b < 10 ? 2 : 1)} ${u[i]}`; }
export function fmtNs(ns:number) {
  if (ns < 1000) return `${fmt(ns, 1)} ns`;
  if (ns < 1e6) return `${fmt(ns / 1e3, 1)} µs`;
  if (ns < 1e9) return `${fmt(ns / 1e6, 1)} ms`;
  return `${fmt(ns / 1e9, 2)} s`;
}
/** Seconds to the largest sensible unit, two decimals, as in Table 2-3. */
export function fmtDuration(sec:number) {
  if (sec < 1) return `${(sec * 1000).toFixed(2)} milliseconds`;
  if (sec < 60) return `${sec.toFixed(2)} seconds`;
  if (sec < 3600) return `${(sec / 60).toFixed(2)} minutes`;
  if (sec < 86400) return `${(sec / 3600).toFixed(2)} hours`;
  if (sec < 86400 * 365.25) return `${(sec / 86400).toFixed(2)} days`;
  return `${(sec / 86400 / 365.25).toFixed(2)} years`;
}

// ---------- Power of two (book ch. 2 p.2, Table 2-1) ----------

export const UNITS = [
  { power:10, id:'kb', approx:'1 thousand',    full:'1 kilobyte', short:'KB' },
  { power:20, id:'mb', approx:'1 million',     full:'1 megabyte', short:'MB' },
  { power:30, id:'gb', approx:'1 billion',     full:'1 gigabyte', short:'GB' },
  { power:40, id:'tb', approx:'1 trillion',    full:'1 terabyte', short:'TB' },
  { power:50, id:'pb', approx:'1 quadrillion', full:'1 petabyte', short:'PB' },
] as const;
export const BITS_PER_BYTE = 8;       // book ch. 2 p.2
export const BYTES_PER_ASCII_CHAR = 1; // book ch. 2 p.2
/** 2^p and its decimal shorthand: 10^(3·⌊p/10⌋) × 2^(p mod 10). */
export function powerOfTwo(p:number) {
  const exact = 2 ** p; const approx = 10 ** (3 * Math.floor(p / 10)) * 2 ** (p % 10);
  return { exact, approx, errorPct: (exact / approx - 1) * 100 };
}

// ---------- Latency numbers (book ch. 2 p.3 Table 2-2 = 2010; p.4 Figure 2-1 = 2020) ----------

export type LatencyOp = { id:string; name:string; ns2010:number|null; ns2020:number|null; node:string };
export const LATENCY_OPS: LatencyOp[] = [
  { id:'l1',     name:'L1 cache reference',                  ns2010:0.5,  ns2020:1,       node:'cpu' },
  { id:'branch', name:'Branch mispredict',                   ns2010:5,    ns2020:3,       node:'cpu' },
  { id:'l2',     name:'L2 cache reference',                  ns2010:7,    ns2020:4,       node:'cpu' },
  { id:'mutex',  name:'Mutex lock/unlock',                   ns2010:100,  ns2020:17,      node:'cpu' },
  { id:'mem',    name:'Main memory reference',               ns2010:100,  ns2020:100,     node:'mem' },
  { id:'zippy',  name:'Compress 1K bytes with Zippy',        ns2010:1e4,  ns2020:2e3,     node:'cpu' },
  { id:'send2k', name:'Send 2K bytes over 1 Gbps network',   ns2010:2e4,  ns2020:44,      node:'peer' },
  { id:'ssdrnd', name:'SSD random read',                     ns2010:null, ns2020:16e3,    node:'disk' },
  { id:'mem1mb', name:'Read 1 MB sequentially from memory',  ns2010:25e4, ns2020:3e3,     node:'mem' },
  { id:'ssd1mb', name:'Read 1 MB sequentially from SSD',     ns2010:null, ns2020:49e3,    node:'disk' },
  { id:'dc',     name:'Round trip within the same data center', ns2010:5e5, ns2020:5e5,   node:'peer' },
  { id:'seek',   name:'Disk seek',                           ns2010:1e7,  ns2020:2e6,     node:'disk' },
  { id:'net1mb', name:'Read 1 MB sequentially from network', ns2010:1e7,  ns2020:null,    node:'peer' },
  { id:'disk1mb',name:'Read 1 MB sequentially from disk',    ns2010:3e7,  ns2020:825e3,   node:'disk' },
  { id:'cann',   name:'Send packet CA → Netherlands → CA',   ns2010:15e7, ns2020:15e7,    node:'nl' },
];
const op = (id:string, year:2010|2020) => { const o = LATENCY_OPS.find(x => x.id === id)!; return (year === 2010 ? o.ns2010 : o.ns2020) ?? o.ns2010 ?? o.ns2020 ?? 0; };

export type BudgetInput = { year:2010|2020; src:'mem'|'ssd'|'disk'|'net'; seeks:number; trips:number; far:boolean; compress:boolean };
/** Service time of one request built from the latency table. Returns ms per step and the total. */
export function requestBudget(b:BudgetInput) {
  const read = { mem:'mem1mb', ssd:'ssd1mb', disk:'disk1mb', net:'net1mb' }[b.src];
  const sendMs = 1000 / MODEL.internetMBps / (b.compress ? MODEL.compressionRatio : 1); // 1 MB response
  const steps = [
    { step:'Round trips in data center', ms: b.trips * op('dc', b.year) / 1e6 },
    { step:'Disk seeks',                 ms: b.seeks * op('seek', b.year) / 1e6 },
    { step:'Read 1 MB',                  ms: op(read, b.year) / 1e6 },
    { step:'Compress 1 MB',              ms: b.compress ? 1000 * op('zippy', b.year) / 1e6 : 0 },
    { step:'Send 1 MB over internet',    ms: sendMs },
    { step:'Cross-region round trip',    ms: b.far ? op('cann', b.year) / 1e6 : 0 },
  ];
  return { steps, totalMs: steps.reduce((a, s) => a + s.ms, 0) };
}

// ---------- Availability (book ch. 2 p.5, Table 2-3) ----------

export const NINES = [0.99, 0.999, 0.9999, 0.99999, 0.999999];
export const downtime = (a:number) => ({ perDaySec: 86400 * (1 - a), perYearSec: 86400 * MODEL.daysPerYear * (1 - a) });
/** Components in series: all must be up. */
export const serial = (as:number[]) => as.reduce((p, a) => p * a, 1);
/** n identical copies in parallel: up if any one is up. */
export const parallel = (a:number, n:number) => n <= 0 ? 0 : 1 - (1 - a) ** n;
export const fmtPct = (a:number) => `${(a * 100).toFixed(a >= 0.99999 ? 5 : a >= 0.999 ? 4 : 2).replace(/0+$/, '').replace(/\.$/, '')}%`;

// ---------- Twitter estimate (book ch. 2 p.6) ----------

export type TwitterInput = { mauM:number; dailyPct:number; tweets:number; peakX:number; mediaPct:number; mediaMB:number; years:number };
export const TWITTER_DEFAULTS: TwitterInput = { mauM:300, dailyPct:50, tweets:2, peakX:MODEL.peakFactor, mediaPct:10, mediaMB:1, years:5 }; // book p.6
export function twitter(t:TwitterInput) {
  const dau = t.mauM * 1e6 * t.dailyPct / 100;
  const tweetsPerDay = dau * t.tweets;
  const qps = tweetsPerDay / MODEL.secondsPerDay;
  const peakQps = qps * t.peakX;
  const mediaPerDay = tweetsPerDay * t.mediaPct / 100 * t.mediaMB * MODEL.mediaBytes;
  const textPerDay = tweetsPerDay * (MODEL.tweetIdBytes + MODEL.tweetTextBytes);
  return { dau, tweetsPerDay, qps, peakQps, mediaPerDay, mediaTotal: mediaPerDay * 365 * t.years, textPerDay, textTotal: textPerDay * 365 * t.years,
    ingestBps: mediaPerDay / MODEL.secondsPerDay };
}

// ---------- Sizing a chapter 1 architecture (implied by book ch. 2 p.7: QPS, peak QPS, storage, cache, number of servers) ----------

export type PlanInput = { t:TwitterInput; readsPerUser:number; hitPct:number; cdnPct:number; workers:number; dcs:number };
export function plan(p:PlanInput) {
  const tw = twitter(p.t);
  const readsPeak = tw.dau * p.readsPerUser / MODEL.secondsPerDay * p.t.peakX;
  const cdnServed = readsPeak * p.cdnPct / 100;
  const originReads = readsPeak - cdnServed;
  const originPeak = originReads + tw.peakQps;
  const dbReads = originReads * (1 - p.hitPct / 100);
  const dbQps = dbReads + tw.peakQps;
  const cacheGB = tw.tweetsPerDay * (MODEL.tweetIdBytes + MODEL.tweetTextBytes) * MODEL.cacheHotFraction / 1e9;
  const storageTB = tw.textTotal / 1e12;
  const shardsByQps = Math.ceil(dbQps / MODEL.dbQpsPerNode);
  const shardsByStorage = Math.ceil(storageTB / MODEL.shardStorageTB);
  const jobsIn = tw.peakQps * p.t.mediaPct / 100;
  const drain = p.workers * MODEL.jobsPerWorker;
  return { tw, readsPeak, cdnServed, originPeak, webNeeded: serversNeeded(originPeak), dbReads, dbQps, cacheGB,
    cacheServers: Math.max(1, Math.ceil(cacheGB / MODEL.cacheServerGB)), storageTB, shardsByQps, shardsByStorage,
    shards: Math.max(1, shardsByQps, shardsByStorage), jobsIn, drain, workersNeeded: Math.ceil(jobsIn / MODEL.jobsPerWorker),
    availability: parallel(MODEL.slaAvailability, p.dcs) };
}
/** Relative cost to reach `units` standard nodes of capacity. Scale up stops at MODEL.maxScaleUpFactor. */
export const scaleCost = (units:number) => ({
  up: units <= MODEL.maxScaleUpFactor ? Math.round(units ** MODEL.scaleUpCostExponent * 10) / 10 : null,
  out: units,
});

// ---------- Chapter 3: a framework for system design interviews (news feed example) ----------
// "Book ch. 3 p.N" = page N of the chapter 3 PDF. Everything not cited is an assumption made for teaching.

export const CH3 = {
  /** Book ch. 3 p.3: "10 million daily active users (DAU)". */
  newsFeedDau: 10_000_000,
  /** Book ch. 3 p.3: a user can have up to 5,000 friends. */
  maxFriends: 5000,
  /** Assumption: average friends per user (the book gives only the 5,000 maximum). */
  avgFriends: 200,
  /** Assumption: feed opens per daily user per day. */
  feedViewsPerUserPerDay: 10,
  /** Echoes book ch. 2 p.6 (2 tweets per user per day). */
  postsPerUserPerDay: 2,
  /** Echoes book ch. 2 p.6 (10% of tweets contain media). Book ch. 3 p.3: feeds contain images and videos. */
  mediaPct: 10,
  /** Assumption: posts shown on one feed page. */
  postsPerFeedPage: 20,
  /** Assumption: post ids kept per user in the news feed cache. */
  feedIdsPerUser: 500,
  /** Assumption: one feed cache entry = 8-byte post_id + 8-byte user_id. */
  bytesPerFeedEntry: 16,
  /** Echoes book ch. 2 p.6 (5-year retention). */
  retentionYears: 5,
  /** Book ch. 3 p.9: "45 minutes or an hour". */
  sessionMinutes: [45, 60],
  /** Book ch. 3 p.9: step 3 deep dive gets up to 25 minutes. */
  deepDiveBudgetMin: 25,
  /** Book ch. 3 pp.2–3: the news feed example asks six clarifying questions. */
  openQuestions: 6,
  /** Assumption: each unanswered requirement has a 25% chance of changing the design. */
  pChangePerUnknown: 0.25,
  /** Assumption: 1.5 minutes per question keeps six questions inside the book's 3–10 minute step 1. */
  minutesPerQuestion: 1.5,
  /** Assumption: positive signals needed for a conclusive evaluation. */
  strongSignalCount: 4,
  /** Assumption: components in a right-sized design against an over-engineered one, and how fast each one's upkeep grows per month. */
  rightSizedComponents: 6, overEngComponents: 14, rightSizedGrowth: 0.01, overEngGrowth: 0.04, overEngMonths: 24,
  /** Assumption: one news feed cache read, in ms, on top of MODEL.baseLatencyMs. */
  cacheReadMs: 2,
  /** Assumption: extra ms per friend when a feed is aggregated at read time (batched, parallel fetches). */
  perFriendFetchMs: 0.2,
  /** Friend counts on the build-time chart, up to the book's 5,000 maximum. */
  friendSteps: [50, 100, 200, 500, 1000, 2000, 5000],
  /** Assumption: one fanout worker writes 50,000 news feed cache entries per second. */
  workerWritesPerSec: 50_000,
  /** Assumption: fanout workers running by default. */
  defaultWorkers: 4,
  /** Assumption: burst length, the share of burst traffic that continues afterwards, and the chart span, in seconds. */
  queueBurstSeconds: 60, afterBurstShare: 0.3, queueChartSeconds: 180,
  /** Assumption: one in-memory cache node serves 100,000 operations/s. */
  cacheOpsPerNode: 100_000,
  /** Assumption: images or videos fetched per feed page view. */
  mediaObjectsPerFeedRead: 3,
  /** Book ch. 1, Figure 1-9: 40 ms from the CDN against 120 ms from the origin. */
  cdnLatencyMs: 40, originLatencyMs: 120,
  /** DAU stops for the next-scale-curve slider, in millions. Book ch. 3 p.8: "1 million users … 10 million users". */
  dauStopsM: [1, 2, 5, 10, 20, 50, 100, 200, 500],
} as const;

/** kth web server (k ≥ 3) is added once traffic passes (k − 1) servers at the target utilization. */
export const autoscaleAt = (k:number) => Math.floor((k - 1) * MODEL.rpsPerServer * MODEL.targetUtilization) + 1;

export type FeedInput = { dau:number; views:number; posts:number; friends:number; peakX:number; mediaPct:number; mediaMB:number; years:number };
export const FEED_DEFAULTS: FeedInput = { dau:CH3.newsFeedDau, views:CH3.feedViewsPerUserPerDay, posts:CH3.postsPerUserPerDay, friends:CH3.avgFriends,
  peakX:MODEL.peakFactor, mediaPct:CH3.mediaPct, mediaMB:MODEL.mediaBytes / 1e6, years:CH3.retentionYears };
/** Back-of-the-envelope sizing for the news feed (book ch. 3 p.3 step 2: check the blueprint fits the scale). */
export function feedEstimate(b:FeedInput) {
  const readAvg = b.dau * b.views / MODEL.secondsPerDay, writeAvg = b.dau * b.posts / MODEL.secondsPerDay;
  const readPeak = readAvg * b.peakX, writePeak = writeAvg * b.peakX, peak = readPeak + writePeak;
  const postsPerDay = b.dau * b.posts;
  const textPerDay = postsPerDay * (MODEL.tweetIdBytes + MODEL.tweetTextBytes);
  const mediaPerDay = postsPerDay * b.mediaPct / 100 * b.mediaMB * 1e6;
  return { readAvg, writeAvg, readPeak, writePeak, peak, servers: serversNeeded(peak), fanoutPeak: writePeak * b.friends,
    textPerDay, mediaPerDay, storageTotal: (textPerDay + mediaPerDay) * 365 * b.years,
    mediaEgressBps: readPeak * CH3.postsPerFeedPage * b.mediaPct / 100 * b.mediaMB * 1e6,
    feedCacheBytes: b.dau * CH3.feedIdsPerUser * CH3.bytesPerFeedEntry };
}
export const feedPeakRps = (dau:number) => feedEstimate({ ...FEED_DEFAULTS, dau }).peak;

/** Step 1: chance the design misses a requirement when `asked` of CH3.openQuestions were asked. */
export const reworkRisk = (asked:number) => 1 - (1 - CH3.pChangePerUnknown) ** Math.max(0, CH3.openQuestions - asked);
/** Expected minutes spent designing the right system: answer at once (Jimmy) against clarify first. */
export function clarifySeries(asked:number, session:number = CH3.sessionMinutes[0]) {
  const start = asked * CH3.minutesPerQuestion, r0 = reworkRisk(0), r = reworkRisk(asked);
  return Array.from({ length: session / 5 + 1 }, (_, k) => { const t = k * 5;
    return { t, jimmy: +(t * (1 - r0)).toFixed(1), clarify: +(Math.max(0, t - start) * (1 - r)).toFixed(1) }; });
}
/** Over-engineering: monthly upkeep compounds with the number of components. */
export const overEngSeries = () => Array.from({ length: CH3.overEngMonths / 3 + 1 }, (_, k) => { const m = k * 3;
  return { month:m, right: +(CH3.rightSizedComponents * (1 + CH3.rightSizedGrowth) ** m).toFixed(1), over: +(CH3.overEngComponents * (1 + CH3.overEngGrowth) ** m).toFixed(1) }; });
/** Feed read latency: precomputed feed (one cache read) against aggregating friends' posts on every read. */
export const feedReadSeries = () => CH3.friendSteps.map(f => ({ friends:f, pre: MODEL.baseLatencyMs + CH3.cacheReadMs, agg: Math.round(MODEL.baseLatencyMs + f * CH3.perFriendFetchMs) }));

/** Cumulative signal over deep-dive minutes for topics taken in the given order. */
export function signalCurve(order:{ minutes:number; signal:number }[], budget:number = CH3.deepDiveBudgetMin) {
  const out:number[] = []; let t = 0, acc = 0, k = 0, used = 0;
  for (t = 0; t <= budget; t++) {
    out.push(+acc.toFixed(1));
    const topic = order[k]; if (!topic) continue;
    acc += topic.signal / topic.minutes; used++;
    if (used >= topic.minutes) { k++; used = 0; }
  }
  return out;
}

/** Fanout through the message queue (book ch. 3 Figure 3-3, steps 3–5). Burst of `postsPerSec` for CH3.queueBurstSeconds, then CH3.afterBurstShare of it. */
export function fanoutQueue(postsPerSec:number, workers:number, friends:number, workersAlive:boolean) {
  const perWorker = CH3.workerWritesPerSec / Math.max(1, friends);
  const drain = workersAlive ? workers * perWorker : 0;
  const needed = Math.max(1, Math.ceil(postsPerSec / perWorker));
  const after = postsPerSec * CH3.afterBurstShare;
  const sim = (d:number) => { let depth = 0; const pts:number[] = [];
    for (let t = 0; t <= CH3.queueChartSeconds; t += 10) { pts.push(Math.round(depth)); depth = Math.max(0, depth + ((t < CH3.queueBurstSeconds ? postsPerSec : after) - d) * 10); }
    return pts; };
  const a = sim(drain), b = sim(needed * perWorker);
  const backlog = Math.max(0, postsPerSec - drain) * CH3.queueBurstSeconds, net = drain - after;
  return { perWorker, drain, needed, backlog, drainSec: backlog === 0 ? 0 : net > 0 ? backlog / net : Infinity,
    writesPerSec: postsPerSec * friends, series: a.map((v, k) => ({ t:k * 10, chosen:v, ideal:b[k] })) };
}

/** News feed retrieval (book ch. 3 Figure 3-4): database loads after the user and post caches, media after the CDN. */
export function readPath(load:number, hitPct:number, cdnPct:number, alive:(id:string) => boolean) {
  const cdnShare = alive('cdn') ? cdnPct / 100 : 0, media = load * CH3.mediaObjectsPerFeedRead;
  return { postDb: dbLoadAfterCache(load, hitPct, alive('pc')), userDb: dbLoadAfterCache(load, hitPct, alive('uc')),
    media, origin: media * (1 - cdnShare), mediaMs: Math.round(cdnShare * CH3.cdnLatencyMs + (1 - cdnShare) * CH3.originLatencyMs) };
}
export const cacheDbSeries = (hitPct:number) => Array.from({ length: 13 }, (_, k) => { const x = k * 500;
  return { load:x, none:x, cached: Math.round(x * (1 - hitPct / 100)), cap: MODEL.dbQpsPerNode }; });

/** Wrap-up: load against capacity per tier, to name the bottleneck. */
export function tierLoads(o:{ load:number; webCap:number; hitPct:number; friends:number; workers:number; alive:(id:string) => boolean }) {
  const readShare = CH3.feedViewsPerUserPerDay / (CH3.feedViewsPerUserPerDay + CH3.postsPerUserPerDay);
  const reads = o.load * readShare, writes = o.load - reads;
  return [
    { id:'web', label:'Web tier',        load:o.load,                                          cap:o.webCap, nodes:['s1','s2'] },
    { id:'fc',  label:'News feed cache', load:reads + writes * o.friends,                      cap:o.alive('fc') ? CH3.cacheOpsPerNode : 0, nodes:['fc'] },
    { id:'db',  label:'Post DB',         load:dbLoadAfterCache(reads, o.hitPct, o.alive('pc')) + writes, cap:o.alive('pdb') ? MODEL.dbQpsPerNode : 0, nodes:['pdb'] },
    { id:'fw',  label:'Fanout workers',  load:writes * o.friends,                              cap:o.alive('fw') ? o.workers * CH3.workerWritesPerSec : 0, nodes:['fw'] },
  ].map(t => ({ ...t, util: t.cap > 0 ? t.load / t.cap : Infinity }));
}

/** Next scale curve: database demand at a DAU, and what scale up or scale out needs to meet it. */
export function dbScale(dau:number, hitPct:number) {
  const f = feedEstimate({ ...FEED_DEFAULTS, dau });
  const demand = f.readPeak * (1 - hitPct / 100) + f.writePeak;
  const units = Math.max(1, Math.ceil(demand / MODEL.dbQpsPerNode));
  const up = scaleCost(units);
  return { f, demand, units, upFits: up.up !== null, upCap: Math.min(units, MODEL.maxScaleUpFactor) * MODEL.dbQpsPerNode, upCost: up.up, outCap: units * MODEL.dbQpsPerNode, outCost: up.out };
}
export const dbScaleSeries = (hitPct:number) => CH3.dauStopsM.map(m => { const d = dbScale(m * 1e6, hitPct);
  return { dau:`${m}M`, demand: Math.round(d.demand), upCap: d.upCap, outCap: d.outCap, upCost: d.upCost, outCost: d.outCost }; });

// ---------- Chapter 4: design a rate limiter ----------
// "Book ch. 4 p.N" = page N of the chapter 4 PDF; "[n]" = the chapter's reference list (p.20). Everything not cited is an assumption made for teaching.

export const CH4 = {
  /** Book ch. 4 p.3, Figure 4-3: the example API allows 2 requests per second; the client sends 3 within a second. */
  fig43Limit: 2, fig43Sent: 3,
  /** Book ch. 4 p.5, Figure 4-4: bucket capacity 4, the refiller adds 2 tokens per second. */
  fig44Size: 4, fig44RefillPerSec: 2,
  /** Book ch. 4 p.6, Figure 4-6: bucket size 4, refill 4 tokens every minute. */
  fig46Size: 4, fig46RefillPerMin: 4,
  /** Book ch. 4 p.7: 1 post per second, 150 friends per day and 5 likes per second need 3 buckets per user. */
  bucketsPerUser: 3,
  /** Book ch. 4 p.7: a global bucket when the system allows at most 10,000 requests per second. */
  globalBucketRps: 10_000,
  /** Book ch. 4 p.9, Figure 4-8: at most 3 requests per 1-second window. Arrivals per second at 1:00:00…1:00:04 are read off the figure. */
  fig48Limit: 3, fig48Arrivals: [3, 6, 4, 2, 5],
  /** Book ch. 4 p.9, Figure 4-9: 5 requests per minute; 10 pass between 2:00:30 and 2:01:30. Request times are read off the figure (seconds after 2:00:00). */
  fig49Limit: 5, fig49Times: [35, 35, 35, 48, 48, 70, 85, 85, 85, 85],
  /** Book ch. 4 pp.10–11, Figure 4-10: 2 requests per minute; requests at 1:00:01, 1:00:30, 1:00:50 and 1:01:40 (seconds after 1:00:00). */
  fig410Limit: 2, fig410Times: [1, 30, 50, 100],
  /** Book ch. 4 pp.11–12, Figure 4-11: limit 7 per minute, 5 requests in the previous minute, 3 in the current one, new request at 30% of the minute. */
  swcLimit: 7, swcPrev: 5, swcCurr: 3, swcPosPct: 30,
  /** Book ch. 4 p.12, citing Cloudflare [10]: 0.003% of 400 million requests wrongly allowed or rate limited. */
  cloudflareErrPct: 0.003, cloudflareRequests: 400e6,
  /** Book ch. 4 p.14, Lyft [12]: 5 marketing messages per day; 5 logins per minute. */
  lyftMarketingPerDay: 5, lyftLoginsPerMin: 5,
  /** Book ch. 4 p.17: Cloudflare had 194 edge servers as of May 2020 [14]. */
  cloudflareEdges: 194,
  /** Book ch. 4 p.1: Twitter allows 300 tweets per 3 hours [2]; Google Docs allows 300 reads per user per 60 seconds [3]. */
  twitterTweets: 300, twitterHours: 3, gdocsReads: 300, gdocsSeconds: 60,

  /** Assumption: the sandbox's global rule. 1,500 req/s sits below the two API servers' 2 × MODEL.rpsPerServer. */
  rate: 1500,
  /** Assumption: token bucket size, 2 seconds of the rate. */
  burst: 3000,
  /** Assumption: window length for the window algorithms, in seconds. Limit per window = rate × window. */
  windowSec: 10,
  /** Assumption: leaking bucket queue size, 2 seconds of the outflow rate. */
  queue: 3000,
  /** Assumption: simulated trace length in 1-second steps. */
  simSeconds: 60,
  /** Assumption: "Spikes" pattern multiplies traffic by 3 for 4 s at t = 20 s and 2 s at t = 44 s. */
  burstX: 3,
  /** Assumption: "Window edges" pattern: 4× traffic for 2 s either side of two window boundaries, 0.3× elsewhere (the case in Figure 4-9). */
  edgeX: 4, edgeBaseX: 0.3,
  /** Book ch. 2 Table 2-2: disk seek 10 ms. A counter kept in a disk database pays about one seek. */
  diskCounterMs: 10,
  /** Book ch. 2 Table 2-2: round trip within the same data center 0.5 ms. One Redis command (INCR, a Lua script) costs about one. */
  redisCounterMs: 0.5,
  /** Assumption: Redis commands per checked request: read + write. A Lua script [13] runs both in one round trip. */
  opsPerCheck: 2,
  /** Assumption: one Redis node serves 100,000 commands/s (the same figure as CH3.cacheOpsPerNode). */
  redisOpsPerNode: 100_000,
  /** Book ch. 2 Table 2-2: send a packet CA → Netherlands → CA, 150 ms. A limiter in one far data center. */
  farRttMs: 150,
  /** Assumption: round trip to an edge location near the user. */
  edgeRttMs: 10,
  /** Assumption: Redis key plus per-entry overhead, in bytes. */
  keyBytes: 50,
  /** Assumption: one stored number (counter, token count, epoch timestamp) is 8 bytes. */
  valueBytes: 8,
  /** Assumption: the "why" stage. Bots come from 5 clients; the per-client rule is 20 req/s; normal users stay under it. */
  botClients: 5, perClientRps: 20,
  /** Assumption: 10% of admitted requests call a paid third-party API (check credit, make a payment), at $0.001 per call. */
  paidCallShare: 0.1, pricePerCallUsd: 0.001,
  /** Assumption: a soft limit lets traffic exceed the threshold by 20% for at most 5 seconds. */
  softOverPct: 20, softSeconds: 5,
  /** Assumption: a throttled client sees Retry-After = 20 s; a naive client retries every second, a backoff client waits 1, 2, 4, 8… s. */
  retryAfterSec: 20, clientSeconds: 40,
} as const;

export type Algo = 'token' | 'leaky' | 'fixed' | 'log' | 'counter';
export const ALGOS: { id:Algo; name:string }[] = [
  { id:'token', name:'Token bucket' }, { id:'leaky', name:'Leaking bucket' }, { id:'fixed', name:'Fixed window counter' },
  { id:'log', name:'Sliding window log' }, { id:'counter', name:'Sliding window counter' },
];
export type Pattern = 'steady' | 'burst' | 'edge';
export type RLRule = { rate:number; burst:number; windowSec:number; queue:number };
export const RL_DEFAULTS: RLRule = { rate:CH4.rate, burst:CH4.burst, windowSec:CH4.windowSec, queue:CH4.queue };

const clamp = (v:number, lo:number, hi:number) => Math.max(lo, Math.min(hi, v));

/** Offered requests in each 1-second step. `load` is the base rate (req/s) from the traffic slider. */
export function trafficTrace(load:number, pattern:Pattern, windowSec:number, seconds:number = CH4.simSeconds) {
  const edges = [Math.ceil(15 / windowSec) * windowSec, Math.ceil(40 / windowSec) * windowSec];
  return Array.from({ length: seconds }, (_, t) => {
    if (pattern === 'steady') return load;
    if (pattern === 'burst') return (t >= 20 && t < 24) || (t >= 44 && t < 46) ? load * CH4.burstX : load;
    return edges.some(b => t >= b - 2 && t < b + 2) ? load * CH4.edgeX : load * CH4.edgeBaseX;
  });
}

export type SimRow = { t:number; offered:number; admitted:number; rejected:number; level:number };
/**
 * Fluid simulation of the five algorithms (book ch. 4 pp.4–12), one step per second. Requests inside a step are spread evenly.
 * token:   admit up to tokens + rate; refill at `rate`, capped at `burst` (Figures 4-4 to 4-6).
 * leaky:   join a FIFO queue of size `queue` if there is room; the queue drains at `rate` (Figure 4-7).
 * fixed:   one counter per window of `windowSec`; drop once it reaches rate × window (Figures 4-8, 4-9).
 * log:     the book's version: every timestamp is logged, rejected ones included; accept while the log holds ≤ limit (Figure 4-10).
 * counter: current window + previous window × overlap with the rolling window (Figure 4-11).
 */
export function simulate(algo:Algo, r:RLRule, offered:number[]) {
  const W = r.windowSec, L = r.rate * W; const rows:SimRow[] = [];
  let tokens = r.burst, queue = 0, count = 0, prev = 0, waitWeighted = 0, processed = 0, peakMem = 0;
  offered.forEach((o, t) => {
    let a = 0, rej = 0, level = 0;
    if (algo === 'token') {
      a = Math.min(o, tokens + r.rate); tokens = Math.min(r.burst, tokens + r.rate - a); rej = o - a; level = tokens; peakMem = 2;
    } else if (algo === 'leaky') {
      const accepted = Math.min(o, r.queue + r.rate - queue); rej = o - accepted; queue += accepted;
      a = Math.min(queue, r.rate); queue -= a;
      waitWeighted += a * (queue / Math.max(r.rate, 1)); processed += a; level = queue; peakMem = Math.max(peakMem, queue + a);
    } else if (algo === 'fixed') {
      if (t % W === 0) count = 0;
      a = clamp(L - count, 0, o); count += a; rej = o - a; level = count; peakMem = 1;
    } else if (algo === 'log') {
      const before = offered.slice(Math.max(0, t - W + 1), t).reduce((s, x) => s + x, 0);
      a = clamp(L - before, 0, o); rej = o - a; level = before + o; peakMem = Math.max(peakMem, level);
    } else {
      if (t % W === 0) { prev = t >= W ? count : 0; count = 0; }
      const overlap = 1 - (t % W) / W;
      a = clamp(L - (count + prev * overlap), 0, o); count += a; rej = o - a; level = count + prev * overlap; peakMem = 2;
    }
    rows.push({ t, offered:o, admitted:a, rejected:rej, level });
  });
  const sum = (k:keyof SimRow) => rows.reduce((s, x) => s + x[k], 0);
  let maxWindow = 0;
  for (let t = 0; t < rows.length; t++) maxWindow = Math.max(maxWindow, rows.slice(Math.max(0, t - W + 1), t + 1).reduce((s, x) => s + x.admitted, 0));
  const off = sum('offered');
  return { rows, limit:L, offeredAvg: off / rows.length, admittedAvg: sum('admitted') / rows.length, rejectedPct: off > 0 ? sum('rejected') / off * 100 : 0,
    peak: Math.max(...rows.map(x => x.admitted)), maxWindow, windowRatio: L > 0 ? maxWindow / L : 0,
    waitMs: processed > 0 ? waitWeighted / processed * 1000 : 0, memItems: peakMem };
}
/** Bytes one client's limiter state takes in Redis at its peak. */
export const stateBytes = (items:number) => CH4.keyBytes + items * CH4.valueBytes;

/** Figure 4-8: each 1-second window lets the first `limit` requests through and rate limits the rest. */
export const fixedWindowBars = (arrivals:readonly number[], limit:number) => arrivals.map((n, k) => ({ sec:k, ok:Math.min(n, limit), limited:Math.max(0, n - limit) }));

/** Steady state of a global limit: what reaches the servers. */
export const admittedSteady = (load:number, rate:number, limiterOn:boolean) => limiterOn ? Math.min(load, rate) : load;

/** Fixed-window demo (Figure 4-3 and the 429 headers). Returns the response and new state. */
export type DemoReq = { t:number; ok:boolean; remaining:number; retryAfter:number };
export function fixedWindowSend(reqs:DemoReq[], t:number, limit:number, windowSec:number):DemoReq {
  const start = Math.floor(t / windowSec) * windowSec;
  const used = reqs.filter(q => q.ok && q.t >= start && q.t < start + windowSec).length;
  const ok = used < limit;
  return { t, ok, remaining: Math.max(0, limit - used - (ok ? 1 : 0)), retryAfter: ok ? 0 : Math.ceil(start + windowSec - t) };
}

/** Token bucket demo with interval refill (Figure 4-6: 4 tokens added every full minute, capped at the size). */
export type TBState = { clock:number; tokens:number; log:{ t:number; ok:boolean }[] };
export const tbStart = (size:number):TBState => ({ clock:0, tokens:size, log:[] });
export function tbWait(s:TBState, sec:number, size:number, perMin:number):TBState {
  const refills = Math.floor((s.clock + sec) / 60) - Math.floor(s.clock / 60);
  return { ...s, clock:s.clock + sec, tokens: Math.min(size, s.tokens + refills * perMin) };
}
export function tbSend(s:TBState, k:number):TBState {
  let tokens = s.tokens; const log = [...s.log];
  for (let j = 0; j < k; j++) { const ok = tokens >= 1; if (ok) tokens -= 1; log.push({ t:s.clock, ok }); }
  return { ...s, tokens, log };
}

/** Sliding window log walk-through (Figure 4-10). Entries older than t − window are removed; a rejected timestamp stays. */
export function slidingLogSteps(times:readonly number[], limit:number, windowSec = 60) {
  let log:number[] = [];
  return times.map(t => {
    const removed = log.filter(x => x <= t - windowSec); log = log.filter(x => x > t - windowSec); log.push(t);
    return { t, removed, log:[...log], ok: log.length <= limit };
  });
}
/** Sliding window counter estimate (book ch. 4 p.12): current + previous × overlap of the rolling window with the previous window. */
export function swcEstimate(curr:number, prev:number, posPct:number, limit:number, round:'down'|'up') {
  const raw = curr + prev * (1 - posPct / 100); const rounded = round === 'down' ? Math.floor(raw) : Math.ceil(raw);
  return { raw, rounded, ok: rounded < limit };
}
/** Requests inside any 1-minute rolling window starting `start` seconds after 2:00:00 (Figure 4-9). */
export const inRolling = (times:readonly number[], start:number, len = 60) => times.filter(x => x >= start && x < start + len).length;

/** Counter store latency (book ch. 4 p.12: disk is slow, in-memory cache is fast). Store modeled as one more queue. */
export function counterMs(load:number, store:'db'|'redis') {
  const base = store === 'db' ? CH4.diskCounterMs : CH4.redisCounterMs;
  const cap = store === 'db' ? MODEL.dbQpsPerNode : CH4.redisOpsPerNode;
  return latencyMs(load * CH4.opsPerCheck, cap, base);
}
/** Response time against offered load: every request is checked against the store; the API servers see at most `rate`. */
export const storeSeries = (apiCap:number, rate:number, max:number) => Array.from({ length: 13 }, (_, k) => { const x = Math.round(k * max / 12); const api = latencyMs(Math.min(x, rate), apiCap);
  return { load:x, db: roundMs(api + counterMs(x, 'db')), redis: roundMs(api + counterMs(x, 'redis')) }; });

/** Back-of-the-envelope memory and Redis size for the limiter state. `limit` = requests allowed per window per rule. */
export function rlMemory(users:number, rules:number, limit:number, peakRps:number) {
  const per:Record<Algo, number> = { token: stateBytes(2), leaky: stateBytes(limit), fixed: stateBytes(1), log: stateBytes(limit), counter: stateBytes(2) };
  const keys = users * rules; const ops = peakRps * CH4.opsPerCheck;
  const opsNodes = Math.max(1, Math.ceil(ops / CH4.redisOpsPerNode));
  return { keys, ops, opsNodes, rows: ALGOS.map(a => { const bytes = keys * per[a.id];
    return { ...a, perKey: per[a.id], bytes, memNodes: Math.max(1, Math.ceil(bytes / (MODEL.cacheServerGB * 1e9))) }; }) };
}

/** Race condition (Figure 4-14). λ = requests/s on one counter key. */
export function raceModel(keyRps:number, mode:'naive'|'lock'|'lua') {
  const gapMs = CH4.opsPerCheck * CH4.redisCounterMs; // read, then write: two round trips
  if (mode === 'naive') return { wrongPct: (1 - Math.exp(-keyRps * gapMs / 1000)) * 100, addedMs: gapMs };
  if (mode === 'lock') return { wrongPct: 0, addedMs: latencyMs(keyRps, 1000 / gapMs, gapMs) }; // one holder at a time: capacity 1000 / gap per key
  return { wrongPct: 0, addedMs: CH4.redisCounterMs };
}
export const RACE_STEPS = [10, 50, 100, 200, 400, 600, 800, 900, 1000, 1500];
export const raceSeries = () => RACE_STEPS.map(k => ({ rps:k, naive: +raceModel(k, 'naive').wrongPct.toFixed(2), lock: roundMs(raceModel(k, 'lock').addedMs), lua: raceModel(k, 'lua').addedMs }));

/** Synchronization (Figures 4-15, 4-16). A client sends `x` × its limit, spread round-robin over `n` limiters. Returns what it gets, in multiples of the limit. */
export function syncModel(n:number, x:number, mode:'none'|'sticky'|'central') {
  const got = mode === 'none' ? Math.min(x, n) : Math.min(x, 1);
  return { got, overPct: Math.max(0, got - 1) * 100, remapPct: mode === 'sticky' ? n / (n + 1) * 100 : 0, addedMs: mode === 'central' ? CH4.redisCounterMs : 0 };
}
/** Eventual consistency across edge locations (book ch. 4 pp.17–18). Each of `e` edges admits on its own between syncs. */
export const edgeOverPct = (e:number, lagMs:number, windowSec:number) => (e - 1) * Math.min(lagMs, windowSec * 1000) / (windowSec * 1000) * 100;

/** Client retry behaviour after a 429 (book ch. 4 p.19). Cumulative requests sent; the limit resets at CH4.retryAfterSec. */
export function retrySeries() {
  const backoffAt = [0]; for (let d = 1; backoffAt[backoffAt.length - 1] + d <= CH4.clientSeconds; d *= 2) backoffAt.push(backoffAt[backoffAt.length - 1] + d);
  const firstOk = (at:number[]) => at.find(x => x >= CH4.retryAfterSec) ?? Infinity;
  const imm = Array.from({ length: CH4.retryAfterSec + 1 }, (_, k) => k); // every second until it succeeds
  const honor = [0, CH4.retryAfterSec];
  const cum = (at:number[], t:number) => at.filter(x => x <= t).length;
  return { series: Array.from({ length: CH4.clientSeconds + 1 }, (_, t) => ({ t, immediate:cum(imm, t), backoff:cum(backoffAt.filter(x => x <= firstOk(backoffAt)), t), honor:cum(honor, t) })),
    wasted: { immediate: imm.length - 1, backoff: backoffAt.filter(x => x < CH4.retryAfterSec).length, honor: 1 },
    successAt: { immediate: CH4.retryAfterSec, backoff: firstOk(backoffAt), honor: CH4.retryAfterSec } };
}

// ---------- Chapter 6: design a key-value store ----------
// "Book ch. 6 p.N" = page N of the chapter 6 PDF. [n] = the chapter's reference list (book ch. 6 p.23):
// [4] Dynamo paper, [7] Merkle tree, [8] Cassandra architecture, [9] SSTable, [10] Bloom filter.
// Latency figures reuse chapter 2's Table 2-2 (2010 column) through LATENCY_OPS, so both chapters agree.

const opMs = (id:string, year:2010|2020 = 2010) => op(id, year) / 1e6;

export const CH6 = {
  /** Book ch. 6 p.2: every key-value pair is under 10 KB. */
  maxPairKB: 10,
  /** Assumption: average pair size for estimates, in KB (inside the book's 10 KB cap). */
  pairKB: 1,
  /** Book ch. 6 p.7, Figure 6-4: eight servers s0…s7. Also the cluster size behind capacity in every cluster stage. */
  ringServers: 8,
  /** Book ch. 6 p.8, Figure 6-5: N = 3. Book p.10: "usually N = 3, W = R = 2". Dynamo [4] §6 names (N, R, W) = (3, 2, 2) as its common setting. */
  n: 3, w: 2, r: 2,
  /** Assumption: one storage node handles 10,000 replica operations per second. */
  nodeOpsPerSec: 10_000,
  /** Assumption: 80% of client requests are get, 20% put. */
  readShare: 0.8,
  /** Book ch. 2 Table 2-2: round trip within the same data center, 0.5 ms. Paid client → coordinator and coordinator → replica. */
  dcRoundTripMs: opMs('dc'),
  /** Assumption: replica response times are exponential with this mean (ms). The coordinator waits for the W-th or R-th fastest. */
  replicaMeanMs: 4,
  /** Assumption: mean delay (ms) before an asynchronous update reaches a replica that did not acknowledge it. */
  replicationLagMs: 50,
  /** Assumption: virtual nodes per server when the ring stage opens (1 = the plain ring of Figure 6-4). */
  vnodes: 1,
  /** Dynamo [4] §4.4: the clock is truncated when it reaches a threshold of 10 (node, counter) pairs. */
  vclockMaxPairs: 10,
  /** Assumption: one vector clock entry = 8-byte server id + 8-byte counter. */
  vclockEntryBytes: 16,
  /** Dynamo [4] §4.8.1: every second each node gossips with a peer chosen at random. */
  gossipIntervalSec: 1,
  /** Assumption: peers each node gossips to per round. */
  gossipFanout: 2,
  /** Assumption: a heartbeat that has not increased for 10 s makes its node suspect. Book ch. 6 p.14: "predefined periods". */
  failTimeoutSec: 10,
  /** Book ch. 6 p.14, Figure 6-11: s0's membership list, members 0–4. Member 5 (10230) is an assumption: s5 is on the ring but not in the table. */
  heartbeats: [10232, 10224, 9908, 10237, 10234, 10230],
  /** Book ch. 6 p.16: key space 1–12 split into four buckets. */
  merkleKeys: 12, merkleBuckets: 4,
  /** Book ch. 6 p.17: one million buckets per one billion keys, so 1,000 keys per bucket. */
  realKeys: 1e9, realBuckets: 1e6,
  /** Assumption: hinted writes a stand-in node replays per second when the owner returns. */
  handoffPerSec: 5000,
  /** Assumption: memory cache (memtable) flush threshold, MB. */
  memtableMB: 64,
  /** Book ch. 2 Table 2-2 (2010): disk seek, 10 ms. */
  diskSeekMs: opMs('seek'),
  /** Book ch. 2 Table 2-2 (2010): read 1 MB sequentially from disk in 30 ms, about 33 MB/s. Sequential writes are assumed the same speed. */
  diskSeqMBps: 1000 / opMs('disk1mb'),
  /** Book ch. 2 Table 2-2: main memory reference, 100 ns. */
  memRefMs: opMs('mem'),
  /** Book ch. 2 Table 2-2 (2010): compress 1 KB with Zippy, 10 µs. Used as the cost to decompress one value. */
  zippyMs: opMs('zippy'),
  /** Book ch. 6 Figure 6-19: six SSTables on disk. */
  sstables: 6,
  /** Bloom filter [10]: 10 bits per key with the optimal k = (m/n)·ln 2 ≈ 7 hash functions gives about 0.8% false positives. */
  bloomBitsPerKey: 10, bloomHashes: 7,
  /** Assumption: share of reads answered by the memory cache on the read path. */
  memHitPct: 50,
  /** Assumption: 80% of reads go to the hottest MODEL.cacheHotFraction (20%) of data. */
  hotReadShare: 0.8,
  /** Assumption: RAM of the single server, GB. */
  serverRamGB: 256,
  /** Book ch. 2 Table 2-2: packet CA → Netherlands → CA, 150 ms. Used as the cross-data-center round trip. */
  crossDcMs: opMs('cann'),
  /** Assumption: partition timeline for the CP-against-AP chart, seconds (start, end, chart length). */
  partitionFrom: 10, partitionTo: 40, partitionChart: 60,
} as const;

// ---- Hashing and the ring (book ch. 6 pp.7–8) ----

/** 32-bit FNV-1a with the murmur3 finalizer, so similar names ("s1", "s2") land far apart on the ring. */
export function hash32(s:string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
export const hashHex = (s:string) => hash32(s).toString(16).toUpperCase().padStart(8, '0');
export const RING_SIZE = 2 ** 32;
export type Token = { pos:number; server:string };
/** Each server gets round(vnodes × weight) tokens. Token 0 hashes the server name, so with 1 virtual node the ring is the plain one of Figure 6-4. */
export function buildRing(servers:{ id:string; weight?:number }[], vnodes:number):Token[] {
  const t:Token[] = [];
  for (const s of servers) { const k = Math.max(1, Math.round(vnodes * (s.weight ?? 1))); for (let j = 0; j < k; j++) t.push({ pos:hash32(j === 0 ? s.id : `${s.id}#${j}`), server:s.id }); }
  return t.sort((a, b) => a.pos - b.pos);
}
/** Index of the first token at or clockwise after position h. */
export function ringIndex(ring:Token[], h:number) {
  let lo = 0, hi = ring.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (ring[mid].pos < h) lo = mid + 1; else hi = mid; }
  return lo % Math.max(1, ring.length);
}
/** Book p.8: walk clockwise from the key and keep the first n distinct physical servers. `raw` is the first n tokens, duplicates included. */
export function preferenceList(ring:Token[], h:number, n:number) {
  const start = ringIndex(ring, h), servers:string[] = [], raw:string[] = [];
  for (let k = 0; k < ring.length && servers.length < n; k++) { const s = ring[(start + k) % ring.length].server; if (raw.length < n) raw.push(s); if (!servers.includes(s)) servers.push(s); }
  return { servers, raw };
}
/** Exact share of the hash space each server owns: the arc from the previous token up to each of its tokens. */
export function ringShares(ring:Token[]) {
  const out:Record<string, number> = {};
  ring.forEach((t, k) => { const arc = ring.length === 1 ? RING_SIZE : (t.pos - ring[(k - 1 + ring.length) % ring.length].pos + RING_SIZE) % RING_SIZE; out[t.server] = (out[t.server] ?? 0) + arc / RING_SIZE; });
  return out;
}
/** A ring saturates when its busiest server does: capacity = min over servers of cap ÷ share. */
export const ringCapacity = (shares:Record<string, number>, capOf:(id:string) => number) =>
  Math.min(...Object.entries(shares).map(([id, s]) => s > 0 ? capOf(id) / s : Infinity));
/** Share of keys that move when a server joins m equal servers: hash mod n moves m/(m+1), consistent hashing 1/(m+1). */
export const movedModN = (m:number) => m / (m + 1);
export const movedRing = (m:number) => 1 / (m + 1);

// ---- Quorum consensus (book ch. 6 pp.9–10) ----

export const choose = (n:number, k:number) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
/** Expected k-th fastest of n exponential replies with the given mean: mean × Σ 1/(n − i), i = 0…k−1. */
export const orderStatMs = (n:number, k:number, mean:number = CH6.replicaMeanMs) => {
  if (k < 1 || k > n) return Infinity; let s = 0; for (let i = 0; i < k; i++) s += 1 / (n - i); return mean * s;
};
/** Replica operations per client request: a put goes to all N replicas (Figure 6-6); a get asks R. */
export const replicaOps = (n:number, r:number, readShare:number = CH6.readShare) => readShare * r + (1 - readShare) * n;
/** Client requests/s a cluster of `nodes` serves. */
export const kvCapacity = (nodes:number, n:number, r:number, readShare:number = CH6.readShare) => Math.max(0, nodes) * CH6.nodeOpsPerSec / replicaOps(n, r, readShare);
/** Chance a read of R random replicas misses all W replicas that hold the latest write (before async propagation): C(N−W, R) ÷ C(N, R). Zero when W + R > N. */
export const staleReadProb = (n:number, w:number, r:number) => choose(n - w, r) / choose(n, r);
/** Same chance t ms after the write, while the other N − W replicas catch up with exponential lag. */
export function staleAfterMs(t:number, n:number, w:number, r:number, lag:number = CH6.replicationLagMs) {
  const m = n - w, q = 1 - Math.exp(-t / lag); let p = 0;
  for (let k = 0; k <= m; k++) p += choose(m, k) * q ** k * (1 - q) ** (m - k) * choose(m - k, r) / choose(n, r);
  return p;
}
/** Coordinator view of one quorum setting. `answering` = nodes able to reply: up replicas (strict) or up replicas plus stand-ins (sloppy), at most N. */
export function quorum(o:{ n:number; w:number; r:number; answering:number; readShare?:number }) {
  const rs = o.readShare ?? CH6.readShare, a = Math.min(o.n, o.answering), hop = 2 * CH6.dcRoundTripMs;
  const writeOk = a >= o.w, readOk = a >= o.r;
  const writeMs = writeOk ? hop + orderStatMs(a, o.w) : Infinity, readMs = readOk ? hop + orderStatMs(a, o.r) : Infinity;
  const baseMs = writeOk && readOk ? rs * readMs + (1 - rs) * writeMs : writeOk ? writeMs : readOk ? readMs : hop;
  return { writeOk, readOk, writeMs, readMs, baseMs, strong: o.w + o.r > o.n, stale: staleReadProb(o.n, o.w, o.r) };
}
/** Chance fewer than k of n independent nodes are up (each up with probability p), summed directly so tiny values keep precision. */
export function failBelow(n:number, k:number, p:number) { let f = 0; for (let j = 0; j < Math.min(k, n + 1); j++) f += choose(n, j) * p ** j * (1 - p) ** (n - j); return k > n ? 1 : f; }
/** Number of nines for a failure probability, capped at 15 (float precision). */
export const ninesOf = (fail:number) => fail <= 0 ? 15 : Math.min(15, -Math.log10(fail));
/** Unavailable minutes per year for a failure probability. */
export const minutesPerYear = (fail:number) => fail * MODEL.daysPerYear * 24 * 60;

/** CP against AP during a partition of one replica of three (book ch. 6 pp.5–6, Figure 6-3). */
export const partitionSeries = () => Array.from({ length: CH6.partitionChart / 5 + 1 }, (_, k) => { const t = k * 5, cut = t >= CH6.partitionFrom && t < CH6.partitionTo;
  return { t, cp: cut ? 0 : 100, ap: 100, stale: cut ? Math.round(100 / 3) : 0 }; });

// ---- Vector clocks (book ch. 6 pp.12–13) ----

export type VClock = Record<string, number>;
/** Book p.12: increment vi if [Si, vi] exists, otherwise create [Si, 1]. */
export const vcBump = (c:VClock, s:string):VClock => ({ ...c, [s]:(c[s] ?? 0) + 1 });
export const vcMerge = (a:VClock, b:VClock):VClock => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = Math.max(o[k] ?? 0, v); return o; };
/** Book p.13: X is an ancestor of Y if every counter in Y ≥ the one in X; siblings (conflict) if each has a counter larger than the other's. */
export function vcCompare(a:VClock, b:VClock):'equal'|'ancestor'|'descendant'|'conflict' {
  let le = true, ge = true;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k] ?? 0, y = b[k] ?? 0; if (x > y) le = false; if (x < y) ge = false; }
  return le && ge ? 'equal' : le ? 'ancestor' : ge ? 'descendant' : 'conflict';
}
export const vcText = (c:VClock) => Object.entries(c).filter(([, v]) => v > 0).map(([k, v]) => `[${k}, ${v}]`).join(', ') || '(empty)';
/** Clock size for a value written through `writers` distinct servers, optionally truncated. */
export const vcBytes = (writers:number, max?:number) => Math.min(writers, max ?? Infinity) * CH6.vclockEntryBytes;

// ---- Gossip (book ch. 6 pp.13–15) ----

/** Messages per heartbeat round. All-to-all: every node to every other node (Figure 6-10). Gossip: every node to f random peers. */
export const allToAllMessages = (m:number) => m * (m - 1);
export const gossipMessages = (m:number, f:number = CH6.gossipFanout) => m * Math.min(f, m - 1);
/** Approximate rounds until news reaches every node when each informed node tells f peers per round: log base (1 + f) of m. */
export const gossipRounds = (m:number, f:number = CH6.gossipFanout) => Math.max(1, Math.ceil(Math.log(m) / Math.log(1 + f)));

// ---- Merkle trees (book ch. 6 pp.16–17) ----

/** Four-digit hash, like the book's figures (their numbers are illustrations; these are computed). */
export const hash4 = (s:string) => hash32(s) % 10000;
/** Builds a Merkle tree over keys 1…values.length split into `buckets` (book p.16 steps 1–4). values[i] = null means key i+1 is absent. */
export function merkle(values:(string|null)[], buckets:number) {
  const per = Math.ceil(values.length / buckets);
  const leaves = Array.from({ length: buckets }, (_, b) => values.slice(b * per, b * per + per).map((v, j) => ({ key:b * per + j + 1, hash: v === null ? null : hash4(`${b * per + j + 1}:${v}`) })));
  const levels:number[][] = [leaves.map(l => hash4(l.map(x => x.hash ?? '-').join('|')))];
  while (levels[0].length > 1) { const below = levels[0], up:number[] = []; for (let k = 0; k < below.length; k += 2) up.push(hash4(`${below[k]}|${below[k + 1] ?? ''}`)); levels.unshift(up); }
  return { leaves, levels };
}
/** Top-down comparison (book p.17). Returns mismatched node indexes per level, hash comparisons made, and buckets to sync. */
export function merkleDiff(a:number[][], b:number[][]) {
  const bad:number[][] = a.map(() => []); let compares = 0; let frontier = [0];
  for (let lv = 0; lv < a.length; lv++) {
    const next:number[] = [];
    for (const i of frontier) { compares++; if (a[lv][i] !== b[lv][i]) { bad[lv].push(i); next.push(2 * i, 2 * i + 1); } }
    frontier = next.filter(i => lv + 1 < a.length && i < a[lv + 1].length);
  }
  return { bad, compares, buckets: bad[a.length - 1] };
}
/** Expected data moved when d random keys differ: buckets touched = B × (1 − (1 − 1/B)^d), each sent whole. */
export function merkleSync(keys:number, buckets:number, diffs:number, pairBytes:number) {
  const touched = diffs <= 0 ? 0 : buckets * -Math.expm1(diffs * Math.log1p(-1 / buckets));
  return { touched, perBucket: keys / buckets, bytes: touched * keys / buckets * pairBytes, fullBytes: keys * pairBytes, depth: Math.ceil(Math.log2(buckets)) };
}

// ---- Storage engine: write path and read path (book ch. 6 pp.19–21) ----

/** Write path (Figure 6-19): append to the commit log, insert into the memory cache, flush to an SSTable when full. In-place updates seek first. */
export function writePath(o:{ writesPerSec:number; pairKB:number; memtableMB:number }) {
  const bytes = o.pairKB * 1000, seqBps = CH6.diskSeqMBps * 1e6;
  const lsmDiskMs = 2 * bytes / seqBps * 1000;                  // written twice, both sequential: commit log, then the SSTable flush
  const inPlaceDiskMs = CH6.diskSeekMs + bytes / seqBps * 1000;  // seek to the row, then write it
  const flushSec = o.writesPerSec > 0 ? o.memtableMB * 1e6 / (o.writesPerSec * bytes) : Infinity;
  return { lsmDiskMs, inPlaceDiskMs, cap: Math.min(CH6.nodeOpsPerSec, 1000 / lsmDiskMs), inPlaceCap: 1000 / inPlaceDiskMs, flushSec,
    sstablesPerHour: isFinite(flushSec) ? 3600 / flushSec : 0, baseMs: CH6.dcRoundTripMs + bytes / seqBps * 1000 + CH6.memRefMs };
}
export const WRITE_RATE_STOPS = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
export const writeDiskSeries = (pairKB:number) => { const w = writePath({ writesPerSec:1, pairKB, memtableMB:CH6.memtableMB });
  return WRITE_RATE_STOPS.map(x => ({ rate:fmtInt(x), lsm: +Math.min(300, x * w.lsmDiskMs / 10).toFixed(1), inPlace: +Math.min(300, x * w.inPlaceDiskMs / 10).toFixed(1) })); };

/** Bloom filter false-positive rate [10]: (1 − e^(−k/b))^k with b bits per key and k hash functions. */
export const bloomFp = (bitsPerKey:number, k:number) => (1 - Math.exp(-k / bitsPerKey)) ** k;
export const bloomOptimalK = (bitsPerKey:number) => Math.max(1, Math.round(bitsPerKey * Math.LN2));
/** SSTables read from disk to find a key held by one of s tables (newest first, any table equally likely). Without a filter: (s + 1) ÷ 2. With one: 1 + fp × (s − 1) ÷ 2. */
export const diskReadsPerLookup = (s:number, fp:number|null) => fp === null ? (s + 1) / 2 : 1 + fp * (s - 1) / 2;
/** Read path (Figures 6-20, 6-21): memory cache first, then the Bloom filter, then SSTables on disk. Capacity is bound by disk seeks. */
export function readPath6(o:{ sstables:number; bloom:boolean; bits:number; k:number; memHitPct:number }) {
  const hit = o.memHitPct / 100, fp = o.bloom ? bloomFp(o.bits, o.k) : null, reads = diskReadsPerLookup(o.sstables, fp);
  const diskMs = (1 - hit) * reads * CH6.diskSeekMs;
  return { hit, fp, reads, diskMs, cap: Math.min(CH6.nodeOpsPerSec, diskMs > 0 ? 1000 / diskMs : Infinity), baseMs: CH6.dcRoundTripMs + hit * CH6.memRefMs + diskMs };
}
export const readDiskSeries = (bits:number, k:number) => Array.from({ length: 12 }, (_, j) => { const s = j + 1;
  return { s, without: +diskReadsPerLookup(s, null).toFixed(2), with: +diskReadsPerLookup(s, bloomFp(bits, k)).toFixed(2) }; });

/** Single server (book ch. 6 p.3): a hash table in memory, optionally compressed, optionally only the hot data in memory. */
export function singleServer(o:{ dataGB:number; compress:boolean; tiered:boolean }) {
  const stored = o.dataGB / (o.compress ? MODEL.compressionRatio : 1);
  const ramNeed = o.tiered ? stored * MODEL.cacheHotFraction : stored, fits = ramNeed <= CH6.serverRamGB;
  const diskShare = o.tiered ? 1 - CH6.hotReadShare : 0, diskMs = diskShare * CH6.diskSeekMs;
  const serviceMs = (1 - diskShare) * CH6.memRefMs + diskMs + (o.compress ? CH6.zippyMs : 0);
  return { stored, ramNeed, fits, diskShare, diskMs, cap: Math.min(CH6.nodeOpsPerSec, diskMs > 0 ? 1000 / diskMs : Infinity), baseMs: CH6.dcRoundTripMs + serviceMs };
}
export const singleRamSeries = () => [64, 128, 256, 512, 1024, 2048, 4096].map(gb => ({ data:gb < 1000 ? `${gb} GB` : `${gb / 1024} TB`,
  plain: singleServer({ dataGB:gb, compress:false, tiered:false }).ramNeed, both: singleServer({ dataGB:gb, compress:true, tiered:true }).ramNeed, ram: CH6.serverRamGB }));

/** Back-of-the-envelope sizing for a key-value cluster. Reads use a majority quorum R = ⌊N/2⌋ + 1. */
export type KvEstInput = { keysB:number; pairKB:number; n:number; readK:number; writeK:number; diskTB:number; ramGB:number };
export const KV_EST_DEFAULTS: KvEstInput = { keysB:1, pairKB:CH6.pairKB, n:CH6.n, readK:40, writeK:10, diskTB:MODEL.shardStorageTB, ramGB:CH6.serverRamGB };
export function kvEstimate(x:KvEstInput) {
  const raw = x.keysB * 1e9 * x.pairKB * 1e3, replicated = raw * x.n, r = Math.floor(x.n / 2) + 1;
  const clientQps = (x.readK + x.writeK) * 1e3, replicaOpsPerSec = x.readK * 1e3 * r + x.writeK * 1e3 * x.n;
  const byStorage = Math.ceil(replicated / (x.diskTB * 1e12 * MODEL.targetUtilization));
  const byOps = Math.ceil(replicaOpsPerSec / (CH6.nodeOpsPerSec * MODEL.targetUtilization));
  const byRam = Math.ceil(replicated / (x.ramGB * 1e9));
  return { raw, replicated, r, clientQps, replicaOpsPerSec, byStorage, byOps, byRam, nodes: Math.max(x.n, byStorage, byOps),
    readShare: clientQps > 0 ? x.readK * 1e3 / clientQps : CH6.readShare, writeBps: x.writeK * 1e3 * x.pairKB * 1e3 * x.n };
}

/** Multiple data centers (book ch. 6 pp.8, 17): every put lands N copies in each data center; gets are served locally. */
export function multiDc(o:{ dcs:number; aliveDcs:number; n:number; r:number; sync:boolean }) {
  const q = quorum({ n:o.n, w:Math.floor(o.n / 2) + 1, r:o.r, answering:o.n });
  const cap = o.aliveDcs * CH6.ringServers * CH6.nodeOpsPerSec / (CH6.readShare * o.r + (1 - CH6.readShare) * o.n * o.dcs);
  const fail = failBelow(o.dcs, 1, MODEL.slaAvailability);
  const crossMs = o.sync && o.dcs > 1 ? CH6.crossDcMs : 0;
  return { cap, fail, writeMs: q.writeMs + crossMs, lagMs: o.dcs > 1 && !o.sync ? CH6.crossDcMs / 2 : 0,
    baseMs: CH6.readShare * q.readMs + (1 - CH6.readShare) * (q.writeMs + crossMs) };
}
export const dcSeries = (n:number) => [1, 2, 3, 4, 5].map(d => ({ dcs:d, nines: +ninesOf(failBelow(d, 1, MODEL.slaAvailability)).toFixed(1),
  syncMs: +multiDc({ dcs:d, aliveDcs:d, n, r:Math.floor(n / 2) + 1, sync:true }).writeMs.toFixed(1), asyncMs: +multiDc({ dcs:d, aliveDcs:d, n, r:Math.floor(n / 2) + 1, sync:false }).writeMs.toFixed(1) }));

/** Chance every replica of a key is unreachable. Nodes and data centers are each up with MODEL.slaAvailability.
 *  Same data center: the data center must be up and at least one replica in it. Distinct data centers: each replica needs its own data center up. */
export function replicaFail(n:number, spread:boolean, a:number = MODEL.slaAvailability) {
  return spread ? (1 - a * a) ** n : 1 - a * (1 - (1 - a) ** n);
}
/** Chance another write to the same key lands inside one replication window: 1 − e^(−rate × lag) for Poisson writes. */
export const conflictProb = (writesPerSec:number, lagMs:number) => -Math.expm1(-writesPerSec * lagMs / 1000);

// ---------- Chapter 7: a unique ID generator in distributed systems ----------
// "Book ch. 7 p.N" = page N of the chapter 7 PDF. [1]–[4] = the chapter's reference list (book ch. 7 p.9):
// [1] Wikipedia, Universally unique identifier; [2] Flickr, Ticket Servers; [3] Twitter, Announcing Snowflake; [4] Wikipedia, Network Time Protocol.

export const CH7 = {
  /** Book ch. 7 p.2: "generate 10,000 IDs per second". */
  targetIdsPerSec: 10_000,
  /** Book ch. 7 p.5, Figure 7-5: 1 + 41 + 5 + 5 + 12 = 64 bits. */
  signBits: 1, timestampBits: 41, datacenterBits: 5, machineBits: 5, sequenceBits: 12,
  /** Book ch. 7 p.5: Twitter snowflake default epoch, Nov 04 2010 01:42:54 UTC. */
  twitterEpochMs: 1288834974657,
  /** Assumption: an example custom epoch close to today (Jan 01 2026 00:00:00 UTC), for book ch. 7 p.7's "custom epoch". */
  customEpochMs: 1767225600000,
  /** Book ch. 7 p.6, Figure 7-7: timestamp bits 00100010101001011010011011000101101011000 = 297616116568, datacenter 01010 = 10, machine 01100 = 12, sequence 0. */
  figTimestamp: 297616116568, figDatacenter: 10, figMachine: 12, figSequence: 0,
  /** Book ch. 7 p.1, Figure 7-1: example user_id values. */
  figIds: ['1227238262110117894', '1241107244890099715', '1243643959492173824', '1247686501489692673', '1567981766075453440'],
  /** Book ch. 7 p.3: example UUID. */
  exampleUuid: '09c93e62-50b4-468d-bf8a-c07e1040bfb2',
  /** Book ch. 7 p.3. */
  uuidBits: 128,
  /** [1]: a version 4 UUID fixes 6 of its 128 bits (version and variant), leaving 122 random bits. */
  uuidRandomBits: 122,
  /** Book ch. 7 p.3, quoting [1]: 1 billion UUIDs every second for about 100 years → 50% chance of one duplicate. */
  uuidQuoteRate: 1e9, uuidQuoteYears: 100,
  /** Assumption: one MySQL auto_increment insert per ID, at the house database figure MODEL.dbQpsPerNode. Flickr [2] publishes no throughput. */
  autoIncPerSec: MODEL.dbQpsPerNode,
  /** Assumption: generating a v4 UUID in process takes about 1 µs, so one web server can make 1,000,000 per second. */
  uuidPerSecPerServer: 1_000_000,
  /** Assumption: unloaded time to get an ID from a database: one round trip in the data center (0.5 ms, book ch. 2 Table 2-2) plus about 0.5 ms for the insert. */
  dbIdMs: 1,
  /** Assumption: generating an ID inside the web server process, upper bound. */
  localIdMs: 0.1,
  /** Assumption: one round trip to a snowflake service in the same data center: 0.5 ms (book ch. 2 Table 2-2). */
  snowflakeMs: 0.5,
  /** Assumption: Flickr [2] runs exactly two ticket servers, one for odd IDs and one for even IDs. */
  flickrTicketServers: 2,
  /** [4]: NTP can achieve better than 1 ms accuracy on a local network (tens of ms over the public internet). */
  ntpLanMs: 1,
  /** Assumption: a free-running quartz clock drifts about 50 parts per million (≈ 4.3 s per day). */
  driftPpm: 50,
  /** Book ch. 7 p.7: the 69-year figure divides by 365-day years. */
  bookDaysPerYear: 365,
} as const;

// Snowflake bit arithmetic. BigInt keeps all 64 bits exact (Number is exact only to 2^53).
const big = (v:number) => BigInt(Math.floor(v));
const MASK = (bits:number) => (BigInt(1) << BigInt(bits)) - BigInt(1);
export type SnowLayout = { ts:number; dc:number; machine:number; seq:number };
export const SNOW_LAYOUT: SnowLayout = { ts:CH7.timestampBits, dc:CH7.datacenterBits, machine:CH7.machineBits, seq:CH7.sequenceBits };
export type SnowParts = { ts:number; dc:number; machine:number; seq:number };
/** ID = timestamp << (dc + machine + seq) | dc << (machine + seq) | machine << seq | seq. `ts` is ms since the epoch. */
export function snowCompose(p:SnowParts, L:SnowLayout = SNOW_LAYOUT) {
  return (big(p.ts) << BigInt(L.dc + L.machine + L.seq)) | (big(p.dc) << BigInt(L.machine + L.seq)) | (big(p.machine) << BigInt(L.seq)) | big(p.seq);
}
export function snowDecode(id:bigint, epochMs:number = CH7.twitterEpochMs, L:SnowLayout = SNOW_LAYOUT) {
  const seq = Number(id & MASK(L.seq)), machine = Number((id >> BigInt(L.seq)) & MASK(L.machine));
  const dc = Number((id >> BigInt(L.seq + L.machine)) & MASK(L.dc)), ts = Number((id >> BigInt(L.seq + L.machine + L.dc)) & MASK(L.ts));
  const bin = id.toString(2).padStart(64, '0');
  const cut = [1, 1 + L.ts, 1 + L.ts + L.dc, 1 + L.ts + L.dc + L.machine];
  return { sign: Number(id >> BigInt(63)), ts, dc, machine, seq, ms: ts + epochMs,
    bits: { sign: bin.slice(0, cut[0]), ts: bin.slice(cut[0], cut[1]), dc: bin.slice(cut[1], cut[2]), machine: bin.slice(cut[2], cut[3]), seq: bin.slice(cut[3]) } };
}
/** A decimal string that fits a signed 64-bit integer, or null. */
export function parseId(text:string) {
  const t = text.trim(); if (!/^\d{1,19}$/.test(t)) return null;
  const v = BigInt(t); return v < (BigInt(1) << BigInt(63)) ? v : null;
}
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const p2 = (v:number) => String(v).padStart(2, '0');
/** "Apr 09 2020 16:51:31 UTC", as Figure 7-7 writes it. Deterministic: no local time zone. */
export function fmtUtc(ms:number) { const d = new Date(ms);
  return `${MON[d.getUTCMonth()]} ${p2(d.getUTCDate())} ${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} UTC`; }
/** Largest timestamp a field of `bits` bits holds, in ms: 2^bits − 1. */
export const maxTimestampMs = (bits:number) => 2 ** bits - 1;
/** Lifetime of a timestamp field in years, with the book's 365-day year (41 bits → 69.7). */
export const timestampYears = (bits:number) => maxTimestampMs(bits) / 1000 / 3600 / 24 / CH7.bookDaysPerYear;
export const overflowMs = (epochMs:number, bits:number) => epochMs + maxTimestampMs(bits);
/** One machine's ceiling: 2^seqBits IDs per ms. 12 bits → 4,096 per ms = 4,096,000 per second. */
export const snowPerMachinePerSec = (seqBits:number = CH7.sequenceBits) => 2 ** seqBits * 1000;
/** Section length tuning (book ch. 7 p.8): 63 usable bits shared by timestamp, node (datacenter + machine) and sequence. */
export function layoutStats(seqBits:number, nodeBits:number) {
  const tsBits = 63 - seqBits - nodeBits, machines = 2 ** nodeBits, perMachine = snowPerMachinePerSec(seqBits);
  return { tsBits, years: timestampYears(tsBits), machines, perMachine, total: machines * perMachine };
}
export const tuningSeries = (nodeBits:number) => Array.from({ length: 17 }, (_, k) => { const s = layoutStats(k + 4, nodeBits);
  return { seq: k + 4, years: +s.years.toPrecision(3), perMachine: s.perMachine }; });

/** Birthday bound for v4 UUIDs: P(at least one duplicate among n) = 1 − e^(−n² / 2·2^122). */
export const uuidDupP = (n:number) => -Math.expm1(-(n * n) / (2 * 2 ** CH7.uuidRandomBits));
/** UUIDs needed for a 50% chance of a duplicate: √(2·ln 2·2^122) ≈ 2.71 × 10^18. */
export const uuid50Count = () => Math.sqrt(2 * Math.LN2 * 2 ** CH7.uuidRandomBits);
const secPerYear = () => MODEL.secondsPerDay * MODEL.daysPerYear;
export const uuidYearsTo50 = (ratePerSec:number) => uuid50Count() / ratePerSec / secPerYear();
export const uuidSeries = (ratePerSec:number) => Array.from({ length: 21 }, (_, k) => { const y = k * 10;
  return { years: y, quote: +(uuidDupP(CH7.uuidQuoteRate * y * secPerYear()) * 100).toFixed(2), yours: +(uuidDupP(ratePerSec * y * secPerYear()) * 100).toFixed(2) }; });

/** Multi-master (book ch. 7 Figure 7-2): server i of k issues i, i + k, i + 2k … IDs after t seconds at `rate` per second. */
export const multiMasterId = (i:number, k:number, rate:number, t:number) => i + k * Math.max(0, Math.floor(rate * t) - 1);
/** IDs per server over 10 s when `share`% of traffic goes to MySQL 1 and the rest to MySQL 2 (k = 2). */
export const multiMasterSeries = (load:number, share:number) => Array.from({ length: 11 }, (_, t) => ({
  t, m1: multiMasterId(1, 2, load * share / 100, t), m2: multiMasterId(2, 2, load * (100 - share) / 100, t) }));
/** How many seconds earlier MySQL 1 issued an ID equal to the one MySQL 2 issues at time t. */
export const multiMasterLagSec = (share:number, t:number) => share <= 50 ? 0 : t * (1 - (100 - share) / share);
/**
 * Changing k on live multi-master servers. Each of k servers has issued `issued` IDs, which together cover 1 … k·issued.
 * After reconfiguring to k2, MySQL's auto_increment continues at the smallest value above the server's current maximum
 * with value ≡ offset (mod k2). A brand-new server's table is empty and starts at its offset. Collisions = values already issued.
 */
export function multiMasterResize(k:number, issued:number, k2:number, show:number) {
  const used = k * issued;
  return Array.from({ length: k2 }, (_, j) => { const i = j + 1; const max = i <= k ? i + (issued - 1) * k : 0;
    let v = max + 1; while ((v - i) % k2 !== 0) v++;
    const next = Array.from({ length: show }, (_, s) => v + s * k2);
    return { server: i, isNew: i > k, next, clash: next.filter(x => x <= used) };
  });
}

/** Expected duplicate IDs per ms when two machines share one machine ID and each gets Poisson(λ) requests per ms: E[min(A, B)], capped by the sequence. */
export function dupPerMs(lambda:number, seqBits:number = CH7.sequenceBits) {
  const cap = 2 ** seqBits; if (lambda <= 0) return 0;
  if (lambda > 50) return Math.min(cap, lambda - Math.sqrt(lambda / Math.PI)); // normal approximation: E[min of two] = μ − σ/√π
  let pk = Math.exp(-lambda), cdf = pk, sum = 0;
  for (let k = 1; k <= cap; k++) { const tail = 1 - cdf; if (tail < 1e-12) break; sum += tail * tail; pk *= lambda / k; cdf += pk; }
  return sum;
}
export const dupSeries = (maxLoad:number, machines = 2) => Array.from({ length: 13 }, (_, k) => { const load = Math.round(maxLoad * k / 12);
  return { load, unique: 0, shared: Math.round(dupPerMs(load / machines / 1000) * 1000) }; });

/** One machine's sequence at a steady request rate (book ch. 7 p.7). Past 2^seqBits in a ms, requests wait for the next ms. */
export function sequenceStats(loadPerSec:number, seqBits:number = CH7.sequenceBits) {
  const cap = 2 ** seqBits, perMs = loadPerSec / 1000;
  return { cap, perMs, usedPerMs: Math.min(perMs, cap), issuedPerSec: Math.min(loadPerSec, cap * 1000), waitingPerSec: Math.max(0, loadPerSec - cap * 1000) };
}
export const sequenceSeries = (seqBits:number = CH7.sequenceBits) => { const cap = 2 ** seqBits;
  return Array.from({ length: 9 }, (_, k) => { const r = k * cap / 4; return { perMs: r, requested: r, issued: Math.min(r, cap) }; }); };

/** Worst-case skew between two machines (ms): each drifts CH7.driftPpm in opposite directions; NTP bounds each within CH7.ntpLanMs. */
export const skewMs = (hours:number, ntp:boolean) => ntp ? 2 * CH7.ntpLanMs : 2 * CH7.driftPpm * 1e-6 * hours * 3600 * 1000;
export const skewSeries = () => Array.from({ length: 13 }, (_, k) => { const h = k * 2; return { h, free: Math.round(skewMs(h, false)), ntp: skewMs(h, true) }; });

/** Modeled ID capacity against node count, per option (book ch. 7 Step 2). A ticket server stays one central database. */
export const optionCapacitySeries = () => Array.from({ length: 8 }, (_, k) => { const n = k + 1;
  return { n, ticket: CH7.autoIncPerSec, multi: n * CH7.autoIncPerSec, uuid: n * CH7.uuidPerSecPerServer, snow: n * snowPerMachinePerSec() }; });
/** Seconds of downtime per year: one central server against n independent generators, each at MODEL.slaAvailability. */
export const haSeries = () => Array.from({ length: 6 }, (_, k) => { const n = k + 1;
  return { n, central: downtime(MODEL.slaAvailability).perYearSec, spread: haDowntimeSec(n) }; });
/** Seconds per year when all n generators are down at once: (1 − a)^n × a year. Computed directly so tiny values do not round to 0. */
export function haDowntimeSec(n:number) { return n <= 0 ? secPerYear() : (1 - MODEL.slaAvailability) ** n * secPerYear(); }

// ---------- Chapter 5: consistent hashing ----------
// "Book ch. 5 p.N" = page N of the chapter 5 PDF. [2] = Tom White, "Consistent Hashing" (2007), [3] = the Dynamo paper (2007), both cited by the book.

export const CH5 = {
  /** Book ch. 5 p.5: SHA-1 output space runs from 0 to 2^160 − 1. */
  hashBits: 160,
  /** Assumption: the sandbox places points by the first 32 bits of SHA-1 (2^32 positions). Collisions are negligible for a few thousand points. */
  ringBits: 32,
  /** Book ch. 5 p.2, Table 5-1: hash values of key0 … key7. */
  bookHashes: [18358617, 26143584, 18131146, 35863496, 34085809, 27581703, 38164978, 22530351],
  /** Book ch. 5 p.2: four cache servers. */
  bookServers: 4,
  /** [2]: "storing 10,000 objects in 10 caches". */
  sampleKeys: 10_000, sampleServers: 10,
  /** Book ch. 5 p.12, from [2]: standard deviation about 10% of the mean with 100 virtual nodes, 5% with 200. */
  bookStdDev: [{ v:100, pct:10 }, { v:200, pct:5 }],
  /** Virtual-node counts on the balance chart ([2] plots replicas on a log scale). */
  vnodeSteps: [1, 2, 5, 10, 20, 50, 100, 200, 500],
  /** Assumption: the balance chart averages this many independent rings (servers renamed per run), as one run of 10,000 keys is noisy. */
  balanceTrials: 8,
  /** Book ch. 5 p.12: "one or two hundred virtual nodes". Default used where the chapter has moved past the basic ring. */
  defaultVnodes: 100,
  /** Assumption: one ring entry costs 32 bytes (4-byte position, 8-byte server reference, sorted-structure overhead). */
  ringEntryBytes: 32,
  /** Pool sizes on the remap chart. */
  remapServers: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  /** Book ch. 5 p.15: hotspot example. */
  celebKeys: ['Katy Perry', 'Justin Bieber', 'Lady Gaga'],
  /** [3] Dynamo: each key is stored on N distinct successors clockwise; (N, R, W) = (3, 2, 2) is its common configuration. */
  replicas: 3,
  /** Assumption: 100 MB/s copy rate into one server (a 1 Gbps link at about 80%). */
  linkMBps: 100,
  /** Assumption: defaults for the rebalancing estimate: 100 million cached keys of 1 KB each. */
  estKeysM: 100, estValueKB: 1,
} as const;

const memo = <T,>(cache:Map<string, T>, key:string, f:() => T): T => { let v = cache.get(key); if (v === undefined) { v = f(); cache.set(key, v); } return v; };

/** First 32 bits of SHA-1 as an unsigned integer. */
export const sha32 = (s:string) => parseInt(sha1(s).slice(0, 8), 16);
/** Position on the ring as a fraction of the hash space, [0, 1), clockwise from x0. */
export const ringPos = (s:string) => sha32(s) / 2 ** CH5.ringBits;

export type RingPoint = { at:number; server:string; label:string };
export const sortRing = (pts:RingPoint[]) => [...pts].sort((a, b) => a.at - b.at || a.label.localeCompare(b.label));
/** Server ids hashed onto the ring: virtual node i of a server is SHA-1 of "<name>#<i>" ([2] hashes the node name plus a numeric suffix). */
export function hashedRing(ids:string[], vnodes:number, name:(id:string) => string): RingPoint[] {
  return sortRing(ids.flatMap(id => Array.from({ length: vnodes }, (_, i) => ({ at: ringPos(`${name(id)}#${i}`), server:id, label: vnodes === 1 ? id : `${id}_${i}` }))));
}
/** Index of the first point at or after `at`, wrapping to the first point ([2]: tailMap, else firstKey). Binary search. -1 on an empty ring. */
export function ownerIndex(ring:RingPoint[], at:number) {
  if (!ring.length) return -1;
  let lo = 0, hi = ring.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ring[m].at < at) lo = m + 1; else hi = m; }
  return lo === ring.length ? 0 : lo;
}
export const ownerOf = (ring:RingPoint[], at:number) => ring[ownerIndex(ring, at)]?.server;
/** Arc each point owns: from the previous point (exclusive) to itself (inclusive). A lone point owns the whole ring. */
export const ringArcs = (ring:RingPoint[]) => ring.map((p, i) => ({ ...p, from: i === 0 ? ring[ring.length - 1].at : ring[i - 1].at }));
/** Share of the hash space per server. With uniformly hashed keys this is also its expected share of keys and requests. */
export function arcShares(ring:RingPoint[]) {
  const out:Record<string, number> = {};
  ringArcs(ring).forEach(a => { const len = ring.length === 1 ? 1 : (a.at - a.from + 1) % 1; out[a.server] = (out[a.server] ?? 0) + len; });
  return out;
}
/** Load L sends L × share to each server, so the cluster overloads once the busiest server does: capacity = min(cap ÷ share). Equal shares give the plain sum. */
export function effectiveCapacity(fractions:Record<string, number>, capOf:(id:string) => number = () => MODEL.rpsPerServer) {
  let c = Infinity;
  for (const [id, f] of Object.entries(fractions)) if (f > 0) c = Math.min(c, capOf(id) / f);
  return isFinite(c) ? c : 0;
}
/** Population standard deviation of per-server counts, as a percentage of the mean ([2]'s measure). */
export function spread(counts:number[]) {
  const mean = counts.reduce((a, b) => a + b, 0) / Math.max(1, counts.length);
  const sd = Math.sqrt(counts.reduce((a, c) => a + (c - mean) ** 2, 0) / Math.max(1, counts.length));
  return { mean, sd, sdPct: mean ? sd / mean * 100 : 0, maxOverMean: mean ? Math.max(...counts) / mean : 0 };
}

const sampleCache = new Map<string, { h:number; at:number }[]>();
/** CH5.sampleKeys keys named key0 … key9999, hashed once. */
export const sampleKeys = () => memo(sampleCache, 'k', () => Array.from({ length: CH5.sampleKeys }, (_, i) => { const h = sha32(`key${i}`); return { h, at: h / 2 ** CH5.ringBits }; }));
export function keyCounts(ring:RingPoint[], ids:string[]) {
  const c:Record<string, number> = Object.fromEntries(ids.map(id => [id, 0]));
  for (const k of sampleKeys()) { const o = ownerOf(ring, k.at); if (o !== undefined) c[o]++; }
  return c;
}
/** Sampled keys whose position lies in the arc (from, to]. */
export const keysInArc = (from:number, to:number) => sampleKeys().filter(k => from < to ? k.at > from && k.at <= to : k.at > from || k.at <= to).length;

/** Name hashed for server id "s3": "server 3" (book p.5: servers are hashed by IP or name). */
export const serverName = (id:string) => `server ${id.replace(/^s/, '')}`;
const sIds = (n:number) => Array.from({ length: n }, (_, i) => `s${i}`);
/** Binary-search steps to find a key's server among m ring points. */
export const searchSteps = (m:number) => Math.ceil(Math.log2(Math.max(2, m)));
/** Share of sampled keys whose server differs between two rings. */
export function sampleMoved(before:RingPoint[], after:RingPoint[]) {
  let moved = 0; for (const k of sampleKeys()) if (ownerOf(before, k.at) !== ownerOf(after, k.at)) moved++;
  return moved / CH5.sampleKeys;
}
/** Arcs (from, to] whose owner differs between two rings: the "affected range" of book pp.12–13. Adjacent arcs with the same move are merged. */
export function changedArcs(before:RingPoint[], after:RingPoint[]) {
  const cuts = [...new Set([...before, ...after].map(p => p.at))].sort((a, b) => a - b);
  const out:{ from:number; to:number; was:string; now:string }[] = [];
  cuts.forEach((to, i) => {
    const from = i === 0 ? cuts[cuts.length - 1] : cuts[i - 1];
    const was = ownerOf(before, to), now = ownerOf(after, to);
    if (was === undefined || now === undefined || was === now) return;
    const last = out[out.length - 1];
    if (last && last.to === from && last.was === was && last.now === now) last.to = to; else out.push({ from, to, was, now });
  });
  if (out.length > 1) { const a = out[0], z = out[out.length - 1]; if (z.to === a.from && z.was === a.was && z.now === a.now) { a.from = z.from; out.pop(); } }
  return out;
}

/** Modulo hashing: the server index of hash h once only the servers in `alive` remain, re-indexed in order (book Figure 5-2). */
export const moduloServer = (h:number, alive:number[]) => alive.length ? alive[h % alive.length] : -1;
/** Share of keys whose server changes when a pool of n goes to `alive` (indexes kept), or to n + 1 servers when `alive` is null. */
export function moduloMoved(hashes:number[], n:number, alive:number[]|null) {
  let moved = 0;
  for (const h of hashes) { const after = alive ? moduloServer(h, alive) : h % (n + 1); if (after !== h % n) moved++; }
  return moved / Math.max(1, hashes.length);
}
/** Consistent hashing with v virtual nodes: share of sampled keys that move when the servers in `removed` leave, or server n joins when `removed` is null. */
export function ringMoved(n:number, vnodes:number, removed:string[]|null) {
  const before = hashedRing(sIds(n), vnodes, serverName);
  return sampleMoved(before, removed ? before.filter(p => !removed.includes(p.server)) : hashedRing(sIds(n + 1), vnodes, serverName));
}
const sIx = (n:number) => Array.from({ length: n }, (_, i) => i);
const remapCache = new Map<string, { n:number; modulo:number; ring:number; ideal:number }[]>();
/** Percent of 10,000 sampled keys remapped by one change, for each pool size: modulo against a consistent hash ring with CH5.defaultVnodes. */
export const remapSeries = (change:'add'|'remove') => memo(remapCache, change, () => CH5.remapServers.map(n => ({ n,
  modulo: +(moduloMoved(sampleKeys().map(k => k.h), n, change === 'remove' ? sIx(n).filter(i => i !== 1) : null) * 100).toFixed(1),
  ring: +(ringMoved(n, CH5.defaultVnodes, change === 'remove' ? ['s1'] : null) * 100).toFixed(1),
  ideal: +(100 / (change === 'add' ? n + 1 : n)).toFixed(1) })));
/** A cache-miss storm: every remapped key misses once on its new server, so the database sees load × (1 − hit × (1 − moved)). */
export const dbAfterRemap = (load:number, hitPct:number, moved:number) => load * (1 - hitPct / 100 * (1 - moved));

const balCache = new Map<string, ReturnType<typeof balanceCalc>>();
function balanceCalc(n:number, v:number, dead:string[], trial:number) {
  const ids = sIds(n).filter(id => !dead.includes(id));
  const name = trial === 0 ? serverName : (id:string) => `${serverName(id)}/run ${trial}`;
  const ring = hashedRing(ids, v, name); const counts = keyCounts(ring, ids); const shares = arcShares(ring);
  return { ids, ring, counts, shares, ...spread(ids.map(id => counts[id])), effCap: effectiveCapacity(shares), memBytes: ring.length * CH5.ringEntryBytes };
}
/** [2]'s experiment: n servers with v virtual nodes each, CH5.sampleKeys keys. Run 0 is the ring drawn in the sandbox. */
export const balance = (n:number, v:number, dead:string[] = [], trial = 0) => memo(balCache, `${n}|${v}|${dead.join()}|${trial}`, () => balanceCalc(n, v, dead, trial));
/** Expected spread: a server's share of the ring is Beta(v, (n − 1)·v), so (sd ÷ mean)² = (n − 1)/(n·v + 1) (about 1/v); counting k keys adds (n − 1)/k. */
export const theorySdPct = (n:number, v:number, k:number = CH5.sampleKeys) => 100 * Math.sqrt((n - 1) / (n * v + 1) + (n - 1) / k);
const bsCache = new Map<string, { v:string; sd:number; theory:number; memKB:number; book:number|null }[]>();
/** Spread (mean of CH5.balanceTrials rings) and ring memory for each virtual-node count. */
export const balanceSeries = (n:number, dead:string[] = []) => memo(bsCache, `${n}|${dead.join()}`, () => CH5.vnodeSteps.map(v => {
  const alive = n - dead.length; let sd = 0;
  for (let t = 0; t < CH5.balanceTrials; t++) sd += balance(n, v, dead, t).sdPct;
  return { v:String(v), sd: +(sd / CH5.balanceTrials).toFixed(1), theory: +theorySdPct(alive, v).toFixed(1), memKB: +(alive * v * CH5.ringEntryBytes / 1000).toFixed(1),
    book: CH5.bookStdDev.find(x => x.v === v)?.pct ?? null }; }));

export type RebalanceInput = { keysM:number; valueKB:number; servers:number; vnodes:number; linkMBps:number };
export const REBALANCE_DEFAULTS: RebalanceInput = { keysM:CH5.estKeysM, valueKB:CH5.estValueKB, servers:CH5.sampleServers, vnodes:CH5.defaultVnodes, linkMBps:CH5.linkMBps };
/** Cost of adding or removing one server. Consistent hashing moves about k/n keys (book p.5, quoting Wikipedia); modulo hashing moves about k·n/(n+1) on add and k·(n−1)/n on remove. */
export function rebalance(r:RebalanceInput) {
  const k = r.keysM * 1e6, n = r.servers, bytes = r.valueKB * 1000, rate = r.linkMBps * 1e6;
  const ringAdd = k / (n + 1), modAdd = k * n / (n + 1), ringRemove = k / n, modRemove = k * (n - 1) / n;
  return { k, perServerBytes: k * bytes / n, ringAdd, modAdd, ringRemove, modRemove,
    ringAddBytes: ringAdd * bytes, modAddBytes: modAdd * bytes,
    /** The new server receives all moved keys through its own link. */
    ringAddSec: ringAdd * bytes / rate,
    /** Every server receives about 1/(n+1) of the moved keys, in parallel. */
    modAddSec: modAdd * bytes / (n + 1) / rate,
    ringBytes: n * r.vnodes * CH5.ringEntryBytes, lookupSteps: searchSteps(n * r.vnodes), expSdPct: theorySdPct(n, r.vnodes, k) };
}
export const rebalanceSeries = (r:RebalanceInput) => [2, 4, 6, 8, 10, 15, 20, 30, 40, 50].map(n => { const x = rebalance({ ...r, servers:n });
  return { n, ring: Math.round(x.ringAdd / 1e6 * 10) / 10, modulo: Math.round(x.modAdd / 1e6 * 10) / 10 }; });

/** Hotspot: celebPct% of traffic goes to the three celebrity keys, the rest spreads by ring share. With `replicate`, a hot key's reads spread over its CH5.replicas distinct clockwise successors ([3]). */
export function hotspot(n:number, v:number, celebPct:number, replicate:boolean, dead:string[] = []) {
  const ids = sIds(n).filter(id => !dead.includes(id));
  const ring = hashedRing(ids, v, serverName); const shares = arcShares(ring);
  const base:Record<string, number> = Object.fromEntries(ids.map(id => [id, (shares[id] ?? 0) * (1 - celebPct / 100)]));
  const frac:Record<string, number> = { ...base };
  const celebs = CH5.celebKeys.map(name => {
    const at = ringPos(name), i = ownerIndex(ring, at); const owners:string[] = [];
    for (let j = 0; i >= 0 && j < ring.length && owners.length < (replicate ? CH5.replicas : 1); j++) { const s = ring[(i + j) % ring.length].server; if (!owners.includes(s)) owners.push(s); }
    owners.forEach(o => { frac[o] += celebPct / 100 / CH5.celebKeys.length / owners.length; });
    return { name, at, owners };
  });
  return { ids, ring, base, frac, celebs, effCap: effectiveCapacity(frac) };
}

// ---------- Chapter 8: design a URL shortener ----------
// "Book ch. 8 p.N" = page N of the chapter 8 PDF. [1] = A RESTful Tutorial (restapitutorial.com), [2] = Wikipedia, "Bloom filter" (book ch. 8 p.13).

export const CH8 = {
  /** Book ch. 8 p.2: 100 million URLs are generated per day. */
  urlsPerDay: 100e6,
  /** Book ch. 8 p.2: reads to writes assumed at 10:1. */
  readsPerWrite: 10,
  /** Book ch. 8 p.2: the service runs for 10 years. */
  years: 10,
  /** Book ch. 8 p.2: the record count multiplies by 365 days per year. */
  daysPerYear: 365,
  /** Book ch. 8 p.2: average URL length is 100 (bytes, one byte per ASCII character, book ch. 2 p.2). */
  urlBytes: 100,
  /** Book ch. 8 p.2, rounded as printed: 100 million ÷ 24 ÷ 3,600 = 1,157.4 → 1,160 writes/s, × 10 = 11,600 reads/s. */
  bookWriteQps: 1160, bookReadQps: 11600,
  /** Book ch. 8 p.2: 100 million × 365 × 10 = 365 billion records. */
  bookRecords: 365e9,
  /** Book ch. 8 p.2 prints 365 TB by multiplying by 10 years a second time. 365 billion records × 100 bytes = 36.5 TB. */
  bookStorageTB: 365,
  /** Book ch. 8 pp.2, 8: [0-9, a-z, A-Z]. A digit's value is its position: 0-0 … 9-9, 10-a … 35-z, 36-A … 61-Z. */
  alphabet: '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
  /** Book ch. 8 p.7: the smallest n with 62^n ≥ 365 billion. */
  hashLen: 7,
  /** Book ch. 8 p.2: the interviewer's example. */
  exampleLong: 'https://www.systeminterview.com/q=chatsystem&c=loggedin&v=v3&l=long', exampleShort: 'y7keocwj',
  /** Book ch. 8 p.3, Figure 8-1. */
  fig1Short: 'qtj5opu', fig1Long: 'https://www.amazon.com/dp/B017V4NTFA?pLink=63eaef76-979c-4d&ref=adblp13nvvxx_0_2_im',
  /** Book ch. 8 p.7, Table 8-2: the URL and the values as printed. The printed SHA-1 has 39 hex digits; the real 40-digit digest has one more "f" ("…ccbefbfcaf…"). */
  wikiUrl: 'https://en.wikipedia.org/wiki/Systems_design',
  table82: { crc32: '5cb54054', md5: '5a62509a84df9ee03fe1230b9df8b84e', sha1: '0eeae7916c06853901d9ccbefbcaf4de57ed85b' },
  /** Book ch. 8 p.8, Figure 8-6: 11157 → 2TX. */
  base62Example: 11157,
  /** Book ch. 8 p.10, Table 8-4: ID 2009215674938 → zn9edcu. */
  bookId: 2009215674938,
  /** Assumption: the "predefined string" Figure 8-5 appends on each collision. The book does not name one. */
  predefined: '#',
  /** Assumption: unloaded work inside a web server per request, in ms. */
  webMs: 1,
  /** Book ch. 2 Table 2-2: a round trip within the same data center, 0.5 ms. Used for a cache read. */
  cacheReadMs: op('dc', 2010) / 1e6,
  /** Book ch. 2 Table 2-2: a round trip (0.5 ms) plus a disk seek (10 ms), for a database read or write that misses memory. */
  dbOpMs: (op('dc', 2010) + op('seek', 2010)) / 1e6,
  /** Assumption: each browser follows the same short URL 3 times on average. With a 301, only the first reaches the servers. */
  repeatVisits: 3,
  /** Assumption: 80% of redirects hit the cache, chapter 1's default hit rate. */
  hitPct: 80,
  /** [2]: 10 bits per element with the optimal k = 7 give about a 0.8% false positive rate. */
  bloomBitsPerKey: 10,
  /** Assumption: URLs preloaded into the sandbox's small database for the Figure 8-5 demo. */
  demoRecords: 120,
  /** Assumption: each IP address may send 10 URL shortening requests per second. */
  perIpPerSec: 10,
  /** Assumption: abusive traffic comes from 20 IP addresses. */
  attackIps: 20,
  /** Assumption: one analytics worker aggregates 2,000 click events per second with batched writes. */
  eventsPerWorker: 2000,
  /** Assumption: web servers per autoscaling group in the scaling stage. */
  serversPerGroup: 6,
} as const;

/** Web servers for the book's read rate at the target utilization: ⌈11,600 ÷ (1,000 × 0.7)⌉ = 17. */
export const CH8_WEB_SERVERS = serversNeeded(CH8.bookReadQps);
export const CH8_WEB_CAP = CH8_WEB_SERVERS * MODEL.rpsPerServer;
export const CH8_SPACE = 62 ** CH8.hashLen;

// ---- Back-of-the-envelope estimate (book ch. 8 p.2) ----
export type UrlEstInput = { perDayM:number; ratio:number; years:number; urlBytes:number };
export const URL_EST_DEFAULTS: UrlEstInput = { perDayM: CH8.urlsPerDay / 1e6, ratio: CH8.readsPerWrite, years: CH8.years, urlBytes: CH8.urlBytes };
/** Smallest n with base^n ≥ records. */
export function minLength(records:number, base:number = 62) { let n = 1; while (base ** n < records && n < 40) n++; return n; }
export function urlEstimate(x:UrlEstInput) {
  const perDay = x.perDayM * 1e6, writeQps = perDay / MODEL.secondsPerDay, readQps = writeQps * x.ratio;
  const records = perDay * CH8.daysPerYear * x.years, bytes = records * x.urlBytes;
  return { writeQps, readQps, records, bytes, bookBytes: bytes * x.years, len: minLength(records), webServers: serversNeeded(readQps) };
}
/** Records stored after each year, against what 6 and 7 base 62 characters can hold. */
export const recordsSeries = (x:UrlEstInput) => Array.from({ length: Math.max(x.years, 10) + 1 }, (_, y) => ({ year: y,
  records: y === 0 ? null : urlEstimate({ ...x, years: y }).records, n6: 62 ** 6, n7: 62 ** 7 }));
/** Data size by year against one server's RAM and one database node's comfortable disk size (book ch. 8 p.6: memory is limited and expensive). */
export const dataSizeSeries = (x:UrlEstInput = URL_EST_DEFAULTS) => Array.from({ length: x.years }, (_, k) => ({ year: k + 1,
  dataTB: +(urlEstimate({ ...x, years: k + 1 }).bytes / 1e12).toFixed(2), ramTB: MODEL.cacheServerGB / 1000, diskTB: MODEL.shardStorageTB }));
/** Table 8-1 for 1 … 8 characters, plus hex for contrast. */
export const lengthSeries = () => Array.from({ length: 8 }, (_, k) => ({ n: k + 1, b62: 62 ** (k + 1), b36: 36 ** (k + 1), b16: 16 ** (k + 1) }));

// ---- Base 62 (book ch. 8 pp.8–9) ----
const B62 = BigInt(62);
export function toBase62(v:bigint|number): string {
  let n = typeof v === 'bigint' ? v : BigInt(Math.floor(v)); if (n <= BigInt(0)) return '0';
  let s = ''; while (n > BigInt(0)) { s = CH8.alphabet[Number(n % B62)] + s; n /= B62; } return s;
}
export function fromBase62(s:string): bigint|null {
  if (!/^[0-9a-zA-Z]{1,12}$/.test(s)) return null;
  let n = BigInt(0); for (const ch of s) n = n * B62 + BigInt(CH8.alphabet.indexOf(ch)); return n;
}
/** Figure 8-6: repeated division by 62. Each row: the number, its quotient, the remainder and its character. */
export function base62Steps(v:bigint) {
  const rows:{ n:bigint; q:bigint; r:number; ch:string }[] = []; let n = v;
  do { const q = n / B62, r = Number(n % B62); rows.push({ n, q, r, ch: CH8.alphabet[r] }); n = q; } while (n > BigInt(0));
  return rows;
}
/** Short URL length against URLs created: base 62 of an ID counting up from 1, against a fixed 7-character hash (Table 8-3). */
export const lengthGrowthSeries = () => Array.from({ length: 21 }, (_, k) => { const n = 10 ** (k * 0.75);
  return { label: n < 1e3 ? fmt(n, 0) : n < 1e6 ? `${fmt(n / 1e3, 0)}k` : n < 1e9 ? `${fmt(n / 1e6, 0)}M` : n < 1e12 ? `${fmt(n / 1e9, 0)}B` : `${fmt(n / 1e12, 0)}T`,
    b62: toBase62(Math.floor(n)).length, hash: CH8.hashLen }; });

// ---- Hash + collision resolution (book ch. 8 pp.7–8, Figure 8-5) ----
export type HashAlgo = 'crc32'|'md5'|'sha1';
export const urlHashHex = (algo:HashAlgo, s:string) => algo === 'crc32' ? crc32(s) : algo === 'md5' ? md5(s) : sha1(s);
export const demoUrl = (i:number) => `https://example.com/article/${i}`;
export type Attempt = { input:string; hash:string; short:string; taken:string|null };
/** Figure 8-5: hash, take the first `len` characters, check the database; on a collision append the predefined string and repeat. */
export function hashInsert(db:Map<string, string>, url:string, algo:HashAlgo, len:number, maxTries = 64) {
  const attempts:Attempt[] = [];
  for (let i = 0; i < maxTries; i++) {
    const input = url + CH8.predefined.repeat(i), hash = urlHashHex(algo, input), short = hash.slice(0, len), taken = db.get(short) ?? null;
    attempts.push({ input, hash, short, taken });
    if (taken === null) return { attempts, short, existing: false };
    if (taken === url) return { attempts, short, existing: true };   // the same long URL was saved before: not a collision
  }
  return { attempts, short: null, existing: false };
}
const demoCache = new Map<string, { db:Map<string, string>; collisions:number; queries:number }>();
/** The sandbox's small database: demoUrl(0 … n − 1) inserted in order through Figure 8-5. */
export const hashDemoDb = (algo:HashAlgo, len:number, n:number) => memo(demoCache, `${algo}|${len}|${n}`, () => {
  const db = new Map<string, string>(); let collisions = 0, queries = 0;
  for (let i = 0; i < n; i++) { const r = hashInsert(db, demoUrl(i), algo, len); queries += r.attempts.length; collisions += r.attempts.length - 1; if (r.short) db.set(r.short, demoUrl(i)); }
  return { db, collisions, queries };
});
/** Chance a new short URL hits a taken one, with `records` stored in a space of `space` values. */
export const collideP = (records:number, space:number) => Math.min(1, records / space);
const recLabel = (r:number) => r >= 1e12 ? `${fmt(r / 1e12, 2)}T` : r >= 1e9 ? `${fmt(r / 1e9, 0)}B` : `${fmt(r / 1e6, 0)}M`;
export const RECORD_STOPS = [1e6, 1e7, 1e8, 2.68e8, 1e9, 1e10, 1e11, 365e9, 1e12, 3.5e12];
export const collideSeries = () => RECORD_STOPS.map(r => ({ label: recLabel(r),
  hex: +(collideP(r, 16 ** CH8.hashLen) * 100).toPrecision(3), b62: +(collideP(r, CH8_SPACE) * 100).toPrecision(3) }));

// ---- Bloom filter (book ch. 8 p.8, [2]) ----
/** [2]: bits per element for false positive rate p with the optimal k: −ln p ÷ (ln 2)². */
export const bloomBitsFor = (fp:number) => -Math.log(fp) / Math.LN2 ** 2;
/**
 * Database work per new short URL with `records` stored. Each attempt collides with probability p, so attempts = 1 ÷ (1 − p).
 * Without a filter every attempt queries the database. With one, a query runs only when the filter says "maybe":
 * on every real collision (p ÷ (1 − p) per insert) and on a false positive for the final, free value (fp).
 */
export function dupCheck(records:number, space:number, bloomBits:number|null) {
  const p = collideP(records, space), fp = bloomBits ? bloomFp(bloomBits, bloomOptimalK(bloomBits)) : null;
  if (p >= 1) return { p, fp, attempts: Infinity, dbReads: Infinity, ops: Infinity, full: true };
  const attempts = 1 / (1 - p), dbReads = fp === null ? attempts : p / (1 - p) + fp;
  return { p, fp, attempts, dbReads, ops: dbReads + 1, full: false };
}
export const bloomSeries = (space:number, bits:number) => RECORD_STOPS.map(r => { const a = dupCheck(r, space, null), b = dupCheck(r, space, bits);
  return { label: recLabel(r), without: a.full ? null : +a.dbReads.toFixed(3), with: b.full ? null : +b.dbReads.toFixed(3) }; });
/** k bit positions by double hashing ([2]: Kirsch–Mitzenmacher): (h1 + i·h2) mod m, h1 = CRC32, h2 = first 32 bits of MD5 (odd). */
export function bloomPositions(s:string, m:number, k:number) {
  const h1 = crc32Num(s), h2 = (parseInt(md5(s).slice(0, 8), 16) | 1) >>> 0;
  return Array.from({ length: k }, (_, i) => (h1 + i * h2) % m);
}
/** A live filter over `members`: its bits, measured false positives over 1,000 non-members, and [2]'s estimate (1 − e^(−kn/m))^k. */
export function bloomDemo(members:string[], m:number, k:number) {
  const bits = new Uint8Array(m); members.forEach(s => bloomPositions(s, m, k).forEach(p => { bits[p] = 1; }));
  let fp = 0; for (let i = 0; i < 1000; i++) if (bloomPositions(`probe-${i}`, m, k).every(p => bits[p])) fp++;
  return { bits, measured: fp / 1000, theory: (1 - Math.exp(-k * members.length / m)) ** k, set: bits.reduce((a, b) => a + b, 0) };
}

// ---- Redirects (book ch. 8 pp.3–4, 11) ----
/** 301: the browser caches the redirect, so only its first visit reaches the servers. 302: every visit does. */
export const redirectLoad = (load:number, code:301|302, repeats:number) => code === 301 ? load / Math.max(1, repeats) : load;
export const codeSeries = (load:number) => Array.from({ length: 10 }, (_, k) => ({ r: k + 1, c301: Math.round(load / (k + 1)), c302: load }));
/** Figure 8-8: capacity is the web tier or the database after cache hits, whichever is smaller. */
export function redirectPath(o:{ load:number; webCap:number; dbCap:number; hitPct:number; cacheAlive:boolean }) {
  const h = o.cacheAlive ? o.hitPct / 100 : 0;
  const dbBound = h >= 1 ? Infinity : o.dbCap / (1 - h);
  return { h, dbLoad: o.load * (1 - h), cap: Math.min(o.webCap, dbBound), dbBound,
    baseMs: CH8.webMs + (o.cacheAlive ? CH8.cacheReadMs : 0) + (1 - h) * CH8.dbOpMs };
}
export const cacheSeries = (load:number, dbCap:number) => Array.from({ length: 11 }, (_, k) => ({ hit: k * 10, db: Math.round(load * (1 - k / 10)), cap: dbCap }));

// ---- URL shortening (book ch. 8 p.10, Figure 8-7) ----
/** Database operations per shortening request: one longURL check, plus one insert for each new URL. */
export const shortenOps = (repeatPct:number) => 1 + (1 - repeatPct / 100);
export const shortenBaseMs = (ops:number, idGen:boolean) => CH8.webMs + ops * CH8.dbOpMs + (idGen ? CH7.snowflakeMs : 0);

// ---- Rate limiter (book ch. 8 p.12) ----
/** Traffic above the normal write rate comes from CH8.attackIps addresses; the limiter admits at most perIp per address. */
export function urlLimiter(o:{ load:number; normal:number; on:boolean; ips:number; perIp:number }) {
  const normal = Math.min(o.load, o.normal), attack = Math.max(0, o.load - o.normal), passed = o.on ? Math.min(attack, o.ips * o.perIp) : attack;
  return { normal, attack, passed, admitted: normal + passed, blocked: attack - passed };
}
export const limiterSeries = (max:number, normal:number, ips:number, perIp:number) => Array.from({ length: 13 }, (_, k) => { const load = Math.round(max * k / 12);
  return { load, off: urlLimiter({ load, normal, on: false, ips, perIp }).admitted, on: urlLimiter({ load, normal, on: true, ips, perIp }).admitted }; });

// ---- Scaling (book ch. 8 p.12) ----
export const groupCap = () => CH8.serversPerGroup * MODEL.rpsPerServer;
/** Autoscaling: group k comes online once traffic passes (k − 1) groups at the target utilization. */
export const groupAt = (k:number) => Math.floor((k - 1) * groupCap() * MODEL.targetUtilization) + 1;
/**
 * Sharded, replicated url table. Keys spread evenly, so the cluster saturates with its weakest shard: read capacity = shards × min copies × MODEL.dbQpsPerNode.
 * A failed primary with replicas: one replica is promoted. With none, that shard's 1 ÷ shards of short URLs fail.
 */
export function urlShards(o:{ shards:number; replicas:number; deadShards:number; dataTB:number }) {
  const lost = o.replicas === 0 ? o.deadShards : 0;
  const minCopies = o.deadShards > 0 ? o.replicas : o.replicas + 1;
  const readCap = lost ? (o.shards - lost) * (o.replicas + 1) * MODEL.dbQpsPerNode / (1 - lost / o.shards) : o.shards * minCopies * MODEL.dbQpsPerNode;
  return { perShardTB: o.dataTB / o.shards, fits: o.dataTB / o.shards <= MODEL.shardStorageTB, readCap, failPct: lost / o.shards * 100, machines: o.shards * (o.replicas + 1) };
}
export const shardSeries = (dataTB:number, replicas:number) => Array.from({ length: 8 }, (_, k) => ({ shards: k + 1, tb: +(dataTB / (k + 1)).toFixed(2),
  readK: urlShards({ shards: k + 1, replicas, deadShards: 0, dataTB }).readCap / 1000, limit: MODEL.shardStorageTB }));

// ---- Analytics (book ch. 8 p.12) ----
/** Click events queued per minute over 30 minutes. Workers are down from minute 5 for `downMin` minutes. */
export function clickQueue(o:{ clicks:number; workers:number; downMin:number; minutes?:number; downFrom?:number }) {
  const minutes = o.minutes ?? 30, from = o.downFrom ?? 5, cap = o.workers * CH8.eventsPerWorker;
  let q = 0, peak = 0; const series:{ t:number; backlog:number }[] = [{ t: 0, backlog: 0 }];
  for (let t = 1; t <= minutes; t++) { const c = t > from && t <= from + o.downMin ? 0 : cap; q = Math.max(0, q + (o.clicks - c) * 60); peak = Math.max(peak, q); series.push({ t, backlog: Math.round(q) }); }
  const drainMin = cap > o.clicks ? peak / (cap - o.clicks) / 60 : Infinity;
  return { cap, series, peak, drainMin, growing: cap <= o.clicks };
}
