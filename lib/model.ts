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

// ---------- Chapter 9: design a web crawler ----------
// "Book ch. 9 p.N" = page N of the chapter 9 PDF. [n] = the chapter's reference list (book ch. 9 p.19):
// [4] Heydon & Najork, Mercator; [5] Olston & Najork, Web Crawling (survey); [6] duplicate content study; [7] Rabin fingerprints;
// [8] and [11] Bloom filters; [10] PageRank; [12] Google dynamic rendering; [13] web spam; [14] IRLbot.

export const CH9 = {
  /** Book ch. 9 p.3: 1 billion pages downloaded per month. */
  pagesPerMonth: 1e9,
  /** Book ch. 9 p.4: the QPS arithmetic uses 30-day months. */
  daysPerMonth: 30,
  /** Book ch. 9 p.4, as printed: 1e9 ÷ 30 ÷ 24 ÷ 3,600 = 385.8, rounded to ~400 pages/s; peak = 2 × 400 = 800. */
  bookQps: 400, bookPeakQps: 800,
  /** Book ch. 9 p.4: average page size 500k (decimal bytes, as the book's 500 TB arithmetic uses). */
  pageBytes: 500e3,
  /** Book ch. 9 p.3: store crawled HTML for up to 5 years. */
  retentionYears: 5,
  /** Book ch. 9 p.4: 500 TB per month, 30 PB for five years. */
  bookMonthTB: 500, bookTotalPB: 30,
  /** Book ch. 9 p.6 [6]: 29% of web pages are duplicate content ("nearly 30%", p.16). */
  dupShare: 0.29,
  /** Book ch. 9 p.15: DNS response time ranges from 10 ms to 200 ms. */
  dnsMinMs: 10, dnsMaxMs: 200,
  /** Assumption: an uncached DNS lookup takes 100 ms, inside the book's 10–200 ms range. */
  dnsMs: 100,
  /** Book ch. 9 p.6: www.wikipedia.org resolved to 198.35.26.96 as of 3/5/2019. */
  wikiHost: 'www.wikipedia.org', wikiIp: '198.35.26.96', wikiDate: '3/5/2019',
  /** Assumption: the crawler's DNS cache answers 99% of lookups, since it fetches many pages per host between refreshes. */
  dnsHitPct: 99,
  /** Book ch. 2 Table 2-2: main memory reference, 100 ns. A DNS cache hit is a lookup in the crawler's own memory. */
  dnsCacheMs: op('mem', 2010) / 1e6,
  /** Assumption: round-trip time to a web host in the same region as the crawler. */
  nearRttMs: 20,
  /** Book ch. 2 Table 2-2: send a packet CA → Netherlands → CA, 150 ms. Used for a host on another continent. */
  farRttMs: op('cann', 2010) / 1e6,
  /** Assumption: round trips per fetch: TCP handshake, TLS handshake, HTTP request. */
  roundTrips: 3,
  /** Assumption: time the web server takes to produce the page, ms. */
  thinkMs: 140,
  /** Assumption: worker threads per downloader server. Mercator [4] runs worker threads "typically numbering in the hundreds". */
  threads: 100,
  /** Assumption: one 1 Gbps network card per downloader server = 125 MB/s. */
  nicMBps: 125,
  /** Assumption: links on an average HTML page. */
  linksPerPage: 40,
  /** Assumption: share of downloaded pages the content parser rejects as malformed. */
  malformedPct: 2,
  /** Assumption: share of extracted links the URL filter removes (images, PDFs, error links, blacklisted sites). */
  filteredPct: 15,
  /** Assumption: share of filtered links that URL Seen? has never seen before. */
  newUrlPct: 10,
  /** Assumption: CPU time to parse and validate one 500 KB page, ms. */
  parseMs: 30,
  /** Assumption: CPU cores per server for parsing and rendering. */
  coresPerServer: 8,
  /** Assumption: average URL length, bytes (one byte per ASCII character, book ch. 2 p.2; same figure as book ch. 8 p.2). */
  urlBytes: 100,
  /** Mercator [4] keeps 8-byte (64-bit) fingerprints of URLs instead of the URLs themselves. */
  fingerprintBytes: 8,
  /** Assumption: a hash table uses about 1.5× its payload once empty slots and pointers are counted. */
  hashOverhead: 1.5,
  /** Book ch. 9 p.14 [4]: the frontier can hold hundreds of millions of URLs. The sandbox uses 500 million. */
  frontierUrls: 500e6,
  /** Assumption: distinct hosts crawled per day. */
  activeHosts: 5e6,
  /** Book ch. 9 p.14: robots.txt is cached and downloaded again periodically. Assumption: every 24 hours. */
  robotsRefreshH: 24,
  /** Assumption, after the delay rule [5] describes: wait 10 × the last download's duration before the next request to the same host. */
  politeMultiple: 10,
  /** Assumption: hosts other than the biggest one with URLs in the frontier. */
  otherHosts: 1000,
  /** Assumption: response time mix. 90% answer normally, 7% are slow (2–30 s, evenly spread), 3% never answer. */
  slowPct: 7, slowMinS: 2, slowMaxS: 30, deadPct: 3,
  /** Assumption: seconds to restart a crashed crawler process and reload its state. */
  restartS: 30,
  /** Assumption: in-memory crawl state written by each checkpoint (frontier buffers, URL Seen? filter, DNS cache), GB. */
  checkpointGB: 2,
  /** Book ch. 2 Table 2-2: read 1 MB sequentially from disk, 30 ms → about 33 MB/s. */
  diskMBps: 1e9 / op('disk1mb', 2010),
  /** Assumption: PNG images per page and their average size, for the extension module. */
  pngPerPage: 5, pngBytes: 100e3,
  /** Assumption: share of pages whose links are generated by JavaScript, and the time to render one page in a headless browser. */
  jsPagePct: 30, renderMs: 2000,
  /** Assumption: share of crawled pages that are spam or very low quality. */
  spamPct: 10,
  /** [14] IRLbot: 6.3 billion pages crawled in 41 days. */
  irlbotPages: 6.3e9, irlbotDays: 41,
} as const;

const ch9TransferMs = (pageBytes:number) => pageBytes / (MODEL.internetMBps * 1e6) * 1000;
/** Book ch. 9 p.15 and the assumptions above: what one downloader server can fetch per second. */
export type FetchCfg = { threads:number; dnsMs:number; dnsCache:boolean; dnsHitPct:number; syncDns:boolean; rttMs:number; pageBytes:number; inlineParse:boolean; parseMs:number; nicMBps:number };
export const FETCH_DEFAULTS: FetchCfg = { threads:CH9.threads, dnsMs:CH9.dnsMs, dnsCache:true, dnsHitPct:CH9.dnsHitPct, syncDns:true, rttMs:CH9.nearRttMs,
  pageBytes:CH9.pageBytes, inlineParse:false, parseMs:CH9.parseMs, nicMBps:CH9.nicMBps };
/**
 * One downloader server. A thread spends fetchMs per page: DNS (a cache hit costs a memory reference) + round trips + server time + transfer.
 * Capacity is the smallest of three limits: threads × 1000 ÷ fetchMs, the network card ÷ page size, and, with a synchronous DNS
 * interface (book p.15: other threads are blocked until the lookup completes), one lookup at a time: 1000 ÷ dnsMs ÷ miss share.
 * Parsing inline (book p.6 says not to) adds a fourth limit, the CPU.
 */
export function downloader(p:Partial<FetchCfg> = {}) {
  const c = { ...FETCH_DEFAULTS, ...p };
  const miss = c.dnsCache ? 1 - c.dnsHitPct / 100 : 1;
  const dnsPart = miss * c.dnsMs + (1 - miss) * CH9.dnsCacheMs;
  const netMs = CH9.roundTrips * c.rttMs + CH9.thinkMs, transferMs = ch9TransferMs(c.pageBytes);
  const fetchMs = dnsPart + netMs + transferMs + (c.inlineParse ? c.parseMs : 0);
  const threadCap = c.threads * 1000 / fetchMs, nicCap = c.nicMBps * 1e6 / c.pageBytes;
  const dnsCap = c.syncDns && miss > 0 ? 1000 / c.dnsMs / miss : Infinity;
  /** Parsing inside the downloader also spends its CPU: coresPerServer × 1000 ÷ parseMs pages/s. */
  const cpuCap = c.inlineParse && c.parseMs > 0 ? CH9.coresPerServer * 1000 / c.parseMs : Infinity;
  const cap = Math.min(threadCap, nicCap, dnsCap, cpuCap);
  const bottleneck = cap === dnsCap ? 'DNS lookups, one at a time' : cap === cpuCap ? 'CPU spent parsing' : cap === nicCap ? 'the network card' : 'worker threads';
  return { dnsPart, netMs, transferMs, fetchMs, threadCap, nicCap, dnsCap, cpuCap, cap, bottleneck };
}
/** One server with the defaults: min(100 threads × 1000 ÷ 251 ms, 125 MB/s ÷ 500 KB) = 250 pages/s, network-bound. */
export const CH9_PER_SERVER = downloader().cap;
export const CH9_FETCH_MS = downloader().fetchMs;
/** Downloader servers for the book's 800 pages/s peak at the target utilization: ⌈800 ÷ (250 × 0.7)⌉ = 5. */
export const CH9_SERVERS = Math.ceil(CH9.bookPeakQps / (CH9_PER_SERVER * MODEL.targetUtilization));
export const CH9_FLEET_CAP = CH9_SERVERS * CH9_PER_SERVER;
/** Fleet capacity for any downloader setting. */
export const fleetCap = (servers:number, p:Partial<FetchCfg> = {}) => servers * downloader(p).cap;
/** Per-server capacity against worker threads: the thread limit and the network card limit. */
export const threadSeries = () => [1, 10, 25, 50, 75, 100, 150, 200, 300].map(t => { const d = downloader({ threads:t });
  return { threads:t, threadsCap:Math.round(d.threadCap), nic:Math.round(d.nicCap), cap:Math.round(d.cap) }; });
/** Per-server capacity against DNS response time, with and without the DNS cache (synchronous interface, book p.15). */
export const dnsSeries = (hitPct:number) => [10, 25, 50, 75, 100, 125, 150, 175, 200].map(ms => ({ ms,
  none:+downloader({ dnsMs:ms, dnsCache:false }).cap.toFixed(1), cached:+downloader({ dnsMs:ms, dnsHitPct:hitPct }).cap.toFixed(1) }));

// ---- Back-of-the-envelope estimate (book ch. 9 pp.3–4) ----
export type CrawlEstInput = { pagesB:number; pageKB:number; years:number; peakX:number; dedup:boolean };
export const CRAWL_EST_DEFAULTS: CrawlEstInput = { pagesB:CH9.pagesPerMonth / 1e9, pageKB:CH9.pageBytes / 1e3, years:CH9.retentionYears, peakX:MODEL.peakFactor, dedup:false };
export function crawlEstimate(x:CrawlEstInput) {
  const pages = x.pagesB * 1e9, qps = pages / (CH9.daysPerMonth * MODEL.secondsPerDay), peak = qps * x.peakX;
  const keep = x.dedup ? 1 - CH9.dupShare : 1, pageBytes = x.pageKB * 1e3;
  const monthBytes = pages * pageBytes * keep, totalBytes = monthBytes * 12 * x.years;
  return { pages, qps, peak, monthBytes, totalBytes, gbps:qps * pageBytes * 8 / 1e9, peakGbps:peak * pageBytes * 8 / 1e9,
    servers:Math.max(1, Math.ceil(peak / (downloader({ pageBytes }).cap * MODEL.targetUtilization))), perServer:downloader({ pageBytes }).cap };
}
/** Stored data (PB) at the end of each year: everything kept vs duplicates dropped by Content Seen?. */
export const crawlStorageSeries = (x:CrawlEstInput) => Array.from({ length:x.years + 1 }, (_, y) => ({ year:y,
  raw:+(crawlEstimate({ ...x, dedup:false }).monthBytes * 12 * y / 1e15).toFixed(2), dedup:+(crawlEstimate({ ...x, dedup:true }).monthBytes * 12 * y / 1e15).toFixed(2) }));

// ---- The pipeline of Figure 9-2 (book ch. 9 pp.5–7) ----
/** Flow through each component per second, for `rate` pages downloaded per second. */
export function crawlFunnel(rate:number) {
  const parsed = rate * (1 - CH9.malformedPct / 100), unique = parsed * (1 - CH9.dupShare), links = unique * CH9.linksPerPage;
  const kept = links * (1 - CH9.filteredPct / 100), fresh = kept * CH9.newUrlPct / 100;
  return { downloaded:rate, parsed, unique, dups:parsed - unique, links, kept, fresh, storedBps:unique * CH9.pageBytes, growth:fresh - rate };
}
/** New URLs added to the frontier per page downloaded. */
export const NEW_PER_PAGE = crawlFunnel(1).fresh;

// ---- Seed URLs (book ch. 9 p.5): a small generated web with 4 countries × 3 topics ----
const rng32 = (seed:number) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const SEED_REGIONS = ['US', 'UK', 'Japan', 'Brazil'] as const;
export const SEED_TOPICS = ['shopping', 'sports', 'healthcare'] as const;
export const SEED_SITES = 120;
/** Site i belongs to cluster i mod 12: country (i mod 4) and topic ⌊(i mod 12) ÷ 4⌋. Most links stay in the cluster; a few cross country or topic. */
const seedGraph = (() => { const r = rng32(9), out:number[][] = [];
  for (let i = 0; i < SEED_SITES; i++) { const c = i % 12, links:number[] = [];
    for (let k = 0; k < 3; k++) links.push(c + 12 * Math.floor(r() * 10));
    if (r() < 0.35) links.push(c % 4 + 4 * Math.floor(r() * 30));
    if (r() < 0.06) links.push(Math.floor(r() * SEED_SITES));
    out.push(links.filter(j => j !== i)); }
  return out; })();
export type SeedPlan = 'one' | 'locality' | 'topic' | 'both';
export const SEED_PLANS: Record<SeedPlan, number[]> = { one:[0], locality:[0, 1, 2, 3], topic:[0, 4, 8], both:Array.from({ length:12 }, (_, k) => k) };
/** Share of the 120 sites reached within each number of hops, by breadth-first search from the seeds. */
export function seedCoverage(plan:SeedPlan, maxDepth = 8) {
  const depth = new Map<number, number>(); let q = [...SEED_PLANS[plan]]; q.forEach(s => depth.set(s, 0));
  for (let d = 1; d <= maxDepth && q.length; d++) { const nq:number[] = []; for (const u of q) for (const v of seedGraph[u]) if (!depth.has(v)) { depth.set(v, d); nq.push(v); } q = nq; }
  return Array.from({ length:maxDepth + 1 }, (_, d) => [...depth.values()].filter(x => x <= d).length / SEED_SITES * 100);
}
export const seedSeries = () => { const c = Object.fromEntries((Object.keys(SEED_PLANS) as SeedPlan[]).map(p => [p, seedCoverage(p)]));
  return Array.from({ length:9 }, (_, d) => ({ hops:d, one:+c.one[d].toFixed(1), locality:+c.locality[d].toFixed(1), topic:+c.topic[d].toFixed(1), both:+c.both[d].toFixed(1) })); };
export const seedSite = (i:number) => `${SEED_TOPICS[Math.floor(i % 12 / 4)]}-${i}.${['com', 'co.uk', 'jp', 'com.br'][i % 4]}`;

// ---- Content Seen? (book ch. 9 p.6) ----
/** Book ch. 2 Table 2-2: reading 1 MB from memory takes 250 µs. Comparing a page byte by byte reads both copies. */
const memMsPerByte = op('mem1mb', 2010) / 1e6 / 1e6;
/** Cost of checking one new page against `stored` pages: byte-by-byte comparison with each one (even if all sat in memory) vs one hash and one lookup. */
export const dedupCost = (stored:number, pageBytes:number = CH9.pageBytes) => ({ charMs:stored * 2 * pageBytes * memMsPerByte, hashMs:pageBytes * memMsPerByte + op('dc', 2010) / 1e6 });
export const dedupSeries = () => [1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10].map(n => { const c = dedupCost(n); return { n, char:+c.charMs.toPrecision(3), hash:+c.hashMs.toPrecision(3) }; });

// ---- Content storage (book ch. 9 p.6) ----
/** Pages stored after the retention period with the book's numbers: 1 billion × 12 × 5 = 60 billion. */
export const CH9_STORED_PAGES = CH9.pagesPerMonth * 12 * CH9.retentionYears;
/**
 * Assumption: page popularity follows Zipf's law with exponent 1. Keeping the top share `memFrac` of N pages in memory then serves
 * H(memFrac·N) ÷ H(N) of reads, with H(n) ≈ ln n + 0.5772. Memory read: 500 KB at 250 µs/MB. Disk read: one seek (10 ms) + 500 KB at 30 ms/MB (book ch. 2).
 */
export function storageTier(memFrac:number, n:number = CH9_STORED_PAGES) {
  const H = (x:number) => Math.log(x) + 0.5772, k = memFrac * n;
  const hit = k < 1 ? 0 : Math.min(1, H(k) / H(n));
  const memMs = CH9.pageBytes / 1e6 * op('mem1mb', 2010) / 1e6, diskMs = op('seek', 2010) / 1e6 + CH9.pageBytes / 1e6 * op('disk1mb', 2010) / 1e6;
  return { hit, memMs, diskMs, avgMs:hit * memMs + (1 - hit) * diskMs, ramBytes:k * CH9.pageBytes };
}
export const MEM_STOPS = [0, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 0.1];
export const storageSeries = () => MEM_STOPS.slice(1).map(f => { const s = storageTier(f); return { pct:`${+(f * 100).toPrecision(2)}%`, hit:+(s.hit * 100).toFixed(1), ms:+s.avgMs.toFixed(2) }; });

