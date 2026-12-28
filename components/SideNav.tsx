'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';

// href null: the chapter is not built yet, so it is listed but not linked.
const CHAPTERS: { n: number; name: string; href: string | null }[] = [
  { n:1, name:'Scale from zero to millions of users', href:'/chapters/scaling-from-zero' },
  { n:2, name:'Back-of-the-envelope estimation', href:'/chapters/back-of-the-envelope' },
  { n:3, name:'A framework for system design interviews', href:'/chapters/system-design-interview-framework' },
  { n:4, name:'Design a rate limiter', href:'/chapters/rate-limiter' },
  { n:5, name:'Design consistent hashing', href:'/chapters/consistent-hashing' },
  { n:6, name:'Design a key-value store', href:'/chapters/key-value-store' },
  { n:7, name:'Design a unique ID generator', href:'/chapters/unique-id-generator' },
  { n:8, name:'Design a URL shortener', href:'/chapters/url-shortener' },
  { n:9, name:'Design a web crawler', href:'/chapters/web-crawler' },
  { n:10, name:'Design a notification system', href:'/chapters/notification-system' },
  { n:11, name:'Design a news feed system', href:'/chapters/news-feed' },
  { n:12, name:'Design a chat system', href:'/chapters/chat-system' },
  { n:13, name:'Design a search autocomplete system', href:'/chapters/search-autocomplete' },
  { n:14, name:'Design YouTube', href:'/chapters/youtube' },
  { n:15, name:'Design Google Drive', href:'/chapters/google-drive' },
  { n:16, name:'Decisions around databases', href:'/chapters/database-decisions' },
];

function List({ path, onPick }: { path: string; onPick?: () => void }) {
  return (
    <nav aria-label="Chapters" className="flex h-full flex-col overflow-y-auto px-5 py-6">
      <Link href="/" onClick={onPick} className="mb-5 font-serif text-lg hover:text-accent">System Design with Ayonija</Link>
      <ol className="space-y-0.5 text-[13px] leading-snug">
        {CHAPTERS.map(c => {
          const label = <><span className="tabular-nums">{c.n}</span>: {c.name}</>;
          if (!c.href) return <li key={c.n} className="border-l-2 border-transparent py-1.5 pl-3 text-muted/60" title="Coming soon">{label}</li>;
          const on = path === c.href;
          return (
            <li key={c.n}>
              <Link href={c.href} onClick={onPick} aria-current={on ? 'page' : undefined}
                className={`block border-l-2 py-1.5 pl-3 ${on ? 'border-accent text-accent' : 'border-transparent text-ink hover:border-line hover:text-accent'}`}>{label}</Link>
            </li>);
        })}
      </ol>
    </nav>);
}

export function SideNav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return <>
    {/* Mouse/trackpad: hovering the menu or the left edge reveals the panel (keyboard focus does too). */}
    <div className="group fixed inset-y-0 left-0 z-50 hidden w-3 fine:block">
      <button aria-label="Show chapter list" className="absolute left-1 top-1 flex h-7 w-7 items-center justify-center rounded border border-line bg-white/90 text-muted">
        <Menu size={16} />
      </button>
      <div className="absolute inset-y-0 left-0 w-72 -translate-x-full border-r border-line bg-white/95 shadow-sm backdrop-blur transition-transform duration-200 ease-out group-hover:translate-x-0 group-focus-within:translate-x-0">
        <List path={path} />
      </div>
    </div>

    {/* Touch (iPad, phones): menu button opens a drawer. */}
    <div className="fine:hidden">
      <button onClick={() => setOpen(true)} aria-label="Open chapter list" aria-expanded={open}
        className="fixed left-1 top-1 z-40 flex h-7 w-7 items-center justify-center rounded border border-line bg-white/90 text-muted hover:text-accent">
        <Menu size={16} />
      </button>
      <div onClick={() => setOpen(false)} aria-hidden
        className={`fixed inset-0 z-50 bg-ink/20 transition-opacity ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />
      <div role="dialog" aria-modal="true" aria-label="Chapters"
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-line bg-white shadow-sm transition-[transform,visibility] duration-200 ease-out ${open ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}>
        <button onClick={() => setOpen(false)} aria-label="Close chapter list" className="absolute right-3 top-6 text-muted hover:text-accent"><X size={16} /></button>
        <List path={path} onPick={() => setOpen(false)} />
      </div>
    </div>
  </>;
}
