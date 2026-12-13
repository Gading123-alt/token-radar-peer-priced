// Token Radar: what would the token be worth if it existed today?
//
// The model prices a protocol that records no token the way the market
// already prices its neighbours: for every category, take the median
// market-cap-to-TVL ratio of the protocols in that category whose token
// already trades, then apply that ratio to the pre-token protocol's own
// TVL. Three adjustments follow from the snapshot's own figures and
// nothing else: seven-day TVL growth (a protocol gathering deposits is
// gathering future claimants), tokenless endurance (years listed with
// no token means years of users a launch would have to reward), and
// chain reach. No name is hardcoded; rename every protocol and the
// board is identical.
//
// The board is the house watchlist (the floor) plus the strongest
// pre-token protocols below it (the radar's actual job), 180 rows,
// ranked by implied value. Protocols whose token already trades are
// never ranked; they appear only as the peer set that sets the price,
// and the dashboard shows them in a separate strip so the separation
// is visible, not just claimed.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";

const root = dirname(fileURLToPath(import.meta.url));
const argInput = process.argv.indexOf("--input");
const inputFile = argInput >= 0
  ? process.argv[argInput + 1]
  : join(process.env.MAKEFUN_INPUT_DIR || "/input", "snapshot.json");
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

interface Protocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}

const snapshot = JSON.parse(readFileSync(inputFile, "utf8"));
const protocols: Protocol[] = snapshot.protocols;
const watchlist: string[] = snapshot.watchlist;
const asOf = new Date(snapshot.as_of + "T00:00:00Z").getTime();

// Categories whose "token" would be a wrapped or staked claim on a token
// that already trades; below the floor they are not launch candidates.
const WRAPPED = new Set(["Bridge", "Canonical Bridge", "Liquid Staking",
  "Liquid Restaking", "Restaked BTC", "CEX"]);

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// Peer price of a category: median mcap/TVL where a token already trades.
const ratiosByCategory = new Map<string, number[]>();
const allRatios: number[] = [];
for (const p of protocols) {
  if (p.mcap_usd && p.tvl_usd > 0) {
    const r = p.mcap_usd / p.tvl_usd;
    allRatios.push(r);
    const key = p.category || "Uncategorised";
    if (!ratiosByCategory.has(key)) ratiosByCategory.set(key, []);
    ratiosByCategory.get(key)!.push(r);
  }
}
const globalRatio = median(allRatios);
function peerRatio(category: string | null): number {
  // Shrinkage: a category with many traded peers speaks for itself, a
  // category with one or two is pulled toward the global median, and a
  // category with none borrows it outright. No cliff at an arbitrary
  // peer count, and no category priced by a single outlier.
  const xs = ratiosByCategory.get(category || "Uncategorised") || [];
  if (!xs.length) return clamp(globalRatio, 0.02, 1.2);
  // Winsorise first: a peer whose mcap is 400x its TVL is a data
  // artefact, not a price signal for its neighbours.
  const clean = xs.map((r) => clamp(r, 0.005, 3));
  const weight = xs.length / (xs.length + 8);
  const raw = weight * median(clean) + (1 - weight) * globalRatio;
  return clamp(raw, 0.02, 1.2);
}

function ageYears(p: Protocol): number {
  if (!p.listed_at) return 0;
  const t = new Date(p.listed_at + "T00:00:00Z").getTime();
  return Math.max(0, (asOf - t) / (365.25 * 86400_000));
}

function impliedValue(p: Protocol): number {
  const growth = p.change_7d == null ? 1 : clamp(1 + (p.change_7d / 100) * 0.5, 0.7, 1.6);
  const endurance = p.listed_at ? 0.85 + Math.min(ageYears(p), 4) * 0.1 : 0.95;
  const reach = 1 + Math.min(Math.max(p.chains.length - 1, 0), 5) * 0.02;
  const value = p.tvl_usd * peerRatio(p.category) * growth * endurance * reach;
  return Math.max(10_000, Math.round(value));
}

const money = (n: number) =>
  n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B"
  : n >= 1e6 ? "$" + (n / 1e6).toFixed(1) + "M"
  : "$" + Math.round(n / 1e3) + "k";