// ---- URL Extractor (book ch. 9 pp.6–7) ----
export type Extracted = { href:string; abs:string|null; relative:boolean };
/** Every <a href> in the HTML. Relative paths are resolved against the page's URL, as the book adds the "https://en.wikipedia.org" prefix. */
export function extractLinks(html:string, base:string): Extracted[] {
  const out:Extracted[] = [], re = /<a\b[^>]*?\bhref\s*=\s*(["'])(.*?)\1/gi; let m:RegExpExecArray|null;
  while ((m = re.exec(html))) { const href = m[2].trim(); if (!href || href.startsWith('#') || /^(javascript|mailto|tel):/i.test(href)) continue;
    let abs:string|null = null; try { abs = new URL(href, base).href; } catch { abs = null; }
    out.push({ href, abs, relative:!/^[a-z][a-z0-9+.-]*:/i.test(href) }); }
  return out;
}

// ---- URL Filter (book ch. 9 p.7) ----
export type FilterRules = { types:boolean; errors:boolean; blacklist:boolean; maxLen:number };
export const FILTER_DEFAULTS: FilterRules = { types:true, errors:true, blacklist:true, maxLen:2000 };
export const BLACKLIST = ['spam.example', 'malware.example'];
/** Links that failed before (the crawler remembers 404s and dead hosts). */
export const ERROR_LINKS = ['https://en.wikipedia.org/wiki/Deleted_page', 'https://gone.example/'];
const NON_HTML = /\.(png|jpe?g|gif|svg|webp|pdf|zip|gz|mp3|mp4|avi|exe|css|js)(?:[?#]|$)/i;
/** Why a URL is dropped, or null if it passes. */
export function urlFilter(url:string, r:FilterRules = FILTER_DEFAULTS): string|null {
  let u:URL; try { u = new URL(url); } catch { return 'not a valid URL'; }
  if (!/^https?:$/.test(u.protocol)) return 'not an http(s) link';
  if (r.types && NON_HTML.test(u.pathname)) return `file type ${u.pathname.split('.').pop()} (HTML only)`;
  if (r.errors && ERROR_LINKS.includes(u.href)) return 'failed before (error link)';
  if (r.blacklist && BLACKLIST.some(h => u.hostname === h || u.hostname.endsWith(`.${h}`))) return 'blacklisted site';
  if (url.length > r.maxLen) return `longer than ${r.maxLen} characters`;
  return null;
}

// ---- URL Seen? (book ch. 9 p.7, [4] [8]) ----
/** Memory to remember n URLs: a hash table of full URLs, a hash table of 8-byte fingerprints [4], or a Bloom filter at false positive rate fp [8]. */
export const seenMemory = (n:number, fp:number) => ({ full:n * CH9.urlBytes * CH9.hashOverhead, prints:n * CH9.fingerprintBytes * CH9.hashOverhead, bloom:n * bloomBitsFor(fp) / 8 });
export const URL_STOPS = [1e6, 1e7, 1e8, 1e9, 1e10, 6e10, 1e11];
export const seenSeries = (fp:number) => URL_STOPS.map(n => { const m = seenMemory(n, fp); return { n, full:+(m.full / 1e9).toPrecision(3), prints:+(m.prints / 1e9).toPrecision(3), bloom:+(m.bloom / 1e9).toPrecision(3) }; });

// ---- The workflow of Figure 9-4: a crawl of a six-page web, one numbered step at a time ----
type MiniPage = { body:string; links:string[]; malformed?:boolean };
export const MINI_SEED = 'https://a.com/';
export const MINI_WEB: Record<string, MiniPage> = {
  'https://a.com/': { body:'Welcome to a.com. Fresh fruit, delivered.', links:['/about', 'https://b.com/', 'https://c.com/', '/logo.png'] },
  'https://a.com/about': { body:'About us: we grow apples in the valley.', links:['/', 'https://d.com/'] },
  'https://b.com/': { body:'b.com fruit news, updated daily.', links:['/mirror', 'https://spam.example/win', 'https://c.com/'] },
  'https://b.com/mirror': { body:'About us: we grow apples in the valley.', links:['https://e.com/'] },
  'https://c.com/': { body:'<html><body><p>Our sale ends', links:[], malformed:true },
  'https://d.com/': { body:'d.com orchard guide.', links:['https://a.com/', 'https://d.com/guide.pdf'] },
};
export type Mini = { step:number; frontier:string[]; seen:string[]; hashes:string[]; stored:string[]; dns:string[]; cur:string|null; drop:boolean;
  links:string[]; kept:string[]; fresh:string[]; log:string[]; done:boolean; fetched:number };
export const miniStart = ():Mini => ({ step:0, frontier:[], seen:[], hashes:[], stored:[], dns:[], cur:null, drop:false, links:[], kept:[], fresh:[], log:[], done:false, fetched:0 });
/** The step that runs next after `s.step`. */
export const miniNext = (s:Mini) => s.step === 0 ? 1 : s.step === 1 || s.step === 11 ? 2 : (s.step === 4 || s.step === 6) && s.drop ? 2 : s.step + 1;
/** Run the next numbered step of Figure 9-4. Content Seen? compares SHA-1 fingerprints of the page bodies. */
export function miniStep(s:Mini): Mini {
  if (s.done) return s;
  const k = miniNext(s), say = (t:string, p:Partial<Mini> = {}):Mini => ({ ...s, ...p, step:k, log:[`${k} · ${t}`, ...s.log].slice(0, 12) });
  const page = s.cur ? MINI_WEB[s.cur] : undefined;
  switch (k) {
    case 1: return say(`Add the seed URL ${MINI_SEED} to the URL Frontier.`, { frontier:[MINI_SEED], seen:[MINI_SEED] });
    case 2: if (!s.frontier.length) return { ...say('The URL Frontier is empty, so the crawl is finished.'), done:true, cur:null };
      return say(`HTML Downloader takes ${s.frontier[0]} from the URL Frontier.`, { cur:s.frontier[0], frontier:s.frontier.slice(1), drop:false, links:[], kept:[], fresh:[] });
    case 3: { const host = new URL(s.cur!).host, hit = s.dns.includes(host);
      return say(`${hit ? `DNS cache hit for ${host}` : `DNS Resolver looks up ${host}`}, then the page is downloaded.`, { dns:hit ? s.dns : [...s.dns, host], fetched:s.fetched + 1 }); }
    case 4: return page?.malformed ? say(`Content Parser rejects ${s.cur}: the HTML is malformed. Nothing is stored.`, { drop:true }) : say(`Content Parser parses ${s.cur}. The HTML is valid.`);
    case 5: return say('The parsed page goes to Content Seen?.');
    case 6: { const h = sha1(page!.body).slice(0, 10);
      return s.hashes.includes(h) ? say(`Content Seen?: fingerprint ${h} is already in Content Storage. Same content, different URL: discard the page.`, { drop:true })
        : say(`Content Seen?: fingerprint ${h} is new. Store the page and pass it to the Link Extractor.`, { hashes:[...s.hashes, h], stored:[...s.stored, s.cur!] }); }
    case 7: { const links = page!.links.map(l => new URL(l, s.cur!).href); return say(`Link Extractor finds ${links.length} link${links.length === 1 ? '' : 's'}.`, { links }); }
    case 8: { const kept = s.links.filter(l => urlFilter(l) === null), out = s.links.filter(l => urlFilter(l) !== null);
      return say(`URL Filter keeps ${kept.length}${out.length ? ` and drops ${out.map(l => `${l} (${urlFilter(l)})`).join(', ')}` : ''}.`, { kept }); }
    case 9: return say(`${s.kept.length} filtered link${s.kept.length === 1 ? '' : 's'} go to URL Seen?.`);
    case 10: { const fresh = s.kept.filter(l => !s.seen.includes(l)); return say(`URL Seen? checks URL Storage: ${s.kept.length - fresh.length} seen before, ${fresh.length} new.`, { fresh }); }
    case 11: return say(s.fresh.length ? `Add ${s.fresh.join(', ')} to the URL Frontier.` : 'No new URLs to add.', { frontier:[...s.frontier, ...s.fresh], seen:[...s.seen, ...s.fresh] });
    default: return s;
  }
}

// ---- DFS vs BFS (book ch. 9 pp.9–10) ----
const EXTERNAL = ['apple.com', 'nike.com', 'bbc.com'];
/** A generated web shaped like the book's wikipedia.com example: wikipedia.com links to page1…page3, each wiki page links to two deeper ones; depth-1 pages also link out to one other site. */
function webKids(u:string): string[] {
  const [host, ...path] = u.split('/'), d = path.length;
  if (host === 'wikipedia.com') {
    if (d === 0) return [1, 2, 3].map(i => `${u}/page${i}`);
    const kids = d < 10 ? [1, 2].map(i => `${u}/${i}`) : [];
    return d === 1 ? [...kids, EXTERNAL[+path[0].slice(4) - 1]] : kids;
  }
  return d < 2 ? [1, 2].map(i => `${u}/${i}`) : [];
}
export type Visit = { k:number; url:string; host:string; depth:number };
export function traverse(mode:'bfs'|'dfs', count:number): Visit[] {
  const out:Visit[] = [], seen = new Set(['wikipedia.com']), list = ['wikipedia.com'];
  while (list.length && out.length < count) {
    const u = mode === 'bfs' ? list.shift()! : list.pop()!, host = u.split('/')[0];
    out.push({ k:out.length + 1, url:u, host, depth:u.split('/').length - 1 + (host === 'wikipedia.com' ? 0 : 2) });
    const kids = webKids(u).filter(v => !seen.has(v)); kids.forEach(v => seen.add(v));
    list.push(...(mode === 'bfs' ? kids : [...kids].reverse()));
  }
  return out;
}
/** Longest run of consecutive downloads from one host: how long a FIFO crawler hammers it. */
export const longestRun = (v:Visit[]) => { let best = 0, run = 0; v.forEach((x, i) => { run = i > 0 && v[i - 1].host === x.host ? run + 1 : 1; best = Math.max(best, run); }); return best; };
export const traverseSeries = (count:number) => { const b = traverse('bfs', count), d = traverse('dfs', count);
  return Array.from({ length:count }, (_, i) => ({ k:i + 1, bfs:b[i]?.depth ?? null, dfs:d[i]?.depth ?? null })); };

// ---- Politeness (book ch. 9 pp.10–11) ----
/**
 * One host holds `share` of the frontier; the rest spread over CH9.otherHosts hosts. Without politeness a host gets rate × its share.
 * With per-host queues a host gets one download at a time plus a wait of `multiple` × the fetch time: at most 1000 ÷ (fetchMs × (1 + multiple)) pages/s.
 */
export function politeness(o:{ rate:number; share:number; multiple:number; polite:boolean; fetchMs?:number; hosts?:number }) {
  const fetchMs = o.fetchMs ?? CH9_FETCH_MS, hosts = o.hosts ?? CH9.otherHosts, hostMax = 1000 / (fetchMs * (1 + o.multiple));
  const big = o.rate * o.share, other = o.rate * (1 - o.share) / hosts;
  if (!o.polite) return { hostMax, busiest:Math.max(big, other), fetched:o.rate, waiting:0 };
  const b = Math.min(big, hostMax), ot = Math.min(other, hostMax), fetched = b + ot * hosts;
  return { hostMax, busiest:Math.max(b, ot), fetched, waiting:o.rate - fetched };
}
export const politeSeries = (rate:number, multiple:number) => Array.from({ length:11 }, (_, k) => ({ share:k * 10,
  fifo:+politeness({ rate, share:k / 10, multiple, polite:false }).busiest.toPrecision(3), polite:+politeness({ rate, share:k / 10, multiple, polite:true }).busiest.toPrecision(3) }));

// ---- Priority (book ch. 9 pp.11–12, PageRank [10]) ----
export const PR_PAGES: { id:string; url:string; links:string[] }[] = [
  { id:'apple', url:'apple.com', links:['iphone', 'mac', 'wiki'] },
  { id:'iphone', url:'apple.com/iphone', links:['apple', 'mac'] },
  { id:'mac', url:'apple.com/mac', links:['apple', 'iphone'] },
  { id:'wiki', url:'wikipedia.org/wiki/Apple_Inc.', links:['apple', 'iphone', 'mac', 'news'] },
  { id:'news', url:'news.example/tech', links:['apple', 'wiki', 'blog'] },
  { id:'blog', url:'blog.example/iphone-review', links:['apple', 'iphone', 'forum'] },
  { id:'forum', url:'forum.example/apple/post-4821', links:['apple', 'blog'] },
  { id:'spam', url:'spam.example/cheap-iphones', links:['apple', 'iphone', 'forum'] },
];
/** [10]: PR(p) = (1 − d) ÷ N + d × Σ PR(q) ÷ outlinks(q) over pages q linking to p, by power iteration with damping d = 0.85. */
export function pagerank(d = 0.85, iters = 60) {
  const N = PR_PAGES.length; let pr:Record<string, number> = Object.fromEntries(PR_PAGES.map(p => [p.id, 1 / N]));
  for (let i = 0; i < iters; i++) { const nx:Record<string, number> = Object.fromEntries(PR_PAGES.map(p => [p.id, (1 - d) / N]));
    PR_PAGES.forEach(p => p.links.forEach(l => { nx[l] += d * pr[p.id] / p.links.length; })); pr = nx; }
  return pr;
}
/** Queue f1 … fn by rank: the top 1/n of pages go to f1. Queue i is picked with weight bias^(n − i) (bias 1 = no preference). */
export function priorityQueues(n:number, bias:number) {
  const pr = pagerank(), order = [...PR_PAGES].sort((a, b) => pr[b.id] - pr[a.id]);
  const queueOf = Object.fromEntries(order.map((p, r) => [p.id, Math.floor(r * n / order.length)]));
  const weights = Array.from({ length:n }, (_, i) => bias ** (n - 1 - i)), total = weights.reduce((a, b) => a + b, 0);
  return { pr, order, queueOf, pick:weights.map(w => w / total) };
}
/** Share of f1 URLs (top 1/n by rank) downloaded against share of all URLs downloaded: FIFO vs the biased queue selector. */
export function prioritySeries(n:number, bias:number) {
  const share = priorityQueues(n, bias).pick[0], p = 1 / n;
  return Array.from({ length:21 }, (_, k) => { const x = k / 20;
    return { done:k * 5, fifo:+(x * 100).toFixed(1), biased:+(Math.min(1, Math.max(x * share, x - (1 - p)) / p) * 100).toFixed(1) }; });
}

// ---- The URL frontier of Figure 9-8: front queues for priority, back queues for politeness ----
export const FRONTIER_URLS: { url:string; prio:1|2|3 }[] = [
  { url:'apple.com/', prio:1 }, { url:'wikipedia.com/', prio:1 }, { url:'forum.example/apple/post-4821', prio:3 },
  { url:'wikipedia.com/page1', prio:2 }, { url:'wikipedia.com/page2', prio:2 }, { url:'apple.com/iphone', prio:1 },
  { url:'nike.com/', prio:2 }, { url:'wikipedia.com/page3', prio:3 }, { url:'apple.com/mac', prio:2 },
  { url:'wikipedia.com/page1/1', prio:3 }, { url:'nike.com/run', prio:3 }, { url:'bbc.com/news', prio:1 },
  { url:'wikipedia.com/page1/2', prio:3 }, { url:'bbc.com/sport', prio:2 },
];
const fHost = (u:string) => u.split('/')[0];
const fPrio = (u:string) => FRONTIER_URLS.find(x => x.url === u)?.prio ?? 3;
export type FSim = { t:number; front:string[][]; back:{ host:string|null; urls:string[]; next:number }[]; log:{ t:number; worker:number; url:string; prio:number; queue:number }[] };
/** The prioritizer puts each URL in front queue f1, f2 or f3 by its priority. */
export const fsimStart = (backQueues:number):FSim => ({ t:0, front:[1, 2, 3].map(p => FRONTIER_URLS.filter(x => x.prio === p).map(x => x.url)),
  back:Array.from({ length:backQueues }, () => ({ host:null, urls:[], next:0 })), log:[] });
/**
 * One second. (1) Back queue router: an empty back queue gets a new host. URLs are pulled from the front queue selector (biased by priority)
 * and routed by the mapping table: a known host goes to its own queue; the first unknown host claims the empty queue.
 * (2) Back queue selector: up to `workers` ready queues (not empty, delay passed) each give one URL to a worker thread. Each fetch takes one second, then the host waits `delay` more.
 */
export function fsimTick(s:FSim, o:{ bias:number; delay:number; workers:number }): FSim {
  const front = s.front.map(q => [...q]), back = s.back.map(b => ({ ...b, urls:[...b.urls] })), r = rng32(s.t * 7919 + 17);
  for (const b of back) {
    if (b.urls.length) continue; b.host = null;
    while (front.some(q => q.length)) {
      const w = front.map((q, i) => q.length ? o.bias ** (2 - i) : 0), tot = w.reduce((a, c) => a + c, 0); let x = r() * tot, i = 0;
      while (x >= w[i]) { x -= w[i]; i++; }
      const u = front[i].shift()!, h = fHost(u), own = back.find(q => q.host === h);
      if (own) { own.urls.push(u); continue; }
      b.host = h; b.urls.push(u); break;
    }
  }
  const ready = back.map((b, i) => ({ b, i })).filter(x => x.b.urls.length && x.b.next <= s.t).sort((a, c) => a.b.next - c.b.next || a.i - c.i).slice(0, o.workers);
  const log = [...s.log]; ready.forEach((x, w) => { const u = x.b.urls.shift()!; log.push({ t:s.t, worker:w + 1, url:u, prio:fPrio(u), queue:x.i + 1 }); x.b.next = s.t + 1 + o.delay; });
  return { t:s.t + 1, front, back, log };
}
/** Fastest repeat request to one host in the log, in seconds (Infinity if no host was fetched twice). */
export const minGapSec = (log:FSim['log']) => { let g = Infinity; log.forEach((a, i) => log.slice(i + 1).forEach(b => { if (fHost(a.url) === fHost(b.url)) g = Math.min(g, b.t - a.t); })); return g; };

// ---- Freshness (book ch. 9 pp.13–14, [5]) ----
/** Assumption: four kinds of page, 250 each, with change rates per day and an importance weight. */
export const FRESH_CLASSES = [
  { name:'News home pages', perDay:24, weight:10 }, { name:'Product pages', perDay:1, weight:3 },
  { name:'Blog posts', perDay:1 / 7, weight:1 }, { name:'Archive pages', perDay:1 / 365, weight:0.5 },
] as const;
export const FRESH_PAGES = 250;
/** [5] (Cho and Garcia-Molina's model): a page that changes at random at rate λ and is recrawled every I days is fresh (1 − e^(−λI)) ÷ (λI) of the time. */
export const freshness = (lambda:number, days:number) => { const x = lambda * days; return x <= 0 ? 1 : -Math.expm1(-x) / x; };
export type RecrawlPolicy = 'uniform' | 'history' | 'importance';
/** Spread `budget` recrawls per day. Uniform: every page alike. By update history: interval ∝ 1 ÷ change rate. By importance: interval ∝ 1 ÷ weight. */
export function recrawlPlan(budget:number, policy:RecrawlPolicy) {
  const per = FRESH_CLASSES.map(c => policy === 'uniform' ? 1 : policy === 'history' ? c.perDay : c.weight);
  const k = FRESH_PAGES * per.reduce((a, b) => a + b, 0) / budget;
  const rows = FRESH_CLASSES.map((c, i) => { const days = k / per[i]; return { ...c, days, fresh:freshness(c.perDay, days) }; });
  const avg = rows.reduce((a, r) => a + r.fresh, 0) / rows.length, wsum = rows.reduce((a, r) => a + r.weight, 0);
  return { rows, avg, weighted:rows.reduce((a, r) => a + r.fresh * r.weight, 0) / wsum };
}
export const BUDGET_STOPS = [50, 100, 250, 500, 1000, 2500, 5000, 10000];
export const freshSeries = (weighted:boolean) => BUDGET_STOPS.map(b => { const f = (p:RecrawlPolicy) => +((weighted ? recrawlPlan(b, p).weighted : recrawlPlan(b, p).avg) * 100).toFixed(1);
  return { budget:b, uniform:f('uniform'), history:f('history'), importance:f('importance') }; });

// ---- Storage for the URL frontier (book ch. 9 p.14) ----
/**
 * Frontier operations per second: one dequeue per page plus NEW_PER_PAGE enqueues. Disk-only pays a seek (10 ms) per URL.
 * The hybrid writes and reads `buffer` URLs per seek: buffer ÷ (10 ms + buffer × 100 B at 30 ms/MB). Book ch. 2 Table 2-2.
 */
export function frontierStore(o:{ mode:'memory'|'disk'|'hybrid'; buffer:number; rate:number }) {
  const seek = op('seek', 2010) / 1e6, perUrl = CH9.urlBytes / 1e6 * op('disk1mb', 2010) / 1e6, need = o.rate * (1 + NEW_PER_PAGE);
  const batch = o.mode === 'hybrid' ? o.buffer : 1;
  const opsCap = o.mode === 'memory' ? 1000 / (op('mem', 2010) / 1e6) : batch * 1000 / (seek + batch * perUrl);
  const ram = o.mode === 'memory' ? CH9.frontierUrls * CH9.urlBytes : o.mode === 'hybrid' ? 2 * o.buffer * CH9.urlBytes : 0;
  const lost = o.mode === 'memory' ? CH9.frontierUrls : o.mode === 'hybrid' ? 2 * o.buffer : 0;
  return { need, opsCap, pageCap:opsCap / (1 + NEW_PER_PAGE), ram, lost };
}
export const BUFFER_STOPS = [1, 10, 100, 1000, 10000, 100000];
export const bufferSeries = () => BUFFER_STOPS.map(b => { const f = frontierStore({ mode:'hybrid', buffer:b, rate:1 }); return { buffer:b, ops:Math.round(f.opsCap), lost:f.lost }; });

// ---- robots.txt (book ch. 9 p.14; matching rules as in RFC 9309) ----
export const ROBOTS_AMAZON = 'User-agent: Googlebot\nDisallow: /creatorhub/*\nDisallow: /rss/people/*/reviews\nDisallow: /gp/pdp/rss/*/reviews\nDisallow: /gp/cdp/member-reviews/\nDisallow: /gp/aw/cr/';
type RGroup = { agents:string[]; rules:{ allow:boolean; path:string; line:number }[] };
export function parseRobots(txt:string): RGroup[] {
  const groups:RGroup[] = []; let cur:RGroup|null = null, lastAgent = false;
  txt.split(/\r?\n/).forEach((raw, i) => { const line = raw.replace(/#.*/, '').trim(), m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) return;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'user-agent') { if (!cur || !lastAgent) { cur = { agents:[], rules:[] }; groups.push(cur); } cur.agents.push(val.toLowerCase()); lastAgent = true; return; }
    lastAgent = false; if (cur && (key === 'allow' || key === 'disallow') && val) cur.rules.push({ allow:key === 'allow', path:val, line:i + 1 }); });
  return groups;
}
/** RFC 9309: '*' matches any characters, a trailing '$' anchors the end; everything else is literal and matches as a prefix. */
const robotsRe = (p:string) => { const end = p.endsWith('$'), body = end ? p.slice(0, -1) : p;
  return new RegExp('^' + body.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + (end ? '$' : '')); };
/** The group for the most specific matching user agent (else '*'); then the longest matching rule wins, and Allow wins a tie. No rule: allowed. */
export function robotsCheck(txt:string, agent:string, path:string) {
  const groups = parseRobots(txt), a = agent.toLowerCase();
  const named = groups.flatMap(g => g.agents.filter(x => x !== '*' && a.includes(x)).map(x => ({ g, len:x.length }))).sort((x, y) => y.len - x.len);
  const group = named[0]?.g ?? groups.find(g => g.agents.includes('*')) ?? null;
  const hits = (group?.rules ?? []).filter(r => robotsRe(r.path).test(path)).sort((x, y) => y.path.length - x.path.length || +y.allow - +x.allow);
  return { allowed:hits.length ? hits[0].allow : true, rule:hits[0] ?? null, group };
}
/** robots.txt requests per second: one per page without a cache; with one, each active host once per refresh period. */
export const robotsLoad = (rate:number, cached:boolean) => cached ? Math.min(rate, CH9.activeHosts / (CH9.robotsRefreshH * 3600)) : rate;
export const robotsSeries = (max:number) => Array.from({ length:13 }, (_, k) => { const r = Math.round(max * k / 12); return { rate:r, none:r, cached:+robotsLoad(r, true).toFixed(1) }; });

// ---- Locality (book ch. 9 p.15) ----
/** Hosts spread evenly over 4 regions. One central crawler is near 1 of them; crawlers in every region are near all of them. */
export function locality(o:{ distributed:boolean; threads:number }) {
  const near = downloader({ threads:o.threads, rttMs:CH9.nearRttMs }), far = downloader({ threads:o.threads, rttMs:CH9.farRttMs });
  const fetchMs = o.distributed ? near.fetchMs : 0.25 * near.fetchMs + 0.75 * far.fetchMs;
  return { fetchMs, nearMs:near.fetchMs, farMs:far.fetchMs, cap:Math.min(o.threads * 1000 / fetchMs, near.nicCap) };
}
export const localitySeries = () => [25, 50, 100, 150, 200, 300, 400].map(t => ({ threads:t, central:Math.round(locality({ distributed:false, threads:t }).cap), local:Math.round(locality({ distributed:true, threads:t }).cap) }));

// ---- Short timeout (book ch. 9 p.15) ----
/** Expected seconds a thread spends per attempt with timeout t (Infinity = no timeout), and the share of pages given up. Response mix: CH9.slowPct, deadPct. */
export function timeoutModel(t:number) {
  const okS = CH9_FETCH_MS / 1000, a = CH9.slowMinS, b = CH9.slowMaxS, ps = CH9.slowPct / 100, pd = CH9.deadPct / 100, po = 1 - ps - pd;
  const ok = Math.min(okS, t), slow = t <= a ? t : t >= b ? (a + b) / 2 : ((t * t - a * a) / 2 + t * (b - t)) / (b - a);
  const perAttempt = po * ok + ps * slow + pd * t;
  const missed = (okS > t ? po : 0) + ps * (t <= a ? 1 : t >= b ? 0 : (b - t) / (b - a)) + pd;
  const perServer = isFinite(perAttempt) ? Math.min(CH9.threads / perAttempt, downloader().nicCap) : 0;
  return { perAttempt, missed, perServer };
}
export const TIMEOUT_STOPS = [0.5, 1, 2, 5, 10, 20, 30, 60, Infinity];
export const timeoutSeries = () => TIMEOUT_STOPS.slice(0, -1).map(t => { const m = timeoutModel(t); return { t, cap:Math.round(m.perServer), missed:+(m.missed * 100).toFixed(1) }; });

// ---- Robustness (book ch. 9 pp.15–16) ----
const ringHosts = Array.from({ length:2000 }, (_, i) => `host${i}.example`);
const ringCache = new Map<string, { ring:number; mod:number }>();
/** Measured share of 2,000 hosts that change downloader when one joins n servers: hash mod n vs a ring with 100 virtual nodes per server. */
export const hostMoves = (n:number) => memo(ringCache, `${n}`, () => {
  const ids = (k:number) => Array.from({ length:k }, (_, i) => ({ id:`dl${i + 1}` })), A = buildRing(ids(n), 100), B = buildRing(ids(n + 1), 100);
  let ring = 0, mod = 0;
  ringHosts.forEach(h => { const x = hash32(h); if (A[ringIndex(A, x)].server !== B[ringIndex(B, x)].server) ring++; if (x % n !== x % (n + 1)) mod++; });
  return { ring:ring / ringHosts.length, mod:mod / ringHosts.length };
});
export const movesSeries = () => Array.from({ length:9 }, (_, k) => { const n = k + 2, m = hostMoves(n);
  return { n, mod:+(m.mod * 100).toFixed(1), ring:+(m.ring * 100).toFixed(1), modTheory:+(movedModN(n) * 100).toFixed(1), ringTheory:+(movedRing(n) * 100).toFixed(1) }; });
/** Downloader that owns a host on a ring of `servers`, skipping dead ones. */
export function crawlOwner(host:string, servers:string[]) {
  const ring = buildRing(servers.map(id => ({ id })), 100); return ring.length ? ring[ringIndex(ring, hash32(host))].server : null;
}
/** Checkpointing: each checkpoint writes CH9.checkpointGB at CH9.diskMBps. A crash loses, on average, half an interval of downloads. */
export function checkpoint(o:{ intervalMin:number; rate:number }) {
  const writeS = CH9.checkpointGB * 1e3 / CH9.diskMBps;
  return { writeS, overheadPct:Math.min(100, writeS / (o.intervalMin * 60) * 100), lostPages:o.rate * o.intervalMin * 60 / 2 };
}
export const CHECKPOINT_STOPS = [1, 2, 5, 10, 15, 30, 60, 120];
export const checkpointSeries = (rate:number) => CHECKPOINT_STOPS.map(m => { const c = checkpoint({ intervalMin:m, rate }); return { min:m, overhead:+c.overheadPct.toFixed(1), lostK:+(c.lostPages / 1000).toFixed(1) }; });
/** Without exception handling, each bad page kills the process: 1 ÷ p pages, then CH9.restartS to come back. */
export function crashModel(o:{ handled:boolean; badPct:number; perServer:number }) {
  if (o.handled || o.badPct <= 0) return { perServer:o.perServer, crashesPerHour:0 };
  const pages = 100 / o.badPct, cycle = pages / o.perServer + CH9.restartS;
  return { perServer:pages / cycle, crashesPerHour:3600 / cycle };
}

// ---- Extensibility (book ch. 9 p.16) ----
/** The PNG Downloader shares the network card: each HTML page now brings pngPerPage × pngBytes more. The Web Monitor reads stored content and adds no downloads. */
export const extensionCap = (png:boolean, pngPerPage:number = CH9.pngPerPage) => CH9.nicMBps * 1e6 / (CH9.pageBytes + (png ? pngPerPage * CH9.pngBytes : 0));
export const extensionSeries = () => Array.from({ length:11 }, (_, k) => ({ png:k, html:Math.round(extensionCap(false)), withPng:Math.round(extensionCap(true, k)) }));

// ---- Problematic content (book ch. 9 pp.16–17) ----
export const TRAP_BASE = 'http://www.spidertrapexample.com';
export const trapUrl = (d:number) => TRAP_BASE + Array.from({ length:d }, (_, i) => i % 2 ? '/bar' : '/foo').join('');
/** Trap pages downloaded before a defence stops the crawler: each level adds 4 characters ("/foo" or "/bar"). */
export function trapCrawled(maxLen:number|null, hostCap:number|null) {
  const byLen = maxLen === null ? Infinity : Math.max(0, Math.floor((maxLen - TRAP_BASE.length) / 4) + 1);
  return Math.min(byLen, hostCap ?? Infinity);
}
export const trapSeries = () => [100, 250, 500, 1000, 2000, 4000, 8000].map(L => ({ len:L, pages:trapCrawled(L, null), mb:trapCrawled(L, null) * CH9.pageBytes / 1e6 }));
/** Assumption: what an average page is made of, by share of bytes. */
export const PAGE_PARTS = [
  { id:'content', name:'Main content', pct:30, noise:false }, { id:'nav', name:'Navigation and boilerplate', pct:15, noise:false },
  { id:'ads', name:'Advertisements', pct:20, noise:true }, { id:'code', name:'Code snippets and scripts', pct:30, noise:true }, { id:'spam', name:'Spam links', pct:5, noise:true },
] as const;

// ---- Wrap up (book ch. 9 p.18) ----
/** Server-side rendering [12]: pages rendered per second and render servers needed (each renders coresPerServer pages at once). JS pages hide their links unless rendered. */
export function rendering(o:{ mode:'none'|'all'|'js'; rate:number; jsPct:number }) {
  const share = o.mode === 'all' ? 1 : o.mode === 'js' ? o.jsPct / 100 : 0, perServer = CH9.coresPerServer * 1000 / CH9.renderMs;
  return { rendered:o.rate * share, servers:Math.ceil(o.rate * share / perServer), perServer, linksFound:o.mode === 'none' ? 1 - o.jsPct / 100 : 1 };
}
export const renderSeries = (jsPct:number) => [0, 200, 400, 600, 800, 1000, 1200, 1600, 2000].map(r => ({ rate:r, all:rendering({ mode:'all', rate:r, jsPct }).servers, js:rendering({ mode:'js', rate:r, jsPct }).servers }));
/** [14] IRLbot's average rate: 6.3 billion pages ÷ 41 days. */
export const IRLBOT_RATE = CH9.irlbotPages / (CH9.irlbotDays * MODEL.secondsPerDay);
/** Per-server capacity against parse time: parsing inside the downloader vs a separate Content Parser (book p.6). */
export const parseSeries = () => [0, 15, 30, 60, 100, 150, 200, 300].map(ms => ({ ms, inline:Math.round(downloader({ inlineParse:true, parseMs:ms }).cap), separate:Math.round(downloader().cap) }));

// ---------- Chapter 10: design a notification system ----------
// "Book ch. 10 p.N" = page N of the chapter 10 PDF. Reference list (book ch. 10 p.15): [1] Twilio SMS, [2] Nexmo SMS, [3] Sendgrid, [4] Mailchimp,
// [5] "You Cannot Have Exactly-Once Delivery" (Brave New Geek), [6] IBM Cloud, "Security in push notifications", [7] RabbitMQ management, queued messages chart.

export type NtChannel = 'ios'|'android'|'sms'|'email';
export const NT_CHANNELS: NtChannel[] = ['ios', 'android', 'sms', 'email'];
export const NT_NAMES: Record<NtChannel, string> = { ios:'iOS push', android:'Android push', sms:'SMS', email:'Email' };
export const NT_QUEUE: Record<NtChannel, string> = { ios:'iOS PN', android:'Android PN', sms:'SMS queue', email:'Email queue' };
export const NT_PROVIDER: Record<NtChannel, string> = { ios:'APNs', android:'FCM', sms:'SMS service', email:'Email service' };

export const CH10 = {
  /** Book ch. 10 p.2: 10 million mobile push notifications, 1 million SMS messages and 5 million emails a day. */
  pushPerDay: 10e6, smsPerDay: 1e6, emailPerDay: 5e6,
  /** Assumption: the book does not split push by platform. Half go to iOS (APNs), half to Android (FCM). */
  iosShare: 0.5,
  /** Apple developer docs (APNs) and Firebase docs (FCM): a remote notification payload may be at most 4,096 bytes. */
  pushMaxBytes: 4096,
  /** 3GPP TS 23.038 and 23.040, as SMS providers [1] [2] document: one SMS carries 140 bytes, i.e. 160 GSM-7 or 70 UCS-2 characters.
   *  In a multi-part SMS a 6-byte header leaves 153 GSM-7 or 67 UCS-2 characters per part. */
  smsGsm7: 160, smsGsm7Part: 153, smsUcs2: 70, smsUcs2Part: 67, smsBytes: 140,
  /** Assumption: bytes sent to APNs or FCM per push request (payload, device token, headers). */
  pushWireBytes: 500,
  /** Assumption: an average HTML email, 50 KB (book ch. 10 p.7 names "constructing HTML pages" as costly). */
  emailKB: 50,
  /** Assumption: one notification log row (event ID, user, channel, template, status, timestamps, rendered text), 1 KB. */
  logRowBytes: 1000,
  /** Assumption: a notification server validates the request, reads the cache and enqueues the event in 5 ms. */
  serverMs: 5,
  /** Assumption: time to build one notification, ms. Email renders an HTML page; push and SMS are short text. */
  renderMs: { ios:2, android:2, sms:1, email:20 } as Record<NtChannel, number>,
  /** Assumption: one call to a third-party service over the internet, ms. Book ch. 10 p.7: "waiting for responses from third party services could take time". */
  providerMs: 200,
  /** Assumption: request threads in the single notification server of the initial design. Each thread waits for the third party before taking the next request. */
  threads: 100,
  /** Assumption: requests one worker keeps in flight to its third-party service. Also the worker's prefetch count from the queue, which RabbitMQ [7] shows as unacked messages. */
  workerConcurrency: 50,
  /** Assumption: workers per queue by default, two so one can fail. */
  workersPerQueue: 2,
  /** Assumption: notification servers in the improved design by default. */
  servers: 2,
  /** Assumption: devices per user who receives push (book ch. 10 p.6: a user can have multiple devices). */
  devicesPerUser: 1.5,
  /** Assumption: share of sends that reach the provider but whose acknowledgment is lost or times out. The sender cannot tell these from lost sends [5]. */
  ackLostPct: 0.1,
  /** Assumption: share of events handed to a worker twice (a service retries its API call, or the queue redelivers after a lost ack). */
  redeliverPct: 1,
  /** Assumption: share of third-party calls that fail (5xx errors, throttling, timeouts). */
  providerFailPct: 2,
  /** Assumption: retries before alerting developers (book ch. 10 p.13: "retry for a predefined number of times"), and the first backoff, doubling each retry. */
  maxRetries: 3, backoffSec: 1,
  /** Assumption: worker crashes per day across the fleet. */
  crashesPerDay: 4,
  /** Book ch. 10 p.12, Figure 10-12 [7]: total queued messages over one minute, read off the figure every 5 s and scaled so the average is 1. */
  burst: [0.4, 1, 0.2, 0.3, 2, 0.5, 2.1, 1, 0.8, 0.2, 0.2, 3.3],
  /** Book ch. 10 p.11: the example push template. */
  templateBody: 'You dreamed of it. We dared it. [ITEM NAME] is back — only until [DATE].',
  templateCta: 'Order Now. Or, Save My [ITEM NAME]',
  /** Book ch. 10 p.3: the example APNs payload. */
  apnsPayload: { aps:{ alert:{ title:'Game Request', body:'Bob wants to play chess', 'action-loc-key':'PLAY' }, badge:5 } },
  /** Book ch. 10 p.1, Figure 10-1: the SMS shown. */
  smsExample: 'S: AT&T phone outage in San Mateo County\nAt&t seven digit phone calls to San Mateo County Dispatch are currently down. If you need to reach San Mateo County Dispatch for any reason; Medical, Police or Fire call 9-1-1.',
  /** Assumption: share of users who opted out of each channel. */
  optOutPct: { push:20, sms:5, email:10 },
  /** Assumption: share of notifications that are transactional (billing, delivery) and exempt from the per-user cap. */
  transactionalPct: 30,
  /** Assumption: per-user cap on other notifications per day, and the average a user is sent. */
  capPerDay: 3, sentPerUser: 4,
  /** Assumption: the Figure 10-13 funnel. Errors at pending (bad token, invalid address) and at sent (provider rejects), clicks and unsubscribes per delivered. */
  errPendingPct: 0.5, errSentPct: 1.5, clickPct: 4, unsubPct: 0.3,
} as const;

// ---- Volumes (book ch. 10 p.2) ----
export type NtVolume = { pushM:number; smsM:number; emailM:number };
export const NT_VOLUME: NtVolume = { pushM:CH10.pushPerDay / 1e6, smsM:CH10.smsPerDay / 1e6, emailM:CH10.emailPerDay / 1e6 };
export const ntPerDay = (v:NtVolume = NT_VOLUME): Record<NtChannel, number> =>
  ({ ios:v.pushM * 1e6 * CH10.iosShare, android:v.pushM * 1e6 * (1 - CH10.iosShare), sms:v.smsM * 1e6, email:v.emailM * 1e6 });
const sumCh = (r:Record<NtChannel, number>) => NT_CHANNELS.reduce((a, c) => a + r[c], 0);
/** 16 million a day at the book's volumes. */
export const NT_TOTAL_DAY = sumCh(ntPerDay());
/** Each channel's share of all notifications: iOS 31.25%, Android 31.25%, SMS 6.25%, email 31.25%. */
export const NT_SHARE = Object.fromEntries(NT_CHANNELS.map(c => [c, ntPerDay()[c] / NT_TOTAL_DAY])) as Record<NtChannel, number>;
/** 16 million ÷ 86,400 s = 185.2 notifications/s on average. */
export const NT_AVG_RPS = NT_TOTAL_DAY / MODEL.secondsPerDay;
/** Book ch. 2: peak = 2 × average = 370.4/s. */
export const NT_PEAK_RPS = NT_AVG_RPS * MODEL.peakFactor;

// ---- Time and capacity per notification ----
/** Render + one third-party call: how long a worker holds one notification. */
export const ntHandoffMs = (c:NtChannel, provMs:number = CH10.providerMs) => CH10.renderMs[c] + provMs;
/** Little's law: a worker with `workerConcurrency` calls in flight, each held ntHandoffMs, sends concurrency ÷ time per second (≈ 247/s for push at 200 ms). */
export const ntWorkerCap = (c:NtChannel, provMs:number = CH10.providerMs) => CH10.workerConcurrency * 1000 / ntHandoffMs(c, provMs);
/** Render time weighted by channel share: 7.6 ms. */
export const ntAvgRenderMs = () => NT_CHANNELS.reduce((a, c) => a + NT_SHARE[c] * CH10.renderMs[c], 0);
/** Unloaded time from API call to hand-off to the third party: server work + render + provider call. */
export const ntBaseMs = (provMs:number = CH10.providerMs) => CH10.serverMs + ntAvgRenderMs() + provMs;
/** Initial design (book ch. 10 p.6): one server does everything synchronously. Little's law: threads ÷ time per notification (≈ 470/s at 200 ms). */
export const ntSingleCap = (provMs:number = CH10.providerMs) => CH10.threads * 1000 / ntBaseMs(provMs);

export type NtWorkers = Record<NtChannel, number>;
export const NT_WORKERS: NtWorkers = { ios:CH10.workersPerQueue, android:CH10.workersPerQueue, sms:CH10.workersPerQueue, email:CH10.workersPerQueue };
/**
 * Improved design (book ch. 10 p.8): notification servers enqueue; per-channel workers drain each queue.
 * A channel saturates once traffic × its share exceeds its workers' capacity. A channel whose provider or workers are down is buffered
 * by its queue: it grows a backlog but does not limit the others, so it leaves the capacity calculation.
 */
export function ntPipeline(o:{ load:number; workers?:NtWorkers; servers?:number; provMs?:number; down?:NtChannel[] }) {
  const workers = o.workers ?? NT_WORKERS, servers = o.servers ?? CH10.servers, prov = o.provMs ?? CH10.providerMs;
  const ch = NT_CHANNELS.map(c => { const down = !!o.down?.includes(c) || workers[c] === 0, cap = down ? 0 : workers[c] * ntWorkerCap(c, prov), arr = o.load * NT_SHARE[c];
    return { c, arr, cap, down, util: cap > 0 ? arr / cap : Infinity, growing: down || arr > cap, bound: down ? Infinity : cap / NT_SHARE[c] }; });
  const serverCap = servers * MODEL.rpsPerServer;
  return { ch, serverCap, cap: Math.min(serverCap, ...ch.map(x => x.bound)), baseMs: ntBaseMs(prov), callerMs: CH10.serverMs };
}
/** Capacity of the two designs against third-party response time: the queue lets workers keep many calls in flight while callers return at once. */
export const ntDesignSeries = () => [50, 100, 200, 300, 500, 750, 1000, 1500, 2000].map(ms => ({ ms,
  single: Math.round(ntSingleCap(ms)), queued: Math.round(ntPipeline({ load:0, provMs:ms }).cap) }));

/** Queue backlog per minute when the consumer stops from minute `from` for `downMin` minutes. Drain time = peak ÷ (capacity − arrivals). */
export function ntBacklog(o:{ arr:number; cap:number; downMin:number; from?:number; minutes?:number }) {
  const minutes = o.minutes ?? 30, from = o.from ?? 5; let q = 0, peak = 0; const series:{ t:number; backlog:number }[] = [{ t:0, backlog:0 }];
  for (let t = 1; t <= minutes; t++) { const c = t > from && t <= from + o.downMin ? 0 : o.cap; q = Math.max(0, q + (o.arr - c) * 60); peak = Math.max(peak, q); series.push({ t, backlog:Math.round(q) }); }
  return { series, peak, drainMin: o.cap > o.arr ? peak / (o.cap - o.arr) / 60 : Infinity, growing: o.cap <= o.arr };
}

// ---- Back-of-the-envelope (book ch. 10 p.2 volumes) ----
export type NtEstInput = NtVolume & { years:number; logBytes:number; emailKB:number };
export const NT_EST_DEFAULTS: NtEstInput = { ...NT_VOLUME, years:1, logBytes:CH10.logRowBytes, emailKB:CH10.emailKB };
export function ntEstimate(x:NtEstInput) {
  const day = ntPerDay(x), total = sumCh(day), avg = total / MODEL.secondsPerDay, peak = avg * MODEL.peakFactor;
  const rows = NT_CHANNELS.map(c => { const a = day[c] / MODEL.secondsPerDay, p = a * MODEL.peakFactor;
    return { c, perDay:day[c], avg:a, peak:p, workers:Math.max(1, Math.ceil(p / (ntWorkerCap(c) * MODEL.targetUtilization))) }; });
  const wire = (day.ios + day.android) * CH10.pushWireBytes + day.sms * CH10.smsBytes + day.email * x.emailKB * 1000;
  const logDay = total * x.logBytes;
  return { day, total, avg, peak, rows, servers:serversNeeded(peak), wireDay:wire, wireMbps:wire * 8 / MODEL.secondsPerDay / 1e6,
    emailWireShare: wire > 0 ? day.email * x.emailKB * 1000 / wire : 0, logDay, logTotal: logDay * 365 * x.years, providerCallsDay: total };
}
export const ntLogSeries = (x:NtEstInput) => Array.from({ length:6 }, (_, y) => ({ year:y, tb: +(ntEstimate(x).logDay * 365 * y / 1e12).toFixed(2), node:MODEL.shardStorageTB }));

// ---- Payloads and SMS parts ----
export const utf8Bytes = (s:string) => new TextEncoder().encode(s).length;
const GSM7 = '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM7_EXT = '^{}\\[~]|€\f';
/** SMS encoding and parts (3GPP TS 23.038/23.040). GSM-7 extension characters take two units; UCS-2 counts UTF-16 code units, so an emoji takes two. */
export function smsParts(text:string) {
  const chars = [...text], gsm = chars.every(ch => GSM7.includes(ch) || GSM7_EXT.includes(ch));
  const units = gsm ? chars.reduce((a, ch) => a + (GSM7_EXT.includes(ch) ? 2 : 1), 0) : text.length;
  const single = gsm ? CH10.smsGsm7 : CH10.smsUcs2, part = gsm ? CH10.smsGsm7Part : CH10.smsUcs2Part;
  const offenders = gsm ? [] : [...new Set(chars.filter(ch => !GSM7.includes(ch) && !GSM7_EXT.includes(ch)))];
  return { encoding: gsm ? 'GSM-7' : 'UCS-2', units, single, part, parts: units === 0 ? 0 : units <= single ? 1 : Math.ceil(units / part), offenders };
}

/** Parts needed against message length, for an all-GSM-7 text and for one with a single non-GSM-7 character. */
export const smsPartsSeries = () => Array.from({ length:21 }, (_, k) => { const len = k * 20;
  const parts = (single:number, part:number) => len === 0 ? 0 : len <= single ? 1 : Math.ceil(len / part);
  return { len, gsm:parts(CH10.smsGsm7, CH10.smsGsm7Part), ucs:parts(CH10.smsUcs2, CH10.smsUcs2Part) }; });

// ---- Security (book ch. 10 p.11, [6]) ----
/** Share `spamPct` of calls carries no valid appKey/appSecret. With authentication on, the notification servers reject those before the queue. */
export function ntAuth(o:{ load:number; spamPct:number; on:boolean }) {
  const spam = o.load * o.spamPct / 100;
  return { spam, legit: o.load - spam, admitted: o.on ? o.load - spam : o.load, rejected: o.on ? spam : 0 };
}
export const ntAuthSeries = (load:number) => Array.from({ length:10 }, (_, k) => { const spamPct = k * 10;
  return { spamPct, off: Math.round(ntAuth({ load, spamPct, on:false }).admitted), on: Math.round(ntAuth({ load, spamPct, on:true }).admitted) }; });

// ---- Templates (book ch. 10 p.11) ----
/** Fill [PARAM] placeholders. Any left empty is reported, so the system refuses to send "[DATE]" to a user. */
export function ntRender(tpl:string, params:Record<string, string>) {
  const missing:string[] = [];
  const text = tpl.replace(/\[([A-Z ]+)\]/g, (m, k:string) => { const v = params[k]?.trim(); if (!v) { if (!missing.includes(k)) missing.push(k); return m; } return v; });
  return { text, missing };
}

// ---- Reliability (book ch. 10 p.10) ----
/** Little's law: notifications a worker holds at once = its arrival rate × hand-off time. A crash without a notification log loses them. */
export function ntCrashLoss(o:{ crashesPerDay:number; logOn:boolean; workers?:number; rate?:number }) {
  const rate = o.rate ?? NT_AVG_RPS, workers = o.workers ?? NT_CHANNELS.length * CH10.workersPerQueue;
  const handoffSec = NT_CHANNELS.reduce((a, c) => a + NT_SHARE[c] * ntHandoffMs(c), 0) / 1000;
  const perWorker = rate * handoffSec / workers, lostDay = o.logOn ? 0 : o.crashesPerDay * perWorker;
  return { perWorker, lostDay, lostYear: lostDay * 365 };
}
export type NtMode = 'most'|'least'|'dedupe';
/**
 * Delivery guarantees [5]. At most once: never retry, so every failed send is lost. At least once: retry until acknowledged, so nothing is lost,
 * but a send whose acknowledgment was lost goes out again, and so does an event handed over twice. Dedupe on event ID drops the second hand-over,
 * but not the lost-acknowledgment case: the worker cannot know the first send arrived.
 */
export function ntDelivery(o:{ mode:NtMode; n?:number; failPct?:number; ackLostPct?:number; redeliverPct?:number }) {
  const n = o.n ?? NT_TOTAL_DAY, f = (o.failPct ?? CH10.providerFailPct) / 100, a = (o.ackLostPct ?? CH10.ackLostPct) / 100, r = (o.redeliverPct ?? CH10.redeliverPct) / 100;
  if (o.mode === 'most') return { lost: n * f, dup: 0 };
  return { lost: 0, dup: n * (a + (o.mode === 'least' ? r : 0)) };
}
export const ntDeliverySeries = (redeliverPct:number = CH10.redeliverPct) => [0, 0.05, 0.1, 0.2, 0.5, 1, 1.5, 2].map(a => ({ ack:a,
  least: Math.round(ntDelivery({ mode:'least', ackLostPct:a, redeliverPct }).dup), dedupe: Math.round(ntDelivery({ mode:'dedupe', ackLostPct:a, redeliverPct }).dup) }));

// ---- Retry (book ch. 10 pp.11, 13) ----
/** Independent failures with probability f per attempt and R retries: delivered = 1 − f^(R+1), attempts = (1 − f^(R+1)) ÷ (1 − f). Exponential backoff waits b × (2^R − 1) in all. */
export function ntRetry(o:{ failPct:number; retries:number; backoffSec:number; outageSec?:number }) {
  const f = Math.min(1, o.failPct / 100), R = o.retries, giveUp = f ** (R + 1);
  const attempts = f >= 1 ? R + 1 : (1 - giveUp) / (1 - f), windowSec = o.backoffSec * (2 ** R - 1);
  return { delivered: 1 - giveUp, giveUp, attempts, windowSec, survivesOutage: (o.outageSec ?? 0) < windowSec };
}
export const ntRetrySeries = (failPct:number) => Array.from({ length:7 }, (_, R) => { const r = ntRetry({ failPct, retries:R, backoffSec:1 });
  return { R, delivered: +(r.delivered * 100).toFixed(4), attempts: +r.attempts.toFixed(3) }; });

// ---- Settings and rate limiting (book ch. 10 p.11) ----
/** Share of notifications still sent after opt-outs, weighted by channel. The check runs before enqueueing, so skipped ones cost no queue, worker or provider work. */
export const ntOptInShare = (opt:{ push:number; sms:number; email:number }) =>
  (NT_SHARE.ios + NT_SHARE.android) * (1 - opt.push / 100) + NT_SHARE.sms * (1 - opt.sms / 100) + NT_SHARE.email * (1 - opt.email / 100);
/** E[min(N, K)] for N ~ Poisson(m): Σ_{j=1..K} P(N ≥ j). */
export function poissonCapped(m:number, K:number) {
  let p = Math.exp(-m), cdf = 0, e = 0;
  for (let j = 1; j <= K; j++) { cdf += p; e += 1 - cdf; p = p * m / j; }
  return e;
}
/** Per-user cap of K a day on non-transactional notifications; transactional ones always pass. A user is sent Poisson(m) a day. */
export function ntUserCap(o:{ mean:number; cap:number; transPct:number; exempt:boolean }) {
  const t = o.exempt ? o.transPct / 100 : 0, capped = o.mean * (1 - t), delivered = o.mean * t + poissonCapped(capped, o.cap);
  return { delivered, dropped: o.mean - delivered, passShare: o.mean > 0 ? delivered / o.mean : 1 };
}
export const ntCapSeries = (cap:number, transPct:number, exempt:boolean) => Array.from({ length:11 }, (_, k) => { const m = k * 2;
  return { m, sent:m, delivered: +ntUserCap({ mean:m, cap, transPct, exempt }).delivered.toFixed(2) }; });

// ---- Monitoring (book ch. 10 p.11, Figure 10-12, [7]) ----
/**
 * One minute of the iOS PN queue, per second. Arrivals follow CH10.burst. Workers take up to C = workers × ntWorkerCap per second.
 * Unacked [7] = messages delivered to workers and not yet acknowledged = throughput × hand-off time (Little's law), at most workers × prefetch.
 * Ready [7] = messages waiting in the queue. Total = ready + unacked. Sampled every 5 s, as the figure is.
 */
export function ntMonitor(o:{ arrAvg:number; workers:number; c?:NtChannel }) {
  const c = o.c ?? 'ios', C = o.workers * ntWorkerCap(c), T = ntHandoffMs(c) / 1000, pre = o.workers * CH10.workerConcurrency;
  let q = 0, peak = 0; const series:{ t:string; ready:number; unacked:number; total:number }[] = [];
  for (let s = 0; s < 60; s++) {
    const a = o.arrAvg * CH10.burst[Math.floor(s / 5)], served = Math.min(q + a, C); q = q + a - served;
    const unacked = Math.min(pre, served * T); peak = Math.max(peak, q + unacked);
    if (s % 5 === 4) { const sec = 5 + s + 1, mm = 2 + Math.floor(sec / 60), ss = sec % 60;
      series.push({ t:`09:0${mm}:${String(ss).padStart(2, '0')}`, ready:Math.round(q), unacked:Math.round(unacked), total:Math.round(q + unacked) }); }
  }
  const peakArr = o.arrAvg * Math.max(...CH10.burst);
  return { series, peak, ready:q, cap:C, peakArr, needed: Math.max(1, Math.ceil(peakArr / ntWorkerCap(c))) };
}

// ---- Events tracking (book ch. 10 p.12, Figure 10-13) ----
export function ntFunnel(o:{ n?:number; errPendingPct:number; errSentPct:number; clickPct:number; unsubPct:number }) {
  const n = o.n ?? NT_TOTAL_DAY, errP = n * o.errPendingPct / 100, sent = n - errP, errS = sent * o.errSentPct / 100, deliver = sent - errS;
  const click = deliver * o.clickPct / 100, unsub = deliver * o.unsubPct / 100, events = n + sent + deliver + click + unsub + errP + errS;
  return { start:n, pending:n, sent, deliver, click, unsub, error:errP + errS, events, eventsPerSec: events / MODEL.secondsPerDay, deliveryRate: deliver / n, clickRate: deliver > 0 ? click / deliver : 0 };
}

// ---------- Chapter 12: design a chat system ----------
// "Book ch. 12 p.N" = page N of the chapter 12 PDF. [n] = the chapter's reference list (book ch. 12 p.22):
// [1] Letuchy, Erlang at Facebook (Facebook Chat); [2] The Verge, Messenger and WhatsApp process 60 billion messages a day; [3] Wikipedia, Long tail;
// [4] Facebook Engineering, The Underlying Technology of Messages (HBase); [5] Discord, How Discord Stores Billions of Messages (Cassandra);
// [6] Twitter, Announcing Snowflake; [7] Apache ZooKeeper; [8] InfoQ, the evolution of WeChat's backend; [9] WhatsApp, end-to-end encryption; [10] Slack, Flannel.

export const CH12 = {
  /** Book ch. 12 p.2: 50 million daily active users. */
  dau: 50e6,
  /** Book ch. 12 p.2: a group has at most 100 people. */
  groupMax: 100,
  /** Book ch. 12 p.2: text is shorter than 100,000 characters. */
  maxChars: 100_000,
  /** Book ch. 12 p.8: 1M concurrent users. */
  concurrent: 1e6,
  /** Book ch. 12 p.8: about 10K of memory per connection (decimal: 1M × 10 KB = 10 GB, as the book rounds). */
  connKB: 10,
  /** Book ch. 12 p.10 [2]: Facebook Messenger and WhatsApp process 60 billion messages a day. */
  industryMsgsPerDay: 60e9,
  /** Book ch. 12 pp.16, 20 [8]: WeChat limits a group to 500 members. */
  wechatGroupCap: 500,
  /** Book ch. 12 p.18, Figure 12-18: a heartbeat every 5 s; offline after x = 30 s without one ("arbitrarily chosen"). */
  heartbeatS: 5, offlineAfterS: 30,
  /** Book ch. 12 p.15, Figure 12-13: cur_max_message_id on User A's phone and laptop. */
  phoneMaxId: 653, laptopMaxId: 842,
  /** Book ch. 12 p.20: a group with 100,000 members generates 100,000 events per status change. */
  bigGroup: 100_000,
  /** Book ch. 12 p.10: the read to write ratio is about 1:1 for one-on-one chat. */
  readsPerWrite: 1,
  /** Book ch. 12 p.21: a chat server may hold "hundreds of thousands, or even more" connections. The model uses the low end. */
  connsPerServer: 100_000,
  /** Book ch. 12 p.11, Figures 12-9 and 12-10: bigint columns are 8 bytes; a timestamp is stored in 8 bytes. */
  bigintBytes: 8, timestampBytes: 8,
  /** Assumption: messages sent per daily active user per day. 50M × 40 = 2 billion a day, a thirtieth of [2]. */
  msgsPerUserPerDay: 40,
  /** Assumption: average message length in characters, 1 byte each (book ch. 2 p.2). */
  avgChars: 100,
  /** Assumption: messages one chat server relays per second over open WebSockets. */
  msgsPerServer: 5000,
  /** Assumption: one-way network time between a phone and the data center. */
  oneWayMs: 50,
  /** Book ch. 2 Table 2-2: round trip within the same data center, 0.5 ms. */
  dcRttMs: op('dc', 2010) / 1e6,
  /** Book ch. 2 Table 2-2: disk seek, 10 ms. */
  seekMs: op('seek', 2010) / 1e6,
  /** Book ch. 2 Table 2-2: CA → Netherlands → CA, 150 ms. Used for a user on another continent. */
  farRttMs: op('cann', 2010) / 1e6,
  /** Assumption: round trip to a data center in the user's own region. */
  nearRttMs: 20,
  /** Assumption: a new HTTPS connection costs 3 round trips before the request (TCP 1, TLS 1.2 2). */
  handshakeRtts: 3,
  /** Assumption: a keep-alive connection is closed after 60 s idle. */
  keepAliveIdleS: 60,
  /** Assumption: bytes of HTTP request and response headers per poll. */
  httpHeaderBytes: 800,
  /** RFC 6455: a short client-to-server frame has a 2-byte header plus a 4-byte mask. */
  wsFrameBytes: 6,
  /** Assumption: the long-polling timeout. */
  longPollTimeoutS: 30,
  /** Assumption: RAM in one large cloud server, GB. */
  boxRamGB: 256,
  /** Assumption: heartbeats one presence server handles per second. */
  heartbeatsPerServer: 50_000,
  /** Assumption: share of messages sent to groups, and the book's three-member example as the default group (p.16). */
  groupSharePct: 30, groupDefault: 3,
  /** Assumption: bytes per index entry (key + pointer) in a relational message index, and RAM of one database node, GB. */
  indexEntryBytes: 32, dbRamGB: 256,
  /** Assumption: extra disk seeks for a B-tree lookup once its index no longer fits in memory. */
  btreeDiskLevels: 2,
  /** Assumption: share of history reads that hit recent, cached messages (book p.10: only recent chats are accessed frequently). */
  hotReadPct: 90,
  /** Assumption: friend or group-member status changes per hour, and how often a user opens a group per hour. */
  statusChangesPerHour: 6, groupOpensPerHour: 2,
  /** Assumption: member statuses shown, and so fetched, on one screen of a group. */
  presencePage: 50,
  /** Assumption: sign-in (service discovery) requests the API tier answers per second. */
  discoveryPerSec: 10_000,
  /** Assumption: a chat server is "full" for service discovery above 80% of its connections. */
  discoveryMaxUtil: 0.8,
  /** Assumption: push notification delivery through Apple or Google push services, ms. */
  pushMs: 500,
  /** Assumption: share of messages that carry a photo, and photo sizes: camera original, compressed, thumbnail. */
  photoPct: 5, photoRawBytes: 3e6, photoBytes: 300e3, thumbBytes: 20e3,
  /** Assumption: times a user opens a conversation per day, and messages loaded per open without a client cache. */
  opensPerDay: 20, loadPerOpen: 50,
  /** Assumption: requests made while the app starts (session, channels, recent messages). */
  bootRequests: 3,
  /** Assumption: first retry after 1 s, doubling each time (exponential backoff). */
  retryBaseS: 1,
} as const;

/** Book ch. 12 Figures 12-9 and 12-10: three bigint columns, a timestamp and the text, one byte per character. */
export const msgRowBytes = (chars:number) => 3 * CH12.bigintBytes + CH12.timestampBytes + chars;

// ---- Back-of-the-envelope estimate (book p.2: 50M DAU; p.8: 1M concurrent × 10 KB) ----
export type ChatEstInput = { dauM:number; msgs:number; chars:number; concPct:number; connKB:number; peakX:number; years:number };
export const CHAT_EST_DEFAULTS: ChatEstInput = { dauM:CH12.dau / 1e6, msgs:CH12.msgsPerUserPerDay, chars:CH12.avgChars, concPct:CH12.concurrent / CH12.dau * 100,
  connKB:CH12.connKB, peakX:MODEL.peakFactor, years:5 };
export function chatEstimate(x:ChatEstInput) {
  const users = x.dauM * 1e6, perDay = users * x.msgs, qps = perDay / MODEL.secondsPerDay, peak = qps * x.peakX;
  const rowBytes = msgRowBytes(x.chars), dayBytes = perDay * rowBytes, yearBytes = dayBytes * 365, totalBytes = yearBytes * x.years;
  const concurrent = users * x.concPct / 100, connBytes = concurrent * x.connKB * 1e3;
  const byConn = Math.max(1, Math.ceil(concurrent / (CH12.connsPerServer * MODEL.targetUtilization)));
  const byMsg = Math.max(1, Math.ceil(peak / (CH12.msgsPerServer * MODEL.targetUtilization)));
  return { perDay, qps, peak, rowBytes, dayBytes, yearBytes, totalBytes, concurrent, connBytes, byConn, byMsg, servers:Math.max(byConn, byMsg),
    bound: byConn >= byMsg ? 'connections' : 'messages' as 'connections'|'messages' };
}
/** Stored history (TB) at the end of each year. History is kept forever (book p.2). */
export const chatStorageSeries = (x:ChatEstInput) => Array.from({ length:10 }, (_, k) => ({ year:k + 1, tb:+(chatEstimate(x).yearBytes * (k + 1) / 1e12).toFixed(1) }));
/** Chat servers needed against DAU: the connection limit vs the message limit. */
export const chatServerSeries = (x:ChatEstInput) => [10, 25, 50, 100, 200, 300, 500].map(d => { const e = chatEstimate({ ...x, dauM:d }); return { dau:d, conn:e.byConn, msg:e.byMsg }; });
const CH12_EST = chatEstimate(CHAT_EST_DEFAULTS);
/** The book's scale at peak: 50M × 40 ÷ 86,400 × 2 = 46,296 messages/s. */
export const CH12_PEAK = CH12_EST.peak;
/** Chat servers for that peak: max(⌈1M ÷ (100k × 0.7)⌉, ⌈46,296 ÷ (5,000 × 0.7)⌉) = max(15, 14) = 15. */
export const CH12_SERVERS = CH12_EST.servers;
export const CH12_FLEET_CAP = CH12_SERVERS * CH12.msgsPerServer;
/** Unloaded delivery: phone → chat server 1, ID generator, sync queue, chat server 2 (three data-center round trips), → phone. 101.5 ms. */
export const CH12_DELIVERY_MS = 2 * CH12.oneWayMs + 3 * CH12.dcRttMs;

// ---- Receiving: polling, long polling, WebSocket (book pp.3–6) ----
export type Transport = 'poll'|'long'|'ws';
/**
 * Receive side for `users` online users when `msgRate` messages/s are delivered (each online user receives r = msgRate ÷ users per second, at random).
 * Polling: users ÷ interval requests/s; a poll is empty with chance e^(−r·I); a message waits I/2 on average, then one way.
 * Long polling: a request is held for E[min(next message, T)] = (1 − e^(−rT)) ÷ r, then a round trip to re-ask; empty (timed out) with chance e^(−rT).
 * WebSocket: one frame per message; one way.
 */
export function transport(mode:Transport, o:{ msgRate:number; users?:number; intervalS?:number; timeoutS?:number }) {
  const users = o.users ?? CH12.concurrent, r = o.msgRate / users, ow = CH12.oneWayMs / 1000;
  const I = o.intervalS ?? 5, T = o.timeoutS ?? CH12.longPollTimeoutS;
  let req:number, empty:number, delayMs:number, open:number, overheadBps:number;
  if (mode === 'poll') {
    req = users / I; empty = Math.exp(-r * I); delayMs = I * 500 + CH12.oneWayMs; open = users * Math.min(1, 2 * ow / I); overheadBps = req * CH12.httpHeaderBytes;
  } else if (mode === 'long') {
    const hold = r > 0 ? (1 - Math.exp(-r * T)) / r : T, cycle = hold + 2 * ow;
    req = users / cycle; empty = Math.exp(-r * T); delayMs = CH12.oneWayMs * (1 + 2 * ow / cycle); open = users * hold / cycle; overheadBps = req * CH12.httpHeaderBytes;
  } else { req = o.msgRate; empty = 0; delayMs = CH12.oneWayMs; open = users; overheadBps = req * CH12.wsFrameBytes; }
  /** An HTTP request costs a normal web request (MODEL.rpsPerServer); a frame on an open socket costs a relayed message (CH12.msgsPerServer). */
  const perServer = mode === 'ws' ? CH12.msgsPerServer : MODEL.rpsPerServer;
  const servers = Math.max(Math.ceil(req / (perServer * MODEL.targetUtilization)), Math.ceil(open / (CH12.connsPerServer * MODEL.targetUtilization)), 1);
  return { req, empty, delayMs, open, overheadBps, perServer, servers };
}
export const TRANSPORT_STOPS = [1, 2, 5, 10, 20, 30, 60, 120];
/** Receive-side requests per second against the poll interval (polling) or timeout (long polling); WebSocket does not depend on either. */
export const transportSeries = (msgRate:number) => TRANSPORT_STOPS.map(s => ({ s,
  poll:Math.round(transport('poll', { msgRate, intervalS:s }).req), long:Math.round(transport('long', { msgRate, timeoutS:s }).req), ws:Math.round(transport('ws', { msgRate }).req) }));
/** Average delay to receive a message against the poll interval. */
export const delaySeries = (msgRate:number) => TRANSPORT_STOPS.map(s => ({ s, poll:Math.round(transport('poll', { msgRate, intervalS:s }).delayMs),
  long:Math.round(transport('long', { msgRate, timeoutS:s }).delayMs), ws:Math.round(transport('ws', { msgRate }).delayMs) }));
/** Book p.5: with round robin over n stateless servers, the message lands where the receiver's long poll is held with chance 1/n. */
export const roundRobinMiss = (n:number) => 1 - 1 / Math.max(1, n);

/** Book p.3: sending over HTTP. Keep-alive reuses the connection while messages come less than CH12.keepAliveIdleS apart. */
export function httpSend(gapS:number, keepAlive:boolean) {
  const rtt = 2 * CH12.oneWayMs, reuse = keepAlive && gapS < CH12.keepAliveIdleS, rtts = reuse ? 1 : 1 + CH12.handshakeRtts;
  return { reuse, rtts, ms:rtts * rtt, handshakesPerHour:reuse ? 0 : 3600 / gapS };
}
export const httpSendSeries = () => [2, 10, 20, 30, 45, 59, 61, 90, 120].map(g => ({ gap:g, plain:httpSend(g, false).ms, keep:httpSend(g, true).ms, ws:2 * CH12.oneWayMs }));

/** RFC 6455 §4.2.2: Sec-WebSocket-Accept = base64(SHA-1(key + this GUID)). */
export const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64(bytes:number[]) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b, c] = [bytes[i], bytes[i + 1], bytes[i + 2]], n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (b === undefined ? '=' : B64[(n >> 6) & 63]) + (c === undefined ? '=' : B64[n & 63]);
  }
  return s;
}
export function wsAccept(key:string) { const h = sha1(key.trim() + WS_GUID); return base64(Array.from({ length:20 }, (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16))); }

// ---- One server (book p.8) ----
export const connMemoryGB = (users:number, connKB:number = CH12.connKB) => users * connKB * 1e3 / 1e9;
export const connMemorySeries = (connKB:number) => [0.5, 1, 2, 5, 10, 20, 30].map(m => ({ users:m, gb:+connMemoryGB(m * 1e6, connKB).toFixed(1), box:CH12.boxRamGB }));

// ---- Storage: relational vs key-value for chat history (book p.10) ----
/**
 * A random read of a message `months` old, history growing at CH12 rates. Recent reads (CH12.hotReadPct) are served from memory either way.
 * One relational node: once its index outgrows RAM, a lookup costs CH12.btreeDiskLevels extra seeks (the long tail [3]).
 * Key-value store: nodes are added as data grows (MODEL.shardStorageTB each), so each node's index stays in memory: one seek.
 */
export function historyRead(months:number, kind:'sql'|'kv') {
  const rows = CH12.dau * CH12.msgsPerUserPerDay * 30 * months, indexBytes = rows * CH12.indexEntryBytes;
  const fit = Math.min(1, CH12.dbRamGB * 1e9 / Math.max(indexBytes, 1));
  const tailMs = CH12.dcRttMs + CH12.seekMs * (1 + (kind === 'sql' ? CH12.btreeDiskLevels * (1 - fit) : 0));
  const hot = CH12.hotReadPct / 100, avgMs = hot * CH12.dcRttMs + (1 - hot) * tailMs;
  const dataBytes = rows * msgRowBytes(CH12.avgChars), nodes = kind === 'kv' ? Math.max(1, Math.ceil(dataBytes / (MODEL.shardStorageTB * 1e12))) : 1;
  return { rows, indexBytes, fit, tailMs, avgMs, dataBytes, nodes };
}
export const historySeries = () => [0.1, 0.25, 0.5, 1, 3, 6, 12, 24, 36, 60].map(m => ({ m, sql:+historyRead(m, 'sql').tailMs.toFixed(1), kv:+historyRead(m, 'kv').tailMs.toFixed(1) }));

// ---- Message IDs (book p.12) ----
export type IdGen = 'auto'|'snow'|'local';
/** IDs per second: one auto_increment counter on one database; snowflake 2^12 per ms per generator [6]; one local counter per channel, spread over the KV nodes. */
export const idCapacity = (gen:IdGen, nodes:number) => gen === 'auto' ? MODEL.dbQpsPerNode : gen === 'snow' ? nodes * 2 ** CH7.sequenceBits * 1000 : nodes * MODEL.dbQpsPerNode;
export const idSeries = () => [1, 2, 4, 6, 8, 12, 16].map(n => ({ n, auto:idCapacity('auto', n), snow:idCapacity('snow', n), local:idCapacity('local', n) }));

// ---- Service discovery (book p.13) ----
export const CHAT_REGIONS = ['US', 'Europe', 'Asia'] as const;
/** Round trip from a user's region to a server's region: same region CH12.nearRttMs, else CH12.farRttMs. */
export const regionRtt = (a:number, b:number) => a === b ? CH12.nearRttMs : CH12.farRttMs;
export type ChatSrv = { id:string; region:number; util:number; up:boolean };
/** Book p.13: pick by location and capacity. Servers under CH12.discoveryMaxUtil qualify; nearest first, then least loaded. */
export function pickServer(userRegion:number, servers:ChatSrv[]) {
  const ok = servers.filter(s => s.up && s.util < CH12.discoveryMaxUtil);
  return ok.sort((a, b) => regionRtt(userRegion, a.region) - regionRtt(userRegion, b.region) || a.util - b.util)[0] ?? null;
}

// ---- One-on-one flow (book p.14) ----
/** Book p.14 steps with modeled times. Step 4 runs beside 5.a, so it is off the delivery path. */
export const deliverySteps = (online:boolean) => [
  { step:'1', what:'User A → Chat server 1', ms:CH12.oneWayMs, path:true },
  { step:'2', what:'Message ID from the ID generator', ms:CH12.dcRttMs, path:true },
  { step:'3', what:'Chat server 1 → message sync queue', ms:CH12.dcRttMs, path:true },
  { step:'4', what:'Queue → key-value store', ms:CH12.dcRttMs, path:false },
  ...(online ? [{ step:'5.a', what:'Queue → Chat server 2', ms:CH12.dcRttMs, path:true }, { step:'6', what:'Chat server 2 → User B', ms:CH12.oneWayMs, path:true }]
    : [{ step:'5.b', what:'Queue → PN servers → phone', ms:CH12.pushMs, path:true }]),
];
/** While the KV store is down the queue buffers writes; it drains with spare write capacity (drainX × normal − incoming). */
export function queueBacklog(rate:number, outageS:number, drainX:number) {
  const depth = rate * outageS, spare = rate * (drainX - 1);
  return { depth, drainS:spare > 0 ? depth / spare : Infinity };
}

// ---- Group chat (book pp.15–16) ----
/** Copies written per second when group messages are copied to every other member's inbox. */
export function groupFanout(load:number, members:number, groupPct:number = CH12.groupSharePct) {
  const g = groupPct / 100, deliveries = load * (1 - g) + load * g * Math.max(0, members - 1);
  return { deliveries, copiesPerMsg:Math.max(0, members - 1), bytesPerDay:deliveries * msgRowBytes(CH12.avgChars) * MODEL.secondsPerDay };
}
export const groupSeries = () => [3, 10, 50, 100, 200, 500, 1000, 5000].map(m => ({ m, inbox:m - 1, shared:1 }));
/** Reads to catch up: one inbox, or one read per conversation. */
export const inboxSeries = () => [1, 2, 5, 10, 20, 50, 100].map(c => ({ c, inbox:1, perChannel:c }));

// ---- Presence (book pp.17–20) ----
/** Book p.18 heartbeats. Assumption: an hour of commuting with these disconnections (seconds), as in the book's tunnel example. */
export const COMMUTE_GAPS = [3, 8, 2, 25, 12, 45, 4, 70, 6, 18];
/**
 * Status changes per hour. Naive: every disconnection is offline then online. Heartbeat: the server sees the last beat on average h/2 before the drop,
 * so a gap shows as offline only when gap + h/2 > x. If x < h the user flickers offline between beats.
 */
export function presenceFlips(h:number, x:number) {
  const naive = 2 * COMMUTE_GAPS.length;
  if (x < h) return { naive, beat:2 * Math.floor(3600 / h), shown:COMMUTE_GAPS.length, detectS:0, flicker:true };
  const shown = COMMUTE_GAPS.filter(g => g + h / 2 > x).length;
  return { naive, beat:2 * shown, shown, detectS:x - h / 2, flicker:false };
}
export const heartbeatSeries = (h:number) => [5, 10, 15, 20, 30, 45, 60, 90].map(x => { const p = presenceFlips(h, x); return { x, naive:p.naive, beat:p.beat, detect:+p.detectS.toFixed(1) }; });
export const presenceServers = (users:number, h:number) => Math.max(1, Math.ceil(users / h / (CH12.heartbeatsPerServer * MODEL.targetUtilization)));
/** Book p.19–20. Push: each change goes to every other member, M(M−1)c per hour. Pull: a member fetches one screen of statuses when entering a group. */
export function presenceFanout(members:number, c:number = CH12.statusChangesPerHour, o:number = CH12.groupOpensPerHour) {
  return { perChange:members - 1, push:members * (members - 1) * c / 3600, pull:members * o * Math.min(members - 1, CH12.presencePage) / 3600, pullReq:members * o / 3600 };
}
export const fanoutSeries = () => [4, 10, 100, 500, 1000, 10_000, 100_000].map(m => { const f = presenceFanout(m); return { m, push:Math.max(0.01, +f.push.toPrecision(3)), pull:Math.max(0.01, +f.pull.toPrecision(3)) }; });

// ---- Wrap up (book p.21) ----
export function failover(o:{ servers:number; dead:number; jitterS:number; users?:number }) {
  const users = o.users ?? CH12.concurrent, per = users / o.servers, moved = per * o.dead, rate = moved / Math.max(1, o.jitterS);
  const left = Math.max(0, o.servers - o.dead), perLeft = left ? users / left : Infinity;
  const served = Math.min(rate, CH12.discoveryPerSec);
  return { per, moved, rate, perLeft, full:perLeft > CH12.connsPerServer, overload:rate > CH12.discoveryPerSec, recoverS:moved / Math.max(served, 1) };
}
export const failoverSeries = (dead:number, servers:number) => [0, 5, 10, 30, 60, 120, 300].map(j => ({ j, rate:Math.round(failover({ servers, dead, jitterS:Math.max(1, j) }).rate), cap:CH12.discoveryPerSec }));
/** Exponential backoff: waits 1, 2, 4 … s; returns the wait before each try and the total. */
export const backoff = (tries:number) => { const w = Array.from({ length:tries }, (_, k) => CH12.retryBaseS * 2 ** k); return { waits:w, total:w.reduce((a, b) => a + b, 0) }; };
export function mediaLoad(pct:number, compress:boolean) {
  const perDay = CH12.dau * CH12.msgsPerUserPerDay, photos = perDay * pct / 100;
  const textBytes = perDay * msgRowBytes(CH12.avgChars), photoBytes = photos * ((compress ? CH12.photoBytes : CH12.photoRawBytes) + CH12.thumbBytes);
  return { photos, textBytes, photoBytes };
}
export const cacheTransfer = (cache:boolean, newPerOpen:number) => CH12.dau * CH12.opensPerDay * (cache ? newPerOpen : CH12.loadPerOpen) * msgRowBytes(CH12.avgChars);
export const bootMs = (edge:boolean) => CH12.bootRequests * (edge ? CH12.nearRttMs : CH12.farRttMs);

// ---------- Chapter 15: design Google Drive ----------
// "Book ch. 15 p.N" = page N of the chapter 15 PDF. [n] = the chapter's reference list (book ch. 15 p.20):
// [1] Google Drive; [2] Google Drive API, upload file data (simple and resumable uploads); [3] Amazon S3; [4] Fraser, Differential Synchronization;
// [5] Differential Synchronization (talk); [6] How We've Scaled Dropbox (2012 talk); [7] Tridgell & Mackerras, The rsync algorithm (1996);
// [8] librsync; [9] ACID (Wikipedia); [10] Dropbox security white paper; [11] Amazon S3 Glacier FAQs.

export const CH15 = {
  /** Book ch. 15 p.3: 50 million signed-up users, 10 million DAU. */
  signedUp: 50e6, dau: 10e6,
  /** Book ch. 15 p.3: every user gets 10 GB of free space. */
  freeGB: 10,
  /** Book ch. 15 p.3: users upload 2 files a day; the average file is 500 KB. */
  uploadsPerDay: 2, avgFileKB: 500,
  /** Book ch. 15 p.3: 1:1 read to write ratio. */
  readsPerWrite: 1,
  /** Book ch. 15 p.3: files must be 10 GB or smaller. */
  maxFileGB: 10,
  /** Book ch. 15 p.4 prints upload QPS as "~240" and peak as 480. The exact values are 231.5 and 463; both are shown. */
  bookQps: 240, bookPeak: 480,
  /** Book ch. 15 p.5: the single server gets 1 TB for files. p.6, Figure 15-4: the alert shows 10 MB free. */
  singleTB: 1, alertFreeMB: 10,
  /** Book ch. 15 p.7, Figure 15-5: shard by user_id % 4. */
  shards: 4,
  /** Book ch. 15 p.10 [6]: Dropbox's maximal block size, 4 MB. */
  blockMB: 4,
  /** Book ch. 15 p.18 [6]: over 1 million connections open per notification machine (Dropbox, 2012). */
  connsPerNotifServer: 1e6,
  /** Book ch. 15 p.17: a heavily edited document can be saved over 1,000 times in a short period. */
  heavySaves: 1000,
  /** Book ch. 15 p.6, list_revisions example: limit 20. */
  revisionLimit: 20,
  /** Reference [2]: simple upload is for small files (5 MB or less); resumable chunks must be multiples of 256 KiB. */
  simpleMaxMB: 5, chunkKiB: 256,
  /** Reference [3]: S3 Standard is designed for 99.999999999% (11 nines) durability and 99.99% availability. */
  s3DurabilityNines: 11, s3Availability: 0.9999,
  /** AWS S3 performance guide (reference [3]): 3,500 PUT requests per second per prefix. */
  s3PutPerPrefix: 3500,
  /** Reference [11] and the AWS price list (us-east-1, 2024; prices change): S3 Standard $0.023 and Glacier Flexible Retrieval $0.0036 per GB-month; standard retrieval $0.01 per GB, in 3–5 hours. */
  s3UsdPerGBMonth: 0.023, glacierUsdPerGBMonth: 0.0036, glacierRetrieveUsdPerGB: 0.01, glacierRetrieveHours: '3–5',
  /** Reference [7]: rsync sends a 32-bit rolling checksum and a 128-bit strong checksum (MD4) per block. */
  rollingSumBytes: 4, strongSumBytes: 16,
  /** NIST SP 800-38D (AES-GCM): a 12-byte nonce and a 16-byte authentication tag per encrypted block. */
  nonceBytes: 12, tagBytes: 16,
  /** Assumption: files one block server splits, compresses, encrypts and stores per second (average 500 KB file, ≈ 50 MB/s). */
  filesPerBlockServer: 100,
  /** Assumption: compression ratio by file type. Text 2:1 (MODEL.compressionRatio, gzip or bzip2 per book p.12); office files 1.5:1; images and video are already compressed. */
  ratio: { text: MODEL.compressionRatio, doc: 1.5, image: 1.02, video: 1.01 },
  /** Assumption: round trip from a client to the nearest data center, ms. */
  rttMs: 20,
  /** Assumption: phone upload throughput on a mobile plan, MB/s (≈ 8 Mbps). Desktop uses MODEL.internetMBps. */
  mobileMBps: 1,
  /** Assumption: throughput from a block server to cloud storage inside the cloud, MB/s. */
  dcMBps: 100,
  /** Assumption: network interruptions per GB sent from a phone. */
  dropsPerGB: 0.5,
  /** Assumption: share of daily users whose sync client is connected at peak (desktop clients stay connected all day). */
  onlinePct: 30,
  /** Assumption: long-poll timeout, s; WebSocket ping interval, s. */
  longPollS: 60, wsPingS: 30,
  /** Assumption: file changes per hour that one online client is told about. */
  changesPerHour: 2,
  /** Assumption: reconnections one notification server accepts per second (TLS handshake and authentication). */
  reconnectsPerSec: 5000,
  /** Assumption: annual failure rate of one disk, with no replication (single server). */
  diskAfr: 0.015,
  /** Assumption: chance per year that one replica is lost before it is re-replicated; chance per year that a disaster destroys every copy in one region. */
  copyLossPerYear: 1e-3, regionLossPerYear: 1e-6,
  /** Assumption: load balancers send a heartbeat every 1 s; a peer is failed after 3 missed beats. */
  lbHeartbeatS: 1, lbMissed: 3,
  /** Assumption: promoting a slave to master takes 30 s; a cache without invalidation holds metadata 60 s (TTL). */
  promoteS: 30, cacheTtlS: 60,
  /** Assumption: share of stored data not read for 90 days (cold), and the share of cold data read back each month. */
  coldPct: 60, readBackPct: 1,
  /** Assumption: bytes per metadata row (file, file_version, block). */
  metaRowBytes: 100,
  /** Assumption: share of blocks within one account that duplicate a block the account already stored; extra share across accounts. */
  dupPct: 20, crossDupPct: 15,
  /** Assumption: a slow sync client checks for changes every 5 minutes. */
  slowPollS: 300,
  /** Assumption: prefixes (one per shard) the direct-to-storage design spreads uploads over. */
  s3Prefixes: 4,
} as const;
export type FileKind = keyof typeof CH15.ratio;

// ---- Back-of-the-envelope (book ch. 15 pp.3–4) ----
export type DriveEstInput = { usersM:number; dauM:number; freeGB:number; uploads:number; fileKB:number; peakX:number; years:number };
export const DRIVE_EST_DEFAULTS: DriveEstInput = { usersM:CH15.signedUp / 1e6, dauM:CH15.dau / 1e6, freeGB:CH15.freeGB, uploads:CH15.uploadsPerDay, fileKB:CH15.avgFileKB, peakX:MODEL.peakFactor, years:5 };
export function driveEstimate(x:DriveEstInput) {
  const allocated = x.usersM * 1e6 * x.freeGB * 1e9, perDay = x.dauM * 1e6 * x.uploads, qps = perDay / MODEL.secondsPerDay, peak = qps * x.peakX;
  const dayBytes = perDay * x.fileKB * 1e3, yearBytes = dayBytes * 365, usedBytes = yearBytes * x.years;
  const blockServers = Math.max(1, Math.ceil(peak / (CH15.filesPerBlockServer * MODEL.targetUtilization)));
  return { allocated, perDay, qps, peak, readQps:qps * CH15.readsPerWrite, readPeak:peak * CH15.readsPerWrite, dayBytes, yearBytes, usedBytes,
    ingressBps:dayBytes / MODEL.secondsPerDay, blockServers, yearsToFill:allocated / yearBytes };
}
/** Stored data (PB) against allocated space (PB), years 1–10. */
export const driveStorageSeries = (x:DriveEstInput) => { const e = driveEstimate(x); return Array.from({ length:10 }, (_, k) => ({ year:k + 1, used:+(e.yearBytes * (k + 1) / 1e15).toFixed(2), allocated:e.allocated / 1e15 })); };
const CH15_EST = driveEstimate(DRIVE_EST_DEFAULTS);
/** 10M × 2 ÷ 86,400 × 2 = 463 uploads/s at peak (the book rounds to 480). */
export const CH15_PEAK = CH15_EST.peak;
/** Block servers for that peak: ⌈463 ÷ (100 × 0.7)⌉ = 7. */
export const CH15_SERVERS = CH15_EST.blockServers;
export const CH15_FLEET_CAP = CH15_SERVERS * CH15.filesPerBlockServer;
/** Unloaded upload of the average file: one round trip + 500 KB at MODEL.internetMBps = 20 + 50 = 70 ms. */
export const CH15_UPLOAD_MS = CH15.rttMs + CH15.avgFileKB / 1e3 / MODEL.internetMBps * 1000;
/** Metadata writes per upload: a file row, a file_version row and one block row per 4 MB block. */
export const CH15_META_WRITES = 2 + Math.ceil(CH15.avgFileKB / 1e3 / CH15.blockMB);

// ---- Single server (book ch. 15 pp.5–6) ----
/** Days until one disk fills: disk ÷ (users × uploads × average file). */
export const fillDays = (users:number, diskTB:number = CH15.singleTB, uploads:number = CH15.uploadsPerDay, fileKB:number = CH15.avgFileKB) =>
  diskTB * 1e12 / Math.max(1, users * uploads * fileKB * 1e3);
export const fillSeries = (users:number, days:number) => Array.from({ length:13 }, (_, k) => { const d = Math.round(k * days / 12);
  return { day:d, freeGB:+Math.max(0, CH15.singleTB * 1e3 - d * users * CH15.uploadsPerDay * CH15.avgFileKB / 1e6).toFixed(1) }; });

// ---- Simple vs resumable upload (book ch. 15 pp.5–6, reference [2]) ----
/** Expected MB sent and seconds taken. Simple upload restarts from zero after a drop: E[sent] = (e^{rS} − 1) ÷ r. Resumable loses half a chunk per drop and adds a session request. */
export function uploadCost(sizeMB:number, mode:'simple'|'resumable', dropsPerGB:number = CH15.dropsPerGB, chunkMB:number = 8, mbps:number = CH15.mobileMBps) {
  const r = dropsPerGB / 1000;
  if (mode === 'simple') {
    const sent = r > 0 ? Math.expm1(r * sizeMB) / r : sizeMB, attempts = Math.exp(r * sizeMB);
    return { sent, requests:attempts, drops:attempts - 1, seconds:sent / mbps + attempts * CH15.rttMs / 1000 };
  }
  const drops = r * sizeMB, sent = sizeMB + drops * Math.min(chunkMB, sizeMB) / 2, requests = 1 + Math.ceil(sizeMB / chunkMB) + drops;
  return { sent, requests, drops, seconds:sent / mbps + requests * CH15.rttMs / 1000 };
}
export const UPLOAD_SIZES_MB = [1, 5, 50, 250, 500, 1000, 2500, 5000, 10000];
export const uploadSeries = (dropsPerGB:number, chunkMB:number) => UPLOAD_SIZES_MB.map(s => ({ size:s >= 1000 ? `${s / 1000} GB` : `${s} MB`,
  simple:+uploadCost(s, 'simple', dropsPerGB, chunkMB).sent.toFixed(1), resumable:+uploadCost(s, 'resumable', dropsPerGB, chunkMB).sent.toFixed(1) }));

// ---- Replication (book ch. 15 p.7, Figure 15-6; reference [3]) ----
export type Repl = 'none'|'same'|'cross';
/** Annual chance of losing a file. none: one disk. same: every copy in one region. cross: copies split over two regions; both regions must lose theirs. */
export function lossPerYear(copies:number, mode:Repl) {
  const q = CH15.copyLossPerYear, d = CH15.regionLossPerYear;
  if (mode === 'none') return CH15.diskAfr;
  if (mode === 'same') return d + (1 - d) * q ** copies;
  const a = Math.ceil(copies / 2), b = Math.max(1, Math.floor(copies / 2));
  return (d + (1 - d) * q ** a) * (d + (1 - d) * q ** b);
}
/** Annual chance of losing a file with `a` copies in Region A and `b` in Region B (b = 0: one region). Figure 15-6: same-region = 1 + 3 in A; cross-region = 1 in A + 3 in B. */
export const lossAB = (a:number, b:number) => { const q = CH15.copyLossPerYear, d = CH15.regionLossPerYear, reg = (k:number) => d + (1 - d) * q ** k;
  return a <= 1 && b === 0 ? CH15.diskAfr : b === 0 ? reg(a) : reg(a) * reg(b); };
export const replAvailability = (mode:Repl) => mode === 'cross' ? parallel(CH15.s3Availability, 2) : mode === 'same' ? CH15.s3Availability : MODEL.slaAvailability;
export const replSeries = () => Array.from({ length:6 }, (_, k) => ({ copies:k + 1, same:+ninesOf(lossPerYear(k + 1, 'same')).toFixed(1), cross:+ninesOf(lossPerYear(k + 1, 'cross')).toFixed(1) }));

// ---- Sync conflicts (book ch. 15 pp.8–9) ----
/** Seconds for a 500 KB change to reach another online client: notify, fetch metadata, download blocks. */
export const fastSyncS = (fileKB:number = CH15.avgFileKB) => (3 * CH15.rttMs) / 1000 + fileKB / 1e3 / MODEL.internetMBps;
/** Share of saves that conflict: the other user saves while this change is still on its way. Poisson saves at `perHour`. */
export const conflictPct = (perHour:number, windowS:number) => -Math.expm1(-perHour / 3600 * windowS) * 100;
export const conflictSeries = () => [1, 2, 5, 10, 20, 30, 60, 120].map(h => ({ perHour:h, fast:+conflictPct(h, fastSyncS()).toFixed(2), slow:+conflictPct(h, CH15.slowPollS / 2 + fastSyncS()).toFixed(1) }));

// ---- Block servers and delta sync (book ch. 15 pp.12–13; references [6], [7], [8]) ----
export function blockPipeline(sizeMB:number, kind:FileKind) {
  const blocks = Math.max(1, Math.ceil(sizeMB / CH15.blockMB)), ratio = CH15.ratio[kind];
  const compressed = sizeMB / ratio, encrypted = compressed + blocks * (CH15.nonceBytes + CH15.tagBytes) / 1e6;
  return { blocks, lastMB:sizeMB - (blocks - 1) * CH15.blockMB, compressed, encrypted, ratio };
}
/** Blocks that change when bytes are inserted inside block `at` (1-based). Fixed offsets shift every later block; a rolling checksum (rsync [7]) re-finds them. */
export const insertChanged = (blocks:number, at:number, mode:'fixed'|'rolling') => mode === 'fixed' ? blocks - at + 1 : 1;
/** rsync signature: a weak and a strong checksum per block. */
export const signatureBytes = (blocks:number) => blocks * (CH15.rollingSumBytes + CH15.strongSumBytes);
export const deltaSeries = (blocks:number, ratio:number) => Array.from({ length:blocks + 1 }, (_, k) => ({ changed:k, full:+(blocks * CH15.blockMB / ratio).toFixed(1), delta:+(k * CH15.blockMB / ratio).toFixed(1) }));

// ---- Consistency (book ch. 15 p.13) ----
/** Share of reads that return the old version t seconds after a write. Without invalidation a cached entry lives out its TTL (uniform remaining life). */
export const staleReadPct = (t:number, invalidate:boolean, ttlS:number = CH15.cacheTtlS) => invalidate ? 0 : Math.max(0, 1 - t / ttlS) * 100;
export const staleSeries = (ttlS:number) => Array.from({ length:13 }, (_, k) => { const t = Math.round(k * ttlS * 1.2 / 12); return { t, ttl:+staleReadPct(t, false, ttlS).toFixed(1), inval:0 }; });

// ---- Metadata (book ch. 15 p.14) ----
export function metaRows(uploadsPerDay:number = CH15.dau * CH15.uploadsPerDay) {
  const rows = uploadsPerDay * CH15_META_WRITES, bytes = rows * CH15.metaRowBytes;
  return { rows, bytes, dataBytes:uploadsPerDay * CH15.avgFileKB * 1e3 };
}

// ---- Upload and download flows (book ch. 15 pp.14–16) ----
/** Seconds for client 1's upload to be fully visible to client 2, step by step. */
export function uploadTiming(sizeMB:number, kind:FileKind, mbps:number = MODEL.internetMBps) {
  const p = blockPipeline(sizeMB, kind), rtt = CH15.rttMs / 1000;
  const toBlock = sizeMB / mbps + rtt, toCloud = p.encrypted / CH15.dcMBps, callback = 2 * rtt;
  return { meta:2 * rtt, toBlock, toCloud, callback, total:toBlock + toCloud + callback };
}
/** Seconds for client 2 to download a change of `changedMB` (compressed) after it is notified. */
export function downloadTiming(changedMB:number, mbps:number = MODEL.internetMBps) {
  const rtt = CH15.rttMs / 1000;
  return { notify:rtt / 2, meta:rtt, blocks:rtt + changedMB / mbps, total:rtt / 2 + 2 * rtt + changedMB / mbps };
}

// ---- Notification service (book ch. 15 pp.16–17; references [6], [10]) ----
/** Long-poll requests per hour: each cycle ends at the next change or the timeout. E[cycle] = (1 − e^{−λT}) ÷ λ. */
export const longPollPerHour = (changesPerHour:number, timeoutS:number = CH15.longPollS) => {
  const l = changesPerHour / 3600; return l <= 0 ? 3600 / timeoutS : 3600 * l / -Math.expm1(-l * timeoutS);
};
/** Bytes per hour per client. Long polling: HTTP headers per cycle (CH12.httpHeaderBytes). WebSocket: a frame per change plus ping and pong. */
export const longPollBytes = (changesPerHour:number, timeoutS:number = CH15.longPollS) => longPollPerHour(changesPerHour, timeoutS) * CH12.httpHeaderBytes;
export const wsBytes = (changesPerHour:number, pingS:number = CH15.wsPingS) => (changesPerHour + 2 * 3600 / pingS) * CH12.wsFrameBytes;
export const notifySeries = (timeoutS:number) => [0.5, 1, 2, 5, 10, 30, 60, 300, 1000, 3600].map(c => ({ c, lp:Math.round(longPollBytes(c, timeoutS)), ws:Math.round(wsBytes(c)) }));
export const notifServers = (dau:number = CH15.dau) => Math.max(1, Math.ceil(dau * CH15.onlinePct / 100 / (CH15.connsPerNotifServer * MODEL.targetUtilization)));
/** Seconds until every client of failed servers is reconnected, if the survivors accept CH15.reconnectsPerSec each. */
export const reconnectS = (lost:number, alive:number, perSec:number = CH15.reconnectsPerSec) => alive <= 0 ? Infinity : lost / (alive * perSec);
export const reconnectSeries = (servers:number) => [1000, 2000, 5000, 10_000, 20_000, 50_000].map(r => ({ r,
  one:+reconnectS(CH15.connsPerNotifServer, servers - 1, r).toFixed(1), two:+reconnectS(2 * CH15.connsPerNotifServer, servers - 2, r).toFixed(1) }));

// ---- Saving storage space (book ch. 15 p.17; reference [11]) ----
export type Keep = 'all'|'limit'|'valuable';
/** Versions kept after `saves` saves. limit: the newest N. valuable: the newest `recent`, then one per doubling of age (1, 2, 4, 8 … saves back). */
export function versionsKept(saves:number, keep:Keep, limit:number, recent:number) {
  if (keep === 'all') return saves;
  if (keep === 'limit') return Math.min(saves, limit);
  return Math.min(saves, recent + Math.max(0, Math.floor(Math.log2(saves)) - Math.floor(Math.log2(Math.max(1, recent)))));
}
export const SAVE_STOPS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
export const versionSeries = (limit:number, recent:number) => SAVE_STOPS.map(s => ({ saves:s, all:s, limit:versionsKept(s, 'limit', limit, recent), valuable:versionsKept(s, 'valuable', limit, recent) }));
/** Monthly storage bill: hot share in S3 Standard, cold share in Glacier, plus retrievals. */
export function storageBill(storedGB:number, coldPct:number, readBackPct:number = CH15.readBackPct) {
  const cold = storedGB * coldPct / 100, hot = storedGB - cold;
  const hotUsd = hot * CH15.s3UsdPerGBMonth, coldUsd = cold * CH15.glacierUsdPerGBMonth, retrieveUsd = cold * readBackPct / 100 * CH15.glacierRetrieveUsdPerGB;
  return { hotUsd, coldUsd, retrieveUsd, total:hotUsd + coldUsd + retrieveUsd, allHot:storedGB * CH15.s3UsdPerGBMonth };
}
export const billSeries = (yearBytes:number, coldPct:number, readBackPct:number) => Array.from({ length:5 }, (_, k) => { const gb = yearBytes * (k + 1) / 1e9, b = storageBill(gb, coldPct, readBackPct);
  return { year:k + 1, hot:Math.round(b.allHot / 1e3), tiered:Math.round(b.total / 1e3) }; });

// ---- Wrap up: upload straight to cloud storage (book ch. 15 p.19) ----
/** Seconds to upload: via block servers the raw file crosses the user's link, then the compressed one crosses the data center; direct, the client compresses and sends once. */
export function uploadPath(sizeMB:number, kind:FileKind, mbps:number = MODEL.internetMBps) {
  const p = blockPipeline(sizeMB, kind);
  return { via:sizeMB / mbps + p.encrypted / CH15.dcMBps, direct:p.encrypted / mbps };
}
export const pathSeries = (kind:FileKind) => [1, 10, 50, 100, 500, 1000, 5000, 10000].map(s => { const u = uploadPath(s, kind);
  return { size:s >= 1000 ? `${s / 1000} GB` : `${s} MB`, via:+u.via.toFixed(1), direct:+u.direct.toFixed(1) }; });

// ---------- Chapter 13: design a search autocomplete system ----------
// "Book ch. 13 p.N" = page N of the chapter 13 PDF. [n] = the chapter's reference list (book ch. 13 p.20):
// [1] Facebook Engineering, The Life of a Typeahead Query; [2] Prefixy, a scalable prefix search service for autocomplete;
// [3] Ramabhadran et al., Prefix Hash Tree, an indexing data structure over distributed hash tables; [4] Wikipedia, MongoDB;
// [5] Unicode FAQ; [6] Apache Hadoop; [7] Spark Streaming; [8] Apache Storm; [9] Apache Kafka.

export const CH13 = {
  /** Book ch. 13 p.2: 10 million daily active users. */
  dau: 10e6,
  /** Book ch. 13 p.2: an average person performs 10 searches per day. */
  searchesPerUser: 10,
  /** Book ch. 13 p.2: a query has 4 words of 5 characters on average. ASCII, 1 byte per character, so 20 bytes. */
  wordsPerQuery: 4, charsPerWord: 5,
  /** Book ch. 13 p.2: on average 20 requests are sent per search, one per character typed. */
  requestsPerSearch: 20,
  /** Book ch. 13 p.3: 20% of daily queries are new. */
  newQueryPct: 20,
  /** Book ch. 13 p.3: the book's rounded results, ~24,000 QPS and ~48,000 peak QPS. The exact arithmetic gives 23,148 and 46,296. */
  bookQps: 24_000, bookPeak: 48_000,
  /** Book ch. 13 p.2: return 5 suggestions. */
  k: 5,
  /** Book ch. 13 p.2 [1]: results within 100 ms, otherwise the box stutters. */
  budgetMs: 100,
  /** Book ch. 13 p.10: limit the prefix to a small integer, say 50. */
  maxPrefix: 50,
  /** Book ch. 13 p.16, Figure 13-12: cache-control: private, max-age=3600. */
  maxAgeS: 3600,
  /** Book ch. 13 pp.2, 7: lowercase English letters, so 26 children per node. */
  alphabet: 26,
  /** Book ch. 2 Table 2-2: main memory reference, 100 ns. Cost of visiting one trie node (pointer chasing). */
  nodeNs: op('mem', 2010),
  /** Book ch. 2 Table 2-2: read 1 MB sequentially from disk, 30 ms. Cost of scanning matching rows in the relational table. */
  disk1mbNs: op('disk1mb', 2010),
  /** Book ch. 2 Table 2-2: disk seek, 10 ms; round trip within the same data center, 0.5 ms. */
  seekMs: op('seek', 2010) / 1e6, dcRttMs: op('dc', 2010) / 1e6,
  /** Assumption (as CH12.nearRttMs): round trip from a user to a nearby data center or CDN edge. Book ch. 2 Table 2-2: 150 ms to another continent. */
  nearRttMs: CH12.nearRttMs, farRttMs: CH12.farRttMs,
  /** Assumption: suggestion requests one API server answers per second when each is a cached lookup. */
  rpsPerServer: 5000,
  /** Assumption: CPU cores per server, for work that is compute-bound (walking and sorting a subtree). */
  cores: 16,
  /** Assumption: one comparison while sorting, in ns. */
  compareNs: 10,
  /** Assumption: unique queries the weekly build puts in the trie (about five days of the book's 20M new queries a day). */
  trieQueries: 100e6,
  /** Assumption: new trie nodes one stored query adds on average; queries share most of their prefixes. */
  nodesPerQuery: 8,
  /** Assumption: each extra prefix character keeps about 1/8 of the subtree below it. */
  branching: 8,
  /** Assumption: bytes for a child pointer, a stored frequency and a log timestamp. */
  pointerBytes: 8, freqBytes: 8, timeBytes: 8,
  /** Assumption: share of a week's searches that are distinct queries: the rows the aggregators keep. */
  weeklyDistinctPct: 30,
  /** Assumption: queries one worker processes per second while building (aggregate, insert, top k for every ancestor, serialize), and the worker count. */
  buildQps: 20_000, workers: 10,
  /** Assumption: reads one in-memory trie server (cache node or shard) answers per second. */
  trieServerRps: 20_000,
  /** Assumption: Trie DB nodes; each serves MODEL.dbQpsPerNode. */
  dbNodes: 3,
  /** Assumption: share of reads the trie cache answers. */
  hitPct: 95,
  /** Assumption: bytes of a full results page, and the JSON wrapper around an AJAX reply of k suggestions. */
  pageBytes: 500e3, jsonOverheadBytes: 60, jsonPerItemBytes: 4,
  /** Assumption: share of a user's prefix requests repeated within an hour (backspace, retype, search again). */
  repeatPct: 30,
  /** Assumption: time between keystrokes for a typist at about 60 words a minute (300 characters a minute). */
  keyMs: 200,
  /** Assumption: time the filter layer adds to a response, ms. */
  filterMs: 0.5,
  /** Assumption: steady hourly searches of the query in 5th place for a prefix, and how fast interest in breaking news fades (time constant, hours). */
  fifthPerHour: 1000, newsFadeH: 24,
  /** Unicode 16.0 (2024) encodes 154,998 characters [5]. */
  unicodeChars: 154_998,
  /** Assumption: a hash map of children keeps its load factor at 0.5, so it needs twice as many slots as children. */
  mapSlack: 2,
} as const;

export const acQueryBytes = (words:number = CH13.wordsPerQuery, chars:number = CH13.charsPerWord) => words * chars * BYTES_PER_ASCII_CHAR;

// ---- Back-of-the-envelope estimate (book ch. 13 pp.2–3) ----
export type AcEstInput = { dauM:number; searches:number; words:number; chars:number; reqs:number; peakX:number; newPct:number };
export const AC_EST_DEFAULTS: AcEstInput = { dauM:CH13.dau / 1e6, searches:CH13.searchesPerUser, words:CH13.wordsPerQuery, chars:CH13.charsPerWord,
  reqs:CH13.requestsPerSearch, peakX:MODEL.peakFactor, newPct:CH13.newQueryPct };
export function acEstimate(x:AcEstInput) {
  const users = x.dauM * 1e6, searchesPerDay = users * x.searches, queryBytes = acQueryBytes(x.words, x.chars);
  const reqPerDay = searchesPerDay * x.reqs, qps = reqPerDay / MODEL.secondsPerDay, peak = qps * x.peakX;
  const newBytesPerDay = searchesPerDay * queryBytes * x.newPct / 100;
  const servers = Math.max(1, Math.ceil(peak / (CH13.rpsPerServer * MODEL.targetUtilization)));
  return { searchesPerDay, queryBytes, reqPerDay, qps, peak, newBytesPerDay, newBytesPerYear:newBytesPerDay * 365, searchesPerSec:searchesPerDay / MODEL.secondsPerDay, servers };
}
/** QPS and peak against DAU (millions), for the estimate chart. */
export const acQpsSeries = (x:AcEstInput) => [1, 5, 10, 20, 50, 100, 200].map(d => { const e = acEstimate({ ...x, dauM:d }); return { dau:d, qps:Math.round(e.qps), peak:Math.round(e.peak) }; });
const AC_EST = acEstimate(AC_EST_DEFAULTS);
/** The book's scale at peak: 10M × 10 × 20 ÷ 86,400 × 2 = 46,296 requests/s (the book rounds to ~48,000). */
export const AC_PEAK = AC_EST.peak;
/** API servers for that peak: ⌈46,296 ÷ (5,000 × 0.7)⌉ = 14. */
export const AC_SERVERS = AC_EST.servers;
export const AC_FLEET_CAP = AC_SERVERS * CH13.rpsPerServer;

// ---- Tries (book ch. 13 pp.7–11, 14, 17) ----
export type TrieEntry = { q:string; f:number };
export type TrieNode = { prefix:string; children:string[]; f?:number; top:TrieEntry[] };
const byFreq = (a:TrieEntry, b:TrieEntry) => b.f - a.f || a.q.localeCompare(b.q);
/** Builds a trie from queries; children keep insertion order. Each node's `top` is its k most frequent queries (the cached list of Figure 13-8). */
export function buildTrie(entries:readonly TrieEntry[], k:number = CH13.k) {
  const m = new Map<string, TrieNode>([['', { prefix:'', children:[], top:[] }]]);
  for (const e of entries) {
    for (let i = 1; i <= e.q.length; i++) {
      const p = e.q.slice(0, i);
      if (!m.has(p)) { m.set(p, { prefix:p, children:[], top:[] }); m.get(e.q.slice(0, i - 1))!.children.push(p); }
    }
    m.get(e.q)!.f = e.f;
  }
  for (const node of m.values()) node.top = entries.filter(e => e.q.startsWith(node.prefix)).sort(byFreq).slice(0, k);
  return m;
}
/** Canvas id of a trie node. */
export const trieId = (p:string) => p === '' ? 'root' : `t-${p.replace(/ /g, '_')}`;
export const topText = (top:readonly TrieEntry[]) => `[${top.map(t => `${t.q}: ${t.f}`).join(', ')}]`;
/** The basic algorithm of book p.9: 1. find the prefix node, 2. collect every valid query below it, 3. sort and keep the top k. */
export function topkSearch(trie:Map<string, TrieNode>, prefix:string, k:number) {
  const path = Array.from({ length:prefix.length + 1 }, (_, i) => prefix.slice(0, i)).filter(p => trie.has(p));
  const found = trie.has(prefix);
  const subtree = found ? [...trie.keys()].filter(p => p.startsWith(prefix)) : [];
  const valid = subtree.filter(p => trie.get(p)!.f !== undefined).map(p => ({ q:p, f:trie.get(p)!.f! })).sort(byFreq);
  return { path, found, subtree, valid, top:valid.slice(0, k) };
}
/** Figure 13-5 and Table 13-2 (book p.8). Order follows the figure, left to right. */
export const TRIE_T: TrieEntry[] = [{ q:'tree', f:10 }, { q:'true', f:35 }, { q:'try', f:29 }, { q:'toy', f:14 }, { q:'wish', f:25 }, { q:'win', f:50 }];
/** Figure 13-7 (book p.10). */
export const TRIE_B7: TrieEntry[] = [{ q:'bee', f:20 }, { q:'beer', f:10 }, { q:'best', f:35 }, { q:'bet', f:29 }, { q:'buy', f:14 }, { q:'wish', f:25 }, { q:'win', f:50 }];
/** Figure 13-8 (book p.11). */
export const TRIE_B8: TrieEntry[] = [{ q:'be', f:15 }, { q:'bee', f:20 }, { q:'beer', f:10 }, { q:'best', f:35 }, { q:'bet', f:29 }, { q:'buy', f:14 }, { q:'win', f:11 }];
/** Figures 13-10 and 13-13 (book pp.14, 17). */
export const TRIE_B10: TrieEntry[] = [{ q:'be', f:15 }, { q:'bee', f:20 }, { q:'beer', f:10 }, { q:'best', f:35 }];
/** Table 13-1 (book p.5). The book prints "Twitter" capitalized; queries are lowercase by requirement (p.2). */
export const TABLE_13_1: TrieEntry[] = [{ q:'twitter', f:35 }, { q:'twitch', f:29 }, { q:'twilight', f:25 }, { q:'twin peak', f:21 },
  { q:'twitch prime', f:18 }, { q:'twitter search', f:14 }, { q:'twillo', f:10 }, { q:'twin peak sf', f:8 }];
/** Figure 13-2 (book p.4): queries entered in order. */
export const FIG_13_2 = ['twitch', 'twitter', 'twitter', 'twillo'];
/** Figure 13-1 (book p.1): suggestions shown for "dinner", in the figure's order. Frequencies are made up, falling with rank. */
export const DINNER: TrieEntry[] = ['dinner ideas', 'dinner recipes', 'dinner near me', 'dinner', 'dinnerly', 'dinner in spanish', 'dinner nearby', 'dinner tonight', 'dinner rolls', 'dinnerware sets']
  .map((q, i) => ({ q, f:1000 - i * 80 }));

// ---- Cost of answering one prefix at scale ----
/**
 * Assumption: approximate share (%) of queries by first letter, shaped like English dictionary words (s and c common, x rare).
 * Chosen so that u–z together (10.1%) is close to s (11%), as in the book's sharding example (p.18).
 */
export const FIRST_LETTER_PCT: Record<string, number> = { a:6, b:5.5, c:9.5, d:6, e:3.5, f:4, g:3.3, h:3.8, i:3.5, j:0.9, k:1, l:3.2, m:5.5,
  n:2.2, o:2.5, p:7.5, q:0.5, r:5.5, s:11, t:5, u:4.5, v:1.5, w:3.5, x:0.1, y:0.3, z:0.2 };
/** Standard English letter frequency (%), used as the share of second letters within one first letter. */
export const SECOND_LETTER_PCT: Record<string, number> = { a:8.2, b:1.5, c:2.8, d:4.3, e:12.7, f:2.2, g:2, h:6.1, i:7, j:0.15, k:0.8, l:4, m:2.4,
  n:6.7, o:7.5, p:1.9, q:0.1, r:6, s:6.3, t:9.1, u:2.8, v:1, w:2.4, x:0.15, y:2, z:0.07 };
export const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const firstShare = (c:string) => (FIRST_LETTER_PCT[c] ?? 100 / CH13.alphabet) / 100;
export const trieNodes = (queries:number = CH13.trieQueries) => queries * CH13.nodesPerQuery;
/** Nodes below a prefix in a trie of `queries` queries: first-letter share, then 1/branching per extra character. */
/** Share of all queries that start with `prefix`: first-letter share, then 1/branching per extra character. */
export const prefixShare = (prefix:string) => prefix ? firstShare(prefix[0]) / CH13.branching ** (prefix.length - 1) : 1;
export function subtreeNodes(prefix:string, queries:number = CH13.trieQueries) {
  return Math.max(1, trieNodes(queries) * prefixShare(prefix));
}
/**
 * Time to answer one prefix. 'scan' is the basic algorithm (book p.9): O(p) + O(c) + O(c log c), where the walk visits every node below the prefix.
 * 'cached' adds both optimizations (book pp.10–11): the prefix is capped at CH13.maxPrefix and the top k is read from the node.
 */
export function lookupCost(mode:'scan'|'cached', prefix:string, queries:number = CH13.trieQueries, k:number = CH13.k) {
  const p = mode === 'cached' ? Math.min(prefix.length, CH13.maxPrefix) : prefix.length;
  const sub = mode === 'scan' ? subtreeNodes(prefix, queries) : 0, c = Math.max(1, sub / CH13.nodesPerQuery);
  const findNs = p * CH13.nodeNs, walkNs = mode === 'scan' ? sub * CH13.nodeNs : k * CH13.nodeNs, sortNs = mode === 'scan' ? c * Math.log2(Math.max(2, c)) * CH13.compareNs : 0;
  return { p, sub, c, findMs:findNs / 1e6, walkMs:walkNs / 1e6, sortMs:sortNs / 1e6, ms:(findNs + walkNs + sortNs) / 1e6 };
}
/** Requests/s one server sustains when each takes `serviceMs` of CPU: cores × 1000 ÷ ms, never above CH13.rpsPerServer. */
export const acServerRps = (serviceMs:number) => Math.min(CH13.rpsPerServer, CH13.cores * 1000 / Math.max(serviceMs, 1e-9));
/** Unloaded latency: user ↔ data center round trip, API ↔ trie cache round trip, plus the work itself. */
export const acBaseMs = (serviceMs:number = lookupCost('cached', 'twitter').ms, rttMs:number = CH13.nearRttMs) => rttMs + CH13.dcRttMs + serviceMs;
export const AC_BASE_MS = acBaseMs();
/** Prefix length 1–8 against time per request (ms), for 'scan' vs 'cached', on the first letter of `word`. */
export const lookupSeries = (word:string, queries:number = CH13.trieQueries) => Array.from({ length:8 }, (_, i) => {
  const pre = (word + 'aaaaaaaa').slice(0, i + 1);
  return { p:i + 1, scan:+lookupCost('scan', pre, queries).ms.toPrecision(3), cached:+lookupCost('cached', pre, queries).ms.toPrecision(3) }; });

/** Relational table (book p.5, Figure 13-4): LIKE 'prefix%' scans every matching row on disk, then sorts them by frequency. */
export function sqlCost(prefix:string, rows:number, exactMatches?:number) {
  const rowBytes = acQueryBytes() + CH13.freqBytes;
  const matches = exactMatches ?? Math.min(rows, Math.max(1, rows * prefixShare(prefix)));
  const scanMs = matches * rowBytes / 1e6 * CH13.disk1mbNs / 1e6, sortMs = matches * Math.log2(Math.max(2, matches)) * CH13.compareNs / 1e6;
  const ms = CH13.seekMs + scanMs + sortMs;
  return { matches, rowBytes, scanMs, sortMs, ms, dbRps:CH13.dbNodes * Math.min(MODEL.dbQpsPerNode, CH13.cores * 1000 / ms) };
}
export const SQL_ROWS = [8, 1e3, 1e5, 1e6, 1e7, 1e8, 1e9];
export const sqlSeries = (prefix:string) => SQL_ROWS.slice(1).map(r => ({ rows:r, sql:+sqlCost(prefix, r).ms.toPrecision(3), trie:+lookupCost('cached', prefix, r).ms.toPrecision(3) }));

/** Memory of the trie: a basic node is 1 character + 26 child pointers + a frequency; caching top k adds k × (query + frequency) per node (book p.10). */
export function trieMemory(queries:number = CH13.trieQueries, k:number = CH13.k, cacheTop = true) {
  const nodes = trieNodes(queries), base = 1 + CH13.alphabet * CH13.pointerBytes + CH13.freqBytes;
  const top = cacheTop ? k * (acQueryBytes() + CH13.freqBytes) : 0, bytes = nodes * (base + top);
  return { nodes, base, top, bytes, servers:Math.max(1, Math.ceil(bytes / (MODEL.cacheServerGB * 1e9))) };
}
export const memorySeries = (k:number) => [10, 25, 50, 100, 200, 400].map(m => ({ m, plain:+(trieMemory(m * 1e6, k, false).bytes / 1e9).toFixed(1), cached:+(trieMemory(m * 1e6, k, true).bytes / 1e9).toFixed(1) }));

// ---- Data gathering (book ch. 13 pp.11–13) ----
export const REBUILD = [{ id:'rt', t:'Every search', s:0 }, { id:'hour', t:'Hourly', s:3600 }, { id:'day', t:'Daily', s:86400 }, { id:'week', t:'Weekly', s:604800 }] as const;
export type RebuildId = typeof REBUILD[number]['id'];
/**
 * Real time: every search rewrites its node and every ancestor on the serving trie (one per character).
 * Batch: workers rebuild offline; suggestions are on average half an interval plus one build old.
 */
export function rebuild(id:RebuildId, queries:number = CH13.trieQueries, workers:number = CH13.workers) {
  const s = REBUILD.find(r => r.id === id)!.s, buildS = queries / (CH13.buildQps * workers);
  const searchesPerSec = CH13.dau * CH13.searchesPerUser / MODEL.secondsPerDay;
  if (s === 0) return { buildS, liveWrites:searchesPerSec * acQueryBytes(), lagS:0, buildsPerWeek:0, workerHours:0, keepsUp:true };
  const buildsPerWeek = 604800 / s;
  return { buildS, liveWrites:0, lagS:s / 2 + buildS, buildsPerWeek, workerHours:buildsPerWeek * buildS * workers / 3600, keepsUp:buildS < s };
}
export const rebuildSeries = () => REBUILD.filter(r => r.s > 0).map(r => { const x = rebuild(r.id); return { t:r.t, lag:+(x.lagS / 3600).toFixed(2), work:+x.workerHours.toFixed(1) }; });
/** Analytics log row: query + timestamp. Aggregated row: query + week + frequency (Tables 13-3 and 13-4). */
export function logVolume(sampleN = 1) {
  const perDay = CH13.dau * CH13.searchesPerUser / sampleN, rawRow = acQueryBytes() + CH13.timeBytes, aggRow = acQueryBytes() + CH13.timeBytes + CH13.freqBytes;
  const aggRowsPerWeek = CH13.dau * CH13.searchesPerUser * 7 * CH13.weeklyDistinctPct / 100;
  return { perDay, rawRow, rawPerDay:perDay * rawRow, rawPerWeek:perDay * rawRow * 7, aggRow, aggRowsPerWeek, aggPerWeek:aggRowsPerWeek * aggRow };
}
/** Table 13-3 (book p.12). */
export const TABLE_13_3 = [{ q:'tree', t:'2019-10-01 22:01:01' }, { q:'try', t:'2019-10-01 22:01:05' }, { q:'tree', t:'2019-10-01 22:01:30' },
  { q:'toy', t:'2019-10-01 22:02:22' }, { q:'tree', t:'2019-10-02 22:02:42' }, { q:'try', t:'2019-10-03 22:03:03' }];
/** Table 13-4 (book p.13). */
export const TABLE_13_4 = [{ q:'tree', t:'2019-10-01', f:12000 }, { q:'tree', t:'2019-10-08', f:15000 }, { q:'tree', t:'2019-10-15', f:9000 },
  { q:'toy', t:'2019-10-01', f:8500 }, { q:'toy', t:'2019-10-08', f:6256 }, { q:'toy', t:'2019-10-15', f:8866 }];
/** Aggregates log rows by day or by week. Weeks start on 2019-10-01, as in Table 13-4. */
export function aggregate(rows:readonly { q:string; t:string }[], by:'day'|'week') {
  const W0 = Date.UTC(2019, 9, 1), out = new Map<string, { q:string; t:string; f:number }>();
  for (const r of rows) {
    const day = r.t.slice(0, 10), d = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
    const start = by === 'day' ? day : new Date(W0 + Math.floor((d - W0) / 604800e3) * 604800e3).toISOString().slice(0, 10);
    const key = `${r.q}|${start}`; const cur = out.get(key);
    out.set(key, { q:r.q, t:start, f:(cur?.f ?? 0) + 1 });
  }
  return [...out.values()].sort((a, b) => a.q.localeCompare(b.q) || a.t.localeCompare(b.t));
}

// ---- Trie DB (book ch. 13 p.13, Figure 13-10) ----
/** Bytes read to answer one cache miss: a document store reads the whole serialized trie; a key-value store reads one prefix's value. */
export function storeRead(store:'doc'|'kv', queries:number = CH13.trieQueries) {
  const kvValue = CH13.k * (acQueryBytes() + CH13.freqBytes) + CH13.maxPrefix;
  return store === 'kv' ? kvValue : trieMemory(queries).bytes;
}
export const trieStoreSeries = () => [1e3, 1e5, 1e6, 1e7, 1e8, 1e9].map(q => ({ q, doc:storeRead('doc', q), kv:storeRead('kv', q) }));

// ---- Query service (book ch. 13 pp.14–16) ----
export const trieDbRps = () => CH13.dbNodes * MODEL.dbQpsPerNode;
export const trieCacheServers = () => trieMemory().servers;
/** Requests/s the query service sustains: the API fleet, the trie cache, and the Trie DB behind the misses. */
export function queryPath(o:{ hitPct:number; apiAlive:boolean; cacheAlive:boolean; dbAlive:boolean }) {
  const api = o.apiAlive ? AC_FLEET_CAP : 0, cache = trieCacheServers() * CH13.trieServerRps;
  const miss = o.cacheAlive ? 1 - o.hitPct / 100 : 1, db = o.dbAlive ? trieDbRps() : 0;
  const byDb = miss > 0 ? db / miss : Infinity;
  return { api, cache, db, miss, cap:Math.min(api, o.cacheAlive ? cache : Infinity, byDb), missMs:CH13.seekMs + CH13.dcRttMs };
}
export const hitSeries = (load:number) => [50, 60, 70, 80, 85, 90, 95, 98, 99].map(h => ({ h, db:Math.round(load * (1 - h / 100)), cap:trieDbRps() }));
/** Bytes per keystroke: an AJAX JSON reply of k suggestions, or a full page reload. */
export const ajaxBytes = (k:number = CH13.k) => CH13.jsonOverheadBytes + k * (acQueryBytes() + CH13.jsonPerItemBytes);
/** Share of requests answered by the browser cache: repeats within an hour, kept for max-age (repeats are spread evenly over the hour). */
export const browserHitPct = (maxAgeS:number) => CH13.repeatPct * Math.min(1, maxAgeS / 3600);
/** Data sampling: 1 in N searches logged. A query seen f times keeps about f/N samples; Poisson error ±√(f/N), so ±√(N/f) relative. */
export const sampleError = (f:number, n:number) => Math.sqrt(n / Math.max(f, 1));
export const samplingSeries = (f:number) => [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].map(n => ({ n, gb:+(logVolume(n).rawPerDay / 1e9).toFixed(3), err:+(sampleError(f, n) * 100).toFixed(1) }));

// ---- Trie operations (book ch. 13 pp.16–17) ----
/** Node writes per week: option 1 rebuilds every node once; option 2 rewrites a node and its ancestors (one per character) per update. */
export const updateWrites = (updatesPerWeek:number) => ({ rebuild:trieNodes(), direct:updatesPerWeek * acQueryBytes() });
export const updateSeries = () => [1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9].map(u => ({ u, ...updateWrites(u) }));

// ---- Scale the storage (book ch. 13 pp.17–18) ----
export type Shard = { from:string; to:string; pct:number };
const rangeName = (s:Shard) => s.from === s.to ? s.from : `${s.from}–${s.to}`;
export const shardName = rangeName;
const pctOf = (a:number, b:number) => LETTERS.slice(a, b + 1).reduce((t, c) => t + FIRST_LETTER_PCT[c], 0);
/** First-level sharding as in the book: equal letter ranges, extra letters to the first shards (2: a–m, n–z; 3: a–i, j–r, s–z). */
export function naiveShards(n:number): Shard[] {
  const base = Math.floor(26 / n), extra = 26 % n, out:Shard[] = [];
  let at = 0;
  for (let i = 0; i < n; i++) { const len = base + (i < extra ? 1 : 0); out.push({ from:LETTERS[at], to:LETTERS[at + len - 1], pct:pctOf(at, at + len - 1) }); at += len; }
  return out;
}
/** Smarter sharding from historical data (book p.18): contiguous letter ranges that minimize the busiest shard (linear partition). */
export function smartShards(n:number): Shard[] {
  const N = 26, pre = [0]; LETTERS.forEach((c, i) => pre.push(pre[i] + FIRST_LETTER_PCT[c]));
  const best: number[][] = Array.from({ length:n + 1 }, () => Array(N + 1).fill(Infinity)), cut: number[][] = Array.from({ length:n + 1 }, () => Array(N + 1).fill(0));
  best[0][0] = 0;
  for (let s = 1; s <= n; s++) for (let i = s; i <= N; i++) for (let j = s - 1; j < i; j++) {
    const v = Math.max(best[s - 1][j], pre[i] - pre[j]);
    if (v < best[s][i]) { best[s][i] = v; cut[s][i] = j; }
  }
  const out:Shard[] = []; let i = N;
  for (let s = n; s >= 1; s--) { const j = cut[s][i]; out.unshift({ from:LETTERS[j], to:LETTERS[i - 1], pct:pre[i] - pre[j] }); i = j; }
  return out;
}
/** Second-level split of 'a' into the book's four ranges (p.17), with second letters at English letter frequency. */
export const SECOND_LEVEL_A = [['a', 'g'], ['h', 'n'], ['o', 'u'], ['v', 'z']].map(([f, t]) => {
  const inner = LETTERS.slice(LETTERS.indexOf(f), LETTERS.indexOf(t) + 1).reduce((s, c) => s + SECOND_LETTER_PCT[c], 0);
  const total = LETTERS.reduce((s, c) => s + SECOND_LETTER_PCT[c], 0);
  return { name:`a${f}–a${t}`, pct:FIRST_LETTER_PCT.a * inner / total };
});
/** Requests/s the storage tier sustains: the busiest shard saturates first. */
export const shardCap = (shards:readonly Shard[]) => CH13.trieServerRps / (Math.max(...shards.map(s => s.pct)) / 100);
export const letterShardSeries = () => Array.from({ length:26 }, (_, i) => ({ n:i + 1, naive:+Math.max(...naiveShards(i + 1).map(s => s.pct)).toFixed(1),
  smart:+Math.max(...smartShards(i + 1).map(s => s.pct)).toFixed(1), even:+(100 / (i + 1)).toFixed(1) }));

// ---- Wrap up (book ch. 13 p.19) ----
/** Bytes for one node's children: a fixed array with a slot per possible character, or a hash map sized to the children actually present. */
export const childArrayBytes = (alphabet:number) => alphabet * CH13.pointerBytes;
export const childMapBytes = (children:number) => children * CH13.mapSlack * (4 + CH13.pointerBytes);
/** Hours of news: hourly searches of a breaking query (spike × the 5th-place rate, fading with CH13.newsFadeH) against the steady 5th-place query. */
export function trendRun(o:{ spikeX:number; halfLifeH:number; startH:number; hours?:number }) {
  const H = o.hours ?? 168, d = 0.5 ** (1 / o.halfLifeH), r5 = CH13.fifthPerHour;
  const s5 = r5 / (1 - d);
  let sT = 0, cumT = 0, enterDecay:number|null = null, enterAll:number|null = null;
  const rows:{ h:number; decay:number; all:number }[] = [];
  for (let h = 0; h <= H; h++) {
    const rate = h < o.startH ? 0 : o.spikeX * r5 * Math.exp(-(h - o.startH) / CH13.newsFadeH);
    sT = sT * d + rate; cumT += rate;
    const decay = sT / s5, all = cumT / (r5 * (168 + h));
    if (enterDecay === null && decay > 1) enterDecay = h - o.startH;
    if (enterAll === null && all > 1) enterAll = h - o.startH;
    rows.push({ h, decay:+decay.toFixed(3), all:+all.toFixed(3) });
  }
  return { rows, enterDecay, enterAll, weeklyWaitH:H - o.startH };
}

// ---------- Chapter 14: design YouTube ----------
// "Book ch. 14 p.N" = page N of the chapter 14 PDF. [n] = the chapter's reference list (book ch. 14 p.24):
// [1] Omnicore, YouTube by the numbers; [2] HubSpot, 2019 YouTube demographics; [3] Amazon CloudFront pricing; [4] Netflix on AWS; [5] Akamai;
// [6] Wikipedia, Binary large object; [7] Dacast, streaming protocols; [8] Huang et al., SVE: Distributed Video Processing at Facebook Scale (SOSP 2017);
// [9] Weibo video processing architecture (UPYUN talk, in Chinese); [10] Microsoft, delegate access with a shared access signature;
// [11] YouTube scalability talk by an early YouTube employee; [12] Cheng, Dale, Liu, Understanding the characteristics of internet short video sharing (2007);
// [13] Netflix, Content popularity for Open Connect.

export const CH14 = {
  /** Book ch. 14 p.1 [1][2]: YouTube in 2020. Monthly active users, videos watched a day, US adults who use it (%), creators. */
  ytMau: 2e9, ytViewsPerDay: 5e9, ytUsAdultsPct: 73, ytCreators: 50e6,
  /** Book ch. 14 p.1 [1][2]: ad revenue for 2019 ($), growth on 2018 (%), share of all mobile internet traffic (%), languages. */
  ytAdRevenue: 15.1e9, ytAdGrowthPct: 36, ytMobilePct: 37, ytLanguages: 80,
  /** Book ch. 14 p.2: 5 million DAU, 5 videos watched per user a day, 10% of users upload 1 video a day, 300 MB average video. */
  dau: 5e6, videosPerUser: 5, uploaderPct: 10, avgVideoMB: 300,
  /** Book ch. 14 p.2: 30 minutes a day on the product; maximum video size 1 GB. */
  minutesPerDay: 30, maxVideoGB: 1,
  /** Book ch. 14 p.3, Figure 14-2 [3]: average CloudFront price per GB when all traffic is served from the United States. */
  cdnPerGB: 0.02,
  /** Assumption: length of one streaming segment and of one GOP-aligned upload chunk, s ("a few seconds", book p.13). */
  segmentS: 4,
  /** Assumption: throughput one CDN edge server delivers, Gbps. */
  edgeGbps: 40,
  /** Assumption: round trip to the nearest CDN edge or upload center, ms. */
  nearRttMs: 20,
  /** Book ch. 2 Table 2-2: CA → Netherlands → CA, 150 ms. A server on another continent. */
  farRttMs: op('cann', 2010) / 1e6,
  /** Book ch. 2 Table 2-2: round trip within one data center (0.5 ms) and a disk seek (10 ms). */
  dcRttMs: op('dc', 2010) / 1e6, seekMs: op('seek', 2010) / 1e6,
  /** Assumption: TCP and TLS handshakes before the first request, round trips. */
  handshakeRtts: 3,
  /** Assumption: requests a daily user sends the API servers a day (feed, search, sign-in, metadata), and bytes per response. */
  apiPerUserPerDay: 50, apiBytes: 10e3,
  /** Assumption: share of uploads recorded in 4K. Only those get a 4K rendition. */
  pct4k: 10,
  /** Assumption: videos in the catalog, and the Zipf exponent of their popularity. [12] measured Zipf-like popularity with a long tail. */
  catalog: 100e6, zipfS: 0.9,
  /** Assumption: price per GB served from your own high-capacity video servers, bought as bulk transit. */
  ownPerGB: 0.005,
  /** Assumption: share of traffic an own CDN placed inside ISPs serves, and its amortized cost per GB (Netflix Open Connect works this way [13]). */
  ispPct: 90, ispPerGB: 0.002,
  /** Assumption: share of videos popular in one region only (book p.21), and the number of CDN regions videos are pushed to. */
  regionalPct: 30, cdnRegions: 4,
  /** Assumption: share of videos that are popular; the rest keep one stored rendition and are encoded on demand (book p.21). */
  popularPct: 10,
  /** Assumption, Mathis et al. TCP model: packet loss on a consumer path (%) and the maximum segment size (bytes). */
  lossPct: 0.1, mssBytes: 1460,
  /** Assumption: the client's upload link, Mbps. */
  uplinkMbps: 50,
  /** Assumption: an adaptive player uses at most this share of measured throughput, and buffers at most this many seconds. */
  abrSafety: 0.8, maxBufferS: 30,
  /** Assumption: raw video is 8-bit 4:2:0, 1.5 bytes per pixel. 1080p at 60 fps → 672 GB an hour, "a few hundred GB" (book p.10). */
  rawBytesPerPixel: 1.5,
  /** Assumption: pipeline module times for one video, s: download from original storage, encode, upload to encoded storage (book Figure 14-25). */
  dlS: 20, encS: 120, upS: 20,
  /** Assumption: seconds of work for one 6-minute video in the DAG, besides transcoding (book Figure 14-8). */
  splitS: 5, inspectS: 10, thumbS: 5, watermarkS: 30, audioS: 15, metaS: 1, assembleS: 10,
  /** Assumption: live streaming encodes and packages one segment in 1 s; a player buffers 3 segments before it plays. */
  liveEncodeS: 1, liveBufferSegs: 3,
  /** Assumption: views a violating video gets per hour while it is up. */
  badViewsPerHour: 1000,
  /** Assumption: first retry after 1 s, doubling each time. */
  retryBaseS: 1,
  /** Assumption: a pre-signed upload URL expires 15 minutes after it is issued (S3 allows up to 7 days). */
  presignExpiryS: 900,
} as const;

// ---- The encoding ladder (book Figure 14-9) ----
/** Bitrates: assumption, in line with common H.264 ladders for 30 fps. speed: how many times faster than real time one worker encodes the rung (assumption). */
export type Rung = { id:string; file:string; w:number; h:number; mbps:number; speed:number };
export const LADDER: Rung[] = [
  { id:'360p',  file:'360p.mp4',  w:640,  h:360,  mbps:1,   speed:20 },
  { id:'480p',  file:'480p.mp4',  w:854,  h:480,  mbps:2.5, speed:12 },
  { id:'720p',  file:'720p.mp4',  w:1280, h:720,  mbps:5,   speed:6 },
  { id:'1080p', file:'1080p.mp4', w:1920, h:1080, mbps:8,   speed:3 },
  { id:'4k',    file:'4k.mp4',    w:3840, h:2160, mbps:40,  speed:0.6 },
];
export const LADDER_IDS = LADDER.map(r => r.id);
/** Share of uploads that get a rung: every upload, except 4K (CH14.pct4k). */
const rungShare = (r:Rung, pct4k:number = CH14.pct4k) => r.id === '4k' ? pct4k / 100 : 1;
/** Book ch. 14 p.2 implies the average video length: 30 minutes ÷ 5 videos = 6 minutes = 360 s. */
export const CH14_VIDEO_S = CH14.minutesPerDay * 60 / CH14.videosPerUser;
/** Codecs (book p.10). bits: bitrate needed for the same quality as H.264; encodeX: encode work relative to H.264. Both assumptions. */
export type Codec = 'h264'|'vp9'|'hevc';
export const CODECS: Record<Codec, { t:string; bits:number; encodeX:number; plays:string }> = {
  h264:{ t:'H.264', bits:1,    encodeX:1, plays:'Almost every phone, browser and smart TV' },
  vp9: { t:'VP9',   bits:0.65, encodeX:3, plays:'Chrome, Firefox, Edge, Android and most smart TVs; not older Apple devices' },
  hevc:{ t:'HEVC',  bits:0.6,  encodeX:4, plays:'Apple devices and most smart TVs; few browsers' },
};
/** Stored bytes per video for the chosen rungs (expected value, 4K only for 4K uploads). */
export const ladderBytes = (ids:readonly string[], videoS:number = CH14_VIDEO_S, codec:Codec = 'h264') =>
  LADDER.filter(r => ids.includes(r.id)).reduce((a, r) => a + r.mbps * CODECS[codec].bits * 1e6 / 8 * videoS * rungShare(r), 0);
/** Worker-seconds to encode one video into the chosen rungs. */
export const encodeWorkS = (ids:readonly string[], videoS:number = CH14_VIDEO_S, codec:Codec = 'h264') =>
  LADDER.filter(r => ids.includes(r.id)).reduce((a, r) => a + videoS / r.speed * rungShare(r), 0) * CODECS[codec].encodeX;

// ---- Back-of-the-envelope estimate (book ch. 14 pp.2–3) ----
export type YtEstInput = { dauM:number; watch:number; upPct:number; sizeMB:number; minutes:number; perGB:number; peakX:number };
export const YT_EST_DEFAULTS: YtEstInput = { dauM:CH14.dau / 1e6, watch:CH14.videosPerUser, upPct:CH14.uploaderPct, sizeMB:CH14.avgVideoMB,
  minutes:CH14.minutesPerDay, perGB:CH14.cdnPerGB, peakX:MODEL.peakFactor };
/**
 * Book: storage = DAU × 10% × 300 MB = 150 TB a day; CDN = DAU × 5 × 0.3 GB × $0.02 = $150,000 a day.
 * Derived: video length = minutes ÷ videos; bitrate = size ÷ length; concurrent viewers = DAU × minutes ÷ 1,440.
 * Viewers fetch one segment every CH14.segmentS seconds; uploads arrive as GOP chunks of the same length.
 */
export function ytEstimate(x:YtEstInput) {
  const users = x.dauM * 1e6, uploads = users * x.upPct / 100, storageBytes = uploads * x.sizeMB * 1e6;
  const views = users * x.watch, egressBytes = views * x.sizeMB * 1e6, cdnPerDay = egressBytes / 1e9 * x.perGB;
  const videoS = x.minutes * 60 / x.watch, mbps = x.sizeMB * 8 / videoS;
  const concurrent = users * x.minutes / 1440, peakConcurrent = concurrent * x.peakX;
  const gbps = egressBytes * 8 / MODEL.secondsPerDay / 1e9, ingressGbps = storageBytes * 8 / MODEL.secondsPerDay / 1e9;
  const segBytes = mbps * 1e6 / 8 * CH14.segmentS, segsPerEdge = CH14.edgeGbps * 1e9 / 8 / segBytes;
  const segs = concurrent / CH14.segmentS, peakSegs = segs * x.peakX;
  const edges = Math.max(1, Math.ceil(peakSegs / (segsPerEdge * MODEL.targetUtilization)));
  const uploadsPerS = uploads / MODEL.secondsPerDay, chunks = Math.ceil(videoS / CH14.segmentS), peakChunks = uploadsPerS * x.peakX * chunks;
  const apiRps = users * CH14.apiPerUserPerDay / MODEL.secondsPerDay;
  return { users, uploads, storageBytes, views, egressBytes, cdnPerDay, videoS, mbps, concurrent, peakConcurrent, gbps, peakGbps:gbps * x.peakX, ingressGbps,
    segBytes, segsPerEdge, segs, peakSegs, edges, uploadsPerS, chunks, peakChunks, viewsPerS:views / MODEL.secondsPerDay, apiRps, peakApi:apiRps * x.peakX };
}
/** Daily CDN cost and daily new storage against DAU (millions), for the estimate chart. */
export const ytEstSeries = (x:YtEstInput) => [1, 2, 5, 10, 20, 50, 100].map(d => { const e = ytEstimate({ ...x, dauM:d });
  return { dau:d, cost:Math.round(e.cdnPerDay / 1000), tb:Math.round(e.storageBytes / 1e12) }; });
const CH14_EST = ytEstimate(YT_EST_DEFAULTS);
/** Peak segment requests at the CDN: 104,167 concurrent viewers × 2 ÷ 4 s = 52,083/s. */
export const CH14_PEAK_SEGS = CH14_EST.peakSegs;
/** Edge servers for that peak: ⌈52,083 ÷ (1,500 × 0.7)⌉ = 50. One edge serves 40 Gbps ÷ 3.33 MB segments = 1,500 segments/s. */
export const CH14_EDGES = CH14_EST.edges;
export const CH14_EDGE_CAP = CH14_EDGES * CH14_EST.segsPerEdge;
/** Bytes in one segment at the book's average bitrate: 6.67 Mbps × 4 s = 3.33 MB. */
export const CH14_SEG_BYTES = CH14_EST.segBytes;
/** Peak GOP chunks entering transcoding: 500,000 uploads ÷ 86,400 × 2 × 90 chunks = 1,042/s. */
export const CH14_PEAK_CHUNKS = CH14_EST.peakChunks;
/** Worker-seconds to encode one 4-second chunk into the whole ladder: 288 ÷ 90 = 3.2 s. Also the unloaded time for a chunk on one worker. */
export const CH14_CHUNK_WORK_S = encodeWorkS(LADDER_IDS) / CH14_EST.chunks;
/** Transcoding workers for the peak at target utilization: ⌈1,042 × 3.2 ÷ 0.7⌉ = 4,762. */
export const CH14_WORKERS = Math.ceil(CH14_PEAK_CHUNKS * CH14_CHUNK_WORK_S / MODEL.targetUtilization);
export const CH14_TX_CAP = CH14_WORKERS / CH14_CHUNK_WORK_S;
export const CH14_CHUNK_MS = CH14_CHUNK_WORK_S * 1000;

// ---- CloudFront on-demand pricing (book ch. 14 p.3, Figure 14-2 [3]) ----
/** Tier sizes in TB. AWS bills tiers in binary units: the first five rows add up to 1,024 TB = 1 PB, then 4 PB more, then everything over 5 PB. */
export const CF_TIERS: { t:string; tb:number }[] = [
  { t:'First 10TB', tb:10 }, { t:'Next 40TB', tb:40 }, { t:'Next 100TB', tb:100 }, { t:'Next 350TB', tb:350 },
  { t:'Next 524TB', tb:524 }, { t:'Next 4PB', tb:4096 }, { t:'Over 5PB', tb:Infinity },
];
export const CF_REGIONS: { id:string; t:string; p:number[] }[] = [
  { id:'us', t:'United States & Canada', p:[0.085, 0.080, 0.060, 0.040, 0.030, 0.025, 0.020] },
  { id:'eu', t:'Europe & Israel', p:[0.085, 0.080, 0.060, 0.040, 0.030, 0.025, 0.020] },
  { id:'za', t:'South Africa & Middle East', p:[0.110, 0.105, 0.090, 0.080, 0.060, 0.050, 0.040] },
  { id:'sa', t:'South America', p:[0.110, 0.105, 0.090, 0.080, 0.060, 0.050, 0.040] },
  { id:'jp', t:'Japan', p:[0.114, 0.089, 0.086, 0.084, 0.080, 0.070, 0.060] },
  { id:'au', t:'Australia', p:[0.114, 0.098, 0.094, 0.092, 0.090, 0.085, 0.080] },
  { id:'ap', t:'Singapore, South Korea, Taiwan, Hong Kong & Philippines', p:[0.140, 0.135, 0.120, 0.100, 0.080, 0.070, 0.060] },
  { id:'in', t:'India', p:[0.170, 0.130, 0.110, 0.100, 0.100, 0.100, 0.100] },
];
/** Assumption: a billing month is 30 days. */
export const DAYS_PER_MONTH = 30;
/** Tiered monthly bill for `gb` GB in one region. Each GB is billed at the price of the tier it falls in. */
export function cdnTiered(gb:number, region:string) {
  const p = (CF_REGIONS.find(r => r.id === region) ?? CF_REGIONS[0]).p;
  let left = gb, cost = 0;
  const rows = CF_TIERS.map((t, i) => { const size = t.tb * 1024, used = Math.max(0, Math.min(left, size)); left -= used; cost += used * p[i]; return { t:t.t, gb:used, price:p[i], cost:used * p[i] }; });
  return { cost, blended:gb > 0 ? cost / gb : p[0], rows };
}
/** Blended price per GB against monthly volume (TB), for two regions. */
export const cdnBlendSeries = (a:string, b:string) => [1, 10, 50, 150, 500, 1024, 5120, 20_000, 100_000, 225_000].map(tb =>
  ({ tb, a:+cdnTiered(tb * 1024, a).blended.toFixed(4), b:+cdnTiered(tb * 1024, b).blended.toFixed(4) }));

// ---- Streaming (book ch. 14 pp.8–9) ----
/** Seconds before playback can start: downloading the whole file vs streaming the first segment after the handshakes, the manifest and one segment request. */
export const startDownloadS = (sizeMB:number, bwMbps:number) => sizeMB * 8 / bwMbps;
export const startStreamS = (rungMbps:number, bwMbps:number, rttMs:number = CH14.nearRttMs) => (CH14.handshakeRtts + 2) * rttMs / 1000 + rungMbps * CH14.segmentS / bwMbps;
export const startSeries = (sizeMB:number) => [1, 2, 5, 10, 20, 50, 100, 200].map(bw => ({ bw, download:+startDownloadS(sizeMB, bw).toFixed(1), stream:+startStreamS(LADDER[0].mbps, bw).toFixed(2) }));

// ---- Adaptive bitrate (book ch. 14 p.10: switch quality as network conditions change) ----
/** Network bandwidth during a commute, as a multiple of the slider value, one entry per 4-second segment (assumption: a fixed, repeatable trace). */
export const ABR_TRACE = [1, 1, 1.1, 0.9, 0.8, 0.5, 0.3, 0.15, 0.2, 0.4, 0.8, 1, 1.2, 1.2, 1, 0.7, 0.35, 0.3, 0.6, 0.9, 1, 1.1, 1, 0.9, 0.5, 0.25, 0.5, 0.9, 1, 1];
export type AbrMode = 'high'|'low'|'adaptive';
/** Plays the trace. Fixed modes always fetch 1080p or 360p; adaptive picks the highest rung under CH14.abrSafety × the last measured throughput. */
export function abrSim(mode:AbrMode, baseMbps:number) {
  const fixedHigh = LADDER.find(r => r.id === '1080p')!, low = LADDER[0];
  let buf = 0, t = 0, stallS = 0, stalls = 0, est = 0, startup = 0, sum = 0;
  const rows = ABR_TRACE.map((m, i) => {
    const bw = baseMbps * m;
    const rung = mode === 'high' ? fixedHigh : mode === 'low' ? low : i === 0 ? low : [...LADDER].reverse().find(r => r.mbps <= CH14.abrSafety * est) ?? low;
    const dl = rung.mbps * CH14.segmentS / bw;
    if (i === 0) { startup = dl; t = dl; buf = CH14.segmentS; }
    else {
      if (dl > buf) { stallS += dl - buf; stalls++; buf = 0; } else buf -= dl;
      buf += CH14.segmentS; t += dl;
      if (buf > CH14.maxBufferS) { t += buf - CH14.maxBufferS; buf = CH14.maxBufferS; }
    }
    est = bw; sum += rung.mbps;
    return { s:i * CH14.segmentS, bw:+bw.toFixed(1), rate:rung.mbps, buf:+buf.toFixed(1), rung:rung.id };
  });
  return { rows, stalls, stallS, startup, avgMbps:sum / ABR_TRACE.length };
}

// ---- Raw video (book ch. 14 p.10) ----
export const rawGBPerHour = (w:number, h:number, fps:number) => w * h * CH14.rawBytesPerPixel * fps * 3600 / 1e9;
/** Assumption: 60 fps needs 1.5× the 30 fps bitrate. */
export const encodedGBPerHour = (mbps:number, fps:number) => mbps * (fps > 30 ? 1.5 : 1) * 1e6 / 8 * 3600 / 1e9;

// ---- The DAG (book ch. 14 pp.10–11, Figure 14-8; SVE [8]) ----
export type DagTask = { id:string; t:string; branch:'video'|'audio'|'meta'; s:number };
export const dagTasks = (ladder:readonly string[]): DagTask[] => [
  { id:'inspect', t:'Inspection', branch:'video', s:CH14.inspectS }, { id:'transcode', t:'Video transcoding', branch:'video', s:encodeWorkS(ladder) },
  { id:'thumb', t:'Thumbnail', branch:'video', s:CH14.thumbS }, { id:'watermark', t:'Watermark', branch:'video', s:CH14.watermarkS },
  { id:'audio', t:'Audio encoding', branch:'audio', s:CH14.audioS }, { id:'meta', t:'Metadata', branch:'meta', s:CH14.metaS },
];
/**
 * Time to process one video. Sequential: every task one after another on one worker.
 * DAG: branches and the tasks inside a branch run at once; transcoding is also split by GOP across `workers` (at most one per chunk).
 */
export function dagTime(tasks:DagTask[], on:readonly string[], workers:number, chunks:number = CH14_EST.chunks) {
  const live = tasks.filter(t => on.includes(t.id));
  const seq = CH14.splitS + live.reduce((a, t) => a + t.s, 0) + CH14.assembleS;
  const par = (t:DagTask) => t.id === 'transcode' ? t.s / Math.max(1, Math.min(workers, chunks)) : t.s;
  const dag = CH14.splitS + Math.max(0, ...live.map(par)) + CH14.assembleS;
  return { seq, dag };
}
export const dagSeries = (tasks:DagTask[], on:readonly string[]) => [1, 2, 4, 8, 16, 32, 64, 90].map(w => { const d = dagTime(tasks, on, w); return { w, seq:Math.round(d.seq), dag:Math.round(d.dag) }; });

// ---- Workers and queues (book ch. 14 pp.15–17) ----
/** Workers for `uploadsPerDay` at peak and target utilization. */
export const workersFor = (uploadsPerDay:number, ladder:readonly string[], codec:Codec = 'h264') =>
  Math.ceil(uploadsPerDay / MODEL.secondsPerDay * MODEL.peakFactor * encodeWorkS(ladder, CH14_VIDEO_S, codec) / MODEL.targetUtilization);
export const workerSeries = (ladder:readonly string[], codec:Codec) => [50e3, 100e3, 250e3, 500e3, 1e6, 2e6].map(u =>
  ({ k:u / 1000, chosen:workersFor(u, ladder, codec), no4k:workersFor(u, ladder.filter(r => r !== '4k'), codec) }));
/** Hours to drain a backlog of `tasks` chunk tasks with `workers` workers, while new chunks keep arriving at `arrival` per second. */
export function drain(tasks:number, workers:number, arrival:number = CH14_PEAK_CHUNKS) {
  const rate = workers / CH14_CHUNK_WORK_S, spare = rate - arrival;
  return { rate, spare, s:spare > 0 ? tasks / spare : Infinity };
}
/** Temporary storage: Little's law. Videos in flight = arrivals per second × seconds in the pipeline; each keeps the original and its GOPs (2 copies). */
export function tempStore(o:{ inPipelineS:number; freeAfter:boolean; days?:number }) {
  const perVideo = 2 * CH14.avgVideoMB * 1e6, rate = CH14_EST.uploadsPerS;
  const live = rate * o.inPipelineS * perVideo, daily = CH14_EST.uploads * perVideo;
  return { live, perDay:o.freeAfter ? 0 : daily, series:Array.from({ length:(o.days ?? 7) + 1 }, (_, d) => ({ d, freed:+(live / 1e12).toFixed(2), kept:+((live + daily * d) / 1e12).toFixed(1) })) };
}

// ---- Uploads (book ch. 14 pp.17–18) ----
/** Mathis et al.: one TCP connection carries about MSS ÷ RTT × 1.22 ÷ √loss. 20 ms → 22.5 Mbps; 150 ms → 3.0 Mbps at 0.1% loss. */
export const tcpMbps = (rttMs:number, lossPct:number = CH14.lossPct) => CH14.mssBytes * 8 / (rttMs / 1000) * 1.22 / Math.sqrt(lossPct / 100) / 1e6;
export function uploadTime(o:{ sizeMB:number; linkMbps:number; rttMs:number; conns:number }) {
  const per = tcpMbps(o.rttMs), mbps = Math.min(o.linkMbps, per * Math.max(1, o.conns));
  return { per, mbps, s:o.sizeMB * 8 / mbps };
}
/** Total time when the connection drops at `failPct` of the upload. Whole file: start again. GOP chunks: resend only the chunks in flight. */
export function resumable(o:{ sizeMB:number; linkMbps:number; rttMs:number; conns:number; failPct:number; chunks:number }) {
  const whole = uploadTime({ ...o, conns:1 }), split = uploadTime(o), chunkMB = o.sizeMB / Math.max(1, o.chunks);
  return { whole:whole.s * (1 + o.failPct / 100), chunked:split.s + Math.min(o.sizeMB * o.failPct / 100, Math.max(1, o.conns) * chunkMB) * 8 / split.mbps };
}
export const resumableSeries = (o:{ sizeMB:number; linkMbps:number; rttMs:number; conns:number; chunks:number }) =>
  [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 99].map(f => { const r = resumable({ ...o, failPct:f }); return { f, whole:Math.round(r.whole), chunked:Math.round(r.chunked) }; });
/** Book Figure 14-24: four upload centers. Users far from every center (Africa, India) use the nearest one at the far round trip. */
export const UPLOAD_CENTERS = [{ id:'na', t:'North America' }, { id:'sa', t:'South America' }, { id:'eu', t:'Europe' }, { id:'asia', t:'Asia' }];
export const UPLOADERS: { id:string; t:string; center:string; near:boolean }[] = [
  { id:'us', t:'United States', center:'na', near:true }, { id:'br', t:'Brazil', center:'sa', near:true }, { id:'de', t:'Germany', center:'eu', near:true },
  { id:'cn', t:'China', center:'asia', near:true }, { id:'in', t:'India', center:'asia', near:false }, { id:'ng', t:'Nigeria', center:'eu', near:false },
];
export const centerRtt = (u:{ id:string; near:boolean }, multi:boolean) => multi ? (u.near ? CH14.nearRttMs : CH14.farRttMs) : u.id === 'us' ? CH14.nearRttMs : CH14.farRttMs;

// ---- Loosely coupled pipeline (book ch. 14 pp.18–19, Figures 14-25 and 14-26) ----
/** Videos per minute. Coupled: each step waits for the next, so a chain holds one video from download to upload. Queued: each module runs at its own pace. */
export function pipelineRate(o:{ kd:number; ke:number; ku:number; queued:boolean }) {
  const total = CH14.dlS + CH14.encS + CH14.upS;
  const coupled = Math.min(o.kd, o.ke, o.ku) / total;
  const queued = Math.min(o.kd / CH14.dlS, o.ke / CH14.encS, o.ku / CH14.upS);
  const rate = o.queued ? queued : coupled;
  return { perMin:rate * 60, encBusy:rate * CH14.encS / o.ke, coupled:coupled * 60, queuedRate:queued * 60,
    bottleneck:o.kd / CH14.dlS <= Math.min(o.ke / CH14.encS, o.ku / CH14.upS) ? 'download' : o.ke / CH14.encS <= o.ku / CH14.upS ? 'encoding' : 'upload' };
}
export const pipelineSeries = (kd:number, ku:number) => [1, 2, 4, 6, 8, 12, 16, 24].map(ke =>
  ({ ke, coupled:+pipelineRate({ kd, ke, ku, queued:false }).perMin.toFixed(2), queued:+pipelineRate({ kd, ke, ku, queued:true }).perMin.toFixed(2) }));

// ---- Cost saving (book ch. 14 pp.20–21; [11][12][13]) ----
/** Generalized harmonic number H(n, s) by Euler–Maclaurin; exact at n = 1. */
export const zipfH = (n:number, s:number) => s === 1 ? Math.log(n) + (1 + 1 / n) / 2 + (1 - 1 / (n * n)) / 12
  : (n ** (1 - s) - 1) / (1 - s) + (1 + n ** -s) / 2 + s / 12 * (1 - n ** (-s - 1));
/** Share of all views that go to the most popular `pct`% of the catalog, under Zipf(s). */
export const topShare = (pct:number, s:number = CH14.zipfS, n:number = CH14.catalog) => pct <= 0 ? 0 : Math.min(1, zipfH(Math.max(1, pct / 100 * n), s) / zipfH(n, s));
/** Book Figure 14-28: the most popular `pct`% from the CDN, the rest from own video servers. Daily cost and average start round trip. */
export function hybrid(pct:number, s:number, egressGB:number = CH14_EST.egressBytes / 1e9, cdnAlive = true) {
  const share = cdnAlive ? topShare(pct, s) : 0;
  return { share, cost:egressGB * (share * CH14.cdnPerGB + (1 - share) * CH14.ownPerGB), rttMs:share * CH14.nearRttMs + (1 - share) * CH14.farRttMs };
}
export const hybridSeries = (s:number) => [0, 0.01, 0.1, 0.5, 1, 2, 5, 10, 20, 50, 100].map(p => { const h = hybrid(p, s);
  return { p, cost:Math.round(h.cost / 1000), rtt:Math.round(h.rttMs), share:Math.round(h.share * 100) }; });
/** Book p.21 optimizations 2–4, per day. */
export function savings(o:{ onDemand:boolean; regional:boolean; isp:boolean; popularPct:number }) {
  const full = ladderBytes(LADDER_IDS), one = ladderBytes(['720p']);
  const storage = CH14.dau * CH14.uploaderPct / 100 * (o.onDemand ? (o.popularPct / 100 * full + (1 - o.popularPct / 100) * one) : full);
  const pushed = CH14_EST.uploads * full * (o.regional ? (1 - CH14.regionalPct / 100) * CH14.cdnRegions + CH14.regionalPct / 100 : CH14.cdnRegions);
  const egressGB = CH14_EST.egressBytes / 1e9;
  const bill = o.isp ? egressGB * ((1 - CH14.ispPct / 100) * CH14.cdnPerGB + CH14.ispPct / 100 * CH14.ispPerGB) : egressGB * CH14.cdnPerGB;
  return { storage, full:CH14_EST.uploads * full, pushed, bill };
}

// ---- Error handling and wrap up (book ch. 14 pp.21–23) ----
/** Chance a task still fails after `retries` retries when each try fails with probability p (independent tries). */
export const stillFails = (p:number, retries:number) => p ** (retries + 1);
export const ytRetrySeries = () => [0, 1, 2, 3, 4, 5].map(n => ({ n, p5:+(stillFails(0.05, n) * 100).toFixed(3), p20:+(stillFails(0.2, n) * 100).toFixed(2), p50:+(stillFails(0.5, n) * 100).toFixed(1) }));
export const ytBackoff = (tries:number) => Array.from({ length:tries }, (_, k) => CH14.retryBaseS * 2 ** k);
/** Live latency, camera to screen: encode + one segment to fill + the segments the player buffers + one round trip. */
export const liveLatencyS = (segS:number, bufferSegs:number = CH14.liveBufferSegs) => CH14.liveEncodeS + segS + bufferSegs * segS + 2 * CH14.nearRttMs / 1000;
export const liveSeries = () => [1, 2, 4, 6, 8, 10].map(s => ({ s, std:+liveLatencyS(s).toFixed(1), low:+liveLatencyS(s, 1).toFixed(1) }));

// ---------- Chapter 11: design a news feed system ----------
// "Book ch. 11 p.N" = page N of the chapter 11 PDF. Reference list (book ch. 11 p.12):
// [1] Facebook Help Center, "How News Feed Works"; [2] "Friend of Friend recommendations with Neo4j and SQL Server" (geekswithblogs.net, 2015).
// Chapter 3 sketched the same system, so every shared number comes from CH3 and the two chapters agree.

export const CH11 = {
  /** Book ch. 11 p.2: 10 million DAU (the same as ch. 3 p.3). */
  dau: CH3.newsFeedDau,
  /** Book ch. 11 p.2: a user can have up to 5,000 friends. */
  maxFriends: CH3.maxFriends,
  /** Assumption shared with ch. 3: 200 friends on average. The book gives only the maximum. */
  avgFriends: CH3.avgFriends,
  /** Assumption shared with ch. 3: feed loads per daily user per day. */
  loadsPerUser: CH3.feedViewsPerUserPerDay,
  /** Assumption shared with ch. 3 (echoes ch. 2 p.6): posts per daily user per day. */
  postsPerUser: CH3.postsPerUserPerDay,
  /** Ch. 2 p.6: 10% of posts carry media. Book ch. 11 p.2: posts can contain images and videos. */
  mediaPct: CH3.mediaPct,
  /** Ch. 2 p.6: one media item is 1 MB. Videos are larger, so the slider goes higher. */
  mediaMB: MODEL.mediaBytes / 1e6,
  /** Ch. 2 p.6: a 64-byte id plus 140 bytes of text per post. */
  postRowBytes: MODEL.tweetIdBytes + MODEL.tweetTextBytes,
  /** Book ch. 11 p.8: the news feed cache is a <post_id, user_id> table. Assumption (ch. 3): two 8-byte IDs. */
  feedEntryBytes: CH3.bytesPerFeedEntry,
  /** Book ch. 11 p.8: "we set a configurable limit". Assumption (ch. 3): 500 IDs per user. */
  feedLimit: CH3.feedIdsPerUser,
  /** Assumption: a whole post object and a whole user object, if the cache stored them instead of IDs (book ch. 11 p.8 warns against it). */
  postObjectBytes: 1000, userObjectBytes: 1000,
  /** Assumption shared with ch. 3: posts on one feed page. */
  pageSize: CH3.postsPerFeedPage,
  /** Assumption: posts a user scrolls through per visit on average. Depth is modeled as exponential, so deep scrolls are rare (book ch. 11 p.8: "the chance … thousands of posts … is slim"). */
  meanScrollPosts: 40,
  /** Assumption: share of all users who open the app on a given day (DAU ÷ all users). Push still writes into the others' feeds (book ch. 11 p.7). */
  activeShare: 0.5,
  /** Assumptions shared with ch. 3: one cache read in ms, and extra ms per friend when a feed is pulled at read time. */
  cacheReadMs: CH3.cacheReadMs, perFriendFetchMs: CH3.perFriendFetchMs,
  /** Ch. 2 p.3 (Table 2-2): a disk seek is 10 ms. Used for a cache miss that reads the database. */
  dbReadMs: 10,
  /** Assumptions shared with ch. 3: one fanout worker writes 50,000 cache entries/s; 4 workers by default. */
  workerWritesPerSec: CH3.workerWritesPerSec, workers: CH3.defaultWorkers,
  /** Assumption: hit rate of the user cache and of the post cache. */
  hitPct: 95,
  /** Assumption: keys per multi-get when the fanout service reads friends' data (book ch. 11 p.8, step 2). */
  multiGetKeys: 100,
  /** Assumption: nodes in each cache cluster (news feed, post, user). Each serves CH3.cacheOpsPerNode. */
  cacheNodes: 3,
  /** Assumption: the web tier is drawn as two groups of two servers, each server MODEL.rpsPerServer. */
  webGroups: 2, serversPerGroup: 2,
  /** Assumption: share of media requests the CDN serves (book ch. 11 p.9: media is stored in the CDN). Latencies come from CH3 (ch. 1 Figure 1-9). */
  cdnPct: 90,
  /** Assumption: the rate limit, posts per user per minute (book ch. 11 p.7: "limits the number of posts a user can make within a certain period"). */
  postLimitPerMin: 5,
  /** Assumption: signed-in spam accounts and how many posts each tries per minute. */
  bots: 2000, botPostsPerMin: 60,
  /** Assumption: share of requests that carry a missing or expired auth_token. */
  badTokenPct: 2,
  /** Assumption: follower classes among the 10 M accounts. Counts sum to 10 M and average 200 followers (ch. 3), with a heavy tail of 100 accounts at 2 M followers. */
  classes: [
    { followers:120, accounts:9_000_000 }, { followers:500, accounts:900_000 }, { followers:2000, accounts:90_000 },
    { followers:5000, accounts:9000 }, { followers:50_000, accounts:900 }, { followers:2_000_000, accounts:100 },
  ],
  /** Book ch. 11 p.7: celebrities are pulled. Assumption: a celebrity has more than 5,000 followers, the book's friend cap. */
  celebAbove: 5000,
  /** Assumption: share of friends a post skips because they muted the poster, or the poster hid it from them (book ch. 11 p.8, step 2). */
  mutedPct: 3, hiddenPct: 5,
  /** Assumption [2]: a B-tree index page holds about 100 keys, so one index lookup over E rows reads ⌈log100 E⌉ pages. A graph database follows stored pointers instead. */
  btreeFanout: 100,
  /** Assumption: post popularity follows Zipf's law (exponent 1); the content cache holds 7 days of posts; the hot cache holds the top 1%. */
  hotDays: 7, hotPct: 1,
  /** Assumption: replication lag from a primary to its read replicas, ms. */
  lagMs: 200,
  /** Assumption: database shards and read replicas per shard. */
  shards: 1, replicas: 2,
  /** Assumption: how soon an author reloads the feed after posting, ms. */
  authorReloadMs: 1000,
} as const;

/** Share of requests that are feed loads and posts: 10 loads to 2 posts per user per day. */
export const NF_READ = CH11.loadsPerUser / (CH11.loadsPerUser + CH11.postsPerUser);
export const NF_WRITE = 1 - NF_READ;
/** All users, active or not: DAU ÷ CH11.activeShare. */
export const NF_USERS = CH11.dau / CH11.activeShare;
/** Capacity of one web server group. */
export const NF_WEB_GROUP_CAP = CH11.serversPerGroup * MODEL.rpsPerServer;

// ---- Back-of-the-envelope (book ch. 11 p.2 scale, ch. 2 method) ----
export type NfEstInput = { dauM:number; loads:number; posts:number; friends:number; mediaPct:number; mediaMB:number; limit:number };
export const NF_EST_DEFAULTS: NfEstInput = { dauM:CH11.dau / 1e6, loads:CH11.loadsPerUser, posts:CH11.postsPerUser, friends:CH11.avgFriends,
  mediaPct:CH11.mediaPct, mediaMB:CH11.mediaMB, limit:CH11.feedLimit };
export function nfEstimate(b:NfEstInput) {
  const dau = b.dauM * 1e6, users = dau / CH11.activeShare;
  const readAvg = dau * b.loads / MODEL.secondsPerDay, writeAvg = dau * b.posts / MODEL.secondsPerDay;
  const readPeak = readAvg * MODEL.peakFactor, writePeak = writeAvg * MODEL.peakFactor, peak = readPeak + writePeak;
  const fanoutPeak = writePeak * b.friends;
  const feedCacheBytes = users * b.limit * CH11.feedEntryBytes, objectBytes = users * b.limit * (CH11.postObjectBytes + CH11.userObjectBytes);
  const postsDay = dau * b.posts;
  return { dau, users, readAvg, writeAvg, readPeak, writePeak, peak, fanoutPeak,
    servers: serversNeeded(peak), workers: Math.max(1, Math.ceil(fanoutPeak / (CH11.workerWritesPerSec * MODEL.targetUtilization))),
    feedCacheBytes, objectBytes, feedCacheNodes: Math.max(1, Math.ceil(feedCacheBytes / (MODEL.cacheServerGB * 1e9))),
    objectNodes: Math.max(1, Math.ceil(objectBytes / (MODEL.cacheServerGB * 1e9))),
    postsDay, textDay: postsDay * CH11.postRowBytes, mediaDay: postsDay * b.mediaPct / 100 * b.mediaMB * 1e6,
    mediaEgressBps: readPeak * CH11.pageSize * b.mediaPct / 100 * b.mediaMB * 1e6 * 8 };
}
export const NF_EST = nfEstimate(NF_EST_DEFAULTS);
/** The book's peak, feed loads plus posts, in req/s (≈ 2,778). */
export const NF_PEAK = NF_EST.peak;

// ---- The tier pipeline: what one web request costs each tier, and which saturates first ----
export type NfOpts = { dead?:string[]; friends?:number; workers?:number; hitPct?:number; pushPerPost?:number; pullPerRead?:number; dbNodes?:number };
/** Every tier of Figures 11-4 and 11-7, with its work per web request and its capacity. A dead cache sends its work to the next tier.
 *  Dead fanout workers leave the capacity sum: the message queue buffers their work (book ch. 11 p.8). */
export function nfPipeline(load:number, o:NfOpts = {}) {
  const dead = o.dead ?? [], up = (id:string) => !dead.includes(id);
  const friends = o.friends ?? CH11.avgFriends, push = o.pushPerPost ?? friends, h = (o.hitPct ?? CH11.hitPct) / 100;
  const hp = up('pc') ? h : 0, hu = up('uc') ? h : 0;
  // Without the news feed cache, every feed load is pulled from friends' posts (fanout on read).
  const pullPerRead = (o.pullPerRead ?? 0) + (up('fc') ? 0 : friends);
  const webAlive = ['wa', 'wb'].filter(up).length;
  const cacheCap = CH11.cacheNodes * CH3.cacheOpsPerNode;
  const tiers = [
    { id:'web', label:'Web servers', nodes:['wa','wb'], per:1, cap:webAlive * NF_WEB_GROUP_CAP },
    { id:'fc', label:'News feed cache', nodes:['fc'], per:NF_READ + NF_WRITE * push, cap:up('fc') ? cacheCap : Infinity },
    { id:'pc', label:'Post cache', nodes:['pc'], per:NF_READ * (CH11.pageSize + pullPerRead) + NF_WRITE, cap:up('pc') ? cacheCap : Infinity },
    { id:'pdb', label:'Post DB', nodes:['pdb'], per:NF_READ * (CH11.pageSize + (up('pc') ? 0 : pullPerRead)) * (1 - hp) + NF_WRITE, cap:(o.dbNodes ?? 1) * MODEL.dbQpsPerNode },
    { id:'uc', label:'User cache', nodes:['uc'], per:NF_READ * CH11.pageSize + NF_WRITE * Math.ceil(push / CH11.multiGetKeys), cap:up('uc') ? cacheCap : Infinity },
    { id:'udb', label:'User DB', nodes:['udb'], per:(NF_READ * CH11.pageSize + NF_WRITE * Math.ceil(push / CH11.multiGetKeys)) * (1 - hu), cap:MODEL.dbQpsPerNode },
    { id:'gdb', label:'Graph DB', nodes:['gdb'], per:NF_WRITE, cap:MODEL.dbQpsPerNode },
    { id:'fw', label:'Fanout workers', nodes:['fw'], per:NF_WRITE * push, cap:up('fw') ? (o.workers ?? CH11.workers) * CH11.workerWritesPerSec : Infinity },
  ].map(t => ({ ...t, load:load * t.per, maxRps:t.per > 0 ? t.cap / t.per : Infinity, util:t.cap > 0 ? load * t.per / t.cap : Infinity }));
  const top = tiers.reduce((a, t) => t.maxRps < a.maxRps ? t : a);
  return { tiers, cap:Math.max(0, top.maxRps), bottleneck:top, hot:tiers.filter(t => t.util > 1).flatMap(t => t.nodes) };
}

// ---- Fanout on write and on read (book ch. 11 p.7) ----
/** Seconds to fan one post out to `followers` feeds, with an idle queue. */
export const nfFanoutSec = (followers:number, workers:number = CH11.workers) => followers / (Math.max(1, workers) * CH11.workerWritesPerSec);
/** Push: one post's writes, split into friends who will read the feed today and those who will not. */
export const nfPushWrites = (friends:number, activeShare:number = CH11.activeShare) => ({ useful:friends * activeShare, wasted:friends * (1 - activeShare) });
export const nfPushSeries = (activeShare:number) => CH3.friendSteps.map(f => ({ friends:f, ...nfPushWrites(f, activeShare) }));
/** Read latency when the feed is precomputed (push) against pulled at read time. */
export const nfReadMs = (pull:boolean, friends:number) => MODEL.baseLatencyMs + (pull ? friends * CH11.perFriendFetchMs : CH11.cacheReadMs);
/** Work per day: push writes every post into each friend's feed; pull fetches each friend's posts on every feed load. */
export const nfDailyWork = (friends:number, dau:number = CH11.dau) => ({ push:dau * CH11.postsPerUser * friends, pull:dau * CH11.loadsPerUser * friends });

/** Hybrid (book ch. 11 p.7): accounts with more than `threshold` followers are pulled, the rest pushed. */
export function nfHybrid(threshold:number, load:number, workers:number = CH11.workers) {
  const accounts = CH11.classes.reduce((a, c) => a + c.accounts, 0);
  const pushed = CH11.classes.filter(c => c.followers <= threshold), pulled = CH11.classes.filter(c => c.followers > threshold);
  const pushPerPost = pushed.reduce((a, c) => a + c.accounts * c.followers, 0) / accounts;
  const pullPerRead = pulled.reduce((a, c) => a + c.accounts * c.followers, 0) / accounts;
  const reads = load * NF_READ, writes = load * NF_WRITE;
  const biggestPushed = pushed.length ? Math.max(...pushed.map(c => c.followers)) : 0;
  const biggestPulled = pulled.length ? Math.max(...pulled.map(c => c.followers)) : 0;
  return { pushPerPost, pullPerRead, pushWrites:writes * pushPerPost, pullFetches:reads * pullPerRead,
    readMs:MODEL.baseLatencyMs + CH11.cacheReadMs + pullPerRead * CH11.perFriendFetchMs,
    worstFanoutSec:nfFanoutSec(biggestPushed, workers), biggestPushed, biggestPulled,
    hotKeyRps:reads * biggestPulled / accounts, pulledAccounts:pulled.reduce((a, c) => a + c.accounts, 0) };
}
/** Thresholds for the hybrid chart: pull everyone, then push each class in turn, then push everyone. */
export const NF_THRESHOLDS = [0, ...CH11.classes.map(c => c.followers)];
export const nfHybridSeries = (load:number) => NF_THRESHOLDS.map(t => { const h = nfHybrid(t, load);
  return { t: t === 0 ? 'Pull all' : t === CH11.classes[CH11.classes.length - 1].followers ? 'Push all' : `≤ ${t >= 1000 ? `${t / 1000}k` : t}`,
    push:Math.round(h.pushWrites), pull:Math.round(h.pullFetches) }; });

// ---- Graph database against SQL joins for friends and friends of friends ([2]) ----
/** Rows (friendships) visited and page or pointer reads per plan, for a traversal of `depth` hops. */
export function nfTraversal(depth:number, friends:number, users:number = NF_USERS) {
  const edges = users * friends, height = Math.ceil(Math.log(edges) / Math.log(CH11.btreeFanout));
  let frontier = 1, rows = 0, indexed = 0;
  for (let k = 1; k <= depth; k++) { const r = frontier * friends; rows += r; indexed += frontier * height + r; frontier = Math.min(r, users); }
  return { rows, graph:rows, indexed, hashJoin:depth * edges + rows, height, edges };
}
export const nfTraversalSeries = (friends:number) => [1, 2, 3, 4].map(d => { const t = nfTraversal(d, friends);
  return { depth:`${d} hop${d > 1 ? 's' : ''}`, graph:t.graph, indexed:t.indexed, hash:t.hashJoin }; });
/** Friend-of-friend recommendations ([2]): people two hops away, ranked by mutual friends. */
export function nfRecommend(adj:Record<string, string[]>, me:string) {
  const mine = new Set(adj[me] ?? []), count = new Map<string, string[]>();
  for (const f of mine) for (const g of adj[f] ?? []) if (g !== me && !mine.has(g)) count.set(g, [...(count.get(g) ?? []), f]);
  return [...count.entries()].map(([id, via]) => ({ id, via })).sort((a, b) => b.via.length - a.via.length || a.id.localeCompare(b.id));
}

// ---- The news feed cache and its configurable limit (book ch. 11 p.8) ----
/** Share of visits that scroll past the cached IDs: exponential scroll depth with mean CH11.meanScrollPosts. */
export const nfMissPct = (limit:number) => 100 * Math.exp(-limit / CH11.meanScrollPosts);
export const nfFeedCacheBytes = (limit:number, users:number = NF_USERS) => ({ ids:users * limit * CH11.feedEntryBytes, objects:users * limit * (CH11.postObjectBytes + CH11.userObjectBytes) });
export const NF_LIMITS = [20, 50, 100, 200, 300, 500, 1000];
export const nfLimitSeries = () => NF_LIMITS.map(l => ({ limit:l, gb:+(nfFeedCacheBytes(l).ids / 1e9).toFixed(1), miss:+nfMissPct(l).toPrecision(2) }));

// ---- Retrieval and hydration (book ch. 11 pp.9–10) ----
export function nfRetrieve(load:number, hitPct:number, cdnPct:number, dead:string[] = [], friends:number = CH11.avgFriends) {
  const up = (id:string) => !dead.includes(id), h = hitPct / 100;
  const hp = up('pc') ? h : 0, hu = up('uc') ? h : 0, reads = load * NF_READ, items = reads * CH11.pageSize;
  /** One page is fully served from cache only if all its posts and authors hit. */
  const pageDb = 1 - hp ** CH11.pageSize * hu ** CH11.pageSize;
  const idsMs = up('fc') ? CH11.cacheReadMs : friends * CH11.perFriendFetchMs;
  const cdn = up('cdn') ? cdnPct / 100 : 0, media = reads * CH3.mediaObjectsPerFeedRead;
  return { reads, items, postDb:items * (1 - hp), userDb:items * (1 - hu), pageDb,
    readMs:MODEL.baseLatencyMs + idsMs + CH11.cacheReadMs + pageDb * CH11.dbReadMs,
    media, origin:media * (1 - cdn), mediaMs:cdn * CH3.cdnLatencyMs + (1 - cdn) * CH3.originLatencyMs };
}
export const nfHitSeries = () => [50, 60, 70, 80, 85, 90, 95, 97, 99, 99.9].map(p => ({ hit:p,
  item:+(100 - p).toFixed(1), page:+(100 * (1 - (p / 100) ** (2 * CH11.pageSize))).toFixed(1) }));

// ---- Cache tiers (book ch. 11 p.10) ----
export type NfLayer = 'l_feed'|'l_content'|'l_graph'|'l_action'|'l_counter';
/** Cache reads per feed load and per post for each layer. Assumptions: a page shows CH11.pageSize posts, each with a like and a reply counter and the reader's own actions. */
export const NF_LAYERS: { id:NfLayer; name:string; boxes:string[]; perRead:number; perPost:(friends:number) => number }[] = [
  { id:'l_feed', name:'News feed', boxes:['news feed'], perRead:1, perPost:f => f },
  { id:'l_content', name:'Content', boxes:['hot cache', 'normal'], perRead:CH11.pageSize, perPost:() => 1 },
  { id:'l_graph', name:'Social graph', boxes:['follower', 'following'], perRead:0, perPost:() => 1 },
  { id:'l_action', name:'Action', boxes:['liked', 'replied', 'others'], perRead:CH11.pageSize, perPost:() => 0 },
  { id:'l_counter', name:'Counters', boxes:['like counter', 'reply counter', 'other counters'], perRead:CH11.pageSize * 2, perPost:() => 0 },
];
export const nfLayerLoads = (load:number, friends:number = CH11.avgFriends) => NF_LAYERS.map(l => { const ops = load * NF_READ * l.perRead + load * NF_WRITE * l.perPost(friends);
  return { ...l, ops, nodes:Math.max(1, Math.ceil(ops / (CH3.cacheOpsPerNode * MODEL.targetUtilization))) }; });
/** Zipf (exponent 1): share of content reads served by the top `pct`% of N posts = H(k) ÷ H(N). */
const harmonic = (n:number) => n < 1 ? 0 : Math.log(n) + 0.5772156649 + 1 / (2 * n);
export const NF_CONTENT_POSTS = CH11.dau * CH11.postsPerUser * CH11.hotDays;
export const nfHotShare = (pct:number, n:number = NF_CONTENT_POSTS) => harmonic(Math.max(1, n * pct / 100)) / harmonic(n);
export const NF_HOT_STEPS = [0.01, 0.1, 0.5, 1, 2, 5, 10, 20, 50];
export const nfHotSeries = () => NF_HOT_STEPS.map(p => ({ pct:`${p}%`, share:+(nfHotShare(p) * 100).toFixed(1) }));

// ---- Scaling the database (book ch. 11 p.11) ----
export type NfConsistency = 'strong'|'eventual'|'ryw';
export function nfDb(o:{ load:number; hitPct:number; shards:number; replicas:number; model:NfConsistency; lagMs:number; deadPrimary?:boolean; deadReplica?:boolean }) {
  const reads = o.load * NF_READ * CH11.pageSize * (1 - o.hitPct / 100), writes = o.load * NF_WRITE;
  const replicas = Math.max(0, o.replicas - (o.deadReplica ? 1 : 0));
  // Read-your-writes: the author's next feed load goes to the primary.
  const authorReads = writes * CH11.pageSize * (1 - o.hitPct / 100);
  const onPrimary = o.model === 'strong' || replicas === 0 ? reads + writes : writes + (o.model === 'ryw' ? authorReads : 0);
  const onReplicas = reads + writes - onPrimary; // reads the primaries do not serve
  const primaryCap = o.deadPrimary ? 0 : o.shards * MODEL.dbQpsPerNode, replicaCap = o.shards * replicas * MODEL.dbQpsPerNode;
  const perReqP = onPrimary / Math.max(o.load, 1), perReqR = onReplicas / Math.max(o.load, 1);
  const cap = Math.min(perReqP > 0 ? primaryCap / perReqP : Infinity, perReqR > 0 ? (replicaCap > 0 ? replicaCap / perReqR : 0) : Infinity);
  // Eventual: a friend's post written in the last lagMs is missing from replica reads; the author misses their own post if they reload within the lag.
  const staleFriendPct = 100 * CH11.avgFriends * CH11.postsPerUser / MODEL.secondsPerDay * o.lagMs / 1000;
  return { reads, writes, onPrimary, onReplicas, primaryCap, replicaCap, cap,
    primaryUtil:primaryCap > 0 ? onPrimary / primaryCap : Infinity, replicaUtil:replicaCap > 0 ? onReplicas / replicaCap : onReplicas > 0 ? Infinity : 0,
    ownPostMissing:o.model === 'eventual' && replicas > 0 && o.lagMs > CH11.authorReloadMs, staleFriendPct:o.model === 'strong' || replicas === 0 ? 0 : staleFriendPct };
}
/** Vertical against horizontal: database nodes the peak needs at each DAU, and their relative cost (scaleCost, ch. 1). */
export const nfScaleSeries = (hitPct:number) => CH3.dauStopsM.map(m => { const e = nfEstimate({ ...NF_EST_DEFAULTS, dauM:m });
  const demand = e.readPeak * CH11.pageSize * (1 - hitPct / 100) + e.writePeak, units = Math.max(1, Math.ceil(demand / MODEL.dbQpsPerNode)), c = scaleCost(units);
  return { dau:`${m}M`, units, up:c.up, out:c.out }; });

// ---- Monitoring (book ch. 11 p.11): a day of traffic whose peak is MODEL.peakFactor × the average ----
/** Shape 0.4 + 1.6 × ((1 + cos)/2)²: averages exactly 1 over 24 hours and peaks at 2 at 20:00. */
export const nfDiurnal = (peakRps:number, capRps:number) => Array.from({ length:24 }, (_, h) => {
  const avg = peakRps / MODEL.peakFactor, s = ((1 + Math.cos(2 * Math.PI * (h - 20) / 24)) / 2) ** 2;
  const q = avg * (0.4 + 1.6 * s);
  return { h, qps:Math.round(q), ms:capRps > 0 ? roundMs(latencyMs(q, capRps)) : null, cap:Math.round(capRps) };
});

// ---------- Chapter 16: decisions around databases ----------
// Sources are seven ByteByteGo videos, not book pages. "[n] m:ss" cites video n at that timestamp:
// [1] How to choose the right database, [2] The secret sauce behind NoSQL: LSM tree, [3] Why is single-threaded Redis so fast?,
// [4] 8 key data structures that power modern databases, [5] Secret to optimizing SQL queries: the SQL execution order, [6] ACID properties, [7] Roadmap for learning SQL.
// The videos give almost no numbers, so nearly every constant below is an assumption, chosen to make each trade-off visible. None is a benchmark.

export const CH16 = {
  // ---- [1] Choosing a database ----
  /** Assumption (house default MODEL.dbQpsPerNode): the current database node serves 5,000 queries/s while its working set fits in memory. */
  dbQps: MODEL.dbQpsPerNode,
  /** Assumption: unloaded time of a query served from memory, ms: one data-center round trip (0.5 ms, book ch. 2 Table 2-2) plus the work. */
  memQueryMs: 1,
  /** Assumption: a query that misses memory and goes to disk costs 10× one served from memory. Drives the p95 symptom of [1] 0:54. */
  diskPenalty: 10,
  /** Assumption: the untuned buffer pool (working set memory) takes 50% of RAM; tuning the knob raises it to 75% ([1] 1:35). */
  bufferUntuned: 0.5, bufferTuned: 0.75,
  /** Assumption: a better compaction strategy frees 15% of capacity, garbage collection tuning 10% ([1] 1:35). */
  compactionGain: 0.15, gcGain: 0.1,
  /** Assumption: traffic grows 8% a month, for the runway chart ([1] 2:12, "a few more months of runway"). */
  growthPct: 8,
  /** Assumption: server RAM and working set for the headroom demo, GB. The working set starts larger than the untuned buffer pool. */
  ramGB: 64, wsGB: 48,
  /** Assumption: 80% of queries are reads. */
  readPct: 80,
  /** Assumption: the p95 jumps to disk time once more than 5% of queries miss memory (that is what a 95th percentile means). */
  p95Miss: 0.05,
  /** Number of simulated requests per candidate in the shoot-out ([1] 5:17). */
  benchSamples: 2000,

  // ---- [2] LSM tree ----
  /** Assumption: SSD random write IOPS for 4 KB pages. */
  ssdIops: 20_000,
  /** Assumption: a B-tree insert rewrites about 2 pages (the leaf, sometimes a parent) with random IO ([2] 0:52). */
  btreePagesPerWrite: 2,
  /** Assumption: page size, bytes (common B-tree page size). */
  pageBytes: 4096,
  /** Assumption: SSD sequential write bandwidth, MB/s ([2] 1:30: SSTable writes are sequential IO). */
  seqMBps: 400,
  /** Assumption: one key-value record, bytes. */
  recordBytes: 1000,
  /** Leveled compaction: each level is 10× the one above (LevelDB and Cassandra LCS default fanout) ([2] 5:25: "exponentially larger"). */
  fanout: 10,
  /** Size-tiered compaction merges 4 similar-sized SSTables at a time (Cassandra STCS default min_threshold). */
  tierRuns: 4,
  /** Assumption: memtable flush size, MB. */
  memtableMB: 64,
  /** Assumption: data held by one node, GB, for the level count. */
  dataGB: 100,
  /** Assumption: 1,000 disk blocks per SSTable, so a binary search on disk without the summary table reads log2(1000) ≈ 10 blocks ([2] 6:15). */
  blocksPerTable: 1000,
  /** Bloom filter: 10 bits per key, 7 hash functions → about 0.8% false positives (same as chapter 6, CH6.bloomBitsPerKey) ([2] 6:43). */
  bloomBits: 10, bloomK: 7,
  /** LevelDB defaults: writes slow down at 8 level-0 files and stop at 12. This is how a mistuned compaction starves writes ([2] 5:34). */
  l0Slowdown: 8, l0Stop: 12,
  /** Assumption: level-0 files present in a healthy system. */
  l0Healthy: 4,
  /** Toy LSM in the sandbox: each level holds 3× the previous one, so levels grow visibly with a handful of keys. */
  demoFanout: 3,

  // ---- [3] Redis ----
  /** Assumption: one Redis command costs about 10 µs of CPU including the socket read and write → about 100,000 ops/s per instance (redis.io benchmarks are of that order). */
  redisCmdUs: 10,
  /** Assumption: select/poll scan every watched socket on each wakeup, about 30 ns per socket ([3] 2:06). */
  fdScanNs: 30,
  /** Assumption: about 10 sockets are ready per wakeup under load. */
  readyPerWake: 10,
  /** select() can watch at most FD_SETSIZE = 1,024 sockets (glibc). */
  selectMaxFds: 1024,
  /** Assumption: Universal Scalability Law for a lock-based multi-threaded design: contention σ and coherency κ ([3] 1:18). */
  uslSigma: 0.08, uslKappa: 0.01,
  /** Assumption: cores in one server ([3] 2:32). */
  cores: 16,
  /** Assumption: dataset and RAM for the memory demo, GB ([3] 0:44: the dataset cannot be larger than memory). */
  redisRamGB: 32, redisDataGB: 20,

  // ---- [4] Data structures ----
  /** Book ch. 2 Table 2-2: a main memory reference is 100 ns. One pointer-chasing step costs one reference. */
  stepNs: 100,
  /** Assumption: fixed per-query work (parsing, network buffers), in steps. */
  queryOverheadSteps: 20,
  /** Assumption: a B+ tree node holds about 100 keys (one page) ([4] 2:32). */
  btreeFanout: 100,
  /** Assumption: an R-tree node holds about 50 rectangles. */
  rtreeFanout: 50,
  /** Assumption: a search word appears in 0.1% of documents. */
  postingShare: 0.001,
  /** Assumption: suffix tree query pattern length, characters. */
  patternLen: 5,

  // ---- [5] SQL execution order ----
  /** Assumption: one database server processes about 100 million rows a second across its cores (scan, join, filter, group). */
  rowsPerSec: 1e8,
  /** Assumption: an index lookup visits about log100(n) pages and each random page visit costs as much as 100 rows of sequential scan. */
  indexTouchRows: 100,
  /** Assumption: descending a B-tree to the start of a range costs about 300 row-equivalents (3 levels × CH16.indexTouchRows). */
  btreeSeekRows: 300,
  /** Assumption: fetching the table row behind an index entry (a random page, mostly cached) costs 2 row-equivalents ([5] 4:03: covering indexes avoid it). */
  lookupRows: 2,
  /** Assumption: evaluating a function such as YEAR() on a row adds a quarter of a row-equivalent ([5] 2:57). */
  fnRows: 0.25,

  // ---- [6] ACID ----
  /** Assumption: an fsync of the write-ahead log on SSD, ms ([6] 4:08). */
  fsyncMs: 1,
  /** Book ch. 2 Table 2-2: round trip within the same data center, 0.5 ms. Used for synchronous replication ([6] 4:17). */
  dcRttMs: 0.5,
  /** Assumption: 20% of transactions touch rows another running transaction also touches. */
  contentionPct: 20,
  /** Assumption: share of conflicting transactions that must wait or retry at each isolation level ([6] 1:49–2:11). */
  isoBlock: { ru:0, rc:0.25, rr:0.5, ser:1 } as Record<'ru'|'rc'|'rr'|'ser', number>,
  /** Assumption: a transaction that waits or retries costs 5× a normal one. */
  blockCost: 5,
} as const;

// ---- [1] Headroom before migrating ----

export type Headroom = { load:number; readPct:number; ramGB:number; wsGB:number; buffer:boolean; compaction:boolean; gc:boolean;
  cache:boolean; hitPct:number; replicas:number; shards:number };
/** The current database with the fixes of [1] 1:12–2:21 applied. Capacity is in total queries/s at the current read/write mix. */
export function headroom(o:Headroom) {
  const pool = o.ramGB * (o.buffer ? CH16.bufferTuned : CH16.bufferUntuned);
  const memHit = Math.min(1, pool / Math.max(o.wsGB, 0.001));
  const cost = memHit + (1 - memHit) * CH16.diskPenalty;              // relative cost of one query
  const tune = 1 + (o.compaction ? CH16.compactionGain : 0) + (o.gc ? CH16.gcGain : 0);
  const nodeCap = CH16.dbQps * tune / cost;
  const r = o.readPct / 100, miss = o.cache ? 1 - o.hitPct / 100 : 1;
  // Per query: writes go to the primary and are replayed on every replica; reads that miss the cache split across primary and replicas.
  const perQueryOnPrimary = ((1 - r) + r * miss / (o.replicas + 1)) / o.shards;
  const cap = nodeCap / perQueryOnPrimary;
  const util = o.load / cap;
  const baseMs = CH16.memQueryMs * cost;
  const q = 1 / (1 - Math.min(util, MODEL.maxUtilization));
  const p95Ms = (1 - memHit > CH16.p95Miss ? CH16.memQueryMs * CH16.diskPenalty : CH16.memQueryMs) * q;
  return { pool, memHit, nodeCap, cap, util, baseMs, p95Ms, dbReads:o.load * r * miss, writes:o.load * (1 - r) };
}
export const HEADROOM_BASE = (load:number): Headroom => ({ load, readPct:CH16.readPct, ramGB:CH16.ramGB, wsGB:CH16.wsGB, buffer:false, compaction:false, gc:false, cache:false, hitPct:80, replicas:0, shards:1 });
/** Months until traffic growing g% a month reaches capacity. */
export const runwayMonths = (load:number, cap:number, growthPct:number = CH16.growthPct) => cap <= load ? 0 : Math.log(cap / load) / Math.log(1 + growthPct / 100);
export function runwaySeries(load:number, capNow:number, capFixed:number, growthPct:number = CH16.growthPct) {
  return Array.from({ length:25 }, (_, m) => ({ m, traffic:Math.round(load * (1 + growthPct / 100) ** m), before:Math.round(capNow), after:Math.round(capFixed) }));
}

// ---- [1] Read the fine print ----

export type Cand = 'rel'|'nosql'|'shiny';
export type Crit = 'proven'|'talent'|'txn'|'model'|'scale';
export const CH16_CRITS: { id:Crit; name:string }[] = [
  { id:'proven', name:'Battle tested, years in production' }, { id:'talent', name:'Ready market of administrators and developers' },
  { id:'txn', name:'Transactional guarantees' }, { id:'model', name:'Data modeling flexibility' }, { id:'scale', name:'Horizontal scalability' },
];
/** Illustrative scores, 0–5, for three generic candidates ([1] 2:49–4:45). `scaleFine` is the scale score after reading the Limits page. */
export const CH16_CANDS: Record<Cand, { name:string; claim:string; fine:string[]; scores:Record<Crit, number>; scaleFine:number }> = {
  rel:{ name:'Battle-tested relational', claim:'Decades in production, SQL, full transactions.',
    fine:['Writes go to one primary: scaling writes out means sharding by hand.', 'Joins and transactions get harder once data is sharded.'],
    scores:{ proven:5, talent:5, txn:5, model:5, scale:2 }, scaleFine:2 },
  nosql:{ name:'Mature NoSQL', claim:'Near-linear horizontal scalability.',
    fine:['Transactional guarantees are eliminated or limited.', 'No queries across data entities.', 'Data is denormalized: the same data is stored in many collections, one per access pattern.'],
    scores:{ proven:4, talent:4, txn:1, model:2, scale:5 }, scaleFine:5 },
  shiny:{ name:'New and shiny', claim:'Infinite, effortless horizontal scalability.',
    fine:['Limits page: a cluster size cap and a per-partition throughput cap.', 'FAQ: cross-region writes are last-writer-wins.', 'Few experienced administrators to hire.', 'Open issues on data loss during network partitions.'],
    scores:{ proven:1, talent:1, txn:3, model:3, scale:5 }, scaleFine:2 },
};
/** Assumption: criterion weights by industry posture ([1] 3:04: banking and finance are more conservative). */
export const CH16_WEIGHTS: Record<'startup'|'bank', Record<Crit, number>> = {
  startup:{ proven:2, talent:2, txn:2, model:2, scale:3 },
  bank:{ proven:4, talent:3, txn:5, model:3, scale:1 },
};
export function candScore(c:Cand, posture:'startup'|'bank', readLimits:boolean) {
  const d = CH16_CANDS[c], w = CH16_WEIGHTS[posture];
  const s = CH16_CRITS.reduce((a, k) => a + w[k.id] * (k.id === 'scale' && readLimits ? d.scaleFine : d.scores[k.id]), 0);
  const max = CH16_CRITS.reduce((a, k) => a + w[k.id] * 5, 0);
  return Math.round(s / max * 100);
}
/** Illustrative cluster cap of the new database, from its Limits page. */
export const CH16_SHINY_MAX_NODES = 5;
/** Capacity of each candidate with n nodes, queries/s. Relational: one write primary, reads spread on replicas. NoSQL: 90% scaling efficiency (assumption). */
export function candCap(c:Cand, nodes:number, readLimits:boolean, readPct:number = CH16.readPct) {
  const r = readPct / 100;
  if (c === 'rel') return CH16.dbQps / ((1 - r) + r / nodes);
  if (c === 'nosql') return CH16.dbQps * (1 + (nodes - 1) * 0.9);
  return CH16.dbQps * (readLimits ? Math.min(nodes, CH16_SHINY_MAX_NODES) : nodes);
}
export const candCapSeries = (readLimits:boolean) => Array.from({ length:12 }, (_, k) => ({ nodes:k + 1,
  rel:Math.round(candCap('rel', k + 1, readLimits)), nosql:Math.round(candCap('nosql', k + 1, readLimits)), shiny:Math.round(candCap('shiny', k + 1, readLimits)) }));

// ---- [1] Shoot-out: percentiles, not averages ----

/** Deterministic PRNG (mulberry32) so every visit shows the same samples. */
function mulberry32(seed:number) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** Two illustrative candidates: A is steady; B is faster on average and holds more load, but 1.5% of its requests stall (compaction or GC pauses). */
export const CH16_BENCH = {
  a:{ name:'Candidate A', medianMs:4, sigma:0.35, tailPct:0.2, tailMs:30, nodeQps:4000 },
  b:{ name:'Candidate B', medianMs:2, sigma:0.3, tailPct:1.5, tailMs:60, nodeQps:6000 },
} as const;
export const CH16_BENCH_NODES = 3;
function benchSamples(c:'a'|'b') {
  const p = CH16_BENCH[c], rnd = mulberry32(c === 'a' ? 16 : 61);
  // Exactly tailPct% of samples stall, spread evenly through the run (every k-th request), so the tail share is the stated one.
  const every = 100 / p.tailPct;
  return Array.from({ length:CH16.benchSamples }, (_, i) => {
    const u1 = Math.max(rnd(), 1e-9), u2 = rnd(), z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const v = p.medianMs * Math.exp(p.sigma * z);
    return Math.floor((i + 1) / every) > Math.floor(i / every) ? v + p.tailMs : v;
  }).sort((x, y) => x - y);
}
const BENCH = { a:benchSamples('a'), b:benchSamples('b') };
const pct16 = (s:number[], p:number) => s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))];
/** Cluster capacity: CH16_BENCH_NODES nodes, minus the ones failed over. */
export const benchCap = (c:'a'|'b', deadNodes = 0) => CH16_BENCH[c].nodeQps * Math.max(0, CH16_BENCH_NODES - deadNodes);
/** Average and percentiles at a load: every sample is stretched by the queueing factor 1 ÷ (1 − utilization). */
export function benchStats(c:'a'|'b', load:number, deadNodes = 0) {
  const cap = benchCap(c, deadNodes), q = cap > 0 ? 1 / (1 - Math.min(load / cap, MODEL.maxUtilization)) : Infinity, s = BENCH[c];
  const avg = s.reduce((a, v) => a + v, 0) / s.length;
  return { cap, avg:avg * q, p50:pct16(s, 50) * q, p95:pct16(s, 95) * q, p99:pct16(s, 99) * q, max:s[s.length - 1] * q };
}
/** Histogram of the unloaded samples, 2 ms buckets up to 70 ms. */
export function benchHistogram() {
  // Empty buckets are null, not 0: the chart draws counts on a log axis.
  const count = (s:number[], k:number) => s.filter(v => v >= k * 2 && v < k * 2 + 2).length || null;
  return Array.from({ length:36 }, (_, k) => ({ ms:k * 2, a:count(BENCH.a, k), b:count(BENCH.b, k) }));
}
export const benchSeries = (max:number) => Array.from({ length:13 }, (_, k) => { const load = Math.round(max * k / 12);
  return { load, a:+benchStats('a', load).p99.toFixed(1), b:+benchStats('b', load).p99.toFixed(1) }; });

