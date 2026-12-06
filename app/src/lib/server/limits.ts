/**
 * Fixed-window counters for rate limits and budgets. Upstash Redis when
 * UPSTASH_REDIS_REST_URL/TOKEN are set (survives serverless cold starts),
 * otherwise in-process memory (fine for one long-running server).
 */
export interface CounterStore {
  /** Increment `key` by `by`, expiring the window after `ttlSecs`; returns the new total. */
  incr(key: string, ttlSecs: number, by?: number): Promise<number>;
  get(key: string): Promise<number>;
}

export class MemoryStore implements CounterStore {
  private m = new Map<string, { v: number; exp: number }>();
  constructor(private clock: () => number = () => Date.now()) {}
  private live(key: string) {
    const e = this.m.get(key);
    if (e && e.exp <= this.clock()) {
      this.m.delete(key);
      return undefined;
    }
    return e;
  }
  async incr(key: string, ttlSecs: number, by = 1) {
    const e = this.live(key);
    if (e) {
      e.v += by;
      return e.v;
    }
    this.m.set(key, { v: by, exp: this.clock() + ttlSecs * 1000 });
    return by;
  }
  async get(key: string) {
    return this.live(key)?.v ?? 0;
  }
}

class UpstashStore implements CounterStore {
  constructor(private url: string, private token: string) {}
  private async cmd(...args: (string | number)[]) {
    const r = await fetch(this.url, {
      method: "POST",
      headers: { authorization: `Bearer ${this.token}` },
      body: JSON.stringify(args),
      cache: "no-store",
    });
    const j = await r.json();
    if (j.error) throw new Error(`upstash: ${j.error}`);
    return j.result;
  }
  async incr(key: string, ttlSecs: number, by = 1) {
    const v = Number(await this.cmd("INCRBY", key, by));
    if (v === by) await this.cmd("EXPIRE", key, ttlSecs);
    return v;
  }
  async get(key: string) {
    return Number((await this.cmd("GET", key)) ?? 0);
  }
}

let store: CounterStore | null = null;
export function getStore(): CounterStore {
  if (!store) {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    store = url && token ? new UpstashStore(url, token) : new MemoryStore();
  }
  return store;
}

export const dayKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

/** Client IP behind Vercel/Railway proxies. */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}
