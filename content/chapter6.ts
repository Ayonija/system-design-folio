import { n, e, type Stage, type N, type E, type Extra } from './types';
import { hash32, RING_SIZE } from '@/lib/model';

// Chapter 6: Design a key-value store. Points paraphrase the book in its order; examples and numbers are the book's own.
// Widget data is exported below and read by components/chapter6/sandbox.tsx. Every number in the sandbox comes from lib/model.ts (CH6).

// ---------- Widget data ----------

/** Book p.1, Table 6-1. */
export const TABLE_6_1: [string, string][] = [['145', 'john'], ['147', 'bob'], ['160', 'Julia']];

/** Book p.12, Figure 6-9: five writes, with the server that handled each. */
export const VC_STEPS: { label:string; node:string; server:string }[] = [
  { label:'1. A client writes D1. Sx handles it: D1([Sx, 1]).', node:'d1', server:'sx' },
  { label:'2. A client reads D1, updates it to D2 and writes it back through Sx. D2 descends from D1 and overwrites it: D2([Sx, 2]).', node:'d2', server:'sx' },
  { label:'3. A client reads D2, updates it to D3; Sy handles the write: D3([Sx, 2], [Sy, 1]).', node:'d3', server:'sy' },
  { label:'4. Another client reads D2, updates it to D4; Sz handles the write: D4([Sx, 2], [Sz, 1]).', node:'d4', server:'sz' },
  { label:'5. A client reads D3 and D4 and finds a conflict (D2 was changed by both Sy and Sz). It resolves it and writes back through Sx: D5([Sx, 3], [Sy, 1], [Sz, 1]).', node:'d5', server:'sx' },
];

/** Book p.11, Figures 6-7 and 6-8. */
export const CONFLICT_STEPS = [
  { label:'Figure 6-7: n1 and n2 hold the same original value. Server 1 and server 2 both run get("name") and receive "john".', n1:'john', n2:'john', edges:'get' },
  { label:'Figure 6-8: at the same time, server 1 puts "johnSanFrancisco" on n1 and server 2 puts "johnNewYork" on n2.', n1:'johnSanFrancisco', n2:'johnNewYork', edges:'put' },
  { label:'Two conflicting versions, v1 and v2. The original can be ignored (both edits were based on it), but nothing says which of v1 and v2 should win.', n1:'johnSanFrancisco (v1)', n2:'johnNewYork (v2)', edges:'sync' },
] as const;

/** Book p.18, Figure 6-18: what every node does. */
export const NODE_TASKS = ['Client API', 'Failure detection', 'Conflict resolution', 'Failure repair mechanism', 'Replication', 'Storage engine'];

/** Book p.22, Table 6-2, with the stage that covers each row. */
export const SUMMARY_6: { goal:string; technique:string; extra:Extra }[] = [
  { goal:'Ability to store big data', technique:'Use consistent hashing to spread the load across servers', extra:'kv-ring' },
  { goal:'High availability reads', technique:'Data replication; multi-data center setup', extra:'kv-replicas' },
  { goal:'Highly available writes', technique:'Versioning and conflict resolution with vector clocks', extra:'kv-vclock' },
  { goal:'Dataset partition', technique:'Consistent hashing', extra:'kv-ring' },
  { goal:'Incremental scalability', technique:'Consistent hashing', extra:'kv-ring' },
  { goal:'Heterogeneity', technique:'Consistent hashing', extra:'kv-ring' },
  { goal:'Tunable consistency', technique:'Quorum consensus', extra:'kv-quorum' },
  { goal:'Handling temporary failures', technique:'Sloppy quorum and hinted handoff', extra:'kv-sloppy' },
  { goal:'Handling permanent failures', technique:'Merkle tree', extra:'kv-merkle' },
  { goal:'Handling data center outage', technique:'Cross-data center replication', extra:'kv-multidc' },
];

/** Book p.16, Figure 6-13: keys 1–12; key 4 is absent on both servers, key 8 is missing on server 2. */
export const MERKLE_S1: (string|null)[] = ['v1','v2','v3',null,'v5','v6','v7','v8','v9','v10','v11','v12'];

// ---------- Graph building blocks ----------

/** Positions on a circle, clockwise from the top, like the book's hash ring figures. `turns` are fractions of a full circle. */
export const ringPos = (turn:number, r = 260, cx = 300, cy = 280) => ({ x: Math.round(cx + r * Math.sin(turn * 2 * Math.PI) - 60), y: Math.round(cy - r * Math.cos(turn * 2 * Math.PI) - 20) });
const ringOf = (prefix:string, count:number, kind = 'server', label = (k:number) => `${prefix}${k}`):N[] =>
  Array.from({ length: count }, (_, k) => { const p = ringPos(k / count); return n(`${prefix}${k}`, kind, label(k), p.x, p.y); });
