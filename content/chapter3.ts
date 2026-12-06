import { n, e, type Stage, type N } from './types';
import { autoscaleAt } from '@/lib/model';

// Chapter 3: A framework for system design interviews. Points paraphrase the book in its order; examples and numbers are the book's own.
// Widget data (questions, drills, traces, topics, time plan) is exported below and read by components/chapter3/sandbox.tsx.

export type Signal = { label:string; good:boolean };
export type QA = { q:string; a:string; assume:string; dau?:boolean };
export type Drill = { prompt:string; options:{ label:string; good:boolean; result:string }[] };
export type TraceStep = { label:string; nodes:string[] };
export type Topic = { label:string; minutes:number; signal:number; nodes:string[]; trap?:boolean };
export type TimeStep = { label:string; min:number; max:number; def:number };

// ---------- Widget data ----------

/** Book p.1: what the interviewer looks for, and the red flags. */
export const SIGNALS: Signal[] = [
  { label:'Asks good clarifying questions', good:true },
  { label:'Collaborates like a co-worker', good:true },
  { label:'Defends design choices with reasons', good:true },
  { label:'Responds to feedback constructively', good:true },
  { label:'Works calmly under pressure', good:true },
  { label:'Resolves ambiguity constructively', good:true },
  { label:'Over-engineers for design purity, ignoring trade-offs', good:false },
  { label:'Narrow-minded: sees one way only', good:false },
  { label:'Stubborn when challenged', good:false },
];

/** Book pp.2–3: the news feed clarifying questions, in order. */
export const QA_ITEMS: QA[] = [
  { q:'Is this a mobile app, a web app, or both?', a:'Both.', assume:'assume both, so the API must serve web and mobile' },
  { q:'What are the most important features?', a:'Making a post and seeing friends’ news feed.', assume:'guess the feature list and risk building the wrong one' },
  { q:'Reverse chronological order, or weighted (close friends above groups)?', a:'Keep it simple: reverse chronological order.', assume:'assume reverse chronological, the simpler choice' },
  { q:'How many friends can a user have?', a:'5,000.', assume:'guess a friend count; fanout cost depends on it' },
  { q:'What is the traffic volume?', a:'10 million daily active users (DAU).', assume:'guess the scale; server counts depend on it', dau:true },
  { q:'Can the feed contain images and videos, or just text?', a:'Media files, both images and videos.', assume:'assume text only and miss storage, CDN and bandwidth' },
];

/** Book p.3: step 2 judgment calls. */
export const BLUEPRINT_DRILLS: Drill[] = [
  { prompt:'Problem: design the Google search engine. Do you write out API endpoints and the database schema now?', options:[
    { label:'Yes, every endpoint and table', good:false, result:'Too low level for a problem this large. Stay with boxes and flows, and ask if the interviewer wants more.' },
    { label:'No, stay with boxes and flows', good:true, result:'Right for a problem this broad. Offer to go deeper if the interviewer wants it.' }] },
  { prompt:'Problem: the backend for a multiplayer poker game. Endpoints and schema?', options:[
    { label:'Yes, sketch them', good:true, result:'Fair game at this size: the API and data model are the design.' },
    { label:'No, too low level', good:false, result:'Here they are likely expected. When unsure, ask your interviewer.' }] },
  { prompt:'You want to check the blueprint with back-of-the-envelope numbers.', options:[
    { label:'Ask if it is needed, then think out loud', good:true, result:'The interviewer stays involved and can steer you.' },
    { label:'Work through the math in silence', good:false, result:'The interviewer sees nothing of your reasoning, and the time may be wasted.' }] },
  { prompt:'The first blueprint is on the whiteboard.', options:[
    { label:'Walk a concrete use case and ask for feedback', good:true, result:'Use cases frame the design and surface edge cases early.' },
    { label:'Jump into database internals', good:false, result:'Too much detail too early, before you have buy-in.' }] },
];

/** Book p.9: dos and don’ts turned into interview moments. */
export const DOS_DRILLS: Drill[] = [
  { prompt:'“Design a news feed.”', options:[
    { label:'Ask about features, users and scale', good:true, result:'Do: always ask for clarification.' },
    { label:'Start drawing database clusters', good:false, result:'Don’t jump into a solution before clarifying requirements and assumptions.' }] },
  { prompt:'You see two reasonable ways to build fanout.', options:[
    { label:'Present both and compare them', good:true, result:'Do: suggest multiple approaches if possible.' },
    { label:'Pick one silently', good:false, result:'Don’t think in silence: let the interviewer know what you are thinking.' }] },
  { prompt:'Ten minutes in, you are still detailing the post cache.', options:[
    { label:'Step back to the high-level design', good:true, result:'Do: high-level first, then drill into the most critical components.' },
    { label:'Keep going until it is perfect', good:false, result:'Don’t go deep on one component at the start.' }] },
  { prompt:'You are stuck on how feeds stay fresh.', options:[
    { label:'Ask for a hint', good:true, result:'If you get stuck, don’t hesitate to ask for hints. Never give up.' },
    { label:'Go quiet and hope it comes', good:false, result:'Don’t think in silence; a good interviewer works with you as a teammate.' }] },
  { prompt:'The diagram is complete.', options:[
    { label:'Ask what to improve or explore next', good:true, result:'Ask for feedback early and often.' },
    { label:'Declare the design finished', good:false, result:'Don’t think you are done: you are done when the interviewer says so.' }] },
];

