// Shared stage schema for every chapter. Chapter 1 defined it first; it now lives here so each chapter can import it.
export type N = { id:string; kind:string; label:string; x:number; y:number; cap?:number; minLoad?:number };
export type E = { id:string; source:string; target:string; label?:string };
export type Extra =
  | 'cache' | 'shard' | 'vh'                                   // chapter 1 widgets
  | 'pow2' | 'latency' | 'budget' | 'avail' | 'qps' | 'storage' | 'tips' | 'plan'   // chapter 2 widgets
  | 'signals' | 'steps' | 'clarify' | 'scope' | 'blueprint' | 'sizing' | 'publish' | 'build' | 'focus' | 'fanout' | 'retrieve' | 'wrapup' | 'curve' | 'dos' | 'time' | 'recap'; // chapter 3 widgets
export type Stage = { id:string; name:string; title:string; points:string[]; pros:string[]; cons:string[]; nodes:N[]; edges:E[];
  kill?:Record<string,[boolean,string]>; focus?:string[]; mult?:number; extra?:Extra;
  /** Optional: traffic slider maximum (req/s). Default 6,000, as in chapter 1. */
  loadMax?:number;
  /** Optional: traffic set when the stage opens. Default: keep the current traffic. */
  loadInit?:number };
export const n = (id:string, kind:string, label:string, x:number, y:number, o:Partial<N> = {}):N => ({ id, kind, label, x, y, ...o });
export const e = (s:string, t:string, label?:string):E => ({ id:`${s}-${t}`, source:s, target:t, label });