/** Ring arcs: each server to the next one clockwise. */
export const ringEdges = (ids:string[]):E[] => ids.length < 2 ? [] : ids.map((id, k) => e(id, ids[(k + 1) % ids.length]));
const killAll = (ids:string[], text:(id:string) => string):Record<string,[boolean,string]> => Object.fromEntries(ids.map(id => [id, [false, text(id)]]));
export const sIds = (count:number, prefix = 's') => Array.from({ length: count }, (_, k) => `${prefix}${k}`);

/** Most servers the ring stages draw; widgets hide the ones beyond the current count. */
export const RING_MAX = 12;
/** Ring servers drawn at their real hash position (token 0 = hash of the name, as buildRing in lib/model.ts), so the canvas matches the computed ring. */
export const hashRingNodes = (count:number = RING_MAX):N[] => sIds(count).map(id => { const p = ringPos(hash32(id) / RING_SIZE); return n(id, 'server', id, p.x, p.y); });
/** Ring arcs between visible servers in hash order. */
export const hashRingEdges = (ids:string[]):E[] => ringEdges([...ids].sort((a, b) => hash32(a) - hash32(b)));
const ring8 = hashRingNodes(RING_MAX);
const ring8Edges = hashRingEdges(sIds(8));
/** Book Figure 6-16: one server's Merkle tree, root on the left, buckets on the right. Hash labels are filled in by the sandbox. */
const merkleSide = (s:string, label:string, y:number):N[] => [n(`srv${s}`,'server',label,0,y + 120), n(`root${s}`,'hash','Root',220,y + 120),
  n(`m${s}0`,'hash','Hash',420,y + 40), n(`m${s}1`,'hash','Hash',420,y + 200), ...[0,1,2,3].map(b => n(`b${s}${b}`,'hash',`Bucket ${b + 1}`,640,y + b * 80))];
const merkleEdges = (s:string):E[] => [e(`srv${s}`,`root${s}`), e(`root${s}`,`m${s}0`), e(`root${s}`,`m${s}1`), e(`m${s}0`,`b${s}0`), e(`m${s}0`,`b${s}1`), e(`m${s}1`,`b${s}2`), e(`m${s}1`,`b${s}3`)];
const replicaTrio = [n('c','user','Clients',-260,140), n('co','lb','Coordinator',0,140), n('n1','server','n1',260,20), n('n2','server','n2',260,140), n('n3','server','n3',260,260)];
const trioEdges = [e('c','co','get / put'), e('co','n1'), e('co','n2'), e('co','n3')];