// ---- [2] LSM tree: the toy engine in the sandbox ----

export type Row16 = [string, string|null];          // null = tombstone
export type Sst = { id:number; rows:Row16[] };
export type Lsm = { mem:Row16[]; levels:Sst[][]; next:number; log:string[] };
export const LSM_KEYS = ['apple', 'banana', 'cherry', 'date', 'fig', 'grape', 'kiwi', 'lemon', 'mango'];
export const LSM0:Lsm = { mem:[], levels:[[], [], []], next:1, log:[] };
const upsert = (rows:Row16[], k:string, v:string|null):Row16[] => [...rows.filter(r => r[0] !== k), [k, v] as Row16].sort((a, b) => a[0] < b[0] ? -1 : 1);
const withLog = (t:Lsm, line:string):Lsm => ({ ...t, log:[line, ...t.log].slice(0, 6) });
/** Memtable to an immutable SSTable, the newest segment of level 0 ([2] 1:22). */
export function lsmFlush(t:Lsm):Lsm {
  if (!t.mem.length) return t;
  const sst = { id:t.next, rows:t.mem };
  return withLog({ ...t, mem:[], levels:[[sst, ...t.levels[0]], ...t.levels.slice(1)], next:t.next + 1 }, `Flushed the memtable to SSTable ${sst.id} with ${sst.rows.length} sorted keys (sequential write).`);
}
/** Put, update or delete (v = null writes a tombstone, [2] 2:28). Flushes when the memtable reaches its size limit. */
export function lsmWrite(t:Lsm, k:string, v:string|null, memLimit:number):Lsm {
  const t2 = withLog({ ...t, mem:upsert(t.mem, k, v) }, v === null ? `Delete ${k}: tombstone added to the memtable.` : `Put ${k} = ${v} in the memtable.`);
  return t2.mem.length >= memLimit ? lsmFlush(t2) : t2;
}
/** Merge sorted runs, newest first: the newest entry for each key wins (as in the merge step of mergesort, [2] 3:53). */
function mergeRuns(runs:Sst[], dropTombstones:boolean) {
  const seen = new Map<string, string|null>(); let outdated = 0;
  runs.forEach(r => r.rows.forEach(([k, v]) => { if (seen.has(k)) outdated++; else seen.set(k, v); }));
  const all = [...seen.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1) as Row16[];
  const rows = dropTombstones ? all.filter(r => r[1] !== null) : all;
  return { rows, outdated, tombstones:all.length - rows.length };
}
/** Level i ≥ 1 holds at most memLimit × demoFanout^i keys. */
export const lsmLevelCap = (i:number, memLimit:number) => memLimit * CH16.demoFanout ** i;
/** Compaction: merge level 0 into level 1; if level 1 overflows, merge it into level 2. Tombstones drop only in the last level holding data. */
export function lsmCompact(t:Lsm, memLimit:number):Lsm {
  if (!t.levels[0].length && !(t.levels[1][0]?.rows.length > lsmLevelCap(1, memLimit))) return withLog(t, 'Nothing to compact: level 0 is empty.');
  let levels = t.levels.map(l => [...l]), next = t.next, msgs:string[] = [];
  const into = (src:Sst[], lvl:number) => {
    const bottom = levels.slice(lvl + 1).every(l => l.length === 0);
    const m = mergeRuns([...src, ...levels[lvl]], bottom);
    levels[lvl] = m.rows.length ? [{ id:next++, rows:m.rows }] : [];
    msgs.push(`merged ${src.length} table${src.length > 1 ? 's' : ''} into level ${lvl}: ${m.outdated} outdated entr${m.outdated === 1 ? 'y' : 'ies'} discarded${m.tombstones ? `, ${m.tombstones} tombstone${m.tombstones > 1 ? 's' : ''} purged` : ''}`);
  };
  if (levels[0].length) { const src = levels[0]; levels[0] = []; into(src, 1); }
  if ((levels[1][0]?.rows.length ?? 0) > lsmLevelCap(1, memLimit)) { const src = levels[1]; levels[1] = []; into(src, 2); }
  return withLog({ ...t, levels, next }, `Compaction ${msgs.join('; then ')}.`);
}
export type LsmStep = { where:string; outcome:'found'|'tombstone'|'miss'|'range'|'bloom'|'fp'; blocks:number };
/** Read path ([2] 2:46): memtable, then each SSTable newest first. Summary table skips tables whose key range excludes the key ([2] 6:15);
 *  the Bloom filter skips tables that certainly lack it ([2] 6:43). Without the summary table, a binary search on disk reads ⌈log2(rows)⌉ blocks. */
