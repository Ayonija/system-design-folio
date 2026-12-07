import { n, e, type Stage, type N, type E } from './types';

// Chapter 4: Design a rate limiter. Points follow the book in its order; examples and numbers are the book's own.
// "[n]" marks the chapter's reference list (book p.20). Widget data below is read by components/chapter4/sandbox.tsx.

export type QA4 = { q:string; a:string; req:string; assume:string };
export type Guide = { label:string; favors:'server'|'gateway'; why:string };

/** Book p.2: the candidate's questions, the interviewer's answers, and the requirement each one produced. */
export const QA4_ITEMS: QA4[] = [
  { q:'Client-side or server-side API rate limiter?', a:'Server-side API rate limiter.', req:'Server-side: clients cannot be trusted to enforce it.', assume:'assume server-side' },
  { q:'Throttle by IP, user ID or other properties?', a:'Flexible enough to support different sets of throttle rules.', req:'Rules are configuration, not code.', assume:'assume one key, and redo the design when more appear' },
  { q:'Startup or big company with a large user base?', a:'Must handle a large number of requests.', req:'Low latency and as little memory as possible.', assume:'guess the scale' },
  { q:'Will it work in a distributed environment?', a:'Yes.', req:'Distributed: shared across servers and processes.', assume:'assume one server and miss race and sync issues' },
  { q:'Separate service, or in the application code?', a:'A design decision up to you.', req:'Where to put it is yours to justify.', assume:'pick one without saying why' },
  { q:'Do we inform throttled users?', a:'Yes.', req:'Exception handling: clear errors when throttled.', assume:'drop requests silently' },
];

/** Book p.4: guidelines for server-side against API gateway. */
export const GUIDES: Guide[] = [
  { label:'Our language is efficient enough to rate limit on the server side', favors:'server', why:'Evaluate your stack: language and cache service.' },
  { label:'We need a specific algorithm that fits the business', favors:'server', why:'Server-side gives full control of the algorithm; a third-party gateway may limit the choice.' },
  { label:'We already run microservices with an API gateway (authentication, IP whitelisting)', favors:'gateway', why:'Add the rate limiter to the gateway you have.' },
  { label:'We lack the engineering resources to build our own', favors:'gateway', why:'Building a rate limiting service takes time; a commercial gateway is the better option.' },
];

/** Book p.14: Lyft's rule examples [12]. */
export const RULE_PRESETS = {
  messaging:{ domain:'messaging', key:'message_type', value:'marketing', unit:'day', perUnit:5 },
  auth:{ domain:'auth', key:'auth_type', value:'login', unit:'minute', perUnit:5 },
} as const;
export const UNITS_SEC = { second:1, minute:60, hour:3600, day:86400 } as const;

/** Figure 4-13 walk-through. */
export const DETAIL_STEPS = [
  { label:'Rules are stored on disk. Workers frequently pull them and store them in the cache.', nodes:['rules','rw','rc'] },
  { label:'A client request goes to the rate limiter middleware first.', nodes:['u','rl'] },
  { label:'The middleware loads rules from the cache, and counters and the last request timestamp from Redis.', nodes:['rl','rc','redis'] },
  { label:'Not rate limited: the request is forwarded to the API servers.', nodes:['s1','s2'] },
  { label:'Rate limited: 429 to the client, and the request is dropped (option 1) or sent to the queue (option 2).', nodes:['drop','mq'] },
];

/** Figure 4-12 walk-through. */
export const ARCH_STEPS = [
  { label:'The client sends a request to the rate limiting middleware.', nodes:['u','rl'] },
  { label:'The middleware fetches the counter from the matching bucket in Redis and checks the limit.', nodes:['rl','redis'] },
  { label:'Limit reached: the request is rejected.', nodes:['drop'] },
  { label:'Limit not reached: the request goes to the API servers, and the counter is incremented (INCR) and saved back to Redis. EXPIRE deletes it when the window ends.', nodes:['s1','s2','redis'] },
];

/** Figure 4-14 interleaving. */
export const RACE_TRACE = [
  { label:'Request 1: read_counter → 3', r1:3, r2:null, store:3 },
  { label:'Request 2: read_counter → 3 (request 1 has not written yet)', r1:3, r2:3, store:3 },
  { label:'Request 1: check_and_increment → writes 4', r1:4, r2:3, store:4 },
  { label:'Request 2: check_and_increment → writes 4. Counter should be 5.', r1:4, r2:4, store:4 },
];

/** Book p.19: OSI layers [16]. */
export const OSI = ['Physical','Data link','Network','Transport','Session','Presentation','Application'];

// ---------- Graph building blocks ----------

