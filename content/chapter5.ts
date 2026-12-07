import { n, e, RING_PX, type Stage, type N, type E } from './types';
import { CH5, sortRing, ownerOf, sampleKeys, fmtInt, type RingPoint } from '@/lib/model';

// Chapter 5: Design consistent hashing. Points follow the book's order; examples and numbers are the book's own.
// Figure geometry and the failure-note builder are exported for components/chapter5/sandbox.tsx.

// ---------- Book figures as ring positions ----------
// Positions are read off the book's figures (degrees clockwise from x0 at the top). Only their order matters to the lookups,
// and every assignment the book states (key0 → server 0, key1 → server 2 after s1 leaves, …) holds for them.

const deg = (d:number) => d / 360;
export type FigKey = { label:string; at:number };
export type Figure = { points:RingPoint[]; keys:FigKey[] };
const P = (label:string, d:number, server = label):RingPoint => ({ label, server, at:deg(d) });
const K = (label:string, d:number):FigKey => ({ label, at:deg(d) });

/** Figures 5-5 to 5-9, 5-14 and 5-15: four servers, four keys. */
export const FIG_BASIC: Figure = { points:sortRing([P('s0',45), P('s1',135), P('s2',225), P('s3',315)]), keys:[K('k0',355), K('k1',95), K('k2',190), K('k3',275)] };
/** Figure 5-8: server 4 lands between key0 and server 0. */
export const S4 = P('s4', 20);
/** Figure 5-11: servers bunched together, keys spread out. */
export const FIG_SKEW: Figure = { points:sortRing([P('s0',15), P('s1',25), P('s2',330), P('s3',345)]), keys:[K('k0',5), K('k1',160), K('k2',200), K('k3',210), K('k4',222)] };
/** Figures 5-12 and 5-13: two servers with three virtual nodes each. */
export const FIG_VNODES: Figure = { points:sortRing([P('s1_0',40,'s1'), P('s0_0',70,'s0'), P('s1_1',125,'s1'), P('s0_1',180,'s0'), P('s1_2',235,'s1'), P('s0_2',320,'s0')]), keys:[K('k0',105)] };

// ---------- Names and failure notes ----------