export function lsmGet(t:Lsm, k:string, o:{ summary:boolean; bloom:boolean }) {
  const steps:LsmStep[] = []; const memHit = t.mem.find(r => r[0] === k);
  if (memHit) return { steps:[{ where:'Memtable', outcome:memHit[1] === null ? 'tombstone' : 'found', blocks:0 } as LsmStep], value:memHit[1], blocks:0 };
  steps.push({ where:'Memtable', outcome:'miss', blocks:0 });
  const fp = bloomFp(CH16.bloomBits, CH16.bloomK);
  for (let lvl = 0; lvl < t.levels.length; lvl++) for (const s of t.levels[lvl]) {
    const where = `L${lvl} · SSTable ${s.id}`, row = s.rows.find(r => r[0] === k);
    const lo = s.rows[0]?.[0], hi = s.rows[s.rows.length - 1]?.[0];
    if (o.summary && (k < lo || k > hi)) { steps.push({ where, outcome:'range', blocks:0 }); continue; }
    if (o.bloom && !row) { const falsePos = (hash32(`${s.id}:${k}`) % 10000) / 10000 < fp;
      if (!falsePos) { steps.push({ where, outcome:'bloom', blocks:0 }); continue; } }
    const blocks = o.summary ? 1 : Math.max(1, Math.ceil(Math.log2(s.rows.length + 1)));
    if (row) { steps.push({ where, outcome:row[1] === null ? 'tombstone' : 'found', blocks }); const b = steps.reduce((a, x) => a + x.blocks, 0); return { steps, value:row[1], blocks:b }; }
    steps.push({ where, outcome:o.bloom ? 'fp' : 'miss', blocks });
  }
  return { steps, value:undefined, blocks:steps.reduce((a, x) => a + x.blocks, 0) };
}
/** Disk blocks read to look up a key that does not exist, against the number of SSTables. */
export const lsmReadSeries = () => Array.from({ length:20 }, (_, k) => { const s = k + 1;
  return { s, none:s * Math.log2(CH16.blocksPerTable), summary:s, bloom:+(s * bloomFp(CH16.bloomBits, CH16.bloomK)).toFixed(3) }; });

