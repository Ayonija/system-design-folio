import Link from 'next/link';
import { stages as chapter2 } from '@/content/chapter2';
import { stages as chapter3 } from '@/content/chapter3';
export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-24">
      <h1 className="font-serif text-4xl">System Design Folio</h1>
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
      <p className="mt-6 text-sm text-muted">Rate limiter, consistent hashing and distributed cache chapters are next.</p>
    </main>
  );
}