/** Concrete use cases, step by step (book p.3: go through a few concrete use cases). */
export const TRACES: Record<string, TraceStep[]> = {
  publish:[
    { label:'The client resolves the domain through DNS, then sends POST v1/me/feed?content=Hello&auth_token={auth_token}.', nodes:['u','dns'] },
    { label:'The load balancer passes the request to a web server.', nodes:['lb','s1','s2'] },
    { label:'Post service writes the post to the post cache and the post DB.', nodes:['ps','pc','pdb'] },
    { label:'Fanout service adds the post to friends’ news feed cache.', nodes:['fs','fc'] },
    { label:'Notification service tells friends a new post is available.', nodes:['ns'] },
  ],
  build:[
    { label:'The client resolves the domain, then sends GET v1/me/feed through the load balancer.', nodes:['u','dns','lb'] },
    { label:'A web server calls the news feed service.', nodes:['s1','s2','nfs'] },
    { label:'The service reads friends’ posts, newest first, from the news feed cache.', nodes:['nfs','fc'] },
  ],
  fanout:[
    { label:'Web servers authenticate the request and apply rate limiting.', nodes:['lb','auth','rl','s1','s2'] },
    { label:'Post service saves the post in the post cache and post DB.', nodes:['ps','pc','pdb'] },
    { label:'1. Fanout service gets friend ids from the graph DB.', nodes:['fs','gdb'] },
    { label:'2. It gets friends’ data from the user cache, backed by the user DB.', nodes:['fs','uc','udb'] },
    { label:'3. It sends the friend list and the new post id to the message queue.', nodes:['fs','q'] },
    { label:'4. Fanout workers fetch jobs from the queue.', nodes:['q','fw'] },
    { label:'5. Workers write the post id into each friend’s news feed cache.', nodes:['fw','fc'] },
    { label:'Notification service alerts friends.', nodes:['ns'] },
  ],
  retrieve:[
    { label:'1. The client sends GET /v1/me/feed.', nodes:['u','lb'] },
    { label:'2. The load balancer sends it to the web servers.', nodes:['lb','s1','s2'] },
    { label:'3. Web servers authenticate, rate limit and call the news feed service.', nodes:['auth','rl','nfs'] },
    { label:'4. The service reads the list of post ids from the news feed cache.', nodes:['nfs','fc'] },
    { label:'5. It fills in user and post details from the user cache and post cache, falling back to the databases on a miss.', nodes:['uc','udb','pc','pdb'] },
    { label:'6. The hydrated feed returns to the client as JSON; images and videos load from the CDN.', nodes:['u','cdn'] },
  ],
};

/** Book pp.5–6: deep-dive candidates. Minutes and signal are assumptions for the exercise. */
export const TOPICS: Topic[] = [
  { label:'Feed publishing: the fanout path', minutes:8, signal:8, nodes:['fs','fc'] },
  { label:'News feed retrieval: the cache layers', minutes:8, signal:8, nodes:['nfs','fc','pc'] },
  { label:'Bottlenecks and resource estimates (senior)', minutes:6, signal:5, nodes:['s1','s2','pdb'] },
  { label:'Facebook’s EdgeRank ranking algorithm, in detail', minutes:12, signal:1, nodes:['nfs'], trap:true },
];

/** Book p.9: time allocation for a 45-minute session. */
export const TIMEPLAN: TimeStep[] = [
  { label:'Step 1 · Understand the problem and scope', min:3, max:10, def:6 },
  { label:'Step 2 · High-level design and buy-in', min:10, max:15, def:12 },
  { label:'Step 3 · Design deep dive', min:10, max:25, def:20 },
  { label:'Step 4 · Wrap up', min:3, max:5, def:4 },
];

// ---------- Graph building blocks ----------

const steps = (labels:string[], y = 0):N[] => labels.map((l, k) => n(`st${k + 1}`, 'step', l, k * 230, y));
const stepEdges = [e('st1','st2'), e('st2','st3'), e('st3','st4')];
/** The news feed the chapter designs: drawn under the process stages so the sandbox numbers have a system behind them. */
const feedRow = (y:number):N[] => [n('u','user','News feed users',0,y), n('lb','lb','Load balancer',230,y), n('s1','server','Web server 1',460,y - 55), n('s2','server','Web server 2',460,y + 55), n('fc','cache','News feed cache',690,y)];
const feedRowEdges = [e('u','lb'), e('lb','s1'), e('lb','s2'), e('s1','fc'), e('s2','fc')];
const feedRowKill:Record<string,[boolean,string]> = {
  s1:[false,'The load balancer sends all traffic to web server 2.'],
  lb:[true,'The only load balancer is down: no request reaches a web server.'],
};
const webPair = (x:number, y:number):N[] => [n('s1','server','Web server 1',x,y), n('s2','server','Web server 2',x,y + 120)];

