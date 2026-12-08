import { n, e, type Stage, type N, type E } from './types';
import { CH13, AC_PEAK, AC_SERVERS, AC_FLEET_CAP, buildTrie, trieId, topText, trieDbRps, trieCacheServers,
  TRIE_T, TRIE_B7, TRIE_B8, TRIE_B10, type TrieEntry, type TrieNode } from '@/lib/model';

// Chapter 13: Design a search autocomplete system. Points paraphrase the book in its order; examples and numbers are the book's own.
// [n] cites the chapter's reference list (book p.20). Widgets live in components/chapter13/sandbox.tsx; every number comes from lib/model.ts.
// Traffic in this chapter is autocomplete requests per second: one per keystroke.

const FLEET = `API servers (×${AC_SERVERS})`;
/** The query service: AC_SERVERS × CH13.rpsPerServer requests/s. unit:true makes it glow when overloaded. */
const api = (x:number, y:number, label = FLEET, o:Partial<N> = {}) => n('api','server',label,x,y,{ cap:AC_FLEET_CAP, unit:true, ...o });
const P = Math.round(AC_PEAK), MAX = 120_000;
const API_KILL:[boolean,string] = [true,'No suggestions appear. Search itself still works: users type the whole query. Restore the API servers to bring suggestions back.'];

/** Labels for trie nodes: plain prefix, prefix with frequency, or prefix with frequency and its cached top-k list. */
export const plainLabel = (t:TrieNode) => t.prefix;
export const freqLabel = (t:TrieNode) => t.f !== undefined ? `${t.prefix}: ${t.f}` : t.prefix;
export const topLabel = (t:TrieNode) => `${freqLabel(t)} ${topText(t.top)}`;

/**
 * Draws a trie left to right, like the book's figures turned on their side: depth sets x, leaves take one row each, parents sit between their children.
 * Query nodes use the 'query' icon (the book draws them with a thicker border); prefix-only nodes use 'trie'. An API node feeds the root.
 */
export function trieGraph(entries:readonly TrieEntry[], label:(t:TrieNode) => string, o:{ k?:number; dx?:number; dy?:number } = {}): { nodes:N[]; edges:E[] } {
  const t = buildTrie(entries, o.k ?? CH13.k), dx = o.dx ?? 200, dy = o.dy ?? 90, y = new Map<string, number>();
  let row = 0;
  const place = (p:string):number => {
    const c = t.get(p)!.children;
    const v = c.length ? (() => { const ys = c.map(x => place(x)); return (ys[0] + ys[ys.length - 1]) / 2; })() : row++ * dy;
    y.set(p, v); return v;
  };
  place('');
  const all = [...t.values()];
  return {
    nodes:[api(-280, y.get('')!),
      ...all.map(nd => n(trieId(nd.prefix), nd.prefix === '' ? 'start' : nd.f !== undefined ? 'query' : 'trie', nd.prefix === '' ? 'root' : label(nd), nd.prefix.length * dx, y.get(nd.prefix)!))],
    edges:[e('api','root','prefix'), ...all.flatMap(nd => nd.children.map(c => e(trieId(nd.prefix), trieId(c))))],
  };
}

/** Figure 13-11 plus the gathering pipeline of Figure 13-9 and the filter of Figure 13-14: the whole design. */
function fullDesign(): { nodes:N[]; edges:E[] } {
  return {
    nodes:[n('web','laptop','Web browser',0,0), n('mobile','phone','Mobile app',0,140), n('lb','lb','Load balancer',240,70), api(480,70),
      n('filter','filter','Filter layer',720,70), n('cache','cache',`Trie Cache (×${trieCacheServers()})`,960,70), n('db','nosql','Trie DB',960,260),
      n('logs','log','Analytics Logs',0,380), n('agg','worker','Aggregators',240,380), n('aggdata','db','Aggregated Data',480,380), n('workers','worker','Workers',720,380)],
    edges:[e('web','lb'), e('mobile','lb'), e('lb','api'), e('api','filter'), e('filter','cache'), e('cache','db','miss'),
      e('api','logs','search logged'), e('logs','agg'), e('agg','aggdata'), e('aggdata','workers'), e('workers','db','weekly build')],
  };
}
const FULL_KILL: Record<string,[boolean,string]> = {
  lb:[true,'No request reaches the API servers: the box shows no suggestions until it returns.'],
  api:API_KILL,
  filter:[false,'Suggestions still flow, but unwanted ones are no longer removed. Fail closed (return nothing) if that risk is unacceptable.'],
  cache:[false,'Every request misses and goes to Trie DB, which serves far fewer requests per second: expect overload at peak.'],
  db:[false,'The cache keeps serving the current trie. Misses cannot be refilled, and the weekly build cannot be stored.'],
  workers:[false,'The weekly build does not run. Users keep getting last week’s suggestions.'],
  agg:[false,'Logs pile up unaggregated. Suggestions are unaffected until the next build needs the data.'],
};

