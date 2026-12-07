import Link from 'next/link';
import { stages as chapter2 } from '@/content/chapter2';
import { stages as chapter3 } from '@/content/chapter3';
import { stages as chapter4 } from '@/content/chapter4';
import { stages as chapter5 } from '@/content/chapter5';
import { stages as chapter6 } from '@/content/chapter6';
import { stages as chapter7 } from '@/content/chapter7';
import { stages as chapter8 } from '@/content/chapter8';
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
      <p className="mt-6 text-sm text-muted">Distributed cache chapters are next.</p>
    </main>
  );
}