export const stages: Stage[] = [
{ id:'interview', name:'The interview', title:'What a system design interview tests', extra:'signals', loadInit:800,
  points:[
    'You land an on-site interview at your dream company. One session on the schedule says “System Design Interview”.',
    'The prompt can be as vague as “design a well-known product X”. It feels ambiguous and unreasonably broad.',
    'Nobody expects you to design in an hour what took hundreds or thousands of engineers to build. Google search looks simple, but the technology behind it is astonishing.',
    'The interview simulates real work: two co-workers solve an ambiguous problem together and reach a solution that meets their goals.',
    'It is open-ended and has no perfect answer. The final design matters less than the work you put into the design process.',
    'That process lets you show design skill, defend your choices, and respond to feedback constructively.',
    'The interviewer’s goal is to assess you accurately. Their worst outcome is an inconclusive evaluation because the session gave too few signals.',
    'It is more than technical skill: it shows how you collaborate, work under pressure and resolve ambiguity constructively.',
    'Asking good questions is an essential skill, and many interviewers look for it specifically.',
    'Red flag: over-engineering. Engineers delight in design purity and ignore trade-offs, unaware of the compounding costs. Many companies pay a high price for it.',
    'Other red flags: narrow-mindedness and stubbornness.',
    'This chapter gives useful tips and a simple, effective framework. Tick behaviours in the sandbox to see how an interviewer reads them.',
  ],
  pros:['Open-ended: room to show how you think','The process counts more than a perfect answer','Collaboration is part of what is assessed'],
  cons:['Vague, broad prompts are intimidating','Too few signals means an inconclusive evaluation','Over-engineering costs compound over time'],
  nodes:[n('you','person','You (candidate)',0,0), n('iv','person','Interviewer',0,180), n('prob','doc','Design product X (ambiguous)',240,90), n('box','server','First sketch: one box',480,90)],
  edges:[e('you','prob','collaborate'), e('iv','prob','collaborate'), e('prob','box','design')],
  kill:{ box:[true,'The one-box sketch has no redundancy: if it fails, the whole product is down. Real products need far more than an hour of design.'] } },

{ id:'steps', name:'4-step process', title:'A 4-step process for any system design interview', extra:'steps', loadInit:1500,
  points:[
    'Every system design interview is different. A great one is open-ended, with no one-size-fits-all solution.',
    'Still, there are steps and common ground to cover in every one:',
    'Step 1: understand the problem and establish design scope.',
    'Step 2: propose a high-level design and get buy-in.',
    'Step 3: design deep dive.',
    'Step 4: wrap up.',
    'The top row is the process. The bottom row is the news feed this chapter designs as its example; the sandbox numbers come from it. Skip a step to see what it costs.',
  ],
  pros:['A repeatable structure for any prompt','Keeps you and the interviewer aligned at each step'],
  cons:['Each interview still needs adapting','Skipping a step loses signal'],
  nodes:[...steps(['Step 1 · Understand and scope','Step 2 · High-level design','Step 3 · Deep dive','Step 4 · Wrap up']), ...feedRow(220)],
  focus:['st1','st2','st3','st4'], edges:[...stepEdges, ...feedRowEdges],
  kill:{
    st1:[false,'Step 1 skipped: you are designing without requirements, a huge red flag and the likeliest way to build the wrong system.'],
    st2:[false,'Step 2 skipped: no agreed blueprint, so the deep dive has no direction and may not be what the interviewer wanted.'],
    st3:[false,'Step 3 skipped: the design stays shallow and the interviewer sees little depth.'],
    st4:[false,'Step 4 skipped: no bottlenecks, error cases or recap, and a weaker final impression.'],
    ...feedRowKill } },

{ id:'scope', name:'Clarify first', title:'Step 1: understand the problem before you answer', extra:'clarify', loadInit:1500,
  points:[
    '“Why did the tiger roar?” A hand shoots up at the back of the class. “Because he was hungry.” “Very good, Jimmy.”',
    'Jimmy is always first to answer, whether or not he knows. He finishes exams first and is the teacher’s top pick for competitions.',
    'Don’t be like Jimmy.',
    'A quick answer earns no bonus points. Answering without understanding the requirements is a huge red flag: this is not a trivia contest, and there is no right answer.',
    'Don’t jump to a solution. Slow down, think deeply, and ask questions to clarify requirements and assumptions. This is extremely important.',
    'Engineers like to solve hard problems and jump to the final design. That tends to produce the wrong system.',
    'One of the most important skills is to ask the right questions, make proper assumptions and gather the information you need. Don’t be afraid to ask.',
    'The interviewer either answers or asks you to make assumptions. Write assumptions on the whiteboard or paper; you may need them later.',
    'What specific features are we going to build?',
    'How many users does the product have?',
    'How fast will the company scale up? What scale is expected in 3 months, 6 months and a year?',
    'What is the technology stack? Which existing services could you use to simplify the design?',
  ],
  pros:['You design the system that was asked for','Written assumptions keep later steps consistent','Good questions are a signal in themselves'],
  cons:['Takes time from design: budget 3–10 minutes','Endless questions stall the interview'],
  nodes:[n('you','person','You (candidate)',0,0), n('iv','person','Interviewer',0,200), n('qs','doc','Clarifying questions',240,0), n('wb','doc','Whiteboard: written assumptions',240,200), n('req','doc','Agreed requirements',480,100), n('box','server','Design (starts here)',720,100)],
  focus:['qs','wb'], edges:[e('you','qs','ask'), e('iv','wb','answer or “assume”'), e('qs','req'), e('wb','req'), e('req','box')],
  kill:{
    qs:[false,'No questions asked: you are guessing the requirements, Jimmy’s mistake.'],
    wb:[false,'Assumptions not written down: later steps drift from what you agreed.'],
    box:[true,'The single design box is down: nothing serves traffic.'] } },

{ id:'newsfeed', name:'News feed scope', title:'Step 1 example: scoping a news feed', extra:'scope', loadInit:800,
  points:[
    'Example: you are asked to design a news feed system. Ask questions that clarify the requirements.',
    'Candidate: is this a mobile app, a web app, or both? Interviewer: both.',
    'Candidate: what are the most important features? Interviewer: the ability to make a post and see friends’ news feed.',
    'Candidate: is the feed in reverse chronological order, or weighted, with close friends above groups? Interviewer: to keep it simple, reverse chronological.',
    'Candidate: how many friends can a user have? Interviewer: 5,000.',
    'Candidate: what is the traffic volume? Interviewer: 10 million daily active users (DAU).',
    'Candidate: can the feed contain images and videos, or just text? Interviewer: media files, both images and videos.',
    'Understanding the requirements and clarifying ambiguity is the point of this step. Ask each question in the sandbox; the unasked ones become assumptions.',
  ],
  pros:['Scope fits the hour: post, and view the feed','10M DAU and 5,000 friends drive every later estimate'],
  cons:['Each unasked question is a guess','Media brings storage, CDN and bandwidth costs'],
  nodes:[n('u','user','Web + mobile clients',0,100), n('req','doc','Requirements: post, view feed',240,-20), n('box','server','News feed: one box so far',240,160)],
  focus:['req'], edges:[e('u','box','requests'), e('u','req','scoped by')],
  kill:{ box:[true,'One box and no redundancy: the news feed is down. Step 2 fixes this.'] } },

{ id:'blueprint', name:'High-level design', title:'Step 2: propose a high-level design and get buy-in', extra:'blueprint', loadInit:1500,
  points:[
    'Aim: develop a high-level design and reach agreement on it with the interviewer. Collaborate throughout.',
    'Come up with an initial blueprint and ask for feedback. Treat the interviewer as a teammate; many good interviewers love to talk and get involved.',
    'Draw box diagrams of the key components: clients (mobile and web), APIs, web servers, data stores, cache, CDN, message queue.',
    'Do back-of-the-envelope calculations to check the blueprint fits the scale. Think out loud, and ask whether the math is wanted before diving in.',
    'If possible, walk through a few concrete use cases. They frame the design and surface edge cases you had not considered.',
    'API endpoints and database schema? It depends on the problem: too low level for “design Google search”, fair game for a multiplayer poker backend. Ask your interviewer.',
    'Each box should earn its place. The cache keeps reads off the database. The CDN serves static files and media near users. The stateless web tier scales out behind the load balancer. The message queue absorbs slow, asynchronous work.',
  ],
  pros:['Agreement before details avoids wasted deep dives','Use cases expose edge cases early','Boxes make the design easy to discuss'],
  cons:['A blueprint without numbers may not fit the scale','Detail too early burns time'],
  nodes:[n('u','user','Clients (mobile + web)',0,150), n('dns','dns','DNS',230,0), n('lb','lb','Load balancer',230,150), n('cdn','cdn','CDN (static + media)',230,300),
    ...webPair(460,90), n('cache','cache','Cache',690,20), n('db','db','Data store',920,20), n('q','queue','Message queue',690,260), n('w','worker','Workers',920,260)],
  focus:['cache','cdn','q'], edges:[e('u','dns','lookup'), e('u','lb','API calls'), e('u','cdn','static'), e('lb','s1'), e('lb','s2'), e('s1','cache','read'), e('s2','cache'), e('cache','db','on miss'), e('s1','q','async'), e('s2','q'), e('q','w')],
  kill:{
    lb:[true,'The only load balancer is down: no request reaches the web tier.'],
    s1:[false,'Stateless web tier: the load balancer sends everything to web server 2.'],
    cache:[false,'Every read falls through to the data store. Watch its load.'],
    db:[true,'The only data store is down: reads that miss the cache and every write fail.'],
    cdn:[false,'Clients fall back to the origin for static files: slower, and more load on the web tier.'],
    q:[false,'Async jobs can’t be queued; the request path still works but background work stops.'],
    w:[false,'Jobs wait in the queue until workers return.'] } },

{ id:'sizing', name:'Envelope check', title:'Step 2: check the blueprint against the scale', extra:'sizing',
  points:[
    'Check the blueprint against the scale from step 1: 10 million DAU, up to 5,000 friends, images and videos.',
    'Average QPS = requests per day ÷ 86,400 seconds. Peak QPS = 2 × average (chapter 2’s rule).',
    'Web servers needed = peak QPS ÷ what one server carries at a safe utilization. Watch the web tier autoscale as you send the estimate to the traffic slider.',
    'Fanout: each post is written to every friend’s feed, so cache writes multiply by friend count.',
    'Storage: posts per day × size, over the retention period. Media dominates.',
    'News feed cache: DAU × post ids kept per feed × bytes per id.',
    'Keep the math rough and think out loud. Inputs other than DAU and friends are assumptions to state, not facts.',
  ],
  pros:['Shows whether the design fits the scale','Turns vague scale into concrete server counts'],
  cons:['Built on assumptions: state them','Easy to spend too long on arithmetic'],
  nodes:[n('u','user','10M DAU clients',0,190), n('lb','lb','Load balancer',230,190), n('cdn','cdn','CDN (media)',230,370),
    n('s1','server','Web server 1',460,0), n('s2','server','Web server 2',460,95), n('s3','server','Web server 3 (auto)',460,190,{ minLoad:autoscaleAt(3) }),
    n('s4','server','Web server 4 (auto)',460,285,{ minLoad:autoscaleAt(4) }), n('s5','server','Web server 5 (auto)',460,380,{ minLoad:autoscaleAt(5) }),
    n('fc','cache','News feed cache',690,120), n('db','db','Post DB',690,280)],
  focus:['fc'], edges:[e('u','lb','peak QPS'), e('u','cdn','media'), e('lb','s1'), e('lb','s2'), e('lb','s3'), e('lb','s4'), e('lb','s5'), e('s1','fc'), e('s2','fc'), e('s3','fc'), e('s4','fc'), e('s5','fc'), e('s1','db'), e('s2','db')],
  kill:{
    s1:[false,'Any server serves any user: the rest absorb its share, if capacity allows.'],
    lb:[true,'The only load balancer is down: no request gets in.'],
    fc:[false,'Feeds must be rebuilt from the database: far more load on the post DB.'],
    db:[true,'The only post DB is down: new posts can’t be stored.'] } },

{ id:'publish', name:'Feed publishing', title:'High-level design: feed publishing', extra:'publish', loadInit:1000,
  points:[
    'At a high level the design splits into two flows: feed publishing and news feed building.',
    'Feed publishing: when a user publishes a post, its data is written to cache and database, and the post is populated into friends’ news feeds.',
    'Web and mobile clients resolve the domain through DNS, then call v1/me/feed?content=Hello&auth_token={auth_token}.',
    'The load balancer spreads requests across the web servers.',
    'Post service stores the post in the post cache and the post DB.',
    'Fanout service pushes the new post into friends’ news feed cache.',
    'Notification service tells friends a new post is available.',
    'You don’t need every detail yet; chapter 11 explains the whole system. Step through the use case. Traffic here means post requests per second.',
  ],
  pros:['Services scale and fail independently','Feeds are ready before friends ask for them'],
  cons:['Fanout multiplies writes by friend count','More moving parts to keep consistent'],
  nodes:[n('u','user','Web + mobile users',0,150), n('dns','dns','DNS',230,0), n('lb','lb','Load balancer',230,150), ...webPair(460,90),
    n('ps','service','Post service',690,0), n('fs','service','Fanout service',690,150), n('ns','bell','Notification service',690,300),
    n('pc','cache','Post cache',920,0), n('pdb','db','Post DB',1150,0), n('fc','cache','News feed cache',920,150)],
  focus:['ps','fs'], edges:[e('u','dns','lookup'), e('u','lb','POST v1/me/feed'), e('lb','s1'), e('lb','s2'), e('s1','ps'), e('s2','ps'), e('s1','fs'), e('s2','fs'), e('s1','ns'), e('s2','ns'), e('ps','pc','write'), e('pc','pdb'), e('fs','fc','fanout')],
  kill:{
    dns:[true,'DNS can’t resolve the domain: clients can’t find the service.'],
    lb:[true,'The only load balancer is down: nothing reaches the web servers.'],
    s1:[false,'Web server 2 takes all traffic.'],
    ps:[true,'Post service is down: no post can be saved.'],
    pc:[false,'Writes go straight to the post DB; reads of new posts are slower.'],
    pdb:[true,'Post DB is down: posts can’t be stored durably.'],
    fs:[false,'Posts still save, but friends’ feeds stop updating until fanout returns.'],
    fc:[false,'Fanout writes fail: feeds go stale until the cache returns.'],
    ns:[false,'Friends aren’t notified, but posting and feeds still work.'] } },

{ id:'build', name:'Feed building', title:'High-level design: news feed building', extra:'build', loadInit:1500,
  points:[
    'News feed building: the feed is built by aggregating friends’ posts in reverse chronological order.',
    'Clients resolve the domain through DNS and call v1/me/feed through the load balancer.',
    'Web servers call the news feed service, which reads the news feed cache.',
    'Because publishing already pushed post ids into the cache, reading a feed is one cache lookup instead of gathering posts from up to 5,000 friends.',
    'The chart compares read latency for a precomputed feed with aggregating friends’ posts on every read.',
  ],
  pros:['Fast reads: one cache lookup','The read path stays simple'],
  cons:['The news feed cache becomes critical','The work moves to publish time (fanout)'],
  nodes:[n('u','user','Web + mobile users',0,150), n('dns','dns','DNS',230,0), n('lb','lb','Load balancer',230,150), ...webPair(460,90), n('nfs','service','News feed service',690,150), n('fc','cache','News feed cache',920,150)],
  focus:['nfs','fc'], edges:[e('u','dns','lookup'), e('u','lb','GET v1/me/feed'), e('lb','s1'), e('lb','s2'), e('s1','nfs'), e('s2','nfs'), e('nfs','fc','read')],
  kill:{
    lb:[true,'The only load balancer is down: no feed requests get through.'],
    s1:[false,'Web server 2 takes all traffic.'],
    nfs:[true,'News feed service is down: feeds can’t be built.'],
    fc:[true,'In this high-level design the feed lives only in this cache: no feeds until it returns. Replicate it.'] } },

{ id:'deepdive', name:'Deep dive focus', title:'Step 3: choose where to dig in', extra:'focus', loadInit:1500,
  points:[
    'By now you and the interviewer should have agreed on the overall goals and feature scope,',
    'sketched a high-level blueprint for the overall design,',
    'got feedback from the interviewer on that blueprint,',
    'and formed initial ideas about what to focus on in the deep dive, based on that feedback.',
    'Work with the interviewer to identify and prioritize components in the architecture.',
    'Every interview is different. Some interviewers hint that they prefer to stay at the high level.',
    'For a senior candidate, the talk may turn to performance: bottlenecks and resource estimates.',
    'Most often you dig into a few components: the hash function that turns a long URL into a short one for a URL shortener; latency and online/offline status for a chat system.',
    'Manage your time. It is easy to get carried away with minute details that don’t demonstrate your abilities.',
    'Example: explaining Facebook’s EdgeRank feed ranking in detail takes precious time and doesn’t prove you can design a scalable system.',
    'For the news feed, the interviewer is happy with the high-level design. Next, dig into the two most important use cases: feed publishing and news feed retrieval.',
  ],
  pros:['Depth where it shows the most signal','Follows the interviewer’s hints'],
  cons:['Rabbit holes eat the clock','The wrong focus gives little signal'],
  nodes:[n('u','user','Users',0,140), n('lb','lb','Load balancer',230,140), ...webPair(460,80), n('ps','service','Post service',690,0), n('fs','service','Fanout service',690,140), n('nfs','service','News feed service',690,280),
    n('pc','cache','Post cache',920,0), n('pdb','db','Post DB',1150,0), n('fc','cache','News feed cache',920,210)],
  edges:[e('u','lb'), e('lb','s1'), e('lb','s2'), e('s1','ps'), e('s1','fs'), e('s2','nfs'), e('s2','fs'), e('ps','pc'), e('pc','pdb'), e('fs','fc','write'), e('nfs','fc','read'), e('nfs','pc')],
  kill:{ s1:[false,'Web server 2 takes all traffic.'], fc:[true,'No feeds can be read or written until the news feed cache returns.'], pdb:[true,'Posts can’t be stored.'] } },

{ id:'fanout', name:'Publishing deep dive', title:'Deep dive: feed publishing', extra:'fanout', loadInit:1500,
  points:[
    'The deep dive adds detail to feed publishing.',
    'Web servers authenticate each request and apply rate limiting before doing any work.',
    'Post service stores the post in the post cache and post DB. Notification service alerts friends.',
    '1. Fanout service gets friend ids from the graph DB.',
    '2. It gets friends’ data from the user cache, backed by the user DB.',
    '3. It sends the friend list and the new post id to the message queue.',
    '4. Fanout workers fetch jobs from the queue.',
    '5. Workers write the post into each friend’s news feed cache.',
    'The queue decouples posting from fanout. If workers fall behind or fail, jobs wait instead of being lost; add workers when the queue grows. Traffic here means post requests per second.',
  ],
  pros:['The queue absorbs bursts','Workers scale independently of web servers','Caches shield the user DB'],
  cons:['Feeds update after a delay','Cache writes scale with friend count, up to 5,000','The queue must itself be reliable'],
  nodes:[n('u','user','Web + mobile users',0,220), n('dns','dns','DNS',230,60), n('lb','lb','Load balancer',230,220),
    n('auth','shield','Authentication',460,0), n('s1','server','Web server 1',460,120), n('s2','server','Web server 2',460,240), n('rl','gauge','Rate limiting',460,360),
    n('ps','service','Post service',690,0), n('fs','service','Fanout service',690,200), n('ns','bell','Notification service',690,420),
    n('pc','cache','Post cache',920,0), n('pdb','db','Post DB',1150,0), n('gdb','graph','Graph DB',920,110), n('uc','cache','User cache',920,220), n('udb','db','User DB',1150,220),
    n('q','queue','Message queue',920,330), n('fw','worker','Fanout workers',1150,400), n('fc','cache','News feed cache',1380,400)],
  focus:['q','fw'], edges:[e('u','dns','lookup'), e('u','lb','POST v1/me/feed'), e('lb','auth','verify'), e('lb','s1'), e('lb','s2'), e('lb','rl','throttle'),
    e('s1','ps'), e('s2','ps'), e('s1','fs'), e('s2','fs'), e('s1','ns'), e('s2','ns'), e('ps','pc'), e('pc','pdb'),
    e('fs','gdb','1 friend ids'), e('fs','uc','2 friends data'), e('uc','udb'), e('fs','q','3'), e('q','fw','4'), e('fw','fc','5')],
  kill:{
    auth:[true,'No request can be authenticated, so every request is refused.'],
    rl:[false,'Requests are still served, but nothing stops one client from flooding the servers.'],
    s1:[false,'Web server 2 takes all traffic.'],
    gdb:[false,'Posts still save, but fanout can’t find friend ids: feeds go stale until the graph DB returns.'],
    uc:[false,'Fanout reads friends’ data from the user DB: slower, and more load on it.'],
    q:[false,'Posts save, but no fanout jobs are accepted: friends’ feeds stop updating.'],
    fw:[false,'Producers keep publishing; jobs wait in the queue until workers return.'],
    fc:[false,'Workers can’t write feeds; jobs back up until the cache returns.'],
    pdb:[true,'Post DB is down: posts can’t be stored.'] } },

{ id:'retrieve', name:'Retrieval deep dive', title:'Deep dive: news feed retrieval', extra:'retrieve', loadInit:1500,
  points:[
    'The deep dive adds detail to news feed retrieval.',
    '1. The client sends GET /v1/me/feed.',
    '2. The load balancer sends it to the web servers.',
    '3. Web servers authenticate, apply rate limiting, and call the news feed service.',
    '4. The service reads the list of post ids from the news feed cache.',
    '5. It fills in user and post details from the user cache and post cache. On a miss it reads the user DB or post DB.',
    '6. The hydrated feed returns to the client as JSON. Images and videos load from the CDN.',
    'Raise the cache hit rate to watch database load fall. Lower the CDN hit rate to watch media latency climb from 40 ms toward 120 ms.',
  ],
  pros:['Caches keep most reads off the databases','The CDN serves media close to users','The read path is mostly in-memory'],
  cons:['Several caches to keep consistent','Misses fall through to the databases','The news feed cache is critical'],
  nodes:[n('u','user','Web + mobile users',0,220), n('dns','dns','DNS',230,-40), n('cdn','cdn','CDN (images, video)',230,80), n('lb','lb','Load balancer',230,220),
    n('auth','shield','Authentication',460,40), n('s1','server','Web server 1',460,160), n('s2','server','Web server 2',460,280), n('rl','gauge','Rate limiting',460,400),
    n('nfs','service','News feed service',690,220), n('uc','cache','User cache',920,100), n('udb','db','User DB',1150,100), n('pc','cache','Post cache',920,240), n('pdb','db','Post DB',1150,240), n('fc','cache','News feed cache',920,380)],
  focus:['fc','uc','pc','cdn'], edges:[e('u','dns','lookup'), e('u','cdn','media'), e('u','lb','1 GET /v1/me/feed'), e('lb','auth','verify'), e('lb','s1','2'), e('lb','s2'), e('lb','rl','throttle'),
    e('s1','nfs','3'), e('s2','nfs'), e('nfs','fc','4'), e('nfs','uc','5'), e('nfs','pc','5'), e('uc','udb','miss'), e('pc','pdb','miss')],
  kill:{
    auth:[true,'No request can be authenticated, so every feed request is refused.'],
    rl:[false,'Feeds still load, but abusive clients are no longer throttled.'],
    s1:[false,'Web server 2 takes all traffic.'],
    nfs:[true,'News feed service is down: no feed can be returned.'],
    fc:[true,'The news feed cache holds every feed’s post ids: replicate it, or rebuild feeds before they can be served.'],
    uc:[false,'Every user lookup hits the user DB.'],
    pc:[false,'Every post lookup hits the post DB.'],
    cdn:[false,'Media falls back to the origin: 120 ms instead of 40 ms.'] } },

{ id:'wrapup', name:'Wrap up', title:'Step 4: wrap up', extra:'wrapup', loadInit:1500,
  points:[
    'The interviewer may ask a few follow-up questions, or give you the freedom to raise other points.',
    'Identify the system’s bottlenecks and discuss improvements. Never say your design is perfect; there is always something to improve. This is your chance to show critical thinking and leave a good final impression. The sandbox flags the busiest tier.',
    'Recap your design, especially if you suggested several solutions. It refreshes the interviewer’s memory after a long session.',
    'Error cases are worth discussing: server failure, network loss. Kill components to talk through them.',
    'Operations are worth mentioning: how do you monitor metrics and error logs? How do you roll out the system?',
    'How to handle the next scale curve is also a good topic (next stage).',
    'Propose other refinements you would make with more time.',
  ],
  pros:['Shows critical thinking','Ends on a strong final impression','Covers failure and operations, not just the happy path'],
  cons:['Claiming the design is perfect is a red flag'],
  nodes:[n('u','user','Users',0,200), n('cdn','cdn','CDN',230,40), n('lb','lb','Load balancer',230,200), n('t','tools','Monitoring · logs · rollout',230,380),
    ...webPair(460,140), n('ps','service','Post service',690,40), n('fs','service','Fanout service',690,200), n('nfs','service','News feed service',690,360),
    n('pc','cache','Post cache',920,0), n('pdb','db','Post DB',1150,0), n('q','queue','Message queue',920,200), n('fw','worker','Fanout workers',1150,200), n('fc','cache','News feed cache',1380,300)],
  edges:[e('u','cdn','media'), e('u','lb'), e('lb','s1'), e('lb','s2'), e('t','s1','observe'), e('t','s2'), e('s1','ps'), e('s1','fs'), e('s2','nfs'), e('ps','pc'), e('pc','pdb'),
    e('fs','q'), e('q','fw'), e('fw','fc','write'), e('nfs','fc','read'), e('nfs','pc')],
  kill:{
    s1:[false,'Server failure: the load balancer sends everything to web server 2. Check the web tier’s utilization.'],
    lb:[true,'Network loss at the front door: nothing gets in. A redundant load balancer fixes this.'],
    pc:[false,'Post reads fall through to the post DB.'],
    pdb:[true,'Post DB lost: posts can’t be stored. Discuss replication and failover.'],
    fw:[false,'Fanout jobs queue up; feeds lag until workers return.'],
    fc:[true,'Feed cache lost: no feeds until it is rebuilt. Discuss replication.'],
    cdn:[false,'Media falls back to the origin: slower for users, more load for you.'],
    t:[false,'Still serving, but you can’t see errors or roll out safely.'] } },

{ id:'curve', name:'Next scale curve', title:'Step 4: the next scale curve, 1 million to 10 million users', extra:'curve', loadInit:1500,
  points:[
    'A good wrap-up topic: if your design supports 1 million users, what has to change to support 10 million?',
    'Web tier: stateless servers scale out behind the load balancer. Add servers as peak QPS grows.',
    'Cache: hit rate decides how much traffic reaches the database. More users, more cache.',
    'Database, vertical (scale up): buy a bigger machine. Simple, but cost rises steeply and stops at a hardware ceiling, and one machine is a single point of failure.',
    'Database, horizontal (scale out): add shards. Capacity grows with each shard, at the cost of resharding, hotspots and cross-shard joins (chapter 1).',
    'Drag DAU from 1 million to 10 million and beyond, and watch where scaling up stops.',
  ],
  pros:['Scaling out has no fixed ceiling','A stateless web tier scales roughly linearly','Each shard failure affects only part of the users'],
  cons:['Scaling up hits a ceiling and gets expensive','Sharding adds resharding, hotspots and joins','More shards and caches to operate'],
  nodes:[n('u','user','Users',0,180), n('lb','lb','Load balancer',230,180),
    n('s1','server','Web server 1',460,0), n('s2','server','Web server 2',460,95), n('s3','server','Web server 3 (auto)',460,190,{ minLoad:autoscaleAt(3) }),
    n('s4','server','Web server 4 (auto)',460,285,{ minLoad:autoscaleAt(4) }), n('s5','server','Web server 5 (auto)',460,380,{ minLoad:autoscaleAt(5) }),
    n('cache','cache','Cache',690,180), n('sh0','db','Shard 0',920,40), n('sh1','db','Shard 1',920,140), n('sh2','db','Shard 2',920,240), n('sh3','db','Shard 3',920,340)],
  focus:['sh0','sh1','sh2','sh3'], edges:[e('u','lb'), e('lb','s1'), e('lb','s2'), e('lb','s3'), e('lb','s4'), e('lb','s5'), e('s1','cache'), e('s2','cache'), e('s3','cache'), e('s4','cache'), e('s5','cache'),
    e('cache','sh0','miss'), e('cache','sh1'), e('cache','sh2'), e('cache','sh3')],
  kill:{
    s1:[false,'Stateless: the other servers absorb its share.'],
    cache:[false,'Every read goes to the shards. Watch database demand.'],
    sh0:[false,'Users on shard 0 are unavailable until it is restored; everyone else is unaffected.'],
    sh1:[false,'Users on shard 1 are unavailable until it is restored; everyone else is unaffected.'] } },

{ id:'dos', name:'Dos and don’ts', title:'Dos and don’ts', extra:'dos', loadInit:1500,
  points:[
    'A summary of the dos (left) and don’ts (right). Practise them on the interview moments in the sandbox.',
    'There is neither a right answer nor a best answer. A design for a young startup differs from one for an established company with millions of users.',
    'A good interviewer works with you as a teammate. Bounce ideas off them.',
    'You are not done until the interviewer says you are done.',
  ],
  pros:[
    'Always ask for clarification. Don’t assume your assumption is correct.',
    'Understand the requirements of the problem.',
    'There is no right or best answer: make sure you understand the requirements.',
    'Let the interviewer know what you are thinking. Communicate.',
    'Suggest multiple approaches if possible.',
    'Once the blueprint is agreed, detail each component, most critical first.',
    'Bounce ideas off the interviewer.',
    'Never give up.',
  ],
  cons:[
    'Don’t be unprepared for typical interview questions.',
    'Don’t jump into a solution before clarifying requirements and assumptions.',
    'Don’t go into too much detail on one component at the start: high level first, then drill down.',
    'If you get stuck, don’t hesitate to ask for hints.',
    'Don’t think in silence: communicate.',
    'Don’t think you are done once you give the design. Ask for feedback early and often.',
  ],
  nodes:[n('you','person','You (candidate)',0,100), n('c1','doc','Clarify; think out loud',240,0), n('c2','doc','Several approaches',240,100), n('c3','doc','Ask for hints and feedback',240,200),
    n('iv','person','Interviewer (teammate)',480,100), n('box','server','Design: critical parts first',720,100)],
  focus:['c1','c2','c3'], edges:[e('you','c1'), e('you','c2'), e('you','c3'), e('c1','iv'), e('c2','iv'), e('c3','iv'), e('iv','box','buy-in')],
  kill:{
    c1:[false,'Thinking in silence: the interviewer gets no signal and can’t help.'],
    c2:[false,'Only one approach: no trade-offs to discuss, and it may look narrow-minded.'],
    c3:[false,'No hints or feedback: you may finish the wrong design, and believe you are done.'],
    box:[true,'The design’s single server is down.'] } },

{ id:'time', name:'Time allocation', title:'Time allocation for each step', extra:'time', loadInit:1500,
  points:[
    'System design questions are broad, and 45 minutes or an hour is not enough to cover the entire design. Time management is essential.',
    'A very rough guide for a 45-minute session. The real split depends on the scope of the problem and what the interviewer asks for.',
    'Step 1, understand the problem and establish design scope: 3–10 minutes.',
    'Step 2, propose a high-level design and get buy-in: 10–15 minutes.',
    'Step 3, design deep dive: 10–25 minutes.',
    'Step 4, wrap up: 3–5 minutes.',
  ],
  pros:['Protects time for the deep dive','Guarantees a wrap-up'],
  cons:['A rough guide only: adapt to the interviewer','Overrunning steps 1 and 2 squeezes the deep dive'],
  nodes:[...steps(['Step 1 · 3–10 min','Step 2 · 10–15 min','Step 3 · 10–25 min','Step 4 · 3–5 min']), ...feedRow(220)],
  focus:['st3'], edges:[...stepEdges, ...feedRowEdges],
  kill:{ ...feedRowKill } },

{ id:'recap', name:'Framework checklist', title:'The framework on one page', extra:'recap',
  points:[
    'Step 1: slow down. Ask about features, users, growth and the tech stack. Write assumptions down.',
    'Step 2: sketch the boxes, check the numbers, walk a use case, and get buy-in.',
    'Step 3: dig into the components that matter most to this interviewer. Skip rabbit holes such as EdgeRank.',
    'Step 4: name bottlenecks, error cases, operations and the next scale curve, then recap.',
    'Throughout: communicate, think out loud, suggest alternatives, ask for hints and feedback.',
    'Avoid over-engineering: every component must earn its place.',
    'Watch the clock: 3–10, 10–15, 10–25 and 3–5 minutes.',
    'The design you just built: stateless web tier, caches, CDN, message queue, monitoring.',
  ],
  pros:[], cons:[],
  nodes:[n('u','user','Users',0,200), n('cdn','cdn','CDN',230,40), n('lb','lb','Load balancer',230,200), n('t','tools','Monitoring · logs · rollout',230,380),
    n('s1','server','Stateless web tier',460,140), n('s2','server','Web server 2',460,260), n('ps','service','Post service',690,40), n('fs','service','Fanout service',690,200), n('nfs','service','News feed service',690,360),
    n('pc','cache','Post cache',920,0), n('pdb','db','Post DB',1150,0), n('q','queue','Message queue',920,200), n('fw','worker','Fanout workers',1150,200), n('fc','cache','News feed cache',1380,300)],
  edges:[e('u','cdn'), e('u','lb'), e('lb','s1'), e('lb','s2'), e('t','s1'), e('s1','ps'), e('s1','fs'), e('s2','nfs'), e('ps','pc'), e('pc','pdb'), e('fs','q'), e('q','fw'), e('fw','fc'), e('nfs','fc')],
  kill:{} },
];