export const stages: Stage[] = [
{ id:'kv', name:'Key-value pairs', title:'What a key-value store is', extra:'kv-pairs', loadMax:20000, loadInit:5000,
  points:[
    'A key-value store, or key-value database, is a non-relational database. Each unique identifier is stored as a key together with its value: a key-value pair.',
    'The key must be unique, and you reach the value only through its key.',
    'Keys can be plain text, such as "last_logged_in_at", or hashed values, such as 253DDEC4.',
    'Short keys work better for performance.',
    'The value can be a string, a list, an object and so on. Stores such as Amazon Dynamo, Memcached and Redis treat it as an opaque object.',
    'Table 6-1 holds three pairs: 145 → john, 147 → bob, 160 → Julia.',
    'The store you design supports two operations: put(key, value) inserts the value for a key, and get(key) returns it.',
    'Try them in the sandbox. One store node serves every request, so it is also the only thing that can fail.',
  ],
  pros:['A tiny API: put and get','Lookups by key are fast','Values are opaque, so any format fits'],
  cons:['You can only look data up by its key','Long keys waste memory on every pair','One node is a single point of failure'],
  nodes:[n('c','user','Clients',0,100), n('api','service','put(key, value) · get(key)',240,100), n('kv','server','Key-value store',490,100)],
  edges:[e('c','api'), e('api','kv','key → value')], focus:['kv'],
  kill:{ kv:[true,'The only store is down: every get and put fails. The rest of the chapter removes this single point of failure.'] } },

{ id:'scope', name:'Design scope', title:'Understand the problem and set the design scope', extra:'kv-size', loadMax:200000, loadInit:50000,
  points:[
    'There is no perfect design. Each one strikes its own balance between read speed, write speed and memory use.',
    'Another trade-off sits between consistency and availability.',
    'The store designed in this chapter has these characteristics:',
    'The size of a key-value pair is small: less than 10 KB.',
    'It can store big data.',
    'High availability: the system responds quickly, even during failures.',
    'High scalability: the system scales to support a large data set.',
    'Automatic scaling: servers are added and removed automatically based on traffic.',
    'Tunable consistency.',
    'Low latency.',
    'The sandbox turns these into numbers: move the sliders to size a cluster, then send the peak to the traffic slider.',
  ],
  pros:['Clear limits (under 10 KB per pair) keep the design simple','Sizing early shows whether storage or traffic drives the node count'],
  cons:['Every replica multiplies storage and write traffic','Availability and consistency pull against each other'],
  nodes:[n('c','user','Clients',0,160), n('co','lb','Coordinator (any node)',230,160), ...Array.from({ length: 12 }, (_, k) => n(`kv${k + 1}`,'server',`Node ${k + 1}`,480 + (k % 3) * 180,-80 + Math.floor(k / 3) * 110))],
  edges:[e('c','co'), ...Array.from({ length: 12 }, (_, k) => e('co',`kv${k + 1}`))],
  kill:{ co:[false,'Any node can coordinate, so clients send their requests to another node.'], ...killAll(Array.from({ length: 12 }, (_, k) => `kv${k + 1}`), () => 'Its replicas on other nodes keep serving its keys; the cluster loses one node of capacity.') } },

{ id:'single', name:'Single server', title:'A single-server key-value store', extra:'kv-single', loadMax:12000, loadInit:2000,
  points:[
    'A key-value store on a single server is easy to build.',
    'The intuitive approach: keep the pairs in a hash table, all in memory.',
    'Memory is fast, but everything may not fit: space is the constraint.',
    'Two optimizations fit more data on one server:',
    'Data compression.',
    'Keep only frequently used data in memory and the rest on disk.',
    'Even with both, a single server reaches its capacity very quickly. Big data needs a distributed key-value store.',
  ],
  pros:['Easy to build','Memory access is fast','Compression and hot/cold tiers stretch one machine'],
  cons:['Memory runs out as data grows','Disk reads for cold data are slow','Compression costs CPU on every read','One server: one failure loses everything'],
  nodes:[n('c','user','Clients',0,120), n('srv','server','One server: hash table',240,120), n('mem','memory','Memory (hot data)',500,30), n('disk','disk','Disk (cold data)',500,210)],
  edges:[e('c','srv','get / put'), e('srv','mem'), e('srv','disk')], focus:['mem'],
  kill:{ srv:[true,'The only server is down and every key is unreachable. A distributed store with replicas fixes this.'] } },

{ id:'cap', name:'CAP theorem', title:'Distributed key-value store and the CAP theorem', figure:'Figure 6-1, drawn as a triangle: each side is the pair of guarantees it keeps. The replica row is added for the sandbox.', extra:'kv-cap', loadMax:40000, loadInit:10000,
  points:[
    'A distributed key-value store, also called a distributed hash table, spreads key-value pairs across many servers.',
    'When designing a distributed system, you need to understand the CAP theorem: Consistency, Availability, Partition tolerance.',
    'The CAP theorem: a distributed system cannot provide more than two of these three guarantees at the same time.',
    'Consistency: all clients see the same data at the same time, whichever node they connect to.',
    'Availability: every client that requests data gets a response, even if some nodes are down.',
    'Partition tolerance: a partition is a communication break between two nodes. A partition-tolerant system keeps operating despite one.',
    'Figure 6-1: one property is sacrificed to support the other two.',
    'CP systems keep consistency and partition tolerance and sacrifice availability.',
    'AP systems keep availability and partition tolerance and sacrifice consistency.',
    'CA systems keep consistency and availability and sacrifice partition tolerance. Network failure is unavoidable, so a distributed system must tolerate partitions: a CA system cannot exist in real-world applications.',
    'Pick two in the sandbox, then cut off n3 to see what your choice means.',
  ],
  pros:['CP: clients never see out-of-date data','AP: the system always answers'],
  cons:['CP: the system turns requests away during a partition','AP: reads may return stale data','CA: impossible once the network can fail'],
  nodes:[n('C','shield','Consistency',260,-40), n('A','gauge','Availability',0,160), n('P','graph','Partition tolerance',520,160),
    n('n1','server','Replica n1',0,360), n('n2','server','Replica n2',260,360), n('n3','server','Replica n3',520,360)],
  edges:[e('C','A','CA'), e('C','P','CP'), e('A','P','AP'), e('n1','n2','replicate'), e('n2','n3','replicate')],
  kill:{ n3:[false,'n3 is cut off from n1 and n2: a network partition. What happens next depends on the two guarantees you picked.'] } },

{ id:'partition', name:'CP or AP', title:'When a partition happens: choose consistency or availability', extra:'kv-partition', loadMax:40000, loadInit:10000,
  points:[
    'In distributed systems data is usually replicated several times. Here it lives on three replicas: n1, n2 and n3 (Figure 6-2; the canvas adds the clients).',
    'Ideal situation: network partitions never occur. Data written to n1 is copied to n2 and n3 automatically, and you get both consistency and availability.',
    'Real-world systems: partitions cannot be avoided, and when one occurs you must choose between consistency and availability.',
    'Figure 6-3 (kill n3 to draw it): n3 goes down and cannot talk to n1 and n2. Writes to n1 or n2 cannot reach n3. Data written to n3 but not yet copied leaves n1 and n2 stale.',
    'Choose consistency (CP): block every write to n1 and n2 so the three servers never disagree. The system becomes unavailable.',
    'Bank systems usually need very high consistency: showing the latest balance is crucial. During a partition a bank returns an error until the inconsistency is resolved.',
    'Choose availability (AP): keep accepting reads, even if they may return stale data. n1 and n2 keep accepting writes, and the data syncs to n3 when the partition heals.',
    'Choosing the CAP guarantees that fit your use case is an important step. Discuss it with your interviewer and design accordingly.',
  ],
  pros:['CP: no stale balances, which suits banks','AP: writes and reads keep working','AP: data syncs once the partition heals'],
  cons:['CP: errors until the partition is resolved','AP: some reads return stale data','AP: conflicting writes must be reconciled later'],
  nodes:[n('c','user','Clients',-280,120), n('n1','server','n1',0,0), n('n2','server','n2',0,240), n('n3','server','n3',300,120)],
  edges:[e('c','n1'), e('c','n2'), e('n1','n3','replicate'), e('n2','n3','replicate'), e('n1','n2','replicate')], focus:['n3'],
  kill:{ n1:[false,'n1 is unreachable.'], n2:[false,'n2 is unreachable.'], n3:[false,'n3 is cut off: the partition of Figure 6-3.'] } },

{ id:'ring', name:'Data partition', title:'Data partition with consistent hashing', extra:'kv-ring', loadMax:100000, loadInit:30000,
  points:[
    'The rest of the chapter builds the store from these core components: data partition, data replication, consistency, inconsistency resolution, handling failures, the system architecture, the write path and the read path.',
    'The design is largely based on three popular systems: Dynamo, Cassandra and BigTable.',
    'Large data sets do not fit on one server. Split the data into smaller partitions and store them on several servers.',
    'Two challenges: spread data evenly across servers, and move as little data as possible when nodes are added or removed.',
    'Consistent hashing (chapter 5) solves both. First, servers are placed on a hash ring: Figure 6-4 has eight, s0 to s7.',
    'Next, a key is hashed onto the same ring and stored on the first server found moving clockwise. In the book’s figure, key0 is stored on s1.',
    'Automatic scaling: servers can be added and removed automatically depending on the load.',
    'Heterogeneity: a server’s number of virtual nodes is proportional to its capacity. Bigger servers get more virtual nodes.',
    'The canvas redraws Figure 6-4 with real hashes, so the servers sit in a different order than in the book and with the default settings key0 lands on s7, not s1. The rule is the same: first server clockwise. Change servers and virtual nodes and watch the load share.',
  ],
  pros:['Adding or removing a server moves only about 1/n of keys','Virtual nodes even out the load','Bigger servers take more virtual nodes (heterogeneity)','Servers join and leave automatically'],
  cons:['With few virtual nodes some servers own far more of the ring','The busiest server caps the whole ring','More virtual nodes mean more ring metadata'],
  nodes:[...ring8, n('key','key','key0',260,240)], edges:[...ring8Edges],
  kill:killAll(sIds(12), id => `${id} leaves the ring. Only its keys move, to the next server clockwise.`) },

{ id:'replicas', name:'Replication', title:'Data replication', extra:'kv-replicas', loadMax:100000, loadInit:30000,
  points:[
    'For high availability and reliability, data is replicated asynchronously over N servers. N is configurable.',
    'Choosing the N servers: map the key to its position on the ring, walk clockwise, and take the first N servers.',
    'Figure 6-5 (N = 3): in the book, key0 is replicated on s1, s2 and s3. On the canvas’s computed ring (one virtual node per server) the same walk picks s7, s6 and s4.',
    'With virtual nodes, the first N nodes on the ring may belong to fewer than N physical servers. To avoid this, the walk only picks unique servers.',
    'Nodes in the same data center often fail together: power outages, network issues, natural disasters.',
    'For better reliability, place replicas in distinct data centers connected by high-speed networks.',
  ],
  pros:['Reads survive failed replicas','Copies in distinct data centers survive a data center failure','N can be tuned per use case'],
  cons:['Each put is stored N times (N× storage and write traffic)','Asynchronous copies can briefly disagree','Cross-data center links add cost'],
  nodes:[...ring8, n('key','key','key0',260,240)], edges:[...ring8Edges],
  kill:killAll(sIds(RING_MAX), id => `${id} is down. Keys it replicates are still served by their other replicas.`) },

{ id:'quorum', name:'Quorum', title:'Consistency with quorum consensus', extra:'kv-quorum', loadMax:60000, loadInit:20000,
  points:[
    'Replicas must be kept in sync. Quorum consensus can guarantee consistency for both reads and writes.',
    'N = the number of replicas.',
    'W = the write quorum. A write succeeds once W replicas acknowledge it.',
    'R = the read quorum. A read succeeds once at least R replicas respond.',
    'Figure 6-6 (N = 3): the data is on s0, s1 and s2. W = 1 does not mean it is written to one server: the coordinator needs just one acknowledgement. If s1 acknowledges first, it stops waiting for s0 and s2.',
    'A coordinator is a proxy between the client and the nodes.',
    'W, R and N trade latency against consistency. With W = 1 or R = 1 an operation returns quickly. With W or R > 1 you get better consistency, but the coordinator waits for the slowest replica in the quorum.',
    'If W + R > N, strong consistency is guaranteed: at least one node is in both quorums and has the latest data.',
    'R = 1 and W = N: optimized for fast reads.',
    'W = 1 and R = N: optimized for fast writes.',
    'W + R > N: strong consistency (usually N = 3, W = R = 2).',
    'W + R ≤ N: strong consistency is not guaranteed.',
    'Tune W, R and N to reach the level of consistency you need.',
  ],
  pros:['Consistency is tunable per use case','W + R > N guarantees an overlapping node','Small W or R gives fast operations'],
  cons:['Larger W or R waits for the slowest replica','W + R ≤ N can return stale data','Strict quorums fail when too few replicas are up'],
  nodes:[n('c','user','Client',-260,140), n('co','lb','Coordinator',0,140), n('s0','server','s0',300,-80), n('s1','server','s1',380,60), n('s2','server','s2',380,200), n('s3','server','s3',300,340), n('s4','server','s4',160,420)],
  edges:[e('c','co'), ...sIds(5).map(id => e('co', id, 'put(key1, val1)'))], focus:['co'],
  kill:killAll(sIds(5), id => `${id} does not answer. The quorum succeeds only if enough other replicas do.`) },

{ id:'models', name:'Consistency models', title:'Consistency models', extra:'kv-models', loadMax:40000, loadInit:12000,
  points:[
    'A consistency model defines how consistent the data is. There is a wide spectrum of them:',
    'Strong consistency: every read returns the result of the latest write. A client never sees out-of-date data.',
    'Weak consistency: later reads may not see the latest value.',
    'Eventual consistency: a specific form of weak consistency. Given enough time, every update propagates and all replicas agree.',
    'Strong consistency is usually achieved by stopping a replica from accepting new reads and writes until every replica has agreed on the current write.',
    'That is not ideal for highly available systems: it can block new operations.',
    'Dynamo and Cassandra adopt eventual consistency, the model recommended for this store.',
    'With concurrent writes, eventual consistency lets inconsistent values into the system and makes the client reconcile them on read. Versioning, next, explains how.',
  ],
  pros:['Strong: never out-of-date','Eventual: writes stay available and fast','Eventual: replicas always converge given time'],
  cons:['Strong: blocks operations until every replica agrees','Weak and eventual: reads can be stale for a while','Eventual: clients must reconcile conflicting values'],
  nodes:replicaTrio, edges:trioEdges, focus:['n1','n2','n3'],
  kill:killAll(['n1','n2','n3'], id => `${id} is down.`) },

{ id:'conflict', name:'Conflicts', title:'Inconsistency resolution: how conflicts happen', extra:'kv-conflict', loadMax:60000, loadInit:20000,
  points:[
    'Replication gives high availability but causes inconsistencies among replicas.',
    'Versioning and vector clocks solve these problems. Versioning treats each change as a new, immutable version of the data.',
    'Figure 6-7: replicas n1 and n2 hold the same original value. Server 1 and server 2 both get("name") and receive "john".',
    'Figure 6-8: server 1 changes the name to "johnSanFrancisco" and server 2 to "johnNewYork", at the same time.',
    'Now there are two conflicting versions, v1 and v2.',
    'The original can be ignored because both changes were based on it. But there is no clear way to choose between v1 and v2.',
    'You need a versioning system that can detect conflicts and reconcile them. A vector clock is the common technique.',
  ],
  pros:['Both writes are accepted: high availability','Immutable versions keep every change'],
  cons:['Concurrent writes leave replicas disagreeing','Without versioning there is no way to tell which value is newer'],
  nodes:[n('sv1','server','Server 1',0,0), n('sv2','server','Server 2',0,240), n('n1','db','n1 · name: john',320,0), n('n2','db','n2 · name: john',320,240)],
  edges:[e('sv1','n1','get("name")'), e('sv2','n2','get("name")'), e('n1','n2','replicate')],
  kill:{ n1:[false,'n1 is down: server 1 writes through n2 instead, and the versions meet there.'], n2:[false,'n2 is down: server 2 writes through n1 instead, and the versions meet there.'] } },

{ id:'vclock', name:'Vector clocks', title:'Vector clocks', figure:'Figure 6-9: versions D1 to D5 and the servers that handled each write', extra:'kv-vclock', loadMax:60000, loadInit:20000,
  points:[
    'A vector clock is a set of [server, version] pairs attached to a data item. It tells whether one version precedes, succeeds or conflicts with another.',
    'Written D([S1, v1], [S2, v2], …, [Sn, vn]): D is the data item, v1 a version counter, S1 a server number.',
    'When D is written to server Si: increment vi if [Si, vi] exists; otherwise create the entry [Si, 1].',
    'Figure 6-9 walks five writes from D1 to D5. Step through them in the sandbox.',
    'X is an ancestor of Y (no conflict) if every counter in Y is greater than or equal to the matching one in X. D([s0, 1], [s1, 1]) is an ancestor of D([s0, 1], [s1, 2]).',
    'X and Y are siblings (a conflict) if each has a counter smaller than the other’s. D([s0, 1], [s1, 2]) and D([s0, 2], [s1, 1]) conflict.',
    'Downside one: vector clocks add complexity to the client, which must implement conflict resolution.',
    'Downside two: the [server: version] pairs can grow quickly. Set a length threshold and drop the oldest pairs past it.',
    'Truncation can make reconciliation inefficient, because the descendant relationship can no longer be determined accurately. The Dynamo paper reports Amazon has not hit this in production, so it is probably acceptable for most companies.',
  ],
  pros:['Detects conflicts precisely','Writes stay available during conflicts','Lets the client merge both sides'],
  cons:['Clients must implement conflict resolution','Clocks grow with every server that writes','Truncating clocks can hide ancestry'],
  nodes:[n('d1','clock','D1([Sx, 1])',0,150), n('d2','clock','D2([Sx, 2])',230,150), n('d3','clock','D3([Sx, 2], [Sy, 1])',470,30), n('d4','clock','D4([Sx, 2], [Sz, 1])',470,270), n('d5','clock','D5([Sx, 3], [Sy, 1], [Sz, 1])',730,150),
    n('sx','server','Server Sx',120,420), n('sy','server','Server Sy',360,420), n('sz','server','Server Sz',600,420)],
  edges:[e('d1','d2','2 · Sx'), e('d2','d3','3 · Sy'), e('d2','d4','4 · Sz'), e('d3','d5'), e('d4','d5','5 · reconciled, Sx')],
  kill:{ sx:[false,'Sx is down: another server handles its writes and gets its own entry in the clock.'], sy:[false,'Sy is down: another server handles the write instead.'], sz:[false,'Sz is down: another server handles the write instead.'] } },

{ id:'gossip', name:'Failure detection', title:'Handling failures: detection with gossip', extra:'kv-gossip', loadMax:60000, loadInit:20000,
  points:[
    'At scale, failures are not only inevitable but common. First detect them, then resolve them.',
    'One server saying another is down is not enough. Usually at least two independent sources are needed to mark a server down.',
    'Figure 6-10 (not drawn; the chart’s all-to-all line counts its messages): all-to-all multicasting is straightforward but inefficient with many servers.',
    'Better: a decentralized method such as the gossip protocol.',
    'Each node keeps a membership list of member IDs and heartbeat counters.',
    'Each node periodically increments its own heartbeat counter.',
    'Each node periodically sends heartbeats to a set of random nodes, which pass them on to another set.',
    'When nodes receive heartbeats, they update their membership list to the latest information.',
    'If a heartbeat has not increased for more than a predefined period, the member is considered offline.',
    'Figure 6-11 (on the canvas): s0 notices that s2’s counter (member 2) has not increased for a long time. It gossips s2’s info to random nodes; once others confirm, s2 is marked down and the news spreads.',
    'Kill s2, then advance the clock in the sandbox.',
  ],
  pros:['Decentralized: no single detector to fail','Messages grow with nodes × fanout, not nodes²','Two sources must agree before a node is marked down'],
  cons:['Detection takes a timeout plus gossip rounds','A slow node can look dead for a while'],
  nodes:ringOf('s', 6), edges:[e('s0','s1'), e('s0','s3'), e('s3','s4'), e('s3','s5')],
  kill:{ ...killAll(sIds(6), id => `${id} stops sending heartbeats. Its counter freezes; the others notice after the timeout.`), s0:[false,'s0 stops sending heartbeats. The other nodes keep gossiping and detect it the same way.'] } },

{ id:'sloppy', name:'Temporary failures', title:'Temporary failures: sloppy quorum and hinted handoff', extra:'kv-sloppy', loadMax:60000, loadInit:20000,
  points:[
    'Once gossip detects a failure, the system must stay available.',
    'With a strict quorum, reads and writes can be blocked, as the quorum section showed.',
    'Sloppy quorum improves availability. Instead of enforcing the quorum, the system picks the first W healthy servers for writes and the first R healthy servers for reads on the ring. Offline servers are ignored.',
    'If a server is unavailable because of a network or server failure, another server handles its requests temporarily.',
    'When the server comes back, the changes are pushed back to it for consistency. This is hinted handoff.',
    'Figure 6-12: s2 is unavailable, so s3 handles its reads and writes. When s2 is back, s3 hands the data back.',
  ],
  pros:['Writes keep succeeding while replicas are down','No data lost: hints are handed back','Higher availability than a strict quorum'],
  cons:['A read quorum may not overlap the write quorum (stale reads)','Stand-in nodes store extra hinted data','Handoff traffic when the node returns'],
  nodes:[n('co','lb','Coordinator',0,200), n('s0','server','s0',300,20), n('s1','server','s1',420,200), n('s2','server','s2',300,380), n('s3','server','s3',40,420)],
  edges:[e('co','s0','put(key1, val1)'), e('co','s1','put(key1, val1)'), e('co','s2','put(key1, val1)')], focus:['s2'],
  kill:killAll(['s0','s1','s2','s3'], id => `${id} is unavailable.`) },

{ id:'merkle', name:'Permanent failures', title:'Permanent failures: anti-entropy with Merkle trees', extra:'kv-merkle', loadMax:60000, loadInit:20000,
  points:[
    'Hinted handoff covers temporary failures. If a replica is permanently unavailable, an anti-entropy protocol keeps replicas in sync.',
    'Anti-entropy compares each piece of data on the replicas and updates each one to the newest version.',
    'A Merkle tree detects inconsistencies and minimizes the data transferred.',
    'From Wikipedia: “A hash tree or Merkle tree is a tree in which every non-leaf node is labeled with the hash of the labels or values (in case of leaves) of its child nodes. Hash trees allow efficient and secure verification of the contents of large data structures.”',
    'Building one for key space 1 to 12:',
    'Step 1: divide the key space into buckets (4 here). A bucket is the root-level node, which keeps the tree’s depth limited.',
    'Step 2: hash each key in a bucket with a uniform hashing method.',
    'Step 3: create a single hash node per bucket.',
    'Step 4: build the tree up to the root by hashing the children.',
    'To compare two trees, compare the root hashes. If they match, both servers hold the same data. If not, compare the left child hashes, then the right, and keep going to find the out-of-sync buckets. Sync only those.',
    'The data to sync is proportional to the differences between the replicas, not to the data they hold.',
    'Real systems use big buckets: one million buckets for one billion keys means 1,000 keys per bucket.',
  ],
  pros:['Syncs only buckets that differ','A matching root proves the replicas are equal','Comparison cost grows with tree depth, not data size'],
  cons:['Trees must be rebuilt as data changes','A whole bucket moves even if one key differs'],
  nodes:[...merkleSide('A', 'Server 1', 0), ...merkleSide('B', 'Server 2', 380)], edges:[...merkleEdges('A'), ...merkleEdges('B'), e('srvA','srvB','anti-entropy')],
  kill:{ srvB:[false,'Server 2 is lost for good. A replacement starts empty: every bucket differs and is copied from server 1, then Merkle repair keeps it in sync.'] } },

{ id:'multidc', name:'Data center outage', title:'Handling a data center outage', extra:'kv-multidc', loadMax:150000, loadInit:40000,
  points:[
    'A data center can go down: power outage, network outage, natural disaster.',
    'To survive a data center outage, replicate data across multiple data centers.',
    'Even if one data center is completely offline, users still reach their data through the others.',
  ],
  pros:['Survives the loss of a whole data center','Users can be served from a nearby data center'],
  cons:['Cross-data center links are slow (about 150 ms round trip)','Synchronous cross-data center writes are slow; asynchronous ones lag','Every data center stores a full copy'],
  nodes:[n('u','user','Users',0,140), n('dc1','dc','Data center 1',300,0), n('dc2','dc','Data center 2',300,140), n('dc3','dc','Data center 3',300,280)],
  edges:[e('u','dc1'), e('u','dc2'), e('u','dc3'), e('dc1','dc2','replicate'), e('dc2','dc3','replicate')],
  kill:killAll(['dc1','dc2','dc3'], id => `Data center ${id.slice(2)} is offline. Users are served by the remaining data centers.`) },

{ id:'arch', name:'Architecture', title:'System architecture', extra:'kv-nodes', loadMax:60000, loadInit:20000,
  points:[
    'Figure 6-17 puts the techniques together.',
    'Clients talk to the store through simple APIs: get(key) and put(key, value).',
    'A coordinator is a node that acts as a proxy between the client and the store.',
    'Nodes are distributed on a ring using consistent hashing.',
    'The system is completely decentralized, so adding and moving nodes can be automatic.',
    'Data is replicated on multiple nodes.',
    'There is no single point of failure: every node has the same set of responsibilities.',
    'Figure 6-18: each node runs the client API, failure detection, conflict resolution, a failure repair mechanism, replication and a storage engine, among other tasks.',
    'Pick a coordinator in the sandbox, or kill one: the client simply uses another node.',
  ],
  pros:['No single point of failure','Any node can coordinate','Nodes can be added or moved automatically'],
  cons:['Every node runs every subsystem: more complex nodes','Coordination adds a network hop'],
  nodes:[n('c','user','Client',-300,260), ...ringOf('n', 8)], edges:[e('c','n6','read / write'), e('n6','n0'), e('n6','n1'), e('n6','n2')], focus:['n0','n1','n2'],
  kill:killAll(sIds(8, 'n'), id => `${id} is down. Another node takes over its role; its keys are served by the other replicas.`) },

{ id:'write', name:'Write path', title:'Write path', extra:'kv-write', loadMax:20000, loadInit:5000,
  points:[
    'Figure 6-19: what happens once a write reaches a node. The write and read paths are based mainly on Cassandra’s architecture.',
    '1. The write request is persisted to a commit log file.',
    '2. The data is saved in the memory cache.',
    '3. When the memory cache is full or reaches a predefined threshold, the data is flushed to an SSTable on disk.',
    'A sorted-string table (SSTable) is a sorted list of <key, value> pairs.',
    'Both disk writes are sequential appends. Compare an in-place update, which seeks first, in the sandbox.',
  ],
  pros:['Appends are sequential, so writes are fast','The commit log makes writes durable before they are acknowledged','Flushes write large sorted batches'],
  cons:['Data is written twice: log and SSTable','SSTables pile up and must be read and merged','A full memory cache forces a flush'],
  nodes:[n('c','user','Client',0,100), n('srv','server','Server (storage engine)',220,100), n('log','disk','Commit log',480,220), n('mem','memory','Memory cache',480,0), n('sst','disk','SSTables',760,220)],
  edges:[e('c','srv','write'), e('srv','log','1 · append'), e('srv','mem','2 · insert'), e('mem','sst','3 · flush')], focus:['log'],
  kill:{ mem:[false,'The node crashed and lost its memory cache. On restart it replays the commit log, so no acknowledged write is lost.'],
    log:[true,'The commit log disk failed. The node cannot make writes durable, so it refuses them; replicas on other nodes must take the writes.'],
    sst:[false,'The SSTable disk failed. Flushed data on this node is gone: it is a permanent failure, and anti-entropy rebuilds it from the replicas.'] } },

{ id:'read', name:'Read path', title:'Read path', extra:'kv-read', loadMax:4000, loadInit:600,
  points:[
    'Figure 6-20: when a read reaches a node, it first checks the memory cache. If the data is there, it goes straight back to the client.',
    'If the data is not in memory, it comes from disk. You need an efficient way to find which SSTable holds the key: a Bloom filter is the common answer.',
    'Figure 6-21, when the data is not in memory:',
    '1. The system checks whether the data is in memory. If not, go to step 2.',
    '2. The system checks the Bloom filter.',
    '3. The Bloom filter tells which SSTables might contain the key.',
    '4. The SSTables return the result.',
    '5. The result is returned to the client.',
    'Switch the trace between a memory hit and a miss to draw Figure 6-20 or Figure 6-21.',
    'A Bloom filter can say “maybe” for a key it does not hold (a false positive), but never “no” for a key it holds.',
  ],
  pros:['Memory hits skip the disk entirely','A Bloom filter skips SSTables that cannot hold the key','Filters are small: about 10 bits per key'],
  cons:['Misses cost disk seeks','False positives still cost a wasted disk read','More SSTables mean more lookups'],
  nodes:[n('c','user','Client',0,100), n('srv','server','Server (storage engine)',220,100), n('mem','memory','Memory cache',480,0), n('bf','filter','Bloom filter',480,220), n('sst','disk','SSTables',740,220), n('res','doc','Result data',1000,100)],
  edges:[e('c','srv','read request'), e('srv','mem','1 · check'), e('mem','bf','2 · miss'), e('bf','sst','3 · might contain'), e('sst','res','4'), e('res','c','5 · return')], focus:['bf'],
  kill:{ mem:[false,'The memory cache is gone: every read goes to disk, so latency rises and capacity falls.'],
    bf:[false,'No Bloom filter: every SSTable must be searched for each miss.'],
    sst:[true,'The SSTable disk is gone. Reads of flushed data fail on this node; other replicas must serve them.'] } },

{ id:'summary', name:'Summary', title:'Summary: goals and techniques', extra:'kv-summary', loadMax:60000, loadInit:20000,
  points:[
    'Store big data: consistent hashing spreads the load across servers.',
    'Highly available reads: data replication and a multi-data center setup.',
    'Highly available writes: versioning and conflict resolution with vector clocks.',
    'Dataset partition, incremental scalability and heterogeneity: consistent hashing.',
    'Tunable consistency: quorum consensus.',
    'Temporary failures: sloppy quorum and hinted handoff.',
    'Permanent failures: Merkle trees.',
    'Data center outage: cross-data center replication.',
    'Every node runs the same code, with a commit log, memory cache and SSTables on the write path and Bloom filters on the read path.',
    'Click a row in the sandbox to revisit its stage.',
  ],
  pros:[], cons:[],
  nodes:[n('c','user','Client',-300,260), ...ringOf('n', 8)], edges:[e('c','n6','get / put'), e('n6','n0'), e('n6','n1'), e('n6','n2')], focus:['n6'],
  kill:killAll(sIds(8, 'n'), id => `${id} is down. Sloppy quorum and hinted handoff keep writes flowing; anti-entropy repairs it if it never returns.`) },
];
