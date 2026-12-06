// Performance and estimation model shared by every chapter.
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