// ---- [2] Engines and compaction: write capacity of one node ----

export type Compaction = 'tiered'|'leveled';
/** Levels needed for `dataGB` when level 1 is fanout × memtable and each level is fanout× the last. */
export const lsmLevels = (dataGB:number = CH16.dataGB) => Math.max(1, Math.ceil(Math.log(dataGB * 1000 / (CH16.fanout * CH16.memtableMB)) / Math.log(CH16.fanout)) + 1);
/** Write, read and space amplification. Assumptions from the usual analysis: leveled rewrites each byte about fanout/2 times per level;
 *  size-tiered about once per tier, but a lookup checks tierRuns tables per tier and a merge needs up to 2× the space. */
export function lsmAmp(c:Compaction, levels:number = lsmLevels()) {
  return c === 'leveled'
    ? { wa:1 + levels * CH16.fanout / 2, ra:CH16.l0Healthy + levels, sa:1 + 1 / CH16.fanout }
    : { wa:1 + levels, ra:CH16.tierRuns * levels, sa:2 };
}
const rawRecordsPerSec = () => CH16.seqMBps * 1e6 / CH16.recordBytes;
/** B-tree inserts/s: random page writes. Pages per write grow once a record outgrows a page. */
export const btreeWriteCap = (recordBytes:number = CH16.recordBytes) => CH16.ssdIops / (CH16.btreePagesPerWrite * Math.ceil(recordBytes / CH16.pageBytes));
/** LSM inserts/s at the best compaction budget: the disk writes each record wa times, sequentially. */
export const lsmWriteCap = (c:Compaction, recordBytes:number = CH16.recordBytes) => CH16.seqMBps * 1e6 / (recordBytes * lsmAmp(c).wa);
export const engineSeries = () => [100, 250, 500, 1000, 2000, 4000, 8000, 16000].map(b => ({ size:b < 1000 ? `${b} B` : `${b / 1000} KB`,
  btree:Math.round(btreeWriteCap(b)), leveled:Math.round(lsmWriteCap('leveled', b)), tiered:Math.round(lsmWriteCap('tiered', b)) }));