export const serverLabel = (id:string) => `Server ${id.replace(/^s/, '')}`;
const lower = (id:string) => `server ${id.replace(/^s/, '')}`;
export const keyName = (label:string) => label.replace(/^k/, 'key');
export const list = (xs:string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

/** What happens when server `id` leaves `ring`. Keys: the figure's keys, or null to count CH5.sampleKeys sampled keys. */
export function killNote(ring:RingPoint[], id:string, keys:FigKey[]|null):[boolean, string] {
  const after = ring.filter(p => p.server !== id);
  if (!after.length) return [true, `${serverLabel(id)} was the last server on the ring, so every lookup fails. Restore it to serve keys again.`];
  const heirs = [...new Set(ring.filter(p => p.server === id).map(p => ownerOf(after, p.at)!))].sort().map(lower);
  const next = `the next ${heirs.length > 1 ? 'servers' : 'server'} clockwise`;
  if (keys) {
    const moved = keys.filter(k => ownerOf(ring, k.at) === id).map(k => keyName(k.label));
    return [false, moved.length
      ? `${serverLabel(id)} leaves the ring. Only ${list(moved)} ${moved.length === 1 ? 'moves' : 'move'} to ${list(heirs)}, ${next}; every other key stays put.`
      : `${serverLabel(id)} leaves the ring. It held none of the keys shown, so no key moves; its partition passes to ${list(heirs)}.`];
  }
  const c = sampleKeys().filter(k => ownerOf(ring, k.at) === id).length;
  return [false, `${serverLabel(id)} leaves the ring. Its ${fmtInt(c)} of ${fmtInt(CH5.sampleKeys)} sampled keys (${Math.round(c / CH5.sampleKeys * 100)}%) move to ${list(heirs)}, ${next}; every other key stays put.`];
}
const kills = (ids:string[], f:Figure) => Object.fromEntries(ids.map(id => [id, killNote(f.points, id, f.keys)]));

// ---------- Canvas layouts ----------

/** Ring node at (200, 0); its centre is at y = RING_PX / 2. Servers stack in a column to its right. */
const MID = RING_PX / 2;
const column = (ids:string[], x = 780) => { const gap = ids.length > 6 ? 56 : 80;
  return ids.map((id, i) => n(id, 'server', serverLabel(id), x, MID - 19 + (i - (ids.length - 1) / 2) * gap)); };
const sIds = (k:number) => Array.from({ length: k }, (_, i) => `s${i}`);
function ringLayout(ids:string[]): { nodes:N[]; edges:E[] } {
  return { nodes:[n('u','user','Cache clients',0,MID - 19), n('ring','ring','Hash ring',200,0), ...column(ids)],
    edges:[e('u','ring','hash(key)'), ...ids.map(id => e('ring', id))] };
}
const R4 = ringLayout(sIds(4)), R5 = ringLayout(sIds(5)), R2 = ringLayout(sIds(2)), R10 = ringLayout(sIds(CH5.sampleServers));

/** Modulo hashing (Figures 5-1 and 5-2): no ring, an index computed from N. */
const modNodes = (db:boolean):N[] => [n('u','user','Cache clients',0,140), n('h','hash','hash(key) % N',210,140), ...column(sIds(4), 450).map(x => ({ ...x, y:x.y - 20 })),
  ...(db ? [n('db','db','Database (on cache miss)',690,140)] : [])];
const modEdges = (db:boolean):E[] => [e('u','h'), ...sIds(4).map(id => e('h', id)), ...(db ? sIds(4).map(id => e(id, 'db')) : [])];


// ---------- Stages ----------

export const stages: Stage[] = [
{ id:'modulo', name:'Modulo hashing', title:'Spread keys with hash(key) % N', figure:'Figure 5-1: keys spread over four servers by hash(key) % 4', extra:'ch-modulo', loadMax:6000, loadInit:1500,
  points:['Horizontal scaling only works if requests and data spread evenly across servers. Consistent hashing is a common way to do that; first, the problem it solves.',
    'With N cache servers, a common way to balance load is serverIndex = hash(key) % N, where N is the size of the server pool.',
    'Table 5-1: 4 servers and 8 string keys with their hashes.',
    'To find a key’s server, take hash(key) % 4. hash(key0) % 4 = 1, so a client contacts server 1 to fetch key0.',
    'Figure 5-1: server 0 holds key1 and key3, server 1 holds key0 and key4, server 2 holds key2 and key6, server 3 holds key5 and key7.',
    'This works well while the pool size is fixed and the data is evenly distributed. Pick a row or hash your own key in the sandbox.'],
  pros:['Simple: one hash and one modulo per lookup','Even spread while N is fixed and keys are uniform','Nothing to store: no table or ring'],
  cons:['Every key’s server depends on N','A dead server’s keys fail until N changes','Changing N moves most keys (next stage)'],
  nodes:modNodes(false), edges:modEdges(false),
  kill:Object.fromEntries(sIds(4).map(id => [id, [false, `${serverLabel(id)} is offline but N is still 4, so requests for its keys fail. Shrinking N to 3 would fix them and break most other keys; see the next stage.`]])) },

{ id:'rehash', name:'Rehashing problem', title:'The rehashing problem', figure:'Figure 5-1: before the change. Kill server 1 to redraw Figure 5-2', extra:'ch-rehash', loadMax:6000, loadInit:1500,
  points:['Problems arise when servers are added or removed.',
    'If server 1 goes offline, the pool shrinks to 3. Each key’s hash is unchanged, but hash % 3 gives different server indexes (Table 5-2).',
    'Figure 5-2 (kill server 1 to draw it): most keys are redistributed, not just the ones that were on server 1. Here 5 of 8 keys move: key0, key3, key4, key5 and key7.',
    'Clients now look for most keys on the wrong servers. The result is a storm of cache misses, and every miss falls through to the database.',
    'At scale the same thing happens: going from 4 servers to 3 remaps about 75% of keys, against about 25% with consistent hashing (chart).',
    'Consistent hashing is an effective technique to mitigate this problem.'],
  pros:['Lookups stay simple after the change: hash % 3'],
  cons:['Most keys remap, not just server 1’s','A cache-miss storm hits the database','Adding a server is just as disruptive'],
  nodes:modNodes(true), edges:modEdges(true),
  kill:Object.fromEntries(sIds(4).map(id => [id, [false, `${serverLabel(id)} is offline and the pool shrinks to 3: hash % 3 remaps most keys, and each remapped key misses and falls through to the database.`]])) },

{ id:'ring', name:'Hash ring', title:'Hash space and hash ring', figure:'Figures 5-4 and 5-5: the hash ring, where xn meets x0, with four servers', extra:'ch-ring', loadMax:6000, loadInit:1500,
  points:['Wikipedia’s definition: when a hash table is resized and consistent hashing is used, only k/n keys need to be remapped on average, where k is the number of keys and n the number of slots. Most traditional hash tables remap nearly all keys.',
    'Take SHA-1 as the hash function f. Its output runs from x0 = 0 to xn = 2^160 − 1; every other hash value falls in between (Figure 5-3).',
    'Join both ends and the hash space becomes a ring (Figure 5-4).',
    'Using the same f, map each server onto the ring by hashing its IP address or name (Figure 5-5).',
    'Hash any text in the sandbox to see where it lands. The ring places points by the first 32 bits of the real SHA-1 value.',
    'Switch to hashed positions: four hashed names rarely split the ring evenly, a problem this chapter returns to.'],
  pros:['A server’s position does not depend on how many servers there are','Same input, same position, on every client'],
  cons:['Few servers rarely split the ring evenly'],
  ...R4, kill:kills(sIds(4), { points:FIG_BASIC.points, keys:[] }) },

{ id:'lookup', name:'Server lookup', title:'Hash keys and look up their server', figure:'Figures 5-6 and 5-7: keys on the ring, each walking clockwise to its server', extra:'ch-lookup', loadMax:6000, loadInit:1500,
  points:['Keys are hashed onto the same ring. The function differs from the rehashing problem’s, and there is no modulo operation (Figure 5-6).',
    'To find a key’s server, go clockwise from the key’s position until a server is found (Figure 5-7).',
    'key0 is stored on server 0 (passing x0 on the way), key1 on server 1, key2 on server 2 and key3 on server 3.',
    'In code the ring is a sorted list of server positions. A binary search finds the first one at or after the key, and wraps to the first if there is none [2].',
    'Move your own key around the ring, or hash a key name, to watch its server change.'],
  pros:['Lookup is a binary search: about log2(points) steps','No index to recompute when servers change'],
  cons:['Every client needs the same server list to agree on owners'],
  ...R4, kill:kills(sIds(4), FIG_BASIC) },

{ id:'add', name:'Add a server', title:'Add a server', figure:'Figure 5-7: before the change. Add server 4 to redraw Figure 5-8', extra:'ch-add', loadMax:6000, loadInit:1500,
  points:['Adding a new server only redistributes a fraction of keys.',
    'Figure 5-8 (add server 4 to draw it): after server 4 is added, only key0 moves. key1, key2 and key3 stay on the same servers.',
    'Before server 4 was added, key0 was stored on server 0. Now server 4 is the first server clockwise from key0, so key0 is stored there.',
    'The other keys are not redistributed by the consistent hashing algorithm.',
    'At scale: adding a 5th server moves about 1/5 of keys with consistent hashing, against about 4/5 with modulo hashing (chart).'],
  pros:['Only keys between server 3 and server 4 move','Every other server keeps a warm cache'],
  cons:['The new server starts cold for the keys it takes','It relieves only one neighbour, server 0'],
  ...R5, kill:kills(sIds(5), { points:sortRing([...FIG_BASIC.points, S4]), keys:FIG_BASIC.keys }) },

{ id:'remove', name:'Remove a server', title:'Remove a server', figure:'Figure 5-7: before the change. Kill server 1 to redraw Figure 5-9', extra:'ch-remove', loadMax:6000, loadInit:1500,
  points:['When a server is removed, only a small fraction of keys need redistribution.',
    'Figure 5-9 (kill server 1 to draw it): when server 1 is removed, only key1 must be remapped, to server 2. The rest of the keys are unaffected.',
    'Try killing the other servers too: each takes only its own keys with it.'],
  pros:['Only the removed server’s keys move','Handling a failure needs no global rehash'],
  cons:['The next server clockwise takes all of the removed server’s load'],
  ...R4, kill:kills(sIds(4), FIG_BASIC) },

{ id:'partitions', name:'Uneven partitions', title:'Issue 1: partitions drift apart', figure:'Four equal partitions. Kill server 1 to redraw Figure 5-10', extra:'ch-partitions', loadMax:6000, loadInit:3000,
  points:['Consistent hashing was introduced by Karger et al. at MIT. The basic steps: map servers and keys onto the ring with a uniformly distributed hash function, then go clockwise from a key to the first server.',
    'Two problems come with this approach. First, partition sizes cannot be kept equal as servers are added or removed.',
    'A partition is the hash space between adjacent servers. Some partitions end up very small, others fairly large.',
    'Figure 5-10 (kill server 1 to draw it): if s1 is removed, s2’s partition becomes twice as large as s0’s and s3’s.',
    'Load follows partition size, so the largest partition overloads first while the other servers still have room. Watch the status when server 1 goes.'],
  pros:['Each server still owns one contiguous range'],
  cons:['Partition sizes drift as servers join and leave','The largest partition caps the whole cluster','A removed server’s load lands on a single neighbour'],
  ...R4, kill:kills(sIds(4), FIG_BASIC) },

{ id:'skew', name:'Uneven keys', title:'Issue 2: keys pile up on one server', figure:'Figure 5-11: servers bunched together, so most keys land on server 2', extra:'ch-skew', loadMax:6000, loadInit:1500,
  points:['Second, keys can be spread unevenly across the ring.',
    'Figure 5-11: with servers at these positions, most keys are stored on server 2, while server 1 and server 3 have no data.',
    'Server 2 owns about 85% of the ring, so with uniform keys it takes about 85% of the requests, and it saturates long before the others.',
    'A technique called virtual nodes, or replicas, solves both problems.'],
  pros:[], cons:['One server stores and serves most keys','Servers 1 and 3 sit idle','The busiest server, not the total, sets capacity'],
  ...R4, kill:kills(sIds(4), FIG_SKEW) },

{ id:'vnodes', name:'Virtual nodes', title:'Virtual nodes', figure:'Figure 5-12: two servers with three virtual nodes each; bands show who owns each partition', extra:'ch-vnodes', loadMax:6000, loadInit:1500,
  points:['A virtual node refers to a real node, and each server is represented by several virtual nodes on the ring.',
    'Figure 5-12 (the book’s positions): server 0 and server 1 have 3 virtual nodes each. 3 is arbitrary; real systems use many more.',
    'Instead of s0, the ring holds s0_0, s0_1 and s0_2 for server 0, and s1_0, s1_1 and s1_2 for server 1.',
    'Each server is now responsible for several partitions. Partitions labeled s0 are managed by server 0, those labeled s1 by server 1.',
    'Switch to hashed positions to place each virtual node by SHA-1 of “server 0#i”, and raise the count to see the shares even out.'],
  pros:['A server’s share is a sum of many small partitions','A leaving server’s partitions spread over many servers, not one'],
  cons:['n × v ring entries to store instead of n'],
  ...R2, kill:kills(sIds(2), FIG_VNODES) },

{ id:'vlookup', name:'Lookup with virtual nodes', title:'Look up a key with virtual nodes', figure:'Figure 5-13: k0 walks clockwise to s1_1, which is server 1', extra:'ch-vlookup', loadMax:6000, loadInit:1500,
  points:['To find which server a key is stored on, go clockwise from the key’s location to the first virtual node, then map it to its real server.',
    'Figure 5-13: going clockwise from k0, the first virtual node is s1_1, which refers to server 1.',
    'Kill server 1: all of its virtual nodes leave together, and k0 moves on to s0_1, which is server 0.'],
  pros:['Same clockwise walk, plus one step from virtual node to real server'],
  cons:['The lookup table has n × v entries instead of n'],
  ...R2, kill:kills(sIds(2), FIG_VNODES) },

{ id:'balance', name:'Balance', title:'More virtual nodes, better balance', extra:'ch-balance', loadMax:15000, loadInit:7000,
  points:['As the number of virtual nodes increases, keys spread more evenly, because the standard deviation gets smaller.',
    'Standard deviation measures how spread out data is. Here it is the spread in keys per server, as a percentage of the mean.',
    'An online experiment [2] stored 10,000 objects in 10 caches. With one or two hundred virtual nodes, the standard deviation is between 5% (200) and 10% (100) of the mean.',
    'The sandbox reruns that experiment with SHA-1: 10 servers, 10,000 keys, averaged over several rings. The theory line is the expected spread for random positions.',
    'More virtual nodes need more space to store ring data. It is a trade-off: tune the number to fit the system’s requirements.'],
  pros:['Spread shrinks as virtual nodes grow','Cluster capacity approaches the sum of all servers'],
  cons:['Ring memory grows with servers × virtual nodes','Each lookup searches a larger ring'],
  ...R10, kill:{} },

{ id:'affected', name:'Affected keys', title:'Find the affected keys', figure:'Nothing has changed yet. Add server 4 for Figure 5-14, or kill server 1 for Figure 5-15', extra:'ch-affected', loadMax:6000, loadInit:1500,
  points:['When a server is added or removed, a fraction of the data must be redistributed. Which range is affected?',
    'Server added (Figure 5-14; add server 4 to draw it): start at the new server s4 and go anticlockwise until a server is found, s3. Keys between s3 and s4 move to s4.',
    'Server removed (Figure 5-15; kill server 1 to draw it): start at the removed server s1 and go anticlockwise until a server is found, s0. Keys between s0 and s1 move to s2.',
    'Do both to see the two ranges at once. The brick arc is the range that moves; the count comes from 10,000 sampled keys.'],
  pros:['The moving range is one arc, found by one walk round the ring','Keys outside the range are untouched'],
  cons:['Keys in the range must be copied or re-fetched','With virtual nodes there is one such range per virtual node'],
  ...R5, kill:kills(sIds(5), { points:sortRing([...FIG_BASIC.points, S4]), keys:FIG_BASIC.keys }) },

{ id:'estimate', name:'Cost of a change', title:'Estimate the cost of a change', extra:'ch-estimate', loadMax:15000, loadInit:6000,
  points:['The definition in numbers: with k keys and n servers, adding or removing one server moves about k/n keys.',
    'Modulo hashing moves about k × n/(n + 1) keys when a server is added, and k × (n − 1)/n when one is removed.',
    'Every moved key is a cache miss, or data to copy to its new server.',
    'Ring memory grows with servers × virtual nodes. Lookup is a binary search of about log2(servers × virtual nodes) steps.',
    'Move the sliders; every output updates as you go.'],
  pros:['The share that moves shrinks as the cluster grows','Copying touches one new server, not all of them'],
  cons:['The new server’s link limits how fast it fills','Every moved key is one cold read'],
  nodes:[n('u','user','Cache clients',0,140), n('ring','hash','Hash ring lookup',220,140), n('srv','server','Cache servers',450,140), n('db','db','Database (on cache miss)',690,140)],
  edges:[e('u','ring','hash(key)'), e('ring','srv'), e('srv','db','misses')],
  kill:{ srv:[true,'Every cache server is down: all reads fall through to the database. Restore the cache tier.'] } },

{ id:'hotspot', name:'Hotspot keys', title:'Hotspot keys', extra:'ch-hotspot', loadMax:6000, loadInit:2000,
  points:['Excessive access to a specific shard can overload its server.',
    'The book’s example: data for Katy Perry, Justin Bieber and Lady Gaga all end up on the same shard.',
    'Consistent hashing spreads data more evenly, so the three are unlikely to share a server, and the rest of the load stays balanced.',
    'It does not split a single key: every request for one celebrity still reaches the server that owns that key.',
    'Dynamo [3] also stores each key on the next N distinct servers clockwise (N = 3 is common). Reading from any of them spreads a hot key over three servers.'],
  pros:['Everything else stays evenly spread','Replicas on the next servers can share a hot key’s reads'],
  cons:['One hot key is still served by one owner','Replicas cost storage and keeping copies in sync'],
  ...R10, kill:{} },

{ id:'wrap', name:'Wrap up', title:'Wrap up', extra:'ch-wrap', loadMax:6000, loadInit:1500,
  points:['Why consistent hashing is needed: modulo hashing remaps most keys whenever N changes.',
    'How it works: hash servers and keys onto one ring and walk clockwise to find a key’s server.',
    'Minimal redistribution: only about k/n keys move when a server is added or removed.',
    'Easy horizontal scaling: virtual nodes spread data evenly, so capacity grows with every server.',
    'Fewer hotspots: data for Katy Perry, Justin Bieber and Lady Gaga is unlikely to land on one shard.',
    'Find affected keys by walking anticlockwise from the changed server to the previous one.',
    'Used in Amazon Dynamo’s partitioning [3], Apache Cassandra’s data partitioning [4], Discord [5], the Akamai CDN [6] and the Maglev load balancer [7].'],
  pros:[], cons:[],
  ...R4, kill:{} },
];

/** Book references (p.16). */
export const REFERENCES = [
  { n:1, title:'Consistent hashing (Wikipedia)', url:'https://en.wikipedia.org/wiki/Consistent_hashing' },
  { n:2, title:'Tom White, Consistent Hashing', url:'https://tom-e-white.com/2007/11/consistent-hashing.html' },
  { n:3, title:'Dynamo: Amazon’s Highly Available Key-value Store', url:'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf' },
  { n:4, title:'Cassandra: A Decentralized Structured Storage System', url:'http://www.cs.cornell.edu/Projects/ladis2009/papers/Lakshman-ladis2009.PDF' },
  { n:5, title:'How Discord Scaled Elixir to 5,000,000 Concurrent Users', url:'https://blog.discord.com/scaling-elixir-f9b8e1e7c29b' },
  { n:6, title:'CS168 lecture 1: Introduction and Consistent Hashing', url:'http://theory.stanford.edu/~tim/s16/l/l1.pdf' },
  { n:7, title:'Maglev: A Fast and Reliable Software Network Load Balancer', url:'https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/44824.pdf' },
];

/** Real-world uses (book p.15), with what each reference describes. */
export const SYSTEMS = [
  { name:'Amazon Dynamo', ref:3, how:'Partitions keys with consistent hashing and virtual nodes, and replicates each key on the next N distinct servers clockwise.' },
  { name:'Apache Cassandra', ref:4, how:'Places nodes on a ring and partitions data by consistent hashing. The 2009 paper evens out load by moving lightly loaded nodes on the ring instead of using virtual nodes.' },
  { name:'Discord', ref:5, how:'Routes each guild (a Discord server) to a node with a consistent hash ring, so a node change moves only some guilds.' },
  { name:'Akamai CDN', ref:6, how:'Consistent hashing was invented for web caching (Karger et al.) to map content to cache servers that come and go.' },
  { name:'Maglev', ref:7, how:'Google’s load balancer uses its own consistent hashing variant, a precomputed lookup table, so backend changes move few connections.' },
];

