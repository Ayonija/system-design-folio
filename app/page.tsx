import Link from 'next/link';
import { stages as chapter2 } from '@/content/chapter2';
import { stages as chapter3 } from '@/content/chapter3';
import { stages as chapter4 } from '@/content/chapter4';
import { stages as chapter5 } from '@/content/chapter5';
import { stages as chapter6 } from '@/content/chapter6';
import { stages as chapter7 } from '@/content/chapter7';
import { stages as chapter8 } from '@/content/chapter8';
import { stages as chapter9 } from '@/content/chapter9';
import { stages as chapter10 } from '@/content/chapter10';
import { stages as chapter11 } from '@/content/chapter11';
import { stages as chapter12 } from '@/content/chapter12';
import { stages as chapter15 } from '@/content/chapter15';
import { stages as chapter13 } from '@/content/chapter13';
import { stages as chapter14 } from '@/content/chapter14';
import { stages as chapter16 } from '@/content/chapter16';
export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-24">
      <h1 className="font-serif text-4xl">System Design with Ayonija</h1>
      <p className="mt-3 text-muted">Each chapter pairs the written blueprint with a live system you can stress, break and repair.</p>
      <Link href="/chapters/scaling-from-zero" className="mt-10 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 1: Scale from zero to millions of users</div>
        <div className="mt-1 text-sm text-muted">14 interactive stages, from a single server to sharded databases</div>
      </Link>
      <Link href="/chapters/back-of-the-envelope" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 2: Back-of-the-envelope estimation</div>
        <div className="mt-1 text-sm text-muted">{chapter2.length} interactive stages, from powers of two and latency numbers to sizing a real design</div>
      </Link>
      <Link href="/chapters/system-design-interview-framework" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 3: A framework for system design interviews</div>
        <div className="mt-1 text-sm text-muted">{chapter3.length} interactive stages, from scoping a news feed to the deep dive, wrap-up and time plan</div>
      </Link>
      <Link href="/chapters/rate-limiter" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 4: Design a rate limiter</div>
        <div className="mt-1 text-sm text-muted">{chapter4.length} interactive stages, from token buckets and sliding windows to Redis races, edge sync and 429 headers</div>
      </Link>
      <Link href="/chapters/consistent-hashing" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 5: Design consistent hashing</div>
        <div className="mt-1 text-sm text-muted">{chapter5.length} interactive stages, from the rehashing problem and the hash ring to virtual nodes, affected keys and hotspots</div>
      </Link>
      <Link href="/chapters/key-value-store" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 6: Design a key-value store</div>
        <div className="mt-1 text-sm text-muted">{chapter6.length} interactive stages, from CAP and the hash ring to quorums, vector clocks, Merkle trees and the read and write paths</div>
      </Link>
      <Link href="/chapters/unique-id-generator" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 7: Design a unique ID generator in distributed systems</div>
        <div className="mt-1 text-sm text-muted">{chapter7.length} interactive stages, from auto_increment, UUIDs and ticket servers to snowflake bits, clocks and tuning</div>
      </Link>
      <Link href="/chapters/url-shortener" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 8: Design a URL shortener</div>
        <div className="mt-1 text-sm text-muted">{chapter8.length} interactive stages, from 301 vs 302 and 7-character hashes to Bloom filters, base 62, caching and sharding</div>
      </Link>
      <Link href="/chapters/web-crawler" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 9: Design a web crawler</div>
        <div className="mt-1 text-sm text-muted">{chapter9.length} interactive stages, from BFS and a live crawl to politeness queues, DNS caching, freshness and spider traps</div>
      </Link>
      <Link href="/chapters/notification-system" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 10: Design a notification system</div>
        <div className="mt-1 text-sm text-muted">{chapter10.length} interactive stages, from APNs payloads and SMS parts to per-channel queues, retries, dedupe and queue monitoring</div>
      </Link>
      <Link href="/chapters/news-feed" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 11: Design a news feed system</div>
        <div className="mt-1 text-sm text-muted">{chapter11.length} interactive stages, from 92,600 fanout writes a second and push against pull to celebrity hotkeys, friend-of-friend graphs, a 160 GB ID cache and read replicas</div>
      </Link>
      <Link href="/chapters/chat-system" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 12: Design a chat system</div>
        <div className="mt-1 text-sm text-muted">{chapter12.length} interactive stages, from polling and WebSocket handshakes to message IDs, multi-device sync, heartbeats and presence fanout</div>
      </Link>
      <Link href="/chapters/search-autocomplete" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 13: Design a search autocomplete system</div>
        <div className="mt-1 text-sm text-muted">{chapter13.length} interactive stages, from 24,000 QPS and SQL LIKE to tries with cached top 5, weekly builds, browser caching, smart shards and trending queries</div>
      </Link>
      <Link href="/chapters/youtube" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 14: Design YouTube</div>
        <div className="mt-1 text-sm text-muted">{chapter14.length} interactive stages, from $150,000 a day of CDN egress and the CloudFront price table to DAG transcoding, adaptive bitrate, GOP uploads and the long tail</div>
      </Link>
      <Link href="/chapters/google-drive" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 15: Design Google Drive</div>
        <div className="mt-1 text-sm text-muted">{chapter15.length} interactive stages, from resumable uploads and S3 replication to delta sync, the upload and download flows, long polling and failover</div>
      </Link>
      <Link href="/chapters/database-decisions" className="mt-4 block border border-line bg-white p-5 hover:border-accent">
        <div className="font-serif text-xl">Chapter 16: Decisions around databases</div>
        <div className="mt-1 text-sm text-muted">{chapter16.length} interactive stages, from choosing a database and LSM trees to single-threaded Redis, eight core data structures, SQL execution order, ACID and a SQL roadmap</div>
      </Link>
      <p className="mt-8 border-l-2 border-line pl-3 text-sm leading-relaxed text-muted">In every chapter, drag the traffic slider, kill a server or database, and watch capacity and latency respond. The numbers come from a simple stated model, not benchmarks, so you can see why each design choice holds up or breaks.</p>
    </main>
  );
}