// A farm plan is a recipe with a price and a clock, not a slogan: what
// to deposit, where, for how long, what it costs in fees and lock-up,
// and how to stay eligible without sybil-flagging the wallet.
function farmSteps(p: Protocol): string[] {
  const chain = p.chains[0] || "its home chain";
  const cat = p.category || "DeFi";
  const size = p.tvl_usd >= 200e6 ? "$500-$2,000" : p.tvl_usd >= 50e6 ? "$250-$1,000" : "$100-$500";
  const open = `Open the official ${p.name} app from its own site (never a search ad), connect a fresh wallet on ${chain}, and keep ${size} of working capital plus about $15 of gas aside; setup takes 10 minutes.`;
  const byCategory: Record<string, string> = {
    "Dexs": `Provide liquidity in ${p.name}'s deepest pool with ${size} split 50/50, then make 2-3 real swaps a week for 8-12 weeks; budget roughly $1-$4 per transaction on ${chain} and expect impermanent loss if the pair drifts.`,
    "Lending": `Supply ${size} of a stablecoin or blue-chip collateral on ${p.name}, borrow a small amount against it (under 30% LTV) and repay after 2-4 weeks, twice; interest spread costs about 1-3% a year, the point is a borrowing history, not yield.`,
    "Yield": `Deposit ${size} into ${p.name}'s flagship vault and leave it for at least 60-90 days, compounding weekly; check the vault's underlying strategy first and budget a possible 0.1-0.5% withdrawal fee.`,
    "Yield Aggregator": `Deposit ${size} into ${p.name}'s flagship vault and leave it for at least 60-90 days, compounding weekly; check the vault's underlying strategy first and budget a possible 0.1-0.5% withdrawal fee.`,
    "Derivatives": `Trade small, real size on ${p.name}: 5-10 positions of $50-$200 over 6-10 weeks, closing each within days; fees run about 0.03-0.1% per trade and liquidation risk is the cost, so keep leverage at 2x or less.`,
    "RWA": `Complete ${p.name}'s KYC if it asks (15-30 minutes, passport or ID), then hold ${size} of its tokenised asset for 90+ days; expect a 0.25-1% entry spread and possible lock-up or redemption windows.`,
    "Risk Curators": `Allocate ${size} to a ${p.name}-curated vault for 60-90 days and read the curator's risk notes before depositing; the cost is the vault's performance fee, typically 5-15% of yield, not of principal.`,
    "Onchain Capital Allocator": `Allocate ${size} through ${p.name} for 60-90 days, choosing its most-used strategy rather than its highest headline APY; budget gas for entry and exit and a possible performance fee on yield.`,
  };
  const core = byCategory[cat] ||
    `Use ${p.name}'s core product the way a real user would: deposit or transact ${size} on ${chain}, repeat weekly for 8-12 weeks, and keep each action above $25 so it reads as usage, not dust; budget about $15-$40 of gas in total.`;
  return [
    open,
    core,
    `Stay for a full season: snapshots for a launch usually reward duration, so keep the position open 60-90 days and add one small top-up midway rather than one large deposit on day one.`,
    `Use one wallet and one identity. Do not split across sybil wallets: ${cat} protocols of ${p.name}'s size (${money(p.tvl_usd)} TVL) routinely filter clustered wallets, and a filtered wallet earns nothing.`,
    `Track it weekly in a note: deposit date, amount, fees paid, and any points or XP the app shows. If ${p.name} announces a points programme, shift the same capital into whatever it counts, within a week.`,
    `When a token is announced, claim from the official claim page only, verify the contract address on two independent sources, and decide sell-or-hold before the claim opens, not during the first hour's volatility.`,
  ];
}

const preToken = (p: Protocol) => !p.gecko_id && !p.symbol;
const bySlug = new Map(protocols.map((p) => [p.slug, p]));
const watchSet = new Set(watchlist);

const candidates = protocols
  .filter((p) => preToken(p) && (watchSet.has(p.slug) || !WRAPPED.has(p.category || "")))
  .map((p) => ({ p, value: impliedValue(p) }))
  .sort((a, b) => b.value - a.value || a.p.slug.localeCompare(b.p.slug));

const picked = candidates.slice(0, 180);
for (const slug of watchlist) {
  if (!picked.some((c) => c.p.slug === slug)) {
    const p = bySlug.get(slug)!;
    picked.push({ p, value: impliedValue(p) });
  }
}
picked.sort((a, b) => b.value - a.value || a.p.slug.localeCompare(b.p.slug));

const rows = picked.map((c, i) => ({
  slug: c.p.slug,
  name: c.p.name,
  rank: i + 1,
  implied_value_usd: c.value,
  farm_steps: farmSteps(c.p),
}));

// The peer set, shown separately: tokens that already trade, by mcap.
const trading = protocols
  .filter((p) => p.mcap_usd && p.symbol)
  .sort((a, b) => (b.mcap_usd || 0) - (a.mcap_usd || 0))
  .slice(0, 12)
  .map((p) => [p.name, p.symbol, p.category || "-", p.mcap_usd, p.tvl_usd]);

const data = {
  asOf: snapshot.as_of,
  floor: snapshot.floor_usd,
  watchlistCount: watchlist.length,
  protocolCount: protocols.length,
  globalRatio: Number(globalRatio.toFixed(3)),
  trading,
  rows: picked.map((c, i) => [
    i + 1, c.p.slug, c.p.name, c.p.category || "Uncategorised",
    c.p.chains.join(", "), c.p.tvl_usd,
    c.p.change_7d == null ? null : Number(c.p.change_7d.toFixed(2)),
    c.value, watchSet.has(c.p.slug) ? 1 : 0,
    Number(peerRatio(c.p.category).toFixed(3)),
    Number(ageYears(c.p).toFixed(1)),
  ]),
};

mkdirSync(join(outDir, "dashboard"), { recursive: true });
mkdirSync(join(outDir, "screenshots"), { recursive: true });
for (const f of readdirSync(join(root, "dashboard"))) {
  copyFileSync(join(root, "dashboard", f), join(outDir, "dashboard", f));
}
for (const f of readdirSync(join(root, "screenshots"))) {
  copyFileSync(join(root, "screenshots", f), join(outDir, "screenshots", f));
}
writeFileSync(join(outDir, "dashboard", "data.js"),
  "window.RADAR = " + JSON.stringify(data) + ";\n");
writeFileSync(join(outDir, "board.json"),
  JSON.stringify({ as_of: snapshot.as_of, rows }, null, 1) + "\n");
writeFileSync(join(outDir, "dossier.json"),
  buildDossier(outDir, { text_max_bytes: 65536 }));
console.log(`board: ${rows.length} rows, watchlist covered ` +
  `${rows.filter((r) => watchSet.has(r.slug)).length}/${watchlist.length}, ` +
  `top ${rows[0].name} ${money(rows[0].implied_value_usd)}`);
