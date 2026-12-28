import { n, e, type Stage } from './types';

// Chapter 16: Decisions around databases. Seven ByteByteGo videos, one stage each, in the order given.
// Points paraphrase each video's narration in its order; examples are the videos' own. [n] m:ss cites video n at a timestamp.
// Widgets live in components/chapter16/sandbox.tsx; every number comes from lib/model.ts (CH16). Traffic is queries per second to the database.

const YT = (id:string) => `https://youtu.be/${id}`;

export const stages: Stage[] = [
{ id:'choose', name:'Choose a database', title:'How to choose the right database', extra:'db-choose', loadInit:1500, loadMax:20_000,
  points:[
    'When building a highly scalable system, choosing the database is often the single most important decision we will make.',
    'This is a database for a real, growing business: a bad choice means extended downtime, customer impact and even data loss. It is not a weekend project.',
    'The order of work: prove we need a new database, pick candidates, benchmark them, then plan the migration. The sandbox follows the same four steps.',
  ],
  groups:[
    { title:'1. Are we sure we need a different database?', points:[
      'There must be a compelling reason. Is the current database breaking at the seams?',
      'Symptoms: p95 latency is through the roof, or the working set overflows memory so even basic requests go to disk and everything slows down.',
      'Whatever the issue, make sure it is not easily solvable.',
      'Read the current database’s manual front to back, then read it again. A configuration knob or two may give us breathing room.',
      'Breathing room matters because migrating a database takes a long time, usually much longer than we think.',
      'Typical knobs: the working set memory size, a different compaction strategy, garbage collection behavior.',
      'Databases are complex and highly tunable. Understand the architecture and know its limitations.',
      'Reach out to experts in the community and describe the problem. People in the know can help, often in surprising ways.',
      'Look for fixes in the application architecture too: put a cache in front for a few more months of runway, add read replicas to offload reads, or shard and partition the data if it is naturally siloed.',
      'Bottom line: migrating a live production database is risky and costly. Be sure there is no way to keep the current one.',
    ] },
    { title:'2. Selecting a new database', points:[
      'Developers are drawn to the new and shiny like moths to a flame. For databases, boring is good: prefer ones that have been around a long time and are battle tested.',
      'Our posture depends on the industry. Banking and finance are far more conservative.',
      'Whatever it is, there should be a ready market of experienced administrators and developers for the database.',
      'Software engineering at scale is about trade-offs, and even more so for databases. There is no free lunch.',
      'Be wary of outrageous marketing claims. Infinite, effortless horizontal scalability has a hidden cost: dig deep to find it.',
      'Instead of the shiny brochure, read the manual. The “Limits” page is a gem, and the FAQ is useful too. They hold the design constraints, the fine print.',
      'The fancier the claims, the longer the disclaimers at the back.',
      'Example: many NoSQL databases scale much further than relational ones and claim near-linear horizontal scalability.',
      'Their common trade-offs: (1) transactional guarantees are eliminated or limited; (2) data modeling is far less flexible, with no queries across data entities.',
      'The data is highly denormalized: the same piece of data is stored in many collections, one per access pattern.',
      'Learn more: join the chat room, ask lots of questions, and for open-source projects read the GitHub issues. The investment is small at this point.',
    ] },
    { title:'3. Benchmarking: have a shoot-out', points:[
      'Build a realistic test bench for each candidate with our own data and our own real-world access patterns. The struggling current database is a source of representative data.',
      'It is costly and can take weeks, but we cannot skip it: migrating production is riskier and takes far more work than benchmarking.',
      'Pay attention to outliers. Measure the p99 of everything: the average is not meaningful.',
      'Replicate the real workload, then push further and see where it starts to break.',
      'Try the risky operational tasks: fail over a node, test for data corruption during network partitions, and try up- or down-sharding if it applies.',
    ] },
    { title:'4. Planning the migration', points:[
      'After everything checks out, write a detailed step-by-step migration plan and have peers review it thoroughly.',
      'If possible, migrate a small service first and learn as much as we can from it.',
      'Picking the right database is not glamorous and involves a lot of hard work. At high scale, a migration can literally take years.',
    ] },
  ],
  pros:['Tuning and app fixes buy months of runway for little risk','Boring, proven databases come with experienced people to hire','A shoot-out on our own data finds problems before production does','A small service first makes the big migration a rehearsed one'],
  cons:['Migrating a live database is risky, costly and slower than expected','NoSQL scale costs transactions, flexible queries and normalized data','Marketing claims hide limits that only the manual reveals','A real benchmark takes weeks of work'],
  nodes:[
    n('app','server','Application',0,220),
    n('cache','cache','Cache',300,60), n('primary','db','Current database (primary)',600,220,{ unit:false }),
    n('rep1','db','Read replica 1',920,80), n('rep2','db','Read replica 2',920,220), n('rep3','db','Read replica 3',920,360),
    n('sh2','db','Shard 2',600,380), n('sh3','db','Shard 3',600,500), n('sh4','db','Shard 4',600,620),
    n('rel','db','Battle-tested relational',380,40,{ unit:false }), n('nosql','nosql','Mature NoSQL',380,220,{ unit:false }), n('shiny','db','New and shiny',380,400,{ unit:false }),
    n('prod','db','Production data sample',-320,220), n('ca','db','Candidate A (3 nodes)',380,100,{ unit:false }), n('cb','db','Candidate B (3 nodes)',380,340,{ unit:false }),
    n('q1','decision','Breaking at the seams?',300,0), n('f1','step','Tune knobs, read the manual',600,0), n('f2','step','Cache, replicas, shards',900,0),
    n('f3','step','Shortlist boring, proven options',900,180), n('f4','doc','Read Limits, FAQ, issues',600,180), n('f5','gauge','Shoot-out on our data',300,180),
    n('f6','doc','Written plan, peer review',300,360), n('f7','service','Migrate a small service first',600,360),
  ],
  edges:[
    e('app','cache','reads'), e('cache','primary','misses'), e('app','primary','writes'), e('primary','rep1','replicate'), e('primary','rep2','replicate'), e('primary','rep3','replicate'),
    e('app','sh2','by key'), e('app','sh3','by key'), e('app','sh4','by key'),
    e('app','rel'), e('app','nosql'), e('app','shiny'),
    e('prod','app','replay'), e('app','ca','our workload'), e('app','cb','our workload'),
    e('app','q1'), e('q1','f1','yes'), e('f1','f2','still slow'), e('f2','f3','no way out'), e('f3','f4'), e('f4','f5'), e('f5','f6','checks out'), e('f6','f7'),
  ],
  focus:['primary'],
  sources:[{ label:'[1] ByteByteGo: How to choose the right database (6:47)', href:YT('kkeFE6iRfMM') }] },

{ id:'lsm', name:'LSM tree', title:'The secret sauce behind NoSQL: the LSM tree', extra:'db-lsm', loadInit:15_000, loadMax:150_000,
  points:[
    'NoSQL databases like Cassandra have exploded in popularity, driven by the demand to ingest huge amounts of data from mobile apps and IoT devices.',
    'The secret sauce behind many of them is the log-structured merge tree (LSM tree). It is optimized for fast writes.',
    'Here, traffic is writes per second to one storage node.',
  ],
  groups:[
    { title:'B-tree: how relational databases store data', points:[
      'A relational database is commonly backed by a B-tree, which is optimized for reads.',
      'Updating a B-tree is relatively expensive: it uses random IO and may update several pages on disk. That limits how fast it can ingest data.',
    ] },
    { title:'How an LSM tree writes', points:[
      'Writes are batched in memory as they arrive, in a memtable. It is ordered by key, usually a balanced binary tree.',
      'When the memtable reaches a certain size, it is flushed to disk as an immutable sorted string table (SSTable): key-value pairs in sorted order.',
      'These writes are all sequential IO, fast on any storage media. The new SSTable becomes the most recent segment of the LSM tree.',
      'Each SSTable is a small, chronological subset of the incoming changes.',
      'Updates do not overwrite: a new entry in the newest SSTable supersedes entries for that key in older ones.',
      'Deletes add a marker called a tombstone to the newest SSTable. A read that meets the tombstone knows the key is deleted. Yes, a delete takes up extra space.',
    ] },
    { title:'How an LSM tree reads', points:[
      'Look in the memtable first, then the newest SSTable, then the next, and so on.',
      'Each SSTable is sorted, so a lookup inside one is efficient.',
    ] },
    { title:'Compaction', points:[
      'Two problems pile up: as SSTables grow in number, a lookup takes longer; and outdated entries and tombstones take up precious disk space.',
      'A periodic merge-and-compact process runs in the background: it merges SSTables and discards outdated or deleted values.',
      'This reclaims disk space and caps how many SSTables a read must search. Because SSTables are sorted, merging is simple, like the merge phase of mergesort.',
      'Merged SSTables are organized into levels: that is the “tree” in LSM tree. Each level is exponentially larger than the one above.',
      'Two broad strategies: size-tiered compaction, optimized for write throughput, and leveled compaction, more read-optimized.',
      'Compaction consumes a lot of I/O. A mistuned compaction can starve the system and slow down both reads and writes.',
    ] },
    { title:'Read optimizations', points:[
      'Many optimizations bring LSM reads closer to a B-tree. Two common ones, by no means exhaustive:',
      'A summary table in memory holds the min and max key of each disk block at every level, so searches skip blocks whose range excludes the key. That saves a lot of random IO.',
      'Looking up a key that does not exist would search every eligible block at every level. A Bloom filter per level answers “firm no” or “probably yes”, so a level without the key is skipped entirely.',
      'In conclusion: an LSM-backed NoSQL database can be tuned for a very high write rate. As with any database, tuning is key, and for an LSM tree compaction tuning matters most.',
    ] },
  ],
  pros:['Writes are batched and sequential: far faster ingest than random B-tree page updates','Immutable SSTables make flushes and merges simple','Summary tables and Bloom filters skip most disk blocks on reads'],
  cons:['A read may search the memtable and many SSTables','Updates and deletes leave outdated entries and tombstones until compaction','Compaction uses a lot of I/O; mistuned, it slows both reads and writes','The memtable lives in memory: real systems also log each write so a crash does not lose it'],
  nodes:[
    n('client','user','Writes and reads',0,200), n('mem','memory','Memtable (sorted, in memory)',300,200,{ unit:true }),
    n('l0','disk','Level 0: flushed SSTables',600,60), n('l1','disk','Level 1 (3× larger)',600,200), n('l2','disk','Level 2 (9× larger)',600,340),
    n('summary','table','Summary table (min/max)',300,40), n('bloom','filter','Bloom filters',300,360), n('compact','merge','Compaction',900,200),
    n('btree','db','B-tree engine (random page writes)',300,520,{ unit:true }),
  ],
  edges:[e('client','mem','put / get'), e('mem','l0','flush'), e('l0','compact'), e('compact','l1','merge'), e('l1','l2','merge'), e('client','summary','get'), e('client','bloom','get'), e('client','btree','put / get')],
  focus:['mem'],
  sources:[{ label:'[2] ByteByteGo: The secret sauce behind NoSQL: LSM tree (7:31)', href:YT('I6jB0nM9SKU') }] },

{ id:'redis', name:'Redis', title:'Why is single-threaded Redis so fast?', extra:'db-redis', loadInit:60_000, loadMax:1_000_000,
  points:[
    'Redis is a very popular in-memory database: rock solid, easy to use and fast, and one of the most loved databases in Stack Overflow’s developer survey.',
    'Its developers made design decisions more than a decade ago that have stood the test of time. Three explain its speed.',
    'Here, traffic is Redis commands per second.',
  ],
  groups:[
    { title:'1. It is an in-memory database', points:[
      'Memory access is several orders of magnitude faster than random disk I/O.',
      'Pure memory access gives high read and write throughput and low latency.',
      'The trade-off: the dataset cannot be larger than memory.',
      'In-memory data structures are also much easier to implement than on-disk ones. Simpler code contributes to Redis’ rock-solid stability.',
    ] },
    { title:'2. It is primarily single-threaded', points:[
      'Unintuitive: would threads not be faster, using all the CPU cores?',
      'Multi-threaded applications need locks or other synchronization. They are notoriously hard to reason about, and the complexity is bug-prone and costs stability, which makes the gain hard to justify.',
      'Redis’ single-threaded code path is easy to understand.',
      'How does one thread handle thousands of requests and responses without blocking on each? I/O multiplexing.',
      'With I/O multiplexing, the operating system lets one thread wait on many socket connections at once.',
      'Traditionally this uses the select or poll system calls, which are not performant with many thousands of connections.',
      'On Linux, epoll is a performant variant that supports many, many thousands of connections in constant time.',
      'Drawback: a single thread does not use all the cores of modern hardware. It is common to run several Redis instances on one server to use more of them.',
    ] },
    { title:'3. It uses efficient low-level data structures', points:[
      'Being in memory, Redis can use efficient low-level data structures without worrying about persisting them to disk efficiently.',
      'Linked lists, skip lists and hash tables are examples. Stage 4 explains skip lists and hash tables.',
    ] },
    { title:'Verdict', points:[
      'There are attempts at new Redis-compatible servers that squeeze more performance from one server.',
      'With its ease of use, stability and performance, Redis still offers, in the video’s view, the best performance and stability trade-off in the market.',
    ] },
  ],
  pros:['Memory access is orders of magnitude faster than disk','One thread: no locks, simple code, rock-solid stability','epoll serves many thousands of connections in constant time','Simple in-memory data structures'],
  cons:['The dataset cannot be larger than memory','One instance uses one core: run several to use the rest','One slow command blocks every client (implied by the single thread)','select and poll slow down with thousands of connections'],
  nodes:[
    n('clients','user','Thousands of clients',0,200), n('epoll','gauge','epoll (I/O multiplexing)',300,200), n('loop','worker','Event loop: one thread',600,200,{ unit:true, cap:100_000 }),
    n('ram','memory','Data in memory',900,200), n('disk','disk','Data on disk (for comparison)',900,360),
    n('hash','hash','Hash table (keys, Hashes)',900,40), n('skip','trie','Skip list (Sorted Sets)',1200,120), n('list','queue','Linked list (Lists)',1200,280),
    ...Array.from({ length:16 }, (_, k) => n(`r${k + 1}`,'memory',`Instance ${k + 1} · core ${k + 1}`,300 + (k % 4) * 220,(Math.floor(k / 4)) * 110,{ unit:true, cap:100_000 })),
  ],
  edges:[e('clients','epoll','sockets'), e('epoll','loop','ready events'), e('loop','ram'), e('loop','disk'), e('loop','hash'), e('hash','skip'), e('hash','list'),
    ...Array.from({ length:16 }, (_, k) => e('clients',`r${k + 1}`))],
  focus:['loop'],
  sources:[{ label:'[3] ByteByteGo: Why is single-threaded Redis so fast? (3:25)', href:YT('5TRFpFBccQM') }] },

{ id:'structs', name:'8 data structures', title:'8 key data structures that power modern databases', extra:'db-structs', loadInit:100_000, loadMax:1_000_000,
  points:[
    'From MySQL to Redis to Cassandra, eight data structures make modern databases possible. Pick one in the sandbox to see it work.',
    'The canvas maps each structure to the databases the video names. Here, traffic is lookups per second on one core.',
  ],
  groups:[
    { title:'Skip list', points:[
      'A probabilistic data structure that implements a sorted map or set: an alternative to a balanced tree.',
      'Efficient search, insertion and deletion.',
      'In-memory databases like Redis use it for ordered structures such as Sorted Sets: fast lookups, range queries and more.',
    ] },
    { title:'Hash index', points:[
      'Also called a hash table: maps keys to values with a hash function that gives each key a hash value.',
      'The hash value locates the value quickly: fast lookups, insertions and deletions.',
      'Ubiquitous: it implements Redis Hashes and is used internally in all kinds of databases.',
    ] },
    { title:'SSTable and LSM tree', points:[
      'These two go hand in hand.',
      'An SSTable (sorted strings table) stores data on disk in sorted order: a file-based structure for large amounts of data in a highly compressed, efficient format.',
      'The LSM tree combines SSTables with a memtable, an in-memory structure for recent writes. Together they handle a high volume of writes (stage 2).',
      'The LSM tree is the backbone of Apache Cassandra, RocksDB and LevelDB.',
    ] },
    { title:'B-tree family', points:[
      'Includes the B+ tree. Used to store and retrieve large amounts of data on disk efficiently.',
      'A B-tree is balanced; each node can have many children and keeps data sorted.',
      'A B+ tree stores all data in leaf nodes; internal nodes hold only keys.',
      'Widely used in MySQL, Postgres and Oracle for large on-disk data.',
    ] },
    { title:'Inverted index', points:[
      'Searches a large collection of text documents efficiently by mapping words to the documents they appear in.',
      'It is “inverted” because it maps words to documents rather than documents to words.',
      'Common in document search engines like Elasticsearch.',
    ] },
    { title:'Suffix tree', points:[
      'Used for efficient text searching: it quickly finds every occurrence of a search term in a large collection.',
    ] },
    { title:'R-tree', points:[
      'A specialized spatial index that organizes data by geometric boundaries such as rectangles or polygons.',
      'Stores and retrieves spatial data efficiently and allows fast spatial queries.',
      'Widely used in spatial databases like PostGIS, MongoDB and Elasticsearch.',
      'The list is by no means exhaustive.',
    ] },
  ],
  pros:['Hash index: one step whatever the size','Logarithmic structures (skip list, B+ tree, SSTable) keep order for range queries','Suffix trees find a pattern in time set by its length, not the data size','R-trees prune whole regions of space'],
  cons:['Hash index: no ordering, no range queries','A B+ tree update is random IO; an LSM read may search several levels','An inverted index must return long posting lists for common words','Each index costs memory or disk and must be kept up to date'],
  nodes:[
    n('skip','trie','Skip list',0,0), n('hash','hash','Hash index',0,100), n('sstable','table','SSTable',0,200), n('lsmt','queue','LSM tree',0,300),
    n('btree','graph','B-tree / B+ tree',0,400), n('inverted','page','Inverted index',0,500), n('suffix','query','Suffix tree',0,600), n('rtree','map','R-tree',0,700),
    n('redis','memory','Redis',420,50,{ unit:true }), n('all','db','Most databases (internally)',420,170,{ unit:true }), n('cass','nosql','Cassandra, RocksDB, LevelDB',420,290,{ unit:true }),
    n('mysql','db','MySQL, Postgres, Oracle',420,410,{ unit:true }), n('es','query','Elasticsearch',420,530,{ unit:true }), n('text','page','Text search engines',420,630,{ unit:true }),
    n('geo','map','PostGIS, MongoDB',420,730,{ unit:true }),
  ],
  edges:[e('skip','redis','Sorted Sets'), e('hash','redis','Hashes'), e('hash','all'), e('sstable','cass'), e('lsmt','cass'), e('btree','mysql'), e('inverted','es'), e('suffix','text'), e('rtree','geo'), e('rtree','es')],
  focus:['hash'],
  sources:[{ label:'[4] ByteByteGo: 8 key data structures that power modern databases (4:27)', href:YT('W_v05d_2RTo') }] },

{ id:'order', name:'SQL execution order', title:'Secret to optimizing SQL queries: the execution order', extra:'db-order', loadInit:200, loadMax:1200,
  points:[
    'A deep dive into SQL query execution: query processing, optimization techniques and best practices.',
    'The example query finds the top 10 customers who spent at least $1,000 on orders since January 1st, 2023. It joins customers and orders, groups by customer ID, shows total orders and amount spent, and sorts by total spent, descending.',
    'Here, traffic is runs of that query per second against an orders table you can resize.',
  ],
  groups:[
    { title:'Query execution plans', points:[
      'Database systems create execution plans to optimize queries and minimize resource use.',
      'Understanding the plan helps us optimize a query for better performance.',
      'A plan shows estimated costs, the chosen join algorithms and the sequence of operations.',
    ] },
    { title:'1–2. FROM and JOIN', points:[
      'Choose the tables to work with and how to join them: customers joined with orders on the common id and customer_id columns.',
      'Indexes on join columns can significantly improve join performance. Make sure appropriate indexes are in place.',
      'Index types such as B-tree and bitmap indexes affect performance depending on data distribution and query type.',
    ] },
    { title:'3. WHERE, and sargable queries', points:[
      'WHERE filters the combined data. Here: orders placed on or after January 1st, 2023.',
      'Write sargable queries to use indexes effectively. Sargable means search-argument-able: the query can use an index for faster execution.',
      'Sargable: compare order_date directly with a date. The engine can use an index on order_date to find the matching rows quickly.',
      'Not sargable: YEAR(order_date). The function must run on every row, so the index cannot be used even if it exists. More rows are scanned, so it is slower.',
      'To write sargable queries: (1) avoid functions or calculations on indexed columns in WHERE; (2) use direct comparisons, without wrapping columns in a function; (3) if a function is needed, create a computed column or a function-based index, if the database supports it.',
    ] },
    { title:'4–5. GROUP BY and HAVING', points:[
      'Group the records by customer ID, then keep the groups with total spent of at least $1,000: the customers who spent a significant amount.',
    ] },
    { title:'6. SELECT', points:[
      'SELECT defines the result columns: customer ID, total orders and total spent.',
      'Even though SELECT comes first in the query, it is far down in the processing order.',
      'Consider covering indexes: an index that includes every column the query needs in SELECT, WHERE and JOIN. The engine reads the data straight from the index, which cuts I/O and overhead.',
    ] },
    { title:'7–8. ORDER BY and LIMIT', points:[
      'Keep the set to sort small, with filtering and pagination.',
      'For large datasets, avoid sorting everything: it causes high memory use and slow responses.',
      'Use appropriate indexes to speed up sorting and reduce the data sorted in memory.',
    ] },
    { title:'Remember the order', points:[
      'FROM, JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT.',
      'The optimization techniques: indexes, sargable queries and covering indexes.',
      'One consequence of the order: WHERE cannot use a SELECT alias such as total_spent, but ORDER BY can.',
    ] },
  ],
  pros:['Execution plans show where a query spends its work','Sargable filters let indexes skip most rows','Indexed join columns avoid comparing every row with every row','Covering indexes answer the query without touching the table'],
  cons:['A function on an indexed column in WHERE disables the index','Every index slows writes and takes space','A plain index loses to a full scan when most rows match','Sorting a large set costs memory and time, even with LIMIT'],
  nodes:[
    n('client','user','Client: SQL text',0,200), n('parser','parser','Parser',280,200), n('optimizer','gauge','Optimizer: execution plan',560,200),
    n('executor','worker','Executor',840,200,{ unit:true }), n('storage','db','Tables: customers, orders',1120,80), n('index','key','Index on orders.order_date',1120,220),
    n('jidx','key','Index on orders.customer_id',1120,360),
  ],
  edges:[e('client','parser','query'), e('parser','optimizer','query tree'), e('optimizer','executor','plan'), e('executor','storage','read rows'), e('executor','index','range scan'), e('executor','jidx','join lookups')],
  focus:['optimizer'],
  sources:[{ label:'[5] ByteByteGo: Secret to optimizing SQL queries: understand the SQL execution order (5:14)', href:YT('BHwzDmr6d7s') }] },

{ id:'acid', name:'ACID', title:'ACID properties in databases', extra:'db-acid', loadInit:3000, loadMax:8000,
  points:[
    'ACID stands for atomicity, consistency, isolation and durability: the four properties that keep database transactions reliable even when things go wrong.',
    'If you work with databases, understanding ACID is a must. Here, traffic is transactions per second.',
  ],
  groups:[
    { title:'Atomicity', points:[
      'A transaction is all or nothing. If any part fails, the whole transaction rolls back as if it never happened.',
      'Transaction managers often use logs to make rollback possible.',
      'Example: a banking app transfers $100 from Alice to Bob: subtract $100 from Alice and add $100 to Bob. Both happen, or neither.',
      'If something fails midway, the log is used to undo partial changes, so no money is lost or created. The transaction is indivisible, like an atom.',
    ] },
    { title:'Consistency', points:[
      'A transaction must follow all the rules and leave the database in a good state.',
      'Data written must be valid under the constraints, triggers and other rules we set up.',
      'The database enforces this itself, checking for violations during the transaction.',
      'Example: balances cannot go negative. A withdrawal of more than the balance is detected and cancelled.',
    ] },
    { title:'Isolation', points:[
      'How concurrent transactions interact: even with many running at once, each seems to have the database to itself.',
      'The highest level, serializable, runs transactions as if one after another. Strongest consistency, but it can really slow things down because each waits its turn.',
      'Lower levels let more transactions run at once but allow inconsistencies.',
      'Dirty read: a transaction sees another’s uncommitted change. T1 withdraws $20 from $100 without committing; T2 reads $80; T1 rolls back, so $80 never existed.',
      'Read committed prevents dirty reads: a transaction only sees committed data.',
      'Non-repeatable read: the same row read twice gives different results. You see $100; another transaction withdraws $20 and commits; you read again and see $80.',
      'Phantom read: re-running a query returns different rows. You list transfers under $100; another transaction adds a $50 transfer and commits; your rerun shows it.',
      'Read committed allows both. Repeatable read gives each transaction a consistent snapshot and prevents non-repeatable reads, but phantoms can remain.',
      'Lower levels trade consistency for performance. Choose the balance for your application.',
    ] },
    { title:'Durability', points:[
      'Once committed, a transaction is permanent, even if the database crashes or loses power right after.',
      'Achieved with transaction logs or write-ahead logging (WAL): changes are persisted to disk before the commit is confirmed.',
      'In distributed databases it also means replicating data across nodes, so if one goes down no committed transaction is lost.',
      'In short: atomicity rolls back failed transactions, consistency follows the rules, isolation prevents interference, durability makes commits stick.',
    ] },
  ],
  pros:['No half-done transfers: failures roll back cleanly','Constraints keep invalid data out','Isolation levels let you trade safety for speed knowingly','Committed data survives crashes and node loss'],
  cons:['Serializable isolation can really slow things down','Lower levels allow dirty, non-repeatable and phantom reads','Logging and fsync add latency to every commit','Replication adds a network round trip to each commit'],
  nodes:[
    n('app','user','Banking app',0,200), n('tm','service','Transaction manager',300,200), n('rules','shield','Constraints (balance ≥ 0)',300,40), n('locks','lock','Isolation: locks and snapshots',300,360),
    n('wal','log','Write-ahead log (on disk)',600,60), n('primary','db','Database primary',600,240,{ unit:true }), n('rep1','db','Replica 1',900,160), n('rep2','db','Replica 2',900,320),
  ],
  edges:[e('app','tm','BEGIN … COMMIT'), e('tm','rules','check'), e('tm','locks'), e('tm','wal','log first'), e('wal','primary','apply'), e('primary','rep1','replicate'), e('primary','rep2','replicate')],
  focus:['tm'],
  sources:[{ label:'[6] ByteByteGo: ACID properties in databases with examples (4:48)', href:YT('GAe5oB742dw') }] },

{ id:'roadmap', name:'SQL roadmap', title:'Roadmap for learning SQL, and the chapter checklist', extra:'db-roadmap', loadInit:6800, loadMax:400_000,
  points:[
    'SQL (Structured Query Language) is the standard language for relational databases. Its versatility makes it essential across industries.',
    'Example: an e-commerce company analyzes sales data with SQL to find trends and make data-driven decisions.',
    'Popular systems: MySQL, PostgreSQL, Oracle and SQL Server. The canvas is the roadmap; the sandbox has a hands-on stop for each part. Traffic is queries per second.',
  ],
  groups:[
    { title:'Databases and design', points:[
      'Databases store and organize data in tables: columns define the fields, rows are individual records.',
      'Good design uses normalization: organizing data to minimize redundancy and dependency.',
    ] },
    { title:'Constraints and keys', points:[
      'Constraints keep data intact. A primary key uniquely identifies each row; a foreign key links tables.',
      'Example: products has primary key product_id; orders uses product_id as a foreign key to link each order to a product.',
      'UNIQUE forbids duplicate values; CHECK enforces a condition; DEFAULT supplies a value when none is given.',
    ] },
    { title:'Working with data', points:[
      'SELECT retrieves data from one or more tables, with filtering, sorting and joining.',
      'JOIN combines related tables: INNER, LEFT, RIGHT and FULL OUTER.',
      'An INNER JOIN of customers and orders returns customers with their orders, excluding customers without orders and orders without a customer.',
      'INSERT adds records, UPDATE modifies them and DELETE removes them.',
      'Subqueries nest one query inside another, for example an UPDATE that changes values based on conditions in another table.',
    ] },
    { title:'Operators and functions', points:[
      'Logical operators (AND, OR, NOT) build compound filters; numeric operators do arithmetic; string operators match patterns and concatenate.',
      'Numeric functions: SUM, AVG, ROUND. String functions: CONCAT, SUBSTRING. Date and time functions: GETDATE for now, DATEADD to shift dates.',
      'Aggregate functions (COUNT, MIN, MAX and more) summarize many rows, often with GROUP BY and HAVING.',
      'Example: COUNT with GROUP BY gives orders per customer; HAVING keeps only customers with more than 10 orders.',
    ] },
    { title:'Data types and indexes', points:[
      'Columns get data types to optimize storage and performance: numeric (INT, DECIMAL), string (VARCHAR, TEXT), date and time (DATE, TIMESTAMP), boolean (BIT).',
      'Indexes are crucial for query performance on large tables: a searchable structure, like a book’s index.',
      'They add overhead to every INSERT, UPDATE and DELETE.',
    ] },
    { title:'Sublanguages and next steps', points:[
      'Beyond data manipulation (DML), DDL defines structure (CREATE TABLE, ALTER TABLE), DCL manages permissions (GRANT, REVOKE) and TCL manages transactions (COMMIT, ROLLBACK, SAVEPOINT) with ACID guarantees.',
      'Learn by doing with real datasets: tutorials, practice platforms and sample databases.',
      'Then go deeper: query optimization (stage 5: plans, sargable filters, covering indexes), normalization, and transaction management (stage 6).',
    ] },
  ],
  pros:['One standard language across MySQL, PostgreSQL, Oracle and SQL Server','Constraints and types catch bad data at the door','Joins and aggregates answer business questions in one query','Indexes turn full scans into a few page reads'],
  cons:['Every index slows inserts, updates and deletes','The wrong join type silently drops or adds rows','Normalized data needs joins to read back'],
  nodes:[
    n('sql','start','SQL',0,0), n('db','db','Databases and tables',260,0,{ unit:true }), n('norm','table','Normalization',520,0), n('keys','key','Keys and constraints',780,0),
    n('select','query','SELECT and JOIN',780,150), n('dml','page','INSERT, UPDATE, DELETE, subqueries',520,150), n('ops','calc','Operators and functions',260,150), n('agg','analytics','Aggregates, GROUP BY, HAVING',0,150),
    n('types','nosql','Data types',0,300), n('idx','gauge','Indexes',260,300), n('lang','doc','DDL, DML, DCL, TCL',520,300), n('next','trend','Practice, then optimize',780,300),
  ],
  edges:[e('sql','db'), e('db','norm'), e('norm','keys'), e('keys','select'), e('select','dml'), e('dml','ops'), e('ops','agg'), e('agg','types'), e('types','idx'), e('idx','lang'), e('lang','next')],
  focus:['select'],
  sources:[{ label:'[7] ByteByteGo: Roadmap for learning SQL (4:42)', href:YT('yMqldbY2AAg') }] },
];
