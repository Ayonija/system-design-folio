// Shared stage schema for every chapter. Chapter 1 defined it first; it now lives here so each chapter can import it.
export type N = { id:string; kind:string; label:string; x:number; y:number; cap?:number; minLoad?:number;
  /** Optional: counts toward stage capacity. Default: true for kinds 'server' and 'dc', false otherwise. */
  unit?:boolean };
export type E = { id:string; source:string; target:string; label?:string };
export type Extra =
  | 'cache' | 'shard' | 'vh'                                   // chapter 1 widgets
  | 'pow2' | 'latency' | 'budget' | 'avail' | 'qps' | 'storage' | 'tips' | 'plan'   // chapter 2 widgets
  | 'signals' | 'steps' | 'clarify' | 'scope' | 'blueprint' | 'sizing' | 'publish' | 'build' | 'focus' | 'fanout' | 'retrieve' | 'wrapup' | 'curve' | 'dos' | 'time' | 'recap' // chapter 3 widgets
  | 'rl-why' | 'rl-scope' | 'rl-place' | 'rl-mw' | 'rl-gateway' | 'rl-token' | 'rl-leaky' | 'rl-fixed' | 'rl-log' | 'rl-counter' | 'rl-compare'
  | 'rl-arch' | 'rl-sizing' | 'rl-rules' | 'rl-headers' | 'rl-detail' | 'rl-race' | 'rl-sync' | 'rl-perf' | 'rl-monitor' | 'rl-wrapup' | 'rl-client' | 'rl-recap' // chapter 4 widgets
  | 'id-autoinc' | 'id-scope' | 'id-multimaster' | 'id-uuid' | 'id-ticket' | 'id-layout' | 'id-compare' | 'id-workerid' | 'id-timestamp' | 'id-sequence' | 'id-clock' | 'id-tuning' | 'id-ha' | 'id-recap' // chapter 7 widgets
  | 'ch-modulo' | 'ch-rehash' | 'ch-ring' | 'ch-lookup' | 'ch-add' | 'ch-remove' | 'ch-partitions' | 'ch-skew' | 'ch-vnodes' | 'ch-vlookup'
  | 'ch-balance' | 'ch-affected' | 'ch-estimate' | 'ch-hotspot' | 'ch-wrap' // chapter 5 widgets
  | 'kv-pairs' | 'kv-size' | 'kv-single' | 'kv-cap' | 'kv-partition' | 'kv-ring' | 'kv-replicas' | 'kv-quorum' | 'kv-models' | 'kv-conflict'
  | 'kv-vclock' | 'kv-gossip' | 'kv-sloppy' | 'kv-merkle' | 'kv-multidc' | 'kv-nodes' | 'kv-write' | 'kv-read' | 'kv-summary' // chapter 6 widgets
  | 'url-scope' | 'url-estimate' | 'url-api' | 'url-hop' | 'url-codes' | 'url-fx' | 'url-table' | 'url-length' | 'url-collide' | 'url-bloom'
  | 'url-base62' | 'url-compare' | 'url-shorten' | 'url-cache' | 'url-limit' | 'url-scale' | 'url-analytics' | 'url-recap'; // chapter 8 widgets
export type Stage = { id:string; name:string; title:string; points:string[]; pros:string[]; cons:string[]; nodes:N[]; edges:E[];
  kill?:Record<string,[boolean,string]>; focus?:string[]; mult?:number; extra?:Extra;
  /** Optional: traffic slider maximum (req/s). Default 6,000, as in chapter 1. */
  loadMax?:number;
  /** Optional: traffic set when the stage opens. Default: keep the current traffic. */
  loadInit?:number;
  /** Optional: caption over the canvas when the canvas redraws a book figure, e.g. 'Figure 7-2: …'. Name a figure only where it is drawn. */
  figure?:string };
/** Chapter 5: what the canvas 'ring' node draws. Positions are fractions of the hash space, clockwise from x0 at the top. */
export type RingTone = 'accent'|'ink'|'soft'|'good'|'bad';
export type RingSpec = {
  /** Servers and virtual nodes: filled dots. Keys: open dots. */
  dots?:{ at:number; label:string; kind:'server'|'key'; tone?:RingTone; dead?:boolean }[];
  /** 'band': a partition or range drawn outside the ring. 'arrow': a clockwise lookup drawn inside it. */
  arcs?:{ from:number; to:number; kind:'band'|'arrow'; tone:RingTone; label?:string; dashed?:boolean }[];
  /** Unlabeled points, for rings with many virtual nodes. */
  ticks?:{ at:number; tone:RingTone }[];
  /** Mark where x0 and xn meet (book Figure 5-4). */
  ends?:boolean;
};
/** Rendered size of the ring node, in canvas pixels. */
export const RING_PX = 360;
export const n = (id:string, kind:string, label:string, x:number, y:number, o:Partial<N> = {}):N => ({ id, kind, label, x, y, ...o });
export const e = (s:string, t:string, label?:string):E => ({ id:`${s}-${t}`, source:s, target:t, label });
