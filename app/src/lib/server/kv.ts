/**
 * Server key-value store: counters for rate limits and budgets, plus strings,
 * sets, capped lists and sorted sets for the social features. Upstash Redis
 * (REST) when UPSTASH_REDIS_REST_URL/TOKEN are set (shared by every serverless
 * instance), otherwise in-process memory (dev, tests, a single server).
 */
export interface CounterStore {
  /** Increment `key` by `by`, expiring the window after `ttlSecs`; returns the new total. */
  incr(key: string, ttlSecs: number, by?: number): Promise<number>;
  get(key: string): Promise<number>;
}

export interface KvStore extends CounterStore {
  getStr(key: string): Promise<string | null>;
  setStr(key: string, value: string, ttlSecs?: number): Promise<void>;
  /** Set only if absent; true when this call set it (one-time nonces, idempotency keys). */
  setNx(key: string, value: string, ttlSecs: number): Promise<boolean>;
  del(key: string): Promise<void>;
  sadd(key: string, member: string): Promise<number>;
  srem(key: string, member: string): Promise<number>;
  smembers(key: string): Promise<string[]>;
  sismember(key: string, member: string): Promise<boolean>;
  scard(key: string): Promise<number>;
  lpush(key: string, value: string): Promise<number>;
  /** Inclusive range; -1 is the last element (Redis semantics). */
  lrange(key: string, start: number, stop: number): Promise<string[]>;
  ltrim(key: string, start: number, stop: number): Promise<void>;
  zincrby(key: string, by: number, member: string): Promise<number>;
  /** Highest score first, as [member, score]. */
  zrevrange(key: string, start: number, stop: number): Promise<[string, number][]>;
}

const slice = <T>(list: T[], start: number, stop: number) => list.slice(start, stop < 0 ? list.length + stop + 1 : stop + 1);

type Entry = { v: unknown; exp: number };

export class MemoryKv implements KvStore {
  private m = new Map<string, Entry>();
  constructor(private clock: () => number = () => Date.now()) {}

  private live(key: string): Entry | undefined {
    const e = this.m.get(key);
    if (e && e.exp <= this.clock()) {
      this.m.delete(key);
      return undefined;
    }
    return e;
  }
  private put(key: string, v: unknown, ttlSecs?: number) {
    this.m.set(key, { v, exp: ttlSecs ? this.clock() + ttlSecs * 1000 : Infinity });
  }
  private col<T>(key: string, make: () => T): T {
    const e = this.live(key);
    if (e) return e.v as T;
    const v = make();
    this.put(key, v);
    return v;
  }

  async incr(key: string, ttlSecs: number, by = 1) {
    const e = this.live(key);
    if (e) {
      e.v = Number(e.v) + by;
      return e.v as number;
    }
    this.put(key, by, ttlSecs);
    return by;
  }
  async get(key: string) {
    return Number(this.live(key)?.v ?? 0);
  }
  async getStr(key: string) {
    const v = this.live(key)?.v;
    return v === undefined ? null : String(v);
  }
  async setStr(key: string, value: string, ttlSecs?: number) {
    this.put(key, value, ttlSecs);
  }
  async setNx(key: string, value: string, ttlSecs: number) {
    if (this.live(key)) return false;
    this.put(key, value, ttlSecs);
    return true;
  }
  async del(key: string) {
    this.m.delete(key);
  }
  async sadd(key: string, member: string) {
    const s = this.col(key, () => new Set<string>());
    if (s.has(member)) return 0;
    s.add(member);
    return 1;
  }
  async srem(key: string, member: string) {
    return this.col(key, () => new Set<string>()).delete(member) ? 1 : 0;
  }
  async smembers(key: string) {
    return [...((this.live(key)?.v as Set<string> | undefined) ?? [])];
  }
  async sismember(key: string, member: string) {
    return ((this.live(key)?.v as Set<string> | undefined) ?? new Set()).has(member);
  }
  async scard(key: string) {
    return ((this.live(key)?.v as Set<string> | undefined) ?? new Set()).size;
  }
  async lpush(key: string, value: string) {
    const l = this.col<string[]>(key, () => []);
    l.unshift(value);
    return l.length;
  }
  async lrange(key: string, start: number, stop: number) {
    return slice((this.live(key)?.v as string[] | undefined) ?? [], start, stop);
  }
  async ltrim(key: string, start: number, stop: number) {
    const e = this.live(key);
    if (e) e.v = slice(e.v as string[], start, stop);
  }
  async zincrby(key: string, by: number, member: string) {
    const z = this.col(key, () => new Map<string, number>());
    const v = (z.get(member) ?? 0) + by;
    z.set(member, v);
    return v;
  }
  async zrevrange(key: string, start: number, stop: number) {
    const z = (this.live(key)?.v as Map<string, number> | undefined) ?? new Map<string, number>();
    return slice([...z.entries()].sort((a, b) => b[1] - a[1]), start, stop);
  }
}

export class UpstashKv implements KvStore {
  constructor(private url: string, private token: string) {}
  private async cmd(...args: (string | number)[]): Promise<unknown> {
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
  async getStr(key: string) {
    const v = await this.cmd("GET", key);
    return v === null || v === undefined ? null : String(v);
  }
  async setStr(key: string, value: string, ttlSecs?: number) {
    await (ttlSecs ? this.cmd("SET", key, value, "EX", ttlSecs) : this.cmd("SET", key, value));
  }
  async setNx(key: string, value: string, ttlSecs: number) {
    return (await this.cmd("SET", key, value, "NX", "EX", ttlSecs)) === "OK";
  }
  async del(key: string) {
    await this.cmd("DEL", key);
  }
  async sadd(key: string, member: string) {
    return Number(await this.cmd("SADD", key, member));
  }
  async srem(key: string, member: string) {
    return Number(await this.cmd("SREM", key, member));
  }
  async smembers(key: string) {
    return ((await this.cmd("SMEMBERS", key)) as string[] | null) ?? [];
  }
  async sismember(key: string, member: string) {
    return Number(await this.cmd("SISMEMBER", key, member)) === 1;
  }
  async scard(key: string) {
    return Number(await this.cmd("SCARD", key));
  }
  async lpush(key: string, value: string) {
    return Number(await this.cmd("LPUSH", key, value));
  }
  async lrange(key: string, start: number, stop: number) {
    return ((await this.cmd("LRANGE", key, start, stop)) as string[] | null) ?? [];
  }
  async ltrim(key: string, start: number, stop: number) {
    await this.cmd("LTRIM", key, start, stop);
  }
  async zincrby(key: string, by: number, member: string) {
    return Number(await this.cmd("ZINCRBY", key, by, member));
  }
  async zrevrange(key: string, start: number, stop: number) {
    const flat = ((await this.cmd("ZREVRANGE", key, start, stop, "WITHSCORES")) as string[] | null) ?? [];
    const out: [string, number][] = [];
    for (let i = 0; i < flat.length; i += 2) out.push([flat[i], Number(flat[i + 1])]);
    return out;
  }
}

// On globalThis: Next bundles each route separately, and a module-level variable
// would give every route its own in-memory store (writes in one route unseen by another).
const g = globalThis as { __crierKv?: KvStore };
export function getKv(): KvStore {
  if (!g.__crierKv) {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    g.__crierKv = url && token ? new UpstashKv(url, token) : new MemoryKv();
  }
  return g.__crierKv;
}