/** Compaction gets `budgetPct` of disk bandwidth; user writes get the rest ([2] 5:25: compaction consumes a lot of I/O). */
export function compactionBudget(c:Compaction, budgetPct:number, load:number) {
  const raw = rawRecordsPerSec(), { wa, ra, sa } = lsmAmp(c), b = budgetPct / 100;
  const fgCap = raw * (1 - b);                        // user writes the disk can still accept
  const compCap = raw * b / Math.max(wa - 1, 1e-9);   // user writes compaction can keep up with
  const cap = Math.min(fgCap, compCap);
  const tablesPerMin = load > compCap ? (load - compCap) * CH16.recordBytes * 60 / (CH16.memtableMB * 1e6) : 0;
  const minToStall = tablesPerMin > 0 ? (CH16.l0Stop - CH16.l0Healthy) / tablesPerMin : Infinity;
  return { wa, ra, sa, fgCap, compCap, cap, tablesPerMin, minToStall, bound:fgCap < compCap ? 'writes' as const : 'compaction' as const };
}
export const compactionSeries = (c:Compaction) => Array.from({ length:21 }, (_, k) => { const p = k * 5, x = compactionBudget(c, p, 0);
  return { p, fg:Math.round(x.fgCap), comp:Math.round(Math.min(x.compCap, rawRecordsPerSec())), cap:Math.round(x.cap) }; });