export const stages: Stage[] = [
{ id:'intro', name:'Autocomplete', title:'Design a search autocomplete system', extra:'ac-intro', loadInit:P, loadMax:MAX,
  points:[
    'As you type in a search box, matching searches appear below it. Google search and Amazon shopping both do this.',
    'The feature has several names: autocomplete, typeahead, search-as-you-type and incremental search.',
    'Figure 13-1 shows a search for “dinner”: the box suggests “dinner ideas”, “dinner recipes”, “dinner near me” and more.',
    'Search autocomplete is an important feature of many products.',
    'The interview question is also called “design top k” or “design top k most searched queries”.',
    'Try it: type in the box. Every keystroke sends one request, and the list shows the most searched completions. In this chapter, traffic is autocomplete requests per second.',
  ],
  pros:['Saves typing and steers users to searches that work','One small request per keystroke'],
  cons:['Traffic is one request per character, about 20 per search (stage 4)','Suggestions must arrive faster than the user types (stage 3)'],
  nodes:[n('user','person','User typing',0,120), n('box','query','Search box',260,120), api(540,120,`Autocomplete service (${FLEET})`), n('trie','trie','Top queries per prefix',840,120)],
  focus:['box'], edges:[e('user','box','keystrokes'), e('box','api','search?q=…'), e('api','trie','top 5')],
  kill:{ api:API_KILL } },

{ id:'scope', name:'Requirements', title:'Step 1: understand the problem and establish design scope', extra:'ac-scope', loadInit:P, loadMax:MAX,
  points:[
    'Ask questions until the requirements are clear.',
    'Matching is supported only at the beginning of a search query, not in the middle.',
    'The system returns 5 autocomplete suggestions.',
    'Which 5: the most popular, decided by historical query frequency.',
    'No spell check or autocorrect.',
    'Queries are in English. Multi-language support can come at the end if time allows (stage 23).',
    'All queries are lowercase alphabetic characters: no capital letters, no special characters.',
    'Scale: 10 million daily active users (DAU).',
    'Try it: ask each question to collect the requirements.',
  ],
  pros:['Prefix-only matching allows a prefix tree (stage 8)','A fixed k = 5 means each answer can be precomputed (stage 12)'],
  cons:['An unasked question becomes a guess: write the assumption down','Lowercase English only: other languages need a redesign of the nodes (stage 23)'],
  nodes:[n('users','person','10M daily users',0,200), api(300,200), n('prefix','query','Prefix match only',640,0), n('top5','trie','Top 5 by frequency',640,100),
    n('nospell','drop','No spell check',640,200), n('eng','lang','English, lowercase a–z',640,300), n('scale','gauge','10M DAU',640,400)],
  focus:['api'], edges:[e('users','api'), e('api','prefix'), e('api','top5'), e('api','nospell'), e('api','eng'), e('api','scale')],
  kill:{ api:API_KILL } },

{ id:'reqs', name:'Fast and available', title:'Requirements: fast, relevant, sorted, scalable, highly available', extra:'ac-reqs', loadInit:P, loadMax:MAX,
  points:[
    'Fast response time: suggestions must show up fast enough as the user types.',
    `Facebook’s article on its autocomplete system [1] says results must come back within ${CH13.budgetMs} milliseconds, or the box stutters.`,
    'Relevant: suggestions match the search term.',
    'Sorted: results are sorted by popularity or another ranking model.',
    'Scalable: the system handles high traffic volume.',
    'Highly available: it stays available when part of the system is offline, slows down or hits unexpected network errors.',
    'Try it: change the typing speed, raise the traffic and kill a server group. Watch whether the list keeps up with the keys.',
  ],
  pros:['Two server groups: losing one does not stop suggestions','Each requirement maps to a number you can check'],
  cons:['Near capacity, queueing pushes latency past the budget and the list falls behind','Half the fleet cannot carry the peak alone'],
  nodes:[n('users','person','Users typing',0,150), n('lb','lb','Load balancer',260,150),
    api(540,40,`API servers, group A (×${AC_SERVERS / 2})`,{ id:'apiA', cap:AC_FLEET_CAP / 2 }), api(540,260,`API servers, group B (×${AC_SERVERS / 2})`,{ id:'apiB', cap:AC_FLEET_CAP / 2 }),
    n('cache','cache','Trie Cache',840,150)],
  focus:['apiA','apiB'], edges:[e('users','lb','keystrokes'), e('lb','apiA'), e('lb','apiB'), e('apiA','cache'), e('apiB','cache')],
  kill:{ apiA:[false,'Group B takes every request. At peak it is over capacity: latency climbs and the list falls behind the keys.'],
    apiB:[false,'Group A takes every request. At peak it is over capacity: latency climbs and the list falls behind the keys.'],
    lb:[true,'No request reaches a server: no suggestions until the load balancer returns.'] } },

{ id:'estimate', name:'Estimation', title:'Back-of-the-envelope estimation', extra:'ac-estimate', loadInit:P, loadMax:MAX,
  points:[
    'Assume 10 million daily active users (DAU), and 10 searches per person per day.',
    'A query is 20 bytes: ASCII uses 1 byte per character, and a query has 4 words of 5 characters on average.',
    'Every character typed sends one request. On average a search sends 20 requests. Typing “dinner” sends 6: search?q=d, di, din, dinn, dinne, dinner.',
    'QPS = 10,000,000 users × 10 queries × 20 characters ÷ 24 hours ÷ 3,600 seconds = 23,148. The book rounds it to ~24,000.',
    'Peak QPS = QPS × 2 = 46,296. The book writes ~48,000, doubling its rounded figure.',
    'Assume 20% of daily queries are new: 10 million × 10 queries × 20 bytes × 20% = 0.4 GB of new data added to storage daily.',
    `Servers (not in the book): at ${CH13.rpsPerServer.toLocaleString('en-US')} requests/s each, an assumption, and 70% target load, the peak needs ${AC_SERVERS} API servers.`,
    'Try it: move the sliders. Traffic follows the peak, and the API fleet is sized to it.',
  ],
  pros:['A handful of servers carries the peak once each answer is a lookup','New data is small: 0.4 GB a day'],
  cons:['Requests are 20 times the searches: every keystroke counts','The rounded book figures overstate QPS by about 4%'],
  nodes:[n('users','person','10M daily users',0,120), api(320,120), n('logs','log','New query data',660,120)],
  focus:['api'], edges:[e('users','api','46k requests/s at peak'), e('api','logs','0.4 GB/day')],
  kill:{ api:API_KILL } },

{ id:'hld', name:'Two services', title:'Step 2: propose high-level design and get buy-in', extra:'ac-hld', loadInit:P, loadMax:MAX,
  points:[
    'At a high level, the system breaks into two services.',
    'Data gathering service: gathers user input queries and aggregates them in real time.',
    'Real-time processing is not practical for large data sets, but it is a good starting point. The deep dive replaces it with something realistic (stage 13).',
    'Query service: given a search query or prefix, returns the 5 most frequently searched terms.',
    'The two see very different traffic: the gathering service gets one write per finished search, the query service one read per keystroke.',
    'Try it: compare the load on each service.',
  ],
  pros:['Reads and writes scale apart','The query service can be tuned only for speed'],
  cons:['Both share one frequency table: it becomes the bottleneck (stage 7)','Real-time aggregation does not hold at scale'],
  nodes:[n('user','person','Users',0,170), n('gather','service','Data gathering service',320,40), api(320,300,`Query service (${FLEET})`), n('table','db','Frequency table',660,170)],
  focus:['gather','api'], edges:[e('user','gather','finished searches'), e('user','api','prefix per keystroke'), e('gather','table','write'), e('api','table','read')],
  kill:{ gather:[false,'Searches are not counted, so suggestions slowly go stale. The query service keeps answering.'], api:API_KILL,
    table:[true,'Neither service works: counts cannot be saved and no suggestions can be read.'] } },

{ id:'gather', name:'Data gathering', title:'Data gathering service: a frequency table', extra:'ac-gather', loadInit:P, loadMax:MAX,
  points:[
    'A simplified example shows how the data gathering service works.',
    'A frequency table stores each query string and its frequency. In the beginning it is empty.',
    'Users then enter “twitch”, “twitter”, “twitter” and “twillo”, in that order.',
    'Figure 13-2 shows how the table is updated: a new query is inserted with frequency 1, and a repeated one adds 1 to its frequency.',
    'Try it: replay the four queries one at a time, then add your own.',
  ],
  pros:['Simple: one row per query','Counts are exact and current'],
  cons:['A write on every search, on the same table the query service reads','Popular rows are updated constantly: contention on hot rows'],
  nodes:[n('user','person','Users',0,120), n('gather','service','Data gathering service',300,40), api(300,240,`Query service (${FLEET})`), n('table','db','Frequency table',620,120)],
  focus:['table'], edges:[e('user','gather','query'), e('gather','table','insert or +1'), e('user','api','prefix'), e('api','table','read')],
  kill:{ api:API_KILL, gather:[false,'Searches are not counted while it is down. Those counts are lost unless the searches are also logged (stage 14).'],
    table:[true,'Counts cannot be saved and suggestions cannot be read until the table returns.'] } },

{ id:'query', name:'Query service', title:'Query service: top 5 from the frequency table', extra:'ac-query', loadInit:P, loadMax:MAX,
  points:[
    'The query service reads the same frequency table. Table 13-1 has two fields.',
    'Query: the query string. Frequency: the number of times it has been searched.',
    'When a user types “tw”, Figure 13-3 shows the top 5 searched queries: twitter, twitch, twilight, twin peak and twitch prime.',
    'Figure 13-4 is the SQL query that finds them: select rows whose query starts with the prefix, order by frequency, keep 5.',
    'The book writes the pattern in backticks; SQL needs quotes: LIKE \'tw%\'.',
    'This is acceptable when the data set is small.',
    'When it is large, accessing the database becomes a bottleneck: every keystroke reads and sorts every matching row.',
    'Try it: type a prefix, then grow the table from 8 rows to a billion.',
  ],
  pros:['One SQL statement, easy to build','Fine for small tables'],
  cons:['Short prefixes match millions of rows, read and sorted per keystroke','The database caps the whole service'],
  nodes:[n('user','person','User typing',0,120), api(280,120,`Query service (${FLEET})`), n('table','db','frequency_table',620,120)],
  focus:['table'], edges:[e('user','api','tw'), e('api','table','SELECT … LIKE \'tw%\'')],
  kill:{ api:API_KILL, table:[true,'Every query fails: no suggestions until the database returns.'] } },

{ id:'trie', name:'Trie', title:'Step 3 deep dive: the trie data structure', figure:'Figure 13-5: a trie of six queries, drawn left to right. Search icons mark queries.', extra:'ac-trie', loadInit:P, loadMax:MAX,
  ...trieGraph(TRIE_T, plainLabel),
  points:[
    'The deep dive covers the trie, the data gathering service, the query service, scaling the storage and trie operations.',
    'Fetching the top 5 from a relational database is inefficient. A trie (prefix tree) solves it. Some ideas come from Prefixy [2] and the prefix hash tree [3].',
    'The trie is central, so the design customizes one. The basic structure is a data structure question; the focus is optimizing it for response time.',
    'Trie is pronounced “try”. The name comes from retrieval: it is designed for string retrieval.',
    'A trie is a tree-like data structure. The root represents an empty string.',
    'Each node stores a character and has 26 children, one for each possible character. To save space, empty links are not drawn.',
    'Each node represents a single word or a prefix string.',
    'Figure 13-5 shows a trie with the queries “tree”, “try”, “true”, “toy”, “wish” and “win”. The book marks queries with a thicker border; here they have a search icon.',
    'Try it: type a prefix to walk the trie.',
  ],
  pros:['Finding a prefix costs one step per character, whatever the number of queries','Shared prefixes are stored once'],
  cons:['26 child slots per node, mostly empty','The basic trie has no notion of popularity yet'],
  focus:['root'], kill:{ api:API_KILL } },

{ id:'freq', name:'Frequencies', title:'Adding frequency to the trie', figure:'Figure 13-6: the trie with frequencies, drawn live', extra:'ac-freq', loadInit:P, loadMax:MAX,
  ...trieGraph(TRIE_T, freqLabel),
  points:[
    'A basic trie stores characters in nodes. To sort by frequency, nodes must also hold frequency information.',
    'Table 13-2 gives the frequencies: tree 10, try 29, true 35, toy 14, wish 25 and win 50.',
    'Figure 13-6 adds them to the query nodes: “try: 29”, “win: 50” and so on.',
    'Try it: change a frequency and watch the labels and the ranking.',
  ],
  pros:['The trie now knows popularity'],
  cons:['Ranking a prefix still means visiting every query below it (stage 10)'],
  focus:['t-win'], kill:{ api:API_KILL } },

{ id:'topk', name:'Top k', title:'Getting the top k most searched queries', figure:'Figure 13-7: top 2 for the prefix “be”, drawn live', extra:'ac-topk', loadInit:P, loadMax:MAX,
  ...trieGraph(TRIE_B7, freqLabel),
  points:[
    'Terms: p is the length of a prefix, n the total number of nodes in a trie, and c the number of children of a given node.',
    'Step 1: find the prefix. Time complexity O(p).',
    'Step 2: traverse the subtree from the prefix node to get all valid children. A child is valid if it forms a valid query string. O(c).',
    'Step 3: sort the children and get the top k. O(c log c).',
    'The book’s text example: k = 2 and the user types “tr” on the trie of stage 9. The valid nodes are tree: 10, true: 35 and try: 29, so the top 2 are true: 35 and try: 29.',
    'Figure 13-7 runs the same steps on another trie with the prefix “be”: the top 2 are best: 35 and bet: 29.',
    'The total is O(p) + O(c) + O(c log c).',
    'Straightforward, but too slow: in the worst case it traverses the entire trie.',
    'Try it: step through the algorithm, then see what it costs on a trie of 100 million queries.',
  ],
  pros:['Correct for any prefix and any k','No extra memory'],
  cons:['Short prefixes walk huge subtrees: seconds per request at scale','CPU-bound: a server answers only a few requests per second'],
  focus:['t-be'], kill:{ api:API_KILL } },

{ id:'limit', name:'Limit the prefix', title:'Optimization 1: limit the max length of a prefix', extra:'ac-limit', loadInit:P, loadMax:MAX,
  points:[
    'Two optimizations fix the slow algorithm: limit the max length of a prefix, and cache top search queries at each node.',
    `Users rarely type a long search query, so p can be capped at a small integer, say ${CH13.maxPrefix}.`,
    'With the cap, “find the prefix” drops from O(p) to O(small constant), aka O(1).',
    `Characters past ${CH13.maxPrefix} are ignored, so the client can stop sending requests there.`,
    'Try it: type a long query and count the steps.',
  ],
  pros:['A fixed upper bound on the walk','Fewer requests for very long queries'],
  cons:['Queries longer than the cap share one set of suggestions'],
  nodes:[n('user','person','User typing',0,120), api(280,120), n('root','start','root',580,120), n('node','trie',`Prefix node: at most ${CH13.maxPrefix} steps`,820,120)],
  focus:['node'], edges:[e('user','api','prefix'), e('api','root'), e('root','node',`≤ ${CH13.maxPrefix} characters`)],
  kill:{ api:API_KILL } },

{ id:'cache', name:'Cache top k', title:'Optimization 2: cache top search queries at each node', figure:'Figure 13-8: top queries cached at each node, drawn live', extra:'ac-cache', loadInit:P, loadMax:MAX,
  ...trieGraph(TRIE_B8, topLabel, { dy:110 }),
  points:[
    'To avoid traversing the whole trie, store the top k most frequently used queries at each node.',
    '5 to 10 suggestions are enough for users, so k is relatively small. Here only the top 5 are cached.',
    'Caching at every node cuts the time to retrieve the top 5 dramatically.',
    'But it needs a lot of space: every node keeps its own list. Trading space for time is well worth it, because fast response time is very important.',
    'Figure 13-8 shows the result. The node for prefix “be” stores [best: 35, bet: 29, bee: 20, be: 15, beer: 10].',
    'With both optimizations: find the prefix node is O(1), and return the top k is O(1) because it is cached. Fetching the top k takes O(1).',
    'Try it: change k and the trie size; compare memory and time.',
  ],
  pros:['Each request is a short walk and a list read: about a microsecond of work','Servers are no longer CPU-bound'],
  cons:['Each node stores k queries: memory grows by about two thirds at k = 5','Changing one frequency touches every ancestor’s list (stage 19)'],
  focus:['t-be'], kill:{ api:API_KILL } },

{ id:'pipeline', name:'Data gathering, redesigned', title:'Data gathering service, redesigned', figure:'Figure 13-9: the redesigned data gathering service, drawn live', extra:'ac-pipeline', loadInit:P, loadMax:MAX,
  points:[
    'So far, data is updated in real time whenever a user types a search query. That is not practical, for two reasons.',
    'Users may enter billions of queries per day. Updating the trie on every query significantly slows down the query service.',
    'Top suggestions may not change much once the trie is built, so it is unnecessary to update it frequently.',
    'Use cases differ: real-time apps like Twitter need up-to-date suggestions, while many Google keywords change little from day to day.',
    'The foundation is the same either way: the data comes from analytics or logging services.',
    'Figure 13-9 shows the redesign: Analytics Logs, Aggregators, Aggregated Data, Workers, Trie DB and Trie Cache.',
    'Workers are servers that run asynchronous jobs at regular intervals. They build the trie and store it in Trie DB.',
    'Trie Cache is a distributed cache that keeps the trie in memory for fast reads. It takes a weekly snapshot of the DB.',
    'Try it: change how often the trie is rebuilt.',
  ],
  pros:['The serving trie is read-only between builds: no write contention','Builds run offline and can be retried'],
  cons:['Suggestions are up to a week old','A failed build leaves last week’s trie in place'],
  nodes:[n('logs','log','Analytics Logs',0,300), n('agg','worker','Aggregators',220,300), n('aggdata','db','Aggregated Data',440,300), n('workers','worker','Workers',660,300),
    n('triedb','nosql','Trie DB',900,300,{ unit:true, cap:trieDbRps() }), n('cache','cache',`Trie Cache (×${trieCacheServers()})`,900,80,{ unit:true, cap:trieCacheServers() * CH13.trieServerRps })],
  focus:['workers'], edges:[e('logs','agg'), e('agg','aggdata'), e('aggdata','workers'), e('workers','triedb','Update weekly'), e('triedb','cache','Weekly snapshot of DB')],
  kill:{ agg:FULL_KILL.agg, workers:FULL_KILL.workers,
    triedb:[false,'Trie Cache keeps serving its snapshot. The next build cannot be stored, and cache misses cannot be refilled.'],
    cache:[false,'Reads fall back to Trie DB, which serves far fewer requests per second: overload at peak until the cache returns.'] } },

{ id:'logs', name:'Logs and aggregation', title:'Analytics logs, aggregators and aggregated data', extra:'ac-logs', loadInit:P, loadMax:MAX,
  points:[
    'Analytics Logs store raw data about search queries. Logs are append-only and are not indexed. Table 13-3 shows an example: a query and a time per row.',
    'Aggregators: the logs are usually very large and not in the right format, so the data is aggregated for the system to process.',
    'How to aggregate depends on the use case. Real-time apps such as Twitter aggregate over a shorter interval; for many others, once a week is good enough.',
    'In the interview, check whether real-time results are important. This design assumes the trie is rebuilt weekly.',
    'Aggregated Data: Table 13-4 is an example of weekly data. “time” is the start of a week, and “frequency” sums the query’s occurrences in that week.',
    'Try it: log searches and aggregate them by day or by week.',
  ],
  pros:['Append-only logs are cheap to write','Aggregation shrinks data and puts it in the shape workers need'],
  cons:['Raw logs are large: gigabytes a day','A weekly window hides anything that happened this week'],
  nodes:[api(0,120,`${FLEET}: users search`), n('logs','log','Analytics Logs (append-only)',300,120), n('agg','worker','Aggregators',580,120), n('aggdata','db','Aggregated Data (weekly)',860,120)],
  focus:['agg'], edges:[e('api','logs','query, time'), e('logs','agg'), e('agg','aggdata','query, week, frequency')],
  kill:{ api:API_KILL, agg:FULL_KILL.agg, logs:[false,'Searches are not recorded. Suggestions still work, but next week’s trie misses these searches.'] } },

{ id:'triedb', name:'Trie DB', title:'Trie DB: document store or key-value store', figure:'Figure 13-10: trie nodes mapped to key-value pairs. The table is in the sandbox.', extra:'ac-triedb', loadInit:P, loadMax:MAX,
  ...trieGraph(TRIE_B10, topLabel, { dy:110 }),
  points:[
    'Trie DB is the persistent storage. Two options are available.',
    'Document store: a new trie is built weekly, so periodically take a snapshot, serialize it and store it. Document stores like MongoDB [4] are good fits for serialized data.',
    'Key-value store: a trie can be represented in a hash table form [4].',
    'Every prefix in the trie is mapped to a key in a hash table.',
    'The data on each trie node is mapped to a value in the hash table.',
    'Figure 13-10 shows the mapping: key “be” holds [be: 15, bee: 20, beer: 10, best: 35].',
    'Putting every prefix in a distributed hash table is the idea of the prefix hash tree [3]. Chapter 6 explains how key-value stores work.',
    'Try it: look up a key, and compare what each option reads and writes.',
  ],
  pros:['Document: one snapshot per week, simple to store and reload','Key-value: one read answers one prefix; shards like any key-value store'],
  cons:['Document: a cache miss or a small change means the whole snapshot','Key-value: one key per prefix, many small values to keep in step'],
  focus:['t-be'], kill:{ api:API_KILL } },

{ id:'qservice', name:'Query service, improved', title:'Query service, improved', figure:'Figure 13-11: the improved query service, drawn live', extra:'ac-qservice', loadInit:P, loadMax:MAX,
  points:[
    'In the high-level design, the query service called the database directly. Figure 13-11 shows the improved design.',
    '1. A search query is sent to the load balancer.',
    '2. The load balancer routes the request to API servers.',
    '3. API servers get trie data from Trie Cache and construct autocomplete suggestions for the client.',
    '4. If the data is not in Trie Cache, it is replenished from Trie DB. All later requests for the same prefix are then returned from the cache.',
    'A cache miss can happen when a cache server is out of memory or offline.',
    'Try it: change the hit rate, and kill the cache.',
  ],
  pros:['Hits never touch the database','A miss refills the cache, so it happens once per prefix'],
  cons:['A cold or failed cache sends every request to Trie DB','Misses cost a disk read: slower answers'],
  nodes:[n('web','laptop','Web browser',0,0), n('mobile','phone','Mobile app',0,160), n('lb','lb','Load balancer',260,80), api(520,80),
    n('cache','cache',`Trie Cache (×${trieCacheServers()})`,800,80), n('db','nosql','Trie DB',800,280)],
  focus:['cache'], edges:[e('web','lb','1'), e('mobile','lb','1'), e('lb','api','2'), e('api','cache','3'), e('cache','db','4. on a miss')],
  kill:{ lb:FULL_KILL.lb, api:API_KILL, cache:FULL_KILL.cache, db:[false,'Hits are still served. Misses cannot be refilled, so those prefixes get no suggestions until Trie DB returns.'] } },

{ id:'browser', name:'AJAX and browser cache', title:'Query service optimizations: AJAX and browser caching', extra:'ac-browser', loadInit:P, loadMax:MAX,
  points:[
    'The query service needs lightning-fast speed. The book proposes three optimizations; the third, data sampling, is stage 18.',
    'AJAX request: web apps usually fetch suggestions with AJAX. Sending and receiving does not refresh the whole web page.',
    'Browser caching: suggestions may not change much in a short time, so the browser can cache them and answer repeat requests directly.',
    'Google search uses the same mechanism and caches suggestions in the browser for 1 hour. Figure 13-12 shows the response header when you type “system design interview”.',
    '“private” in cache-control means the result is for a single user and must not be cached by a shared cache.',
    '“max-age=3600” means the cache is valid for 3,600 seconds, an hour.',
    'Try it: type, backspace and retype; let time pass; change max-age.',
  ],
  pros:['A repeat prefix costs no request at all','A small JSON reply instead of a whole page'],
  cons:['A cached list can be up to max-age old','Only the same user’s repeats benefit: the cache is private'],
  nodes:[n('user','person','User',0,120), n('browser','browser','Browser cache (private)',260,120), n('lb','lb','Load balancer',520,120), api(780,120)],
  focus:['browser'], edges:[e('user','browser','keystroke'), e('browser','lb','AJAX on a miss'), e('lb','api')],
  kill:{ lb:FULL_KILL.lb, api:API_KILL } },

{ id:'sampling', name:'Data sampling', title:'Query service optimization: data sampling', extra:'ac-sampling', loadInit:P, loadMax:MAX,
  points:[
    'Data sampling: in a large system, logging every search query takes a lot of processing power and storage.',
    'So only 1 out of every N requests is logged.',
    'Frequent queries still collect enough samples to rank correctly; rare ones become noisy or disappear.',
    'Try it: raise N and watch the log volume, the error and the ranking of Table 13-1.',
  ],
  pros:['Log volume and aggregation work fall by a factor of N'],
  cons:['Counts become estimates: error grows as √N','Close rankings can swap; rare queries vanish'],
  nodes:[api(0,120), n('sampler','filter','Sampler: 1 in N',300,120), n('logs','log','Analytics Logs',580,120), n('agg','worker','Aggregators',840,120)],
  focus:['sampler'], edges:[e('api','sampler','every search'), e('sampler','logs','1 in N'), e('logs','agg')],
  kill:{ api:API_KILL, sampler:[false,'Nothing is logged while it is down: this week’s counts come out low. Suggestions are unaffected.'] } },

{ id:'update', name:'Create and update', title:'Trie operations: create and update', figure:'Figure 13-13: updating “beer”, drawn live', extra:'ac-update', loadInit:P, loadMax:MAX,
  ...trieGraph(TRIE_B10, topLabel, { dy:110 }),
  points:[
    'The trie is a core component. Its operations are create, update and delete.',
    'Create: workers build the trie from aggregated data. The source is the Analytics Log or DB.',
    'Update, option 1: update the trie weekly. Once a new trie is created, it replaces the old one.',
    'Update, option 2: update an individual trie node directly. Avoid it because it is slow; it is acceptable if the trie is small.',
    'When a node is updated, its ancestors all the way up to the root must be updated too, because ancestors store the top queries of their children.',
    'Figure 13-13: the query “beer” goes from 10 to 30. The node and its ancestors all show beer: 30, now ranked above bee: 20.',
    'Try it: drag beer’s frequency and see which nodes are rewritten; compare the two options.',
  ],
  pros:['Option 1: one bulk build, no writes on the serving path','Option 2: a change shows up at once'],
  cons:['Option 1: changes wait for the next build','Option 2: every update rewrites a node per character, all the way to the root'],
  focus:['t-beer'], kill:{ api:API_KILL } },

{ id:'filter', name:'Delete: filter', title:'Trie operations: delete with a filter layer', figure:'Figure 13-14: a filter layer between Trie Cache and the API servers, drawn left to right', extra:'ac-filter', loadInit:P, loadMax:MAX,
  points:[
    'Delete: hateful, violent, sexually explicit or dangerous autocomplete suggestions have to be removed.',
    'Figure 13-14 adds a filter layer in front of Trie Cache to filter out unwanted suggestions.',
    'A filter layer gives the flexibility to remove results by different filter rules.',
    'Unwanted suggestions are also removed physically from the database, asynchronously, so the next update cycle builds the trie from the correct data.',
    'If each node caches exactly 5, every removed suggestion leaves a gap until the next build. Caching a few spares keeps the list full.',
    'Try it: block suggestions, change how many each node caches, then run the next build.',
  ],
  pros:['Takes effect at once, without rebuilding the trie','Rules can change independently of the data'],
  cons:['Adds a step to every response','Until the next build, removed items leave gaps in the list'],
  nodes:[n('cache','cache','Trie Cache',0,120), n('filter','filter','Filter Layer',300,120), api(600,120)],
  focus:['filter'], edges:[e('cache','filter'), e('filter','api')],
  kill:{ filter:FULL_KILL.filter, api:API_KILL, cache:[true,'No trie data reaches the filter: no suggestions until Trie Cache returns or is refilled from Trie DB.'] } },

{ id:'shard', name:'Shard by letter', title:'Scale the storage: shard by first character', extra:'ac-shard', loadInit:P, loadMax:MAX,
  points:[
    'The system works; now the trie grows too large to fit on one server.',
    'English is the only supported language, so a naive way to shard is by the first character.',
    'Two servers: queries starting with ‘a’ to ‘m’ on the first, ‘n’ to ‘z’ on the second.',
    'Three servers: ‘a’ to ‘i’, ‘j’ to ‘r’ and ‘s’ to ‘z’.',
    'This goes up to 26 servers, one per letter. Call it first level sharding.',
    'Beyond 26, shard on the second or even the third level. Queries starting with ‘a’ can split into 4 servers: ‘aa-ag’, ‘ah-an’, ‘ao-au’ and ‘av-az’.',
    'At first this looks reasonable, but far more words start with ‘c’ than with ‘x’. The distribution is uneven.',
    'Try it: change the number of shards and watch the busiest one.',
  ],
  pros:['A prefix maps to one shard with no lookup','Splits further at the second and third letters'],
  cons:['Uneven: the busiest shard fills and saturates first','Even at 26 shards, ‘s’ alone carries 11% (an assumption based on English words)'],
  nodes:[api(0,260),
    ...Array.from({ length:26 }, (_, i) => n(`sh${i}`,'nosql',`Shard ${i + 1}`,320 + Math.floor(i / 7) * 220,(i % 7) * 85,{ unit:false }))],
  focus:['api'], edges:Array.from({ length:26 }, (_, i) => e('api',`sh${i}`)),
  kill:{ api:API_KILL, sh0:[false,'Prefixes on shard 1 get no suggestions until it returns; every other letter is unaffected.'] } },

{ id:'shardmap', name:'Shard map', title:'Smarter sharding with a shard map manager', figure:'Figure 13-15: web servers, shard map manager and database shards, drawn live', extra:'ac-shardmap', loadInit:P, loadMax:MAX,
  points:[
    'To fix the imbalance, analyze the historical data distribution and apply smarter sharding logic.',
    'Figure 13-15: the shard map manager maintains a lookup database that says where rows are stored.',
    '1. Web servers ask the shard map manager which shard holds a prefix.',
    '2. They retrieve the data from that shard.',
    'Example: if ‘s’ has about as many historical queries as ‘u’, ‘v’, ‘w’, ‘x’, ‘y’ and ‘z’ combined, keep two shards: one for ‘s’ and one for ‘u’ to ‘z’.',
    'Try it: compare naive and smart splits, look up a prefix, and kill a shard.',
  ],
  pros:['Shards carry about equal load','Ranges move without changing the web servers'],
  cons:['One more lookup: cache the map on the web servers','The map must be rebuilt as the distribution drifts'],
  nodes:[api(0,170,`Web servers (×${AC_SERVERS})`), n('smm','map','Shard map manager',380,0),
    n('sh1','nosql','Shard 1',380,220), n('sh2','nosql','Shard 2',600,220), n('sh3','nosql','Shard …',820,220)],
  focus:['smm'], edges:[e('api','smm','1. What shard is it?'), e('api','sh1','2. Retrieve data from shard'), e('api','sh2'), e('api','sh3')],
  kill:{ api:API_KILL, smm:[false,'Web servers keep using their cached copy of the shard map. Shards cannot be moved until it returns.'],
    sh1:[false,'Prefixes stored on shard 1 get no suggestions until it returns; other prefixes are unaffected.'] } },

{ id:'lang', name:'Languages', title:'Step 4 wrap up: multiple languages', extra:'ac-lang', loadInit:P, loadMax:MAX,
  points:[
    'After the deep dive, the interviewer may ask follow-up questions.',
    'How to support other languages: store Unicode characters in trie nodes.',
    'Unicode is “an encoding standard [that] covers all the characters for all the writing systems of the world, modern and ancient” [5].',
    `A node can no longer reserve a slot for every possible character: Unicode 16.0 has ${CH13.unicodeChars.toLocaleString('en-US')} of them. Keep each node’s children in a hash map instead.`,
    'Characters take 1 to 4 bytes in UTF-8, so the 20-byte query of stage 4 grows for most scripts.',
    'Try it: type text in any language and compare node sizes.',
  ],
  pros:['One design for every script','A hash map stores only the children that exist'],
  cons:['More bytes per character','Hash maps cost more per child than a fixed array'],
  nodes:[n('user','person','Users, any language',0,120), api(280,120), n('trie','lang','Trie with Unicode nodes',580,120)],
  focus:['trie'], edges:[e('user','api','UTF-8 prefix'), e('api','trie')],
  kill:{ api:API_KILL } },

{ id:'country', name:'Countries and CDNs', title:'Wrap up: different top queries per country', extra:'ac-country', loadInit:P, loadMax:MAX,
  points:[
    'What if top search queries differ from one country to another?',
    'Build different tries for different countries.',
    'To improve response time, store the tries in CDNs, close to the users.',
    'Try it: pick where the user is, and serve from the origin or a CDN edge.',
  ],
  pros:['Suggestions fit local interests','Answers come from a nearby edge: one short round trip'],
  cons:['One trie per country to build and ship every week','A user abroad sees another country’s suggestions unless routed by account'],
  nodes:[n('us','person','Users in the US',0,0), n('eu','person','Users in Europe',0,140), n('asia','person','Users in Asia',0,280),
    n('cdn','cdn','CDN edges: one trie per country',300,140), api(620,140,`Origin: ${FLEET}, US`)],
  focus:['cdn'], edges:[e('us','cdn'), e('eu','cdn'), e('asia','cdn'), e('cdn','api','weekly tries')],
  kill:{ cdn:[false,'Requests go to the origin. Users far from the US wait a long round trip and exceed the 100 ms budget.'], api:API_KILL } },

{ id:'trending', name:'Trending queries', title:'Wrap up: trending (real-time) search queries', extra:'ac-trending', loadInit:P, loadMax:MAX,
  points:[
    'A news event breaks and a query suddenly becomes popular. The original design misses it, for two reasons.',
    'Offline workers are not scheduled to update the trie yet: they run weekly.',
    'Even when scheduled, building the trie takes too long.',
    'Real-time autocomplete is complicated and beyond the scope of the book. Three ideas:',
    'Reduce the working data set by sharding.',
    'Change the ranking model and assign more weight to recent search queries.',
    'Data may come as streams: generated continuously, so the data is never all available at once. Stream processing needs a different set of systems: Apache Hadoop MapReduce [6], Apache Spark Streaming [7], Apache Storm [8], Apache Kafka [9].',
    'Of these, Hadoop MapReduce processes batches, Spark Streaming and Storm process streams, and Kafka carries the stream between them.',
    'Try it: break a news story, and compare the weekly trie with a stream that weighs recent searches more.',
  ],
  pros:['Recent-weighted scores surface news within hours','The stream path runs beside the weekly build'],
  cons:['A second, real-time pipeline to run','Old favorites can drop out too quickly if the half-life is short'],
  nodes:[api(0,170), n('kafka','queue','Apache Kafka [9]: search stream',300,40), n('stream','worker','Spark Streaming [7] or Storm [8]: recent-weighted counts',600,40),
    n('cache','cache','Trie Cache',900,170), n('logs','log','Analytics Logs',300,300), n('batch','worker','Hadoop MapReduce [6]: weekly build',600,300)],
  focus:['stream'], edges:[e('api','kafka','search events'), e('kafka','stream'), e('stream','cache','trending top k'), e('api','logs'), e('logs','batch'), e('batch','cache','weekly trie'), e('api','cache','reads')],
  kill:{ api:API_KILL, stream:[false,'Trending queries stop appearing; the weekly trie keeps serving.'], kafka:[false,'Search events are not streamed; trending suggestions freeze until it returns.'] } },

{ id:'recap', name:'Autocomplete checklist', title:'A search autocomplete system on one page', extra:'ac-recap', loadInit:P, loadMax:MAX,
  ...fullDesign(),
  points:[
    'Requirements: prefix match at the start, top 5 by historical frequency, English lowercase, no spell check, 10M DAU, results within 100 ms, sorted, scalable, highly available.',
    'Estimate: 10M × 10 searches × 20 requests ÷ 86,400 ≈ 23,148 QPS (book ~24,000); peak ≈ 46,296 (book ~48,000); 0.4 GB of new data a day.',
    'High level: a data gathering service and a query service. SQL LIKE plus sort works only for small tables.',
    'Trie: root is the empty string, one node per prefix, frequency on query nodes. Basic top k is O(p) + O(c) + O(c log c).',
    'Optimizations: cap the prefix at 50 and cache the top 5 at every node, so a lookup is O(1). Space for time.',
    'Data gathering: Analytics Logs, Aggregators, Aggregated Data, Workers, Trie DB (document or key-value), Trie Cache, rebuilt weekly.',
    'Query service: load balancer, API servers, Trie Cache, Trie DB on a miss. AJAX, browser caching (private, max-age=3600) and data sampling.',
    'Trie operations: create from aggregated data; update weekly or node by node up to the root; delete through a filter layer and in the database.',
    'Storage: shard by first letter, then by second; balance with historical data and a shard map manager.',
    'Wrap up: Unicode nodes for other languages, a trie per country in CDNs, and streaming with recent-weighted ranking for trending queries.',
  ],
  pros:[], cons:[], focus:[], kill:FULL_KILL },
];
