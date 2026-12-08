# System Design with Ayonija

An interactive companion to Alex Xu's *System Design Interview*. Each chapter becomes a page where you can read the design and also run it.

## The Idea

System design is usually learned from static box-and-arrow diagrams. You read that a load balancer spreads traffic or that a replica takes over when the primary dies, but you never see it happen. This project turns each chapter into a small simulation, so learners and recruiters can push on a design and watch how it reacts.

Every chapter uses a **split-screen layout**:

- **Left pane: The Blueprint.** The problem statement, back-of-the-envelope capacity estimates, and the trade-offs (SQL vs. NoSQL, push vs. pull, and so on).
- **Right pane: The Live Sandbox.** An interactive diagram where you can trigger traffic spikes, kill a database node to watch failover, or adjust a consistent hashing ring.

## Chapter Visualisations

| Chapter | Route |
| --- | --- |
| Scale From Zero to Millions of Users | `/chapters/scaling-from-zero` |
| Back-of-the-Envelope Estimation | `/chapters/back-of-the-envelope` |
| A Framework for System Design Interviews | `/chapters/system-design-interview-framework` |
| Design a Rate Limiter | `/chapters/rate-limiter` |
| Design Consistent Hashing | `/chapters/consistent-hashing` |
| Design a Key-Value Store | `/chapters/key-value-store` |
| Design a Unique ID Generator in Distributed Systems | `/chapters/unique-id-generator` |
| Design a URL Shortener | `/chapters/url-shortener` |
| Design a Notification System | `/chapters/notification-system` |
| Design YouTube | `/chapters/youtube` |
| Design Google Drive | `/chapters/google-drive` |

## Tech Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Core framework | Next.js (App Router) + TypeScript | Clean chapter-by-chapter routing (`/chapters/consistent-hashing`), fast static rendering for the explanations, and full React state for the interactive diagrams. |
| Interactive diagrams | React Flow (`@xyflow/react`) | The standard library for node-based architecture graphs. Users can click nodes (load balancers, Redis, shards), drag components, and watch animated data packets move between them. |
| Charts and metrics | Recharts (Framer Motion planned) | Animates throughput, latency spikes, and cache hit/miss ratios as users toggle bottlenecks. |
| Styling and UI | Tailwind CSS (shadcn/ui planned) | Makes the side-by-side split view (narrative on the left, live canvas on the right) quick to build. |
| Content engine | Typed TypeScript content files (MDX planned) | Each chapter is a structured document today. Moving to MDX will let chapters be written as Markdown with React Flow simulations embedded directly in the text. |

## Getting Started

```bash
npm install
npm run dev
```

Then open http://localhost:3000/chapters/scaling-from-zero.

**Deploy:** push to GitHub and import the repo in Vercel.

## Adding a Chapter

1. Create `content/<name>.ts` using the same `Stage` shape as the existing chapters (see `content/types.ts`).
2. Add a route under `app/chapters/<name>/page.tsx`.
3. If the chapter needs its own sandbox, add it under `components/<chapter>/sandbox.tsx`.