// ---- [3] Redis ----

export type Store16 = 'mem'|'ssd'|'hdd';
/** Data access per command, ns, from book ch. 2 (2020 column): memory reference, SSD random read, disk seek. */
export const storeNs = (s:Store16) => s === 'mem' ? op('mem', 2020) : s === 'ssd' ? op('ssdrnd', 2020) : op('seek', 2020);
export type Mux = 'select'|'poll'|'epoll';
/** Event-loop overhead per request, µs: select and poll scan every socket on each wakeup; epoll returns only the ready ones ([3] 2:06–2:25). */
export const muxOverheadUs = (conns:number, m:Mux) => m === 'epoll' ? CH16.fdScanNs / 1000 : conns * CH16.fdScanNs / (CH16.readyPerWake * 1000);
/** One single-threaded instance: commands/s. A slow command blocks the loop for slowMs, slowPerSec times a second. */
export function redisInstance(o:{ store:Store16; conns:number; mux:Mux; slowMs:number; slowPerSec:number }) {
  const opUs = CH16.redisCmdUs + storeNs(o.store) / 1000 + muxOverheadUs(o.conns, o.mux);
  const blocked = Math.min(0.95, o.slowMs * o.slowPerSec / 1000);
  const cap = 1e6 / opUs * (1 - blocked);
  const refused = o.mux === 'select' ? Math.max(0, o.conns - CH16.selectMaxFds) : 0;
  // A request that arrives during a slow command waits for the rest of it: on average slowMs / 2, for a share `blocked` of requests.
  const baseMs = CH16.dcRttMs + opUs / 1000 + blocked * o.slowMs / 2;
  return { opUs, blocked, cap, refused, baseMs };
}
export const REDIS_DEFAULT = { store:'mem' as Store16, conns:10_000, mux:'epoll' as Mux, slowMs:0, slowPerSec:1 };
export const CONN_STOPS = [10, 100, 1000, 10_000, 100_000];
export const muxSeries = () => CONN_STOPS.map(c => ({ conns:c, poll:+muxOverheadUs(c, 'poll').toFixed(3), epoll:+muxOverheadUs(c, 'epoll').toFixed(3) }));
export const storeSeries16 = () => (['mem', 'ssd', 'hdd'] as Store16[]).map(s => ({ s, ns:storeNs(s), ops:Math.round(redisInstance({ ...REDIS_DEFAULT, store:s }).cap) }));
/** Universal Scalability Law: relative throughput of N threads that share data under locks. */
export const usl = (n:number) => n / (1 + CH16.uslSigma * (n - 1) + CH16.uslKappa * n * (n - 1));
export const coresSeries = (cores:number = CH16.cores) => Array.from({ length:cores }, (_, k) => { const n = k + 1;
  return { n, single:1, threads:+usl(n).toFixed(2), instances:n }; });