const api = (x:number, y = 30):N[] => [n('s1','server','API server 1',x,y), n('s2','server','API server 2',x,y + 130)];
const toApi = (src:string, label?:string):E[] => [e(src,'s1',label), e(src,'s2')];
const apiKill:Record<string,[boolean,string]> = {
  s1:[false,'API server 1 is down: server 2 takes all admitted traffic, so capacity halves. The limit should sit below what one server can carry.'],
};
/** Graph shared by the five algorithm stages: client → limiter (state in Redis) → API servers; rejected → 429. */
const algoGraph = (label:string, state:string):Pick<Stage,'nodes'|'edges'|'kill'|'focus'> => ({
  nodes:[n('u','user','Clients',0,95), n('rl','gauge',label,230,95), n('st','cache',state,230,-40), ...api(470), n('drop','drop','429: too many requests',230,240)],
  edges:[e('u','rl'), e('rl','st','read / update'), ...toApi('rl','admitted'), e('rl','drop','rejected')],
  focus:['rl'],
  kill:{ st:[false,'The limiter cannot read its state, so it fails open: every request passes unthrottled and the API servers take the full load. The API stays up, but it is unprotected (book p.2: fault tolerance).'], ...apiKill },
});

export const stages: Stage[] = [
{ id:'why', name:'Why rate limit', title:'What a rate limiter does, and why', extra:'rl-why', loadInit:3000,
  points:[
    'In a network system, a rate limiter controls the rate of traffic a client or service sends.',
    'In HTTP, it limits how many client requests can be sent over a period. Calls over the threshold are blocked.',
    'Example: a user can write no more than 2 posts per second.',
    'Example: at most 10 accounts per day from the same IP address.',
    'Example: claim rewards no more than 5 times per week from the same device.',
    'Benefit: prevent resource starvation caused by Denial of Service (DoS) attacks [1], intentional or not, by blocking excess calls.',
    'Almost all big APIs enforce a limit: Twitter allows 300 tweets per 3 hours [2]; Google Docs allows 300 reads per user per 60 seconds [3].',
    'Benefit: reduce cost. Fewer servers, more resources for high-priority APIs. Essential with paid third-party APIs charged per call: check credit, make a payment, retrieve health records.',
    'Benefit: prevent servers from being overloaded by filtering excess requests from bots or misbehaving users.',
    'In the sandbox, bots send part of the traffic. Turn the limiter off to see what reaches the API servers and the paid API.',
  ],
  pros:['Blocks DoS traffic, intentional or not','Cuts the bill for paid per-call APIs','Keeps servers out of overload'],
  cons:['Too strict a rule blocks real users','One more component on every request path'],
  nodes:[n('u','user','Users',0,20), n('bot','user','Bots and misbehaving clients',0,180), n('rl','gauge','Rate limiter',230,100), ...api(460, 35), n('ext','service','Paid third-party API (per call)',690,100)],
  edges:[e('u','rl'), e('bot','rl'), ...toApi('rl'), e('s1','ext','check credit'), e('s2','ext')], focus:['rl'],
  kill:{ ...apiKill, ext:[false,'The paid API is down: credit checks and payments fail, but the rest of the API still answers.'] } },

{ id:'scope', name:'Scope', title:'Step 1: understand the problem and establish design scope', extra:'rl-scope', loadInit:1500,
  points:[
    'Rate limiting can use different algorithms, each with pros and cons. Questions to the interviewer settle which kind of limiter to build.',
    'Ask each question in the sandbox to see the answer and the requirement it produces.',
    'Requirements: accurately limit excessive requests.',
    'Low latency: the limiter must not slow down HTTP response time.',
    'Use as little memory as possible.',
    'Distributed rate limiting: the limiter can be shared across multiple servers or processes.',
    'Exception handling: show clear exceptions to users when their requests are throttled.',
    'High fault tolerance: if the limiter has a problem (for example a cache server goes offline), it does not affect the entire system.',
  ],
  pros:['Each question removes a guess from the design','Requirements become the checklist for the deep dive'],
  cons:['Unasked questions become hidden assumptions'],
  nodes:[n('u','user','Clients',0,95), n('rl','gauge','Server-side rate limiter',230,95), n('redis','cache','Shared counters (cache)',230,-40), ...api(470)],
  edges:[e('u','rl'), e('rl','redis'), ...toApi('rl')], focus:['rl'],
  kill:{ redis:[false,'Fault tolerance: the cache is offline, so the limiter lets requests through rather than failing the whole system.'], ...apiKill } },

{ id:'placement', name:'Where to put it', title:'Client-side or server-side?', extra:'rl-place', loadInit:3000,
  points:[
    'Step 2: keep it simple and use a basic client and server model.',
    'A rate limiter can live on the client or the server.',
    'Client-side is an unreliable place to enforce limits: malicious actors can easily forge client requests.',
    'You might not control the client implementation at all.',
    'Server-side: the limiter sits with the API servers (Figure 4-1).',
    'In the sandbox, pick a side, then let a malicious client forge requests.',
  ],
  pros:['Server-side: enforced where you have control','Cannot be bypassed by a forged client'],
  cons:['Client-side: trivially bypassed','Server-side: limiter work runs on the API servers'],
  nodes:[n('u','user','Client',0,95), n('rl','gauge','Rate limiter',260,-20), ...api(260, 80)],
  edges:[e('u','s1','HTTP request'), e('u','s2'), e('u','rl')], focus:['rl'],
  kill:{ ...apiKill } },

{ id:'middleware', name:'Middleware', title:'Rate limiter middleware and HTTP 429', extra:'rl-mw', loadInit:3000,
  points:[
    'Alternative: instead of putting the limiter in the API servers, create rate limiter middleware that throttles requests to your APIs (Figure 4-2). The canvas starts as Figure 4-2.',
    'Example (Figure 4-3): the API allows 2 requests per second, and a client sends 3 within a second.',
    'The first two are routed to the API servers. The middleware throttles the third and returns HTTP 429.',
    'HTTP 429 means the user has sent too many requests.',
    'Try it: send 3 requests within a second. The first 429 turns the canvas into Figure 4-3.',
  ],
  pros:['API servers stay free of limiter code','One place enforces every rule'],
  cons:['An extra hop on every request','The middleware must itself be redundant'],
  nodes:[n('u','user','Client',0,95), n('rl','gauge','Rate limiter middleware',230,95), ...api(470), n('drop','drop','429: too many requests',230,240)],
  edges:[e('u','rl'), ...toApi('rl'), e('rl','drop','3rd request')], focus:['rl'],
  kill:{ rl:[true,'All traffic passes through the middleware, so with one instance down no request reaches the API. Run several instances behind a load balancer.'], ...apiKill } },

{ id:'gateway', name:'API gateway', title:'API gateway, or build it yourself?', extra:'rl-gateway', loadInit:1500,
  points:[
    'Cloud microservices [4] are widely popular, and rate limiting is usually implemented in a component called an API gateway.',
    'An API gateway is a fully managed service supporting rate limiting, SSL termination, authentication, IP whitelisting and serving static content.',
    'For now, the API gateway is simply middleware that supports rate limiting.',
    'Server-side or gateway? There is no absolute answer. It depends on your technology stack, engineering resources, priorities and goals.',
    'Evaluate your stack (language, cache service): make sure the language is efficient enough to rate limit on the server side.',
    'Pick the algorithm that fits your business. Server-side gives full control; a third-party gateway may limit your choice.',
    'If you already use microservices with a gateway for authentication and IP whitelisting, add the rate limiter to the gateway.',
    'Building your own service takes time. Without enough engineering resources, a commercial API gateway is the better option.',
  ],
  pros:['Gateway: managed, and already does auth, SSL and whitelisting','Server-side: full control of the algorithm'],
  cons:['Gateway: algorithm choice may be limited','Server-side: takes engineering time to build'],
  nodes:[n('u','user','Client',0,95), n('gw','shield','API gateway: rate limit · SSL · auth · IP whitelist · static',240,95), ...api(500)],
  edges:[e('u','gw'), ...toApi('gw')], focus:['gw'],
  kill:{ gw:[true,'The gateway is the single entry point: with it down, nothing reaches the services. Managed gateways run redundantly for this reason.'], ...apiKill } },

{ id:'token', name:'Token bucket', title:'Token bucket algorithm', extra:'rl-token', loadInit:2500,
  // Figures 4-4 (refiller, bucket, overflow) and 4-5 (requests, "enough tokens?", forward or drop) drawn as one graph.
  nodes:[n('ref','clock','Refiller',230,-70), n('ovf','bucket','Overflow: bucket full',470,-70), n('req','user','Requests',0,95), n('tb','bucket','Token bucket: enough tokens?',230,95),
    ...api(470, 40), n('drop','drop','No: drop requests',230,250)],
  edges:[e('ref','tb','refill'), e('tb','ovf','extra tokens'), e('req','tb'), e('tb','s1','yes: forward'), e('tb','s2'), e('tb','drop','no')],
  focus:['tb'],
  kill:{ tb:[false,'The bucket’s state is lost, so the limiter fails open: every request passes unthrottled and the API servers take the full load.'],
    ref:[false,'No tokens are added. Once the bucket empties, every request is dropped: the API is up, but it rejects everyone.'], ...apiKill },
  points:[
    'Algorithms: token bucket, leaking bucket, fixed window counter, sliding window log and sliding window counter. Knowing them at a high level helps pick the right one or a combination.',
    'Token bucket is widely used: simple, well understood, used by Amazon [5] and Stripe [6].',
    'A bucket has a pre-defined capacity. A refiller puts tokens in at a preset rate; once full, extra tokens overflow (Figure 4-4: capacity 4, 2 tokens per second). The canvas draws it: refiller into the bucket, overflow out of it.',
    'Each request takes one token. Enough tokens: take one and the request goes through. Not enough: the request is dropped (Figure 4-5, the “enough tokens?” check on the canvas).',
    'Figure 4-6 (size 4, refill 4 per minute): 1:00:00 one request passes, 1:00:05 three pass, 1:00:20 the bucket is empty and a request is dropped, 1:01:00 four tokens are refilled. Replay it in the sandbox.',
    'Two parameters: bucket size (most tokens allowed) and refill rate (tokens added per second).',
    'Usually one bucket per API endpoint: 1 post per second, 150 friends per day and 5 likes per second need 3 buckets per user.',
    'Throttle by IP address: one bucket per IP. A system cap of 10,000 requests per second: one global bucket shared by all requests.',
    'The chart runs one global bucket on 60 seconds of traffic. Its size lets a burst through above the refill rate.',
  ],
  pros:['Easy to implement','Memory efficient: two numbers per bucket','Allows short bursts while tokens last'],
  cons:['Bucket size and refill rate are hard to tune','A full bucket lets a burst hit the servers at once'] },

{ id:'leaky', name:'Leaking bucket', title:'Leaking bucket algorithm', extra:'rl-leaky', loadInit:2500, ...algoGraph('Leaking bucket (FIFO queue)','Redis: queue'),
  points:[
    'Like the token bucket, except requests are processed at a fixed rate. Usually a first-in-first-out (FIFO) queue.',
    'A request arrives: if the queue is not full, it is added. Otherwise it is dropped.',
    'Requests are pulled from the queue and processed at regular intervals (Figure 4-7).',
    'Two parameters: bucket size (the queue size) and outflow rate (requests processed per second).',
    'Shopify uses leaky buckets for rate limiting [7].',
    'Waiting in the queue adds latency. The sandbox adds the modeled queue wait to the base latency.',
  ],
  pros:['Memory efficient: the queue size is bounded','Stable outflow rate: the servers never see a spike'],
  cons:['A burst fills the queue with old requests; if they are slow to drain, recent requests are dropped','Queued requests wait, so latency rises','Two parameters, hard to tune'] },

{ id:'fixed', name:'Fixed window', title:'Fixed window counter algorithm', extra:'rl-fixed', loadInit:1500, ...algoGraph('Fixed window counter','Redis: one counter per window'),
  points:[
    'Divide the timeline into fixed-size windows, each with a counter.',
    'Each request adds one to the counter.',
    'Once the counter reaches the threshold, new requests are dropped until the next window starts.',
    'Figure 4-8: windows of 1 second, at most 3 requests each. Extra requests in a second are dropped. The sandbox redraws the figure; change the limit to see which requests are rate limited.',
    'The major problem: a burst at the edges of windows lets more than the quota through.',
    'Figure 4-9: 5 requests per minute, reset at the round minute. 5 arrive in 2:00:00–2:01:00 and 5 in 2:01:00–2:02:00, so the minute 2:00:30–2:01:30 sees 10: twice the limit. Slide the window in the sandbox.',
  ],
  pros:['Memory efficient: one counter','Easy to understand','Resetting quota at the end of a window fits some use cases'],
  cons:['A spike at window edges lets up to 2× the quota through'] },

{ id:'log', name:'Sliding log', title:'Sliding window log algorithm', extra:'rl-log', loadInit:1500, ...algoGraph('Sliding window log','Redis sorted set: timestamps'),
  points:[
    'Fixes the fixed-window edge problem.',
    'Keep request timestamps, usually in a cache such as a Redis sorted set [8].',
    'When a request arrives, remove outdated timestamps: those older than the start of the current window.',
    'Add the new request’s timestamp to the log.',
    'If the log size is at or below the allowed count, accept. Otherwise reject.',
    'Figure 4-10 (2 per minute): 1:00:01 log empty, allowed. 1:00:30 log size 2, allowed. 1:00:50 log size 3, rejected, but its timestamp stays.',
    '1:01:40: the window is [1:00:40, 1:01:40). 1:00:01 and 1:00:30 are removed, the log size is 2, and the request is accepted.',
    'Because rejected timestamps stay in the log, a client that keeps sending above the limit stays blocked until it slows down. The chart shows it.',
  ],
  pros:['Very accurate: in any rolling window, requests never exceed the limit'],
  cons:['Consumes a lot of memory: rejected timestamps are stored too','Sustained overload blocks the client almost completely'] },

{ id:'counter', name:'Sliding counter', title:'Sliding window counter algorithm', extra:'rl-counter', loadInit:1500, ...algoGraph('Sliding window counter','Redis: current + previous counter'),
  points:[
    'A hybrid of the fixed window counter and the sliding window log. There are two implementations; this is one, and the other is in [9].',
    'Requests in the rolling window = requests in the current window + requests in the previous window × the overlap of the rolling and previous windows.',
    'Figure 4-11: limit 7 per minute, 5 requests in the previous minute, 3 in the current one, new request at 30% of the minute.',
    '3 + 5 × 70% = 6.5 requests. Depending on the use case, round up or down; rounded down, it is 6.',
    '6 is under 7, so the request goes through. One more request reaches the limit.',
    'It assumes requests in the previous window are evenly spread, so it approximates the real rate.',
    'Cloudflare’s experiments [10]: only 0.003% of 400 million requests were wrongly allowed or rate limited.',
  ],
  pros:['Smooths spikes: the rate is based on the average of the previous window','Memory efficient: two counters'],
  cons:['Works only for a not-so-strict look-back window: an approximation'] },

{ id:'compare', name:'Compare', title:'The five algorithms on the same traffic', extra:'rl-compare', loadInit:1500,
  points:[
    'Run all five on one trace, with one rule: the same rate, window and bucket sizes.',
    'Pick a traffic pattern. Window edges is the Figure 4-9 case; spikes look like a flash sale.',
    'Compare what reaches the API servers at peak, what is rejected, the most let through in any window, and memory per client.',
    'Choose the algorithm that drives the metrics strip and the canvas.',
  ],
  pros:['Token bucket: bursts, tiny state','Leaking bucket: flat outflow','Fixed window: simplest','Sliding log: exact','Sliding counter: close to exact, tiny state'],
  cons:['Token bucket: bursts reach the servers','Leaking bucket: queue wait','Fixed window: 2× at edges','Sliding log: memory, starves heavy senders','Sliding counter: approximate'],
  nodes:[n('u','user','Clients',0,95), n('rl','gauge','Rate limiter',230,95), n('st','cache','Redis: limiter state',230,-40), ...api(470), n('drop','drop','429: too many requests',230,240)],
  edges:[e('u','rl'), e('rl','st'), ...toApi('rl','admitted'), e('rl','drop','rejected')], focus:['rl'],
  kill:{ st:[false,'Limiter state is offline: the limiter fails open and every request passes unthrottled.'], ...apiKill } },

{ id:'arch', name:'High-level design', title:'High-level architecture: counters in Redis', extra:'rl-arch', loadInit:1500,
  points:[
    'The basic idea is simple: a counter tracks how many requests come from the same user, IP address and so on. Above the limit, the request is disallowed.',
    'Where to store counters? A database is a poor choice because disk access is slow.',
    'An in-memory cache is fast and supports time-based expiration. Redis [11] is popular for rate limiting.',
    'INCR increases the stored counter by 1.',
    'EXPIRE sets a timeout on the counter; when it expires, the counter is deleted automatically.',
    'Figure 4-12: the client sends a request to the middleware, which fetches the counter from the matching bucket in Redis and checks the limit.',
    'Limit reached: the request is rejected. Not reached: it goes to the API servers, and the counter is incremented and saved back to Redis.',
    'Switch the counter store in the sandbox to compare latency.',
  ],
  pros:['In-memory: sub-millisecond counter checks','EXPIRE cleans up old windows for free'],
  cons:['Database: a disk seek per check, and it saturates early','Redis is now on every request path'],
  nodes:[n('u','user','Client',0,60), n('rl','gauge','Rate limiter middleware',230,60), ...api(470, -20), n('redis','cache','Redis: INCR · EXPIRE',470,230), n('drop','drop','Rejected: 429',230,230)],
  edges:[e('u','rl'), ...toApi('rl'), e('rl','redis','counter'), e('rl','drop')], focus:['redis'],
  kill:{ redis:[false,'Redis is offline. With fail open, the limiter lets requests through unthrottled; with fail closed, it rejects them. Choose in the sandbox.'], ...apiKill } },

{ id:'sizing', name:'Sizing', title:'Back-of-the-envelope: memory and Redis capacity', extra:'rl-sizing', loadInit:1500,
  points:[
    'A requirement is to use as little memory as possible, so estimate it.',
    'Keys = users × rules per user. Three rules per user, as in the token bucket example (book p.7).',
    'Bytes per key depend on the algorithm: token bucket and sliding counter store two numbers; fixed window, one; sliding log, one timestamp per request in the window; leaking bucket, one entry per queued request.',
    'Redis load = peak requests per second × commands per check.',
    'Move the sliders; the table and the Redis node count update live.',
  ],
  pros:['Counters fit in a single node for millions of users','Numbers justify the algorithm choice'],
  cons:['Sliding log memory grows with the limit, not the user count alone'],
  nodes:[n('u','user','Clients',0,95), n('rl','gauge','Rate limiter',230,95), n('redis','cache','Redis cluster',470,-40), ...api(470, 80)],
  edges:[e('u','rl'), e('rl','redis','INCR'), ...toApi('rl')], focus:['redis'],
  kill:{ redis:[false,'The limiter fails open; requests pass unthrottled until Redis returns.'], ...apiKill } },

{ id:'rules', name:'Rules', title:'Rate limiting rules', extra:'rl-rules', loadInit:1500,
  points:[
    'Step 3, the deep dive, answers what the high-level design leaves open: how rules are created and stored, and how limited requests are handled.',
    'Lyft open-sourced its rate limiting component [12]. Its rules are short configuration.',
    'domain: messaging, key: message_type, value: marketing, unit: day, requests_per_unit: 5. At most 5 marketing messages per day.',
    'domain: auth, key: auth_type, value: login, unit: minute, requests_per_unit: 5. Clients cannot log in more than 5 times in 1 minute.',
    'Rules are generally written in configuration files and saved on disk.',
    'Edit a rule in the sandbox and send attempts against it.',
  ],
  pros:['New limits without code changes','Rules per domain and key give flexibility'],
  cons:['A bad rule ships as easily as a good one'],
  nodes:[n('rules','doc','Rules (config on disk)',0,-40), n('rw','worker','Workers',230,-40), n('rc','cache','Cached rules',460,-40), n('u','user','Client',0,140), n('rl','gauge','Rate limiter',230,140), ...api(690, 60)],
  edges:[e('rw','rules','pull'), e('rw','rc','store'), e('u','rl'), e('rl','rc','load rules'), ...toApi('rl')], focus:['rules','rc'],
  kill:{ rw:[false,'Workers are down: the cache keeps the last rules, so limiting continues, but rule changes do not take effect.'], ...apiKill } },

{ id:'headers', name:'429 and headers', title:'Exceeding the limit: 429 and rate limiter headers', extra:'rl-headers', loadInit:1500,
  points:[
    'A rate-limited request gets HTTP 429 (too many requests).',
    'Depending on the use case, limited requests can be enqueued and processed later: orders limited during overload can be kept for later.',
    'How does a client know it is throttled, and how many requests remain? HTTP response headers.',
    'X-Ratelimit-Remaining: the requests still allowed in the window.',
    'X-Ratelimit-Limit: how many calls the client can make per window.',
    'X-Ratelimit-Retry-After: seconds to wait before a request will not be throttled.',
    'When a user sends too many requests, the 429 and X-Ratelimit-Retry-After are returned. Try the login rule (5 per minute) in the sandbox.',
  ],
  pros:['Clients can slow down before they hit the limit','Retry-After stops blind retries'],
  cons:['Headers reveal the limit to abusers too'],
  nodes:[n('u','user','Client',0,95), n('rl','gauge','Rate limiter: login, 5 per minute',230,95), ...api(470), n('drop','drop','429 + Retry-After',230,240)],
  edges:[e('u','rl'), ...toApi('rl','200 + headers'), e('rl','drop')], focus:['rl'],
  kill:{ ...apiKill } },

{ id:'detail', name:'Detailed design', title:'Detailed design', extra:'rl-detail', loadInit:3000,
  points:[
    'Figure 4-13. Rules are stored on disk; workers frequently pull them into the cache.',
    'A client request goes to the rate limiter middleware first.',
    'The middleware loads rules from the cache, and fetches counters and the last request timestamp from Redis.',
    'Not rate limited: forwarded to the API servers.',
    'Rate limited: 429 to the client, and the request is either dropped (option 1) or forwarded to a message queue (option 2).',
    'Walk the steps in the sandbox, then switch between drop and queue.',
  ],
  pros:['Rules, counters and traffic each scale separately','A queue keeps limited orders instead of losing them'],
  cons:['More moving parts: cache, workers, Redis, queue','Queued requests complete late'],
  nodes:[n('u','user','Client',0,110), n('rl','gauge','Rate limiter middleware',230,110), n('rc','cache','Cached rules',460,-60), n('rw','worker','Workers',690,-60), n('rules','doc','Rules',900,-60), ...api(460, 40), n('redis','cache','Redis',460,250), n('drop','drop','Request dropped (option 1)',690,250), n('mq','queue','Message queue (option 2)',690,360)],
  edges:[e('u','rl'), e('rl','rc','rules'), e('rw','rc'), e('rw','rules','pull'), ...toApi('rl','success'), e('rl','redis','counters'), e('rl','drop','429'), e('rl','mq','429')], focus:['rl'],
  kill:{ redis:[false,'Counters are unreachable: the limiter fails open and the API servers take the full load.'], rc:[false,'Rules cannot be loaded: the middleware keeps the rules it last loaded, so behavior is unchanged until the next rule update.'],
    rw:[false,'Rule updates stop, but cached rules keep working.'], mq:[false,'Option 2 is unavailable: limited requests are dropped instead of kept.'], ...apiKill } },

{ id:'race', name:'Race condition', title:'Distributed limits: race condition', extra:'rl-race', loadInit:1500,
  points:[
    'One server is easy. Many servers and concurrent threads bring two challenges: race conditions and synchronization.',
    'The limiter reads the counter from Redis, checks whether counter + 1 exceeds the threshold, and if not, increments it.',
    'Figure 4-14: the counter is 3. Two requests read it before either writes back. Each writes 4. The counter should be 5.',
    'Locks are the obvious fix, but they significantly slow the system down.',
    'Two common strategies: a Lua script [13] (Redis runs it atomically) and the Redis sorted set data structure [8].',
    'Step through the interleaving, then compare strategies as traffic on one key grows.',
  ],
  pros:['Lua script: atomic and one round trip','Sorted sets: atomic add, trim and count'],
  cons:['Read-then-write: lost updates let extra requests through','Locks: serialize every request on a key'],
  nodes:[n('r1','user','Request 1',0,0), n('r2','user','Request 2',0,170), n('rl','gauge','Rate limiter',230,85), n('redis','cache','Redis: counter = 3',460,-40), ...api(460, 90)],
  edges:[e('r1','rl'), e('r2','rl'), e('rl','redis','read / write'), ...toApi('rl')], focus:['redis'],
  kill:{ redis:[false,'Counter store offline: the limiter fails open.'], ...apiKill } },

{ id:'sync', name:'Synchronization', title:'Distributed limits: synchronization', extra:'rl-sync', loadInit:1500,
  points:[
    'To support millions of users, one limiter server may not be enough. Several limiters need synchronization.',
    'Figure 4-15: client 1 uses limiter 1 and client 2 uses limiter 2. The web tier is stateless, so a client can reach a different limiter next time.',
    'Without synchronization, limiter 1 has no data about client 2, and the limit does not work.',
    'Sticky sessions keep a client on one limiter, but this is neither scalable nor flexible.',
    'Better: a centralized data store such as Redis (Figure 4-16).',
    'Add limiters in the sandbox and compare the three options.',
  ],
  pros:['Central store: one count per client, any limiter can answer','Limiters stay stateless and easy to add'],
  cons:['No sync: a client gets N × its limit across N limiters','Sticky sessions: adding a limiter remaps most clients','Central store: one more network hop'],
  nodes:[n('c1','user','Client 1',0,0), n('c2','user','Client 2',0,170), n('rl1','gauge','Rate limiter 1',230,0), n('rl2','gauge','Rate limiter 2',230,170), n('redis','cache','Redis (central counters)',460,85), ...api(690, 20)],
  edges:[e('c1','rl1'), e('c1','rl2'), e('c2','rl2'), e('c2','rl1'), e('rl1','redis'), e('rl2','redis'), e('rl1','s1'), e('rl2','s2')], focus:['redis'],
  kill:{ redis:[false,'The shared counters are gone: each limiter now counts alone, so clients get up to N × their limit (fail open).'], rl1:[false,'Clients are routed to limiter 2. With a central store, their counts survive.'], ...apiKill } },

{ id:'perf', name:'Performance', title:'Performance: edge locations and eventual consistency', extra:'rl-perf', loadInit:1500,
  points:[
    'Multi-data center setup is crucial: latency is high for users far from the data center.',
    'Cloud providers build many edge server locations. As of May 2020, Cloudflare had 194 geographically distributed edge servers [14].',
    'Traffic is routed automatically to the closest edge server to reduce latency (Figure 4-17).',
    'Second: synchronize data with an eventual consistency model (see chapter 6, “Consistency”).',
    'Between syncs, each edge decides alone, so a client spread over several edges can briefly exceed its limit. The sandbox shows how much.',
  ],
  pros:['Edge: limiter checks near the user','Eventual consistency: no cross-region round trip per request'],
  cons:['Counts lag between syncs: limits are briefly soft','More locations to run and keep in sync'],
  nodes:[n('u','user','User (London)',0,95), n('edge','gauge','Nearest edge limiter',230,30), n('far','gauge','Far data center limiter',230,200), n('redis','cache','Counters, synced eventually',460,200), ...api(690, 30)],
  edges:[e('u','edge','near'), e('u','far','far'), e('edge','redis','sync'), e('far','redis'), e('edge','s1'), e('far','s2')], focus:['edge'],
  kill:{ edge:[false,'The nearest edge is down: traffic is routed to the next location, farther away, so latency rises.'], ...apiKill } },

{ id:'monitor', name:'Monitoring', title:'Monitoring: is the limiter effective?', extra:'rl-monitor', loadInit:1500,
  points:[
    'Once the limiter is in place, gather analytics to check it is effective.',
    'Check that the algorithm is effective.',
    'Check that the rules are effective.',
    'If rules are too strict, many valid requests are dropped. Relax them a little.',
    'If the limiter becomes ineffective during a sudden traffic increase such as a flash sale, switch to an algorithm that supports bursts. Token bucket is a good fit.',
    'In the sandbox, every request is valid. Run a flash sale and see how many each choice drops.',
  ],
  pros:['Data shows when rules are too strict or too loose','Algorithm changes are driven by real traffic'],
  cons:['Needs metrics on every decision the limiter makes'],
  nodes:[n('u','user','Shoppers (flash sale)',0,95), n('rl','gauge','Rate limiter',230,95), ...api(470), n('m','tools','Analytics: dropped valid requests',230,-40)],
  edges:[e('u','rl'), ...toApi('rl'), e('m','rl','observe')], focus:['m'],
  kill:{ m:[false,'Monitoring is down: the limiter keeps working, but you cannot see whether its rules are wrong.'], ...apiKill } },

{ id:'wrapup', name:'Hard, soft, layers', title:'Wrap up: hard or soft limits, and other layers', extra:'rl-wrapup', loadInit:2500,
  points:[
    'Step 4. Algorithms covered: token bucket, leaking bucket, fixed window, sliding window log and sliding window counter.',
    'Then system architecture, the distributed environment, performance and monitoring. Extra talking points if time allows:',
    'Hard rate limiting: the number of requests cannot exceed the threshold.',
    'Soft rate limiting: requests can exceed the threshold for a short period.',
    'This chapter limits at the application level (HTTP, layer 7). Other layers work too: limit by IP address with Iptables [15] (IP, layer 3).',
    'The OSI model has 7 layers [16]: physical, data link, network, transport, session, presentation, application.',
  ],
  pros:['Soft limits forgive short spikes','Layer 3 limits drop abuse before it costs an HTTP parse'],
  cons:['Soft limits let spikes through to the servers','Layer 3 only sees IPs, not users or endpoints'],
  nodes:[n('u','user','Clients',0,95), n('ipt','shield','Iptables (layer 3, by IP)',220,95), n('rl','gauge','HTTP rate limiter (layer 7)',450,95), ...api(690)],
  edges:[e('u','ipt'), e('ipt','rl'), ...toApi('rl')], focus:['rl','ipt'],
  kill:{ ipt:[false,'Layer 3 filter off: everything reaches the layer 7 limiter, which still applies its rules.'], ...apiKill } },

{ id:'client', name:'Avoid limits', title:'Wrap up: design clients to avoid being rate limited', extra:'rl-client', loadInit:1500,
  points:[
    'Use a client cache to avoid making frequent API calls.',
    'Understand the limit, and do not send too many requests in a short time.',
    'Catch exceptions and errors so the client recovers gracefully.',
    'Add enough back-off time to retry logic.',
    'The sandbox compares three clients after a 429: retry every second, exponential back-off, and honoring X-Ratelimit-Retry-After.',
  ],
  pros:['Fewer wasted calls for client and server','Cached results cut calls before they start'],
  cons:['Back-off can wait longer than needed'],
  nodes:[n('u','user','Client app',0,95), n('cc','cache','Client cache',0,-40), n('rl','gauge','Rate limiter',260,95), ...api(500)],
  edges:[e('u','cc','check first'), e('u','rl','on miss'), ...toApi('rl')], focus:['cc'],
  kill:{ cc:[false,'No client cache: every screen calls the API, so the client hits its limit sooner.'], ...apiKill } },

{ id:'recap', name:'Takeaways', title:'Rate limiter: takeaways', extra:'rl-recap', loadInit:3000,
  points:[
    'Enforce limits on the server side or in an API gateway, never only on the client.',
    'Return HTTP 429 with X-Ratelimit-Limit, -Remaining and -Retry-After headers.',
    'Pick the algorithm by need: token bucket for bursts, leaking bucket for a steady outflow, sliding window counter for accuracy at low memory.',
    'Keep counters in an in-memory store such as Redis, with INCR and EXPIRE.',
    'Write rules as configuration; cache them near the limiter.',
    'Make check-and-increment atomic with a Lua script or sorted set.',
    'Centralize counters so any limiter instance can answer.',
    'Run limiters at the edge and sync with eventual consistency.',
    'Fail open when the counter store is down, so the limiter never takes the API down.',
    'Monitor dropped requests and tune rules and algorithms.',
  ],
  pros:[], cons:[],
  nodes:[n('u','user','Clients',0,110), n('edge','gauge','Edge rate limiters',230,110), n('rc','cache','Cached rules',230,-30), n('redis','cache','Redis (atomic Lua)',460,-30), ...api(460, 80), n('mq','queue','Queue for limited orders',230,260), n('m','tools','Monitoring',690,260)],
  edges:[e('u','edge'), e('edge','rc'), e('edge','redis'), ...toApi('edge'), e('edge','mq','429'), e('m','edge')],
  kill:{ redis:[false,'Fail open: traffic passes unthrottled until Redis returns.'], ...apiKill } },
];
