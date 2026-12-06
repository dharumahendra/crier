import { writeFileSync } from "node:fs";
import { devices, expect, test, type Page } from "@playwright/test";
import { engage } from "./helpers";

/**
 * Performance checks against a running deployment (PERF=1, set E2E_BASE_URL):
 *   TC-N01  call page on a throttled phone (Lighthouse mobile profile): LCP, and
 *           time from opening a shared link with a brand-new wallet to a usable trade button
 *   TC-N02  20 Backs of 1 mUSDC: click to confirmed, p50 / p95
 * Results go to ../target/perf.json. Spends ~20 mUSDC and ~0.0001 SOL of test funds.
 */
test.skip(!process.env.PERF, "set PERF=1");
test.describe.configure({ mode: "serial" });

async function liveCall(page: Page): Promise<string> {
  const r = await page.request.get("/api/snapshot");
  const snap = (await r.json()) as { calls: { address: string; phase: string; endTs: number; asset: string }[] };
  const now = Date.now() / 1000;
  const live = snap.calls.filter((c) => c.phase === "live" && c.endTs - now > 20 * 60).sort((a, b) => b.endTs - a.endTs);
  if (!live.length) throw new Error("no call with 20+ minutes left");
  return live[0].address;
}

const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))];
const results: Record<string, unknown> = {};

test.use({ ...devices["Pixel 7"] });

test("TC-N01: throttled mobile load and time to a usable trade button", async ({ page, context }, info) => {
  test.skip(info.project.name !== "mobile", "mobile profile only");
  test.setTimeout(5 * 60_000);
  const call = await liveCall(page);
  const runs: { lcp: number; ready: number }[] = [];
  for (let i = 0; i < 3; i++) {
    await context.clearCookies();
    const p = await context.newPage();
    const cdp = await context.newCDPSession(p);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    // A brand-new visitor: no burner in localStorage.
    await p.addInitScript(() => {
      if (!sessionStorage.getItem("perf-cleared")) {
        localStorage.clear();
        sessionStorage.setItem("perf-cleared", "1");
      }
    });
    const t0 = Date.now();
    await p.goto(`/c/${call}`, { waitUntil: "load" });
    await engage(p); // a human gesture starts funding
    const lcp = await p.evaluate(
      () =>
        new Promise<number>((resolve) => {
          new PerformanceObserver((l) => {
            const e = l.getEntries();
            resolve(e[e.length - 1].startTime);
          }).observe({ type: "largest-contentful-paint", buffered: true });
          setTimeout(() => resolve(-1), 5000);
        }),
    );
    await expect(p.getByTestId("trade-submit")).toBeEnabled({ timeout: 120_000 });
    runs.push({ lcp: Math.round(lcp), ready: Date.now() - t0 });
    await p.close();
  }
  results.tcN01 = { call, runs, medianLcpMs: pct(runs.map((r) => r.lcp), 50), medianReadyMs: pct(runs.map((r) => r.ready), 50) };
  console.log(JSON.stringify(results.tcN01));
});

test("TC-N02: 20 trades, click to confirmed", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "mobile profile only");
  test.setTimeout(10 * 60_000);
  const call = await liveCall(page);
  await page.goto(`/c/${call}`);
  await engage(page); // a human gesture starts funding
  await page.getByTestId("side-back").click();
  await page.locator("#amount").fill("1");
  const times: number[] = [];
  let lastHref: string | null = null;
  const link = page.getByTestId("trade-notice").getByRole("link");
  for (let i = 0; i < 20; i++) {
    await expect(page.getByTestId("trade-submit")).toBeEnabled({ timeout: 120_000 });
    const t0 = Date.now();
    await page.getByTestId("trade-submit").click();
    // Done when the notice links a transaction we have not seen yet.
    await expect
      .poll(
        async () => {
          const href = (await link.count()) ? await link.getAttribute("href") : null;
          return href !== null && href !== lastHref;
        },
        { timeout: 120_000, intervals: [100] },
      )
      .toBe(true);
    await expect(page.getByTestId("trade-notice")).toContainText("Backed");
    lastHref = await link.getAttribute("href");
    times.push(Date.now() - t0);
  }
  // The signer of this tx is the Crier team's test wallet: add it to BUILDER_WALLETS so /stats labels its trades.
  console.log(`last perf trade (its signer goes in BUILDER_WALLETS): ${lastHref}`);
  results.tcN02 = { call, lastTx: lastHref, trades: times.length, p50Ms: pct(times, 50), p95Ms: pct(times, 95), times };
  console.log(JSON.stringify({ p50Ms: results.tcN02 && pct(times, 50), p95Ms: pct(times, 95) }));
  writeFileSync("../target/perf.json", JSON.stringify({ base: process.env.E2E_BASE_URL, at: new Date().toISOString(), ...results }, null, 1));
});
