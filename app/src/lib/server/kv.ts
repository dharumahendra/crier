import { MemoryKv, UpstashKv, type KvStore } from "@crier/core";

/** The KV classes live in @crier/core (shared with the notifier); this picks the app's store. */
export { MemoryKv, UpstashKv, type CounterStore, type KvStore } from "@crier/core";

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