// ---- [4] Eight data structures: steps per lookup ----

export type Ds = 'skip'|'hash'|'sstable'|'lsm'|'btree'|'inverted'|'suffix'|'rtree';
const log2 = (n:number) => Math.log2(Math.max(2, n));
/** Pointer-chasing steps for one lookup among n items. Linear scan: n. */
export function dsSteps(d:Ds|'scan', n:number) {
  switch (d) {
    case 'scan': return n;
    case 'hash': return 1;                                                   // one hash, one bucket
    case 'skip': return 2 * log2(n);                                         // expected cost with p = 1/2 (Pugh)
    case 'sstable': return log2(n);                                          // binary search over sorted keys
    case 'lsm': return log2(n) + lsmLevels();                               // a Bloom filter probe per level, then one table
    case 'btree': return Math.ceil(Math.log(Math.max(2, n)) / Math.log(CH16.btreeFanout)); // one page per level
    case 'inverted': return 1 + n * CH16.postingShare;                       // one dictionary lookup, then the posting list
    case 'suffix': return CH16.patternLen + 1;                               // walk the pattern; independent of n
    case 'rtree': return Math.ceil(Math.log(Math.max(2, n)) / Math.log(CH16.rtreeFanout)) * 2; // a few overlapping boxes per level
  }
}
/** Lookups per second on one core: 1 s ÷ ((overhead + steps) × one memory reference). */
export const dsCap = (d:Ds|'scan', n:number) => 1e9 / ((CH16.queryOverheadSteps + dsSteps(d, n)) * CH16.stepNs);
export const dsBaseMs = (d:Ds, n:number) => CH16.dcRttMs + (CH16.queryOverheadSteps + dsSteps(d, n)) * CH16.stepNs / 1e6;
export const N_STOPS = [1e3, 1e4, 1e5, 1e6, 1e7, 1e8];
export const dsSeries = (d:Ds) => N_STOPS.map(n => ({ n, scan:Math.round(dsSteps('scan', n)), ds:+dsSteps(d, n).toFixed(1) }));

/** Skip list levels: deterministic coin flips from the key's hash, 1–4 levels ([4] 0:22). */
export const skipHeight = (k:number) => { let h = hash32(`skip${k}`), l = 1; while ((h & 1) && l < 4) { l++; h >>>= 1; } return l; };
/** Search from the top-left head: move right while the next key ≤ target, otherwise drop a level. Returns visited [level, index] cells (index −1 = head). */
export function skipSearch(keys:number[], target:number) {
  const H = keys.map(skipHeight), top = Math.max(...H); const path:[number, number][] = []; let i = -1, cmp = 0;
  for (let lvl = top; lvl >= 1; lvl--) {
    path.push([lvl, i]);
    for (;;) { let j = i + 1; while (j < keys.length && H[j] < lvl) j++; if (j >= keys.length) break; cmp++; if (keys[j] <= target) { i = j; path.push([lvl, i]); } else break; }
  }
  return { path, found:i >= 0 && keys[i] === target, cmp, linear:keys.findIndex(k => k >= target) + 1 || keys.length, heights:H, top };
}
/** B+ tree by bulk loading: leaves of `leaf` keys, internal nodes of `fan` children ([4] 2:38: data in leaves, keys only inside). */
export type BNode = { keys:number[]; kids:number[] };
export function bplusBuild(keys:number[], leaf = 3, fan = 3) {
  const levels:BNode[][] = []; let cur:BNode[] = []; for (let i = 0; i < keys.length; i += leaf) cur.push({ keys:keys.slice(i, i + leaf), kids:[] });
  levels.unshift(cur); const firstKey = (lvl:number, idx:number):number => { let l = lvl, i = idx; while (l < levels.length - 1) { i = levels[l][i].kids[0]; l++; } return levels[l][i].keys[0]; };
  while (cur.length > 1) { const up:BNode[] = [];
    for (let i = 0; i < cur.length; i += fan) { const kids = cur.slice(i, i + fan).map((_, j) => i + j); up.push({ kids, keys:[] }); }
    levels.unshift(up); up.forEach(u => { u.keys = u.kids.slice(1).map(k => firstKey(1, k)); }); cur = up; }
  return levels;
}
/** Root-to-leaf path for target: at each node, follow the child after every separator ≤ target. */
export function bplusSearch(levels:BNode[][], target:number) {
  const path:number[] = [0]; let idx = 0;
  for (let l = 0; l < levels.length - 1; l++) { const nd = levels[l][idx]; const c = nd.keys.filter(k => k <= target).length; idx = nd.kids[c]; path.push(idx); }
  return { path, found:levels[levels.length - 1][idx].keys.includes(target) };
}
/** Inverted index: word → sorted document ids ([4] 3:04). */
export function invertedIndex(docs:string[]) {
  const idx = new Map<string, number[]>();
  docs.forEach((d, i) => new Set(d.toLowerCase().split(/[^a-z0-9+]+/).filter(Boolean)).forEach(w => idx.set(w, [...(idx.get(w) ?? []), i])));
  return idx;
}
/** Suffix tree by inserting every suffix of s$ into a trie and compressing single-child chains ([4] 3:23). */
export type SNode = { edge:string; kids:SNode[]; leaf?:number };
export function suffixTree(s:string):SNode {
  const t = s + '$'; type T = { kids:Map<string, T>; leaf?:number }; const root:T = { kids:new Map() };
  for (let i = 0; i < t.length; i++) { let n = root; for (const ch of t.slice(i)) { if (!n.kids.has(ch)) n.kids.set(ch, { kids:new Map() }); n = n.kids.get(ch)!; } n.leaf = i; }
  const comp = (edge:string, n:T):SNode => { let e = edge, m = n; while (m.kids.size === 1 && m.leaf === undefined) { const [c, k] = [...m.kids.entries()][0]; e += c; m = k; }
    return { edge:e, leaf:m.leaf, kids:[...m.kids.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([c, k]) => comp(c, k)) }; };
  return { edge:'', kids:[...root.kids.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([c, k]) => comp(c, k)) };
}
/** Walk the pattern from the root; returns the nodes on the path and every suffix start below the end point. */
export function suffixFind(root:SNode, p:string) {
  const path:SNode[] = [root]; let n = root, rest = p;
  while (rest.length) { const k = n.kids.find(c => c.edge[0] === rest[0]); if (!k) return { path, hits:[] as number[], ok:false };
    const m = Math.min(k.edge.length, rest.length); if (k.edge.slice(0, m) !== rest.slice(0, m)) return { path, hits:[] as number[], ok:false };
    path.push(k); n = k; rest = rest.slice(m); }
  const hits:number[] = []; const walk = (x:SNode) => { if (x.leaf !== undefined) hits.push(x.leaf); x.kids.forEach(walk); }; walk(n);
  return { path, hits:hits.sort((a, b) => a - b), ok:true };
}
/** R-tree by sort-tile-recursive packing: 2 vertical slabs, 2 leaves each ([4] 3:38). */
export type Pt16 = { name:string; x:number; y:number };
export type Box16 = { x0:number; y0:number; x1:number; y1:number };
const mbr = (ps:Pt16[]):Box16 => ({ x0:Math.min(...ps.map(p => p.x)), y0:Math.min(...ps.map(p => p.y)), x1:Math.max(...ps.map(p => p.x)), y1:Math.max(...ps.map(p => p.y)) });
const hitBox = (a:Box16, b:Box16) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
export function rtree(points:Pt16[]) {
  const byX = [...points].sort((a, b) => a.x - b.x), half = Math.ceil(byX.length / 2);
  return [byX.slice(0, half), byX.slice(half)].map(slab => { const byY = [...slab].sort((a, b) => a.y - b.y), q = Math.ceil(byY.length / 2);
    const leaves = [byY.slice(0, q), byY.slice(q)].map(ps => ({ box:mbr(ps), pts:ps })); return { box:mbr(slab), leaves }; });
}
export function rtreeQuery(tree:ReturnType<typeof rtree>, w:Box16) {
  let nodes = 0, checks = 0; const hits:string[] = []; const visited:Box16[] = [];
  tree.forEach(p => { nodes++; if (!hitBox(p.box, w)) return; visited.push(p.box);
    p.leaves.forEach(l => { nodes++; if (!hitBox(l.box, w)) return; visited.push(l.box);
      l.pts.forEach(pt => { checks++; if (pt.x >= w.x0 && pt.x <= w.x1 && pt.y >= w.y0 && pt.y <= w.y1) hits.push(pt.name); }); }); });
  return { nodes, checks, hits, visited };
}

// ---- [7] SQL: a small shop for the joins example ----

export type Customer = { id:number; name:string; country:string };
export type Order = { id:number; customer_id:number|null; amount:number; status:'shipped'|'pending'|'cancelled' };
export const CUSTOMERS:Customer[] = [
  { id:1, name:'Alice', country:'US' }, { id:2, name:'Bob', country:'UK' }, { id:3, name:'Chen', country:'CN' },
  { id:4, name:'Dana', country:'US' }, { id:5, name:'Emeka', country:'NG' }, { id:6, name:'Farah', country:'UK' },
];
/** Farah has no orders; order 112 is a guest checkout with no customer. Both matter for joins ([7] 1:44). */
export const ORDERS:Order[] = [
  { id:101, customer_id:1, amount:120, status:'shipped' }, { id:102, customer_id:1, amount:80, status:'shipped' }, { id:103, customer_id:2, amount:200, status:'pending' },
  { id:104, customer_id:2, amount:45, status:'shipped' }, { id:105, customer_id:3, amount:300, status:'shipped' }, { id:106, customer_id:3, amount:60, status:'shipped' },
  { id:107, customer_id:3, amount:90, status:'cancelled' }, { id:108, customer_id:4, amount:150, status:'shipped' }, { id:109, customer_id:5, amount:30, status:'pending' },
  { id:110, customer_id:5, amount:75, status:'shipped' }, { id:111, customer_id:1, amount:55, status:'pending' }, { id:112, customer_id:null, amount:40, status:'shipped' },
];

export type Cell16 = string|number|null;

// ---- [5] The video's example: top 10 customers with at least $1,000 spent on orders since 2023-01-01 ----

export const SHOP_CUSTOMERS:{ id:number; name:string }[] = ['Alice', 'Bob', 'Chen', 'Dana', 'Emeka', 'Farah', 'Gita', 'Hiro', 'Ines', 'Jon', 'Kofi', 'Lena', 'Mateo', 'Nora'].map((name, i) => ({ id:i + 1, name }));
export type ShopOrder = { id:number; customer_id:number; order_date:string; amount:number };
/** Recent orders, chosen to hit the edges: Dana's big order is on 2022-12-30 (excluded), Nora spent exactly $1,000 on 2023-01-01 (included), Mateo has no 2023 orders. */
const RECENT:[number, string, number][] = [
  [1, '2023-02-10', 600], [1, '2023-08-01', 550], [1, '2022-05-03', 900], [2, '2023-03-15', 1200], [2, '2021-11-20', 300],
  [3, '2023-01-05', 400], [3, '2023-06-18', 700], [3, '2024-01-09', 650], [4, '2022-12-30', 1500], [4, '2023-04-02', 200],
  [5, '2023-09-09', 980], [5, '2024-02-14', 450], [6, '2023-05-05', 300], [6, '2023-07-07', 350], [6, '2023-10-10', 380],
  [7, '2024-03-03', 2100], [8, '2022-08-08', 800], [8, '2023-11-11', 650], [9, '2023-02-28', 500], [9, '2023-12-01', 520],
  [10, '2023-06-06', 1100], [10, '2023-06-20', 90], [11, '2021-04-04', 700], [11, '2023-03-30', 1300], [12, '2023-08-15', 750],
  [12, '2024-04-01', 800], [13, '2022-02-02', 400], [13, '2022-09-09', 1200], [14, '2023-01-01', 1000],
];
/** Plus two 2020 orders per customer: years of history make the date filter selective, as in a real orders table. */
export const SHOP_ORDERS:ShopOrder[] = [...RECENT, ...SHOP_CUSTOMERS.flatMap(c => [[c.id, `2020-${String(1 + (c.id * 5) % 12).padStart(2, '0')}-1${c.id % 9}`, 100 + (c.id * 37) % 400], [c.id, `2020-${String(1 + (c.id * 7) % 12).padStart(2, '0')}-2${c.id % 8}`, 120 + (c.id * 53) % 500]] as [number, string, number][])]
  .map(([customer_id, order_date, amount], i) => ({ id:1001 + i, customer_id, order_date, amount }));
export const SHOP_SINCE = '2023-01-01';
export type ShopIdx = 'none'|'plain'|'covering';
export type ShopJoin = 'nested'|'hash'|'index';
export type ShopQ = { sargable:boolean; idx:ShopIdx; join:ShopJoin; minSpent:number; limit:number };
export const SHOPQ0:ShopQ = { sargable:true, idx:'none', join:'hash', minSpent:1000, limit:10 };
/** The configuration the video recommends: sargable filter, covering index, index on the join column. */
export const SHOPQ_BEST:ShopQ = { ...SHOPQ0, idx:'covering', join:'index' };
export type ShopStep = { key:'from'|'join'|'where'|'group'|'having'|'select'|'order'|'limit'; clause:string; head:string[]; rows:Cell16[][]; note:string };
export type PlanOp = { op:string; detail:string; cost:number; depth:number; bad?:boolean };
export const SQL_ROW_STOPS = [10_000, 100_000, 1_000_000, 10_000_000];
/** Logical steps of the example, in the video's order ([5] 5:14): FROM, JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT. */
export function runShop(q:ShopQ):ShopStep[] {
  const name = (id:number) => SHOP_CUSTOMERS.find(c => c.id === id)!.name;
  const joined = SHOP_ORDERS.map(o => ({ o, c:SHOP_CUSTOMERS.find(c => c.id === o.customer_id)! }));
  const where = joined.filter(r => r.o.order_date >= SHOP_SINCE);
  const g = new Map<number, { n:number; total:number }>(); where.forEach(r => { const x = g.get(r.c.id) ?? { n:0, total:0 }; x.n++; x.total += r.o.amount; g.set(r.c.id, x); });
  const groups = [...g.entries()].map(([id, x]) => ({ id, ...x }));
  const having = groups.filter(x => x.total >= q.minSpent);
  const ordered = [...having].sort((a, b) => b.total - a.total || a.id - b.id);
  const jh = ['c.id', 'c.name', 'o.id', 'o.order_date', 'o.amount'], jr = (r:{ o:ShopOrder; c:{ id:number; name:string } }) => [r.c.id, r.c.name, r.o.id, r.o.order_date, r.o.amount];
  const gh = ['c.id', 'COUNT(o.id)', 'SUM(o.amount)'], gr = (x:{ id:number; n:number; total:number }) => [x.id, x.n, x.total];
  const out = ['customer_id', 'total_orders', 'total_spent'];
  return [
    { key:'from', clause:'FROM customers c', head:['c.id', 'c.name'], rows:SHOP_CUSTOMERS.map(c => [c.id, c.name]), note:'Choose the tables to work with. This and the join build the working set every later step sees.' },
    { key:'join', clause:'JOIN orders o ON c.id = o.customer_id', head:jh, rows:joined.map(jr), note:'Combine customers and orders on the common id and customer_id columns. An index on the join column makes this much faster.' },
    { key:'where', clause:q.sargable ? `WHERE o.order_date >= '${SHOP_SINCE}'` : 'WHERE YEAR(o.order_date) >= 2023', head:jh, rows:where.map(jr),
      note:q.sargable ? 'A direct comparison on the column: sargable, so an index on order_date can find these rows without reading the rest.' : 'YEAR() must run on every row before it can be compared: not sargable, so an index on order_date cannot be used.' },
    { key:'group', clause:'GROUP BY c.id', head:gh, rows:groups.map(gr), note:`One group per customer with orders since ${SHOP_SINCE}. ${name(13)} has none, so ${name(13)} is already gone.` },
    { key:'having', clause:`HAVING SUM(o.amount) >= ${q.minSpent}`, head:gh, rows:having.map(gr), note:'Keep the groups that spent a significant amount. HAVING filters groups with aggregates; WHERE could not, because it runs before grouping.' },
    { key:'select', clause:'SELECT c.id AS customer_id, COUNT(o.id) AS total_orders, SUM(o.amount) AS total_spent', head:out, rows:having.map(gr),
      note:'Written first, run sixth: only now do the output columns and their aliases exist. A covering index can supply every column used here, in WHERE and in the join.' },
    { key:'order', clause:'ORDER BY total_spent DESC', head:out, rows:ordered.map(gr), note:'Sort, largest spender first. ORDER BY can use the alias total_spent because it runs after SELECT.' },
    { key:'limit', clause:`LIMIT ${q.limit}`, head:out, rows:ordered.slice(0, q.limit).map(gr), note:`Keep the top ${q.limit}. The sort had to see every qualifying group first, so keep that set small with filters, and paginate.` },
  ];
}
/** Physical plan with estimated costs in row-equivalents, as an EXPLAIN would show ([5] 0:31): the sequence of operations, the chosen join algorithm, a cost per step.
 *  The 57-order sample stands for a table of `rows` orders; customers scale with it. */
export function shopPlan(q:ShopQ, rows:number) {
  const f = rows / SHOP_ORDERS.length, S = rows, C = SHOP_CUSTOMERS.length * f;
  const steps = runShop(q), M = steps[2].rows.length * f, G = steps[3].rows.length * f, H = steps[4].rows.length * f;
  const useIdx = q.idx !== 'none' && q.sargable;
  const scan:PlanOp = useIdx
    ? { op:q.idx === 'covering' ? 'Index-only range scan' : 'Index range scan + table lookups', detail:q.idx === 'covering' ? 'idx_orders (order_date, customer_id, amount): every needed column is in the index' : `idx_orders_date: ${kfmt16(M)} entries, then a table lookup for each`,
        cost:CH16.btreeSeekRows + M * (q.idx === 'covering' ? 1 : 1 + CH16.lookupRows), depth:3 }
    : { op:'Full scan of orders', detail:!q.sargable && q.idx !== 'none' ? `YEAR(order_date) on all ${kfmt16(S)} rows: the index exists but cannot be used` : `filter order_date on all ${kfmt16(S)} rows: no index on order_date`,
        cost:S * (1 + (q.sargable ? 0 : CH16.fnRows)), depth:3, bad:true };
  const join:PlanOp = q.join === 'nested' ? { op:'Nested loop join', detail:'no index on the join column: every filtered order is compared with every customer', cost:M * C, depth:1, bad:true }
    : q.join === 'hash' ? { op:'Hash join', detail:'build a hash table of customers, probe it with each filtered order', cost:C + M, depth:1 }
    : { op:'Index nested loop join', detail:'look up each order’s customer through the index on the join column', cost:M * CH16.lookupRows, depth:1 };
  const custScan:PlanOp = { op:q.join === 'index' ? 'Index lookups on customers' : 'Full scan of customers', detail:q.join === 'index' ? 'counted in the join' : `${kfmt16(C)} rows`, cost:q.join === 'index' ? 0 : C, depth:2 };
  const plan:PlanOp[] = [
    { op:'Limit', detail:`${q.limit} rows`, cost:Math.min(q.limit, H), depth:0 },
    { op:'Sort (top-N)', detail:`total_spent DESC, ${kfmt16(H)} groups`, cost:H * Math.log2(Math.max(2, Math.min(q.limit, H))), depth:0 },
    { op:'Filter (HAVING)', detail:`SUM(amount) >= ${q.minSpent}`, cost:G, depth:0 },
    { op:'Hash aggregate (GROUP BY)', detail:`${kfmt16(M)} rows into ${kfmt16(G)} groups`, cost:M, depth:0 },
    join, { ...scan, depth:2 }, custScan,
  ];
  const cost = plan.reduce((a, p) => a + p.cost, 0);
  return { steps, plan, cost, cap:CH16.rowsPerSec / cost, M, S, useIdx };
}
const kfmt16 = (v:number) => v >= 1e9 ? `${fmt(v / 1e9)}B` : v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : fmt(v, 0);


// ---- [6] ACID ----

export type Iso = 'ru'|'rc'|'rr'|'ser';
export const ISO_NAMES:Record<Iso, string> = { ru:'Read uncommitted', rc:'Read committed', rr:'Repeatable read', ser:'Serializable' };
export type Anomaly = 'dirty'|'nonrepeat'|'phantom';
/** Which anomalies each level allows (SQL standard; [6] 2:11–3:47). */
export const ISO_ALLOWS:Record<Iso, Record<Anomaly, boolean>> = {
  ru:{ dirty:true, nonrepeat:true, phantom:true }, rc:{ dirty:false, nonrepeat:true, phantom:true },
  rr:{ dirty:false, nonrepeat:false, phantom:true }, ser:{ dirty:false, nonrepeat:false, phantom:false },
};
/** Throughput factor: conflicting transactions wait or retry; stricter levels make more of them wait. */
export const isoFactor = (l:Iso, contentionPct:number = CH16.contentionPct) => 1 / (1 + contentionPct / 100 * CH16.isoBlock[l] * CH16.blockCost);
export const isoSeries = (contentionPct:number) => (Object.keys(ISO_NAMES) as Iso[]).map(l => ({ l:ISO_NAMES[l], tps:Math.round(CH16.dbQps * isoFactor(l, contentionPct)) }));
export type Durab = 'memory'|'wal'|'replicated';
/** Commit latency: the work, plus an fsync of the log, plus a round trip to a replica ([6] 4:08–4:23). */
export const commitMs = (d:Durab) => CH16.memQueryMs + (d === 'memory' ? 0 : CH16.fsyncMs) + (d === 'replicated' ? CH16.dcRttMs : 0);

// ---- [7] Indexes: faster reads, slower writes ----

/** Pages an index lookup visits: log100(n), at least 1. */
export const indexDepth = (rows:number) => Math.max(1, Math.ceil(Math.log(Math.max(2, rows)) / Math.log(CH16.btreeFanout)));
/** Row-equivalents touched by one lookup and by one insert with `indexes` secondary indexes ([7] 3:28–3:35). */
export function indexCost(rows:number, indexes:number, readPct:number) {
  const d = indexDepth(rows), touch = CH16.indexTouchRows;
  const read = indexes > 0 ? d * touch + 1 : rows;                    // no index: a full table scan
  const write = 1 + indexes * d * touch;                               // the row, plus one B-tree insert per index
  const avg = readPct / 100 * read + (1 - readPct / 100) * write;
  return { d, read, write, avg, cap:CH16.rowsPerSec / avg };
}
export const indexSeries = (indexes:number) => [1e3, 1e4, 1e5, 1e6, 1e7, 1e8].map(n => ({ n, scan:n, lookup:indexCost(n, Math.max(1, indexes), 100).read, insert:indexCost(n, indexes, 0).write }));
