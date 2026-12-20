import { getMarketSnapshots } from "@/db/queries";
import type {
  MarketAssetItem,
  MarketChartRange,
  MarketOverviewSummary,
  MarketReportDetail,
} from "@/types";

const EQUITY_UNIVERSE: Array<{ symbol: string; name: string }> = [
  { symbol: "NVDA", name: "NVIDIA" },
  { symbol: "AAPL", name: "Apple" },
  { symbol: "MSFT", name: "Microsoft" },
  { symbol: "GOOGL", name: "Alphabet" },
  { symbol: "AMZN", name: "Amazon" },
  { symbol: "META", name: "Meta Platforms" },
  { symbol: "AMD", name: "AMD" },
  { symbol: "TSM", name: "TSMC" },
];

const KRAKEN_CRYPTO_UNIVERSE: Array<{
  keys: string[];
  symbol: string;
  name: string;
  cgId: string;
}> = [
  { keys: ["XXBTZUSD", "XBTUSD"], symbol: "BTC", name: "Bitcoin", cgId: "bitcoin" },
  { keys: ["XETHZUSD", "ETHUSD"], symbol: "ETH", name: "Ethereum", cgId: "ethereum" },
  { keys: ["SOLUSD"], symbol: "SOL", name: "Solana", cgId: "solana" },
  { keys: ["XXRPZUSD", "XRPUSD"], symbol: "XRP", name: "XRP", cgId: "ripple" },
  { keys: ["ADAUSD"], symbol: "ADA", name: "Cardano", cgId: "cardano" },
  { keys: ["XDGUSD", "DOGEUSD"], symbol: "DOGE", name: "Dogecoin", cgId: "dogecoin" },
  { keys: ["AVAXUSD"], symbol: "AVAX", name: "Avalanche", cgId: "avalanche-2" },
  { keys: ["LINKUSD"], symbol: "LINK", name: "Chainlink", cgId: "chainlink" },
  { keys: ["DOTUSD"], symbol: "DOT", name: "Polkadot", cgId: "polkadot" },
  { keys: ["XLTCZUSD", "LTCUSD"], symbol: "LTC", name: "Litecoin", cgId: "litecoin" },
  { keys: ["BCHUSD"], symbol: "BCH", name: "Bitcoin Cash", cgId: "bitcoin-cash" },
  { keys: ["UNIUSD"], symbol: "UNI", name: "Uniswap", cgId: "uniswap" },
  { keys: ["ATOMUSD"], symbol: "ATOM", name: "Cosmos", cgId: "cosmos" },
  { keys: ["NEARUSD"], symbol: "NEAR", name: "NEAR Protocol", cgId: "near" },
  { keys: ["SUIUSD"], symbol: "SUI", name: "Sui", cgId: "sui" },
];

const COINGECKO_ID_BY_SYMBOL = new Map<string, string>([
  ["BTC", "bitcoin"],
  ["ETH", "ethereum"],
  ["SOL", "solana"],
  ["BNB", "binancecoin"],
  ["XRP", "ripple"],
  ["ADA", "cardano"],
  ["DOGE", "dogecoin"],
  ["AVAX", "avalanche-2"],
  ["LINK", "chainlink"],
  ["DOT", "polkadot"],
  ["TRX", "tron"],
  ["TON", "the-open-network"],
  ["LTC", "litecoin"],
  ["BCH", "bitcoin-cash"],
  ["UNI", "uniswap"],
  ["ATOM", "cosmos"],
  ["NEAR", "near"],
  ["SUI", "sui"],
  ["APT", "aptos"],
  ["ARB", "arbitrum"],
  ["OP", "optimism"],
  ["PEPE", "pepe"],
  ["SHIB", "shiba-inu"],
]);

let cachedMarketFeed: {
  expiresAt: number;
  assets: MarketAssetItem[];
  overview: MarketOverviewSummary;
} | null = null;

const cachedCharts = new Map<
  string,
  { expiresAt: number; detail: MarketReportDetail }
>();

function downsampleSparkline(values: number[], maxPoints = 24): number[] {
  if (values.length <= maxPoints) return values;
  const step = (values.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, idx) => {
    const val = values[Math.round(idx * step)];
    return Number(val.toFixed(val >= 10 ? 2 : 4));
  });
}

function formatCompactMoney(val: number): string {
  if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
  if (val >= 1000) return `$${val.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  return `$${val.toFixed(val >= 1 ? 2 : 4)}`;
}

async function fetchCryptoMarketsUniverse(): Promise<MarketAssetItem[]> {
  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=20&page=1&sparkline=true&price_change_percentage=1h,24h,7d",
      {
        headers: { Accept: "application/json", "User-Agent": "DearLocalhost/1.0" },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      }
    );
    if (!res.ok) throw new Error(`CoinGecko status ${res.status}`);
    const rows = (await res.json()) as Array<{
      id?: string;
      symbol?: string;
      name?: string;
      image?: string;
      current_price?: number;
      market_cap?: number;
      market_cap_rank?: number;
      total_volume?: number;
      high_24h?: number;
      low_24h?: number;
      price_change_percentage_1h_in_currency?: number | null;
      price_change_percentage_24h?: number | null;
      price_change_percentage_7d_in_currency?: number | null;
      circulating_supply?: number | null;
      ath?: number | null;
      ath_change_percentage?: number | null;
      sparkline_in_7d?: { price?: number[] };
      last_updated?: string;
    }>;

    const out: MarketAssetItem[] = [];
    for (const r of rows) {
      if (!r.symbol || typeof r.current_price !== "number") continue;
      const sym = r.symbol.toUpperCase();
      if (r.id) COINGECKO_ID_BY_SYMBOL.set(sym, r.id);
      const rawSpark = (r.sparkline_in_7d?.price ?? []).filter(
        (v) => typeof v === "number" && Number.isFinite(v)
      );
      out.push({
        symbol: sym,
        name: r.name || sym,
        kind: "crypto",
        coingeckoId: r.id,
        rank: r.market_cap_rank ?? out.length + 1,
        image: r.image ?? null,
        price: Number(r.current_price.toFixed(r.current_price >= 1 ? 2 : 4)),
        change1h:
          typeof r.price_change_percentage_1h_in_currency === "number"
            ? Number(r.price_change_percentage_1h_in_currency.toFixed(2))
            : null,
        change24h: Number((r.price_change_percentage_24h ?? 0).toFixed(2)),
        change7d:
          typeof r.price_change_percentage_7d_in_currency === "number"
            ? Number(r.price_change_percentage_7d_in_currency.toFixed(2))
            : null,
        high24h: typeof r.high_24h === "number" ? r.high_24h : null,
        low24h: typeof r.low_24h === "number" ? r.low_24h : null,
        marketCap: typeof r.market_cap === "number" ? r.market_cap : null,
        volume24h: typeof r.total_volume === "number" ? r.total_volume : null,
        circulatingSupply:
          typeof r.circulating_supply === "number" ? r.circulating_supply : null,
        ath: typeof r.ath === "number" ? r.ath : null,
        athChangePct:
          typeof r.ath_change_percentage === "number"
            ? Number(r.ath_change_percentage.toFixed(2))
            : null,
        sparkline: downsampleSparkline(rawSpark, 24),
        sourceLabel: "CoinGecko Live",
        isLive: true,
        updatedAt: r.last_updated || new Date().toISOString(),
      });
    }
    if (out.length > 0) return out;
  } catch {
    // Fall through to CoinPaprika / Kraken if CoinGecko is unavailable.
  }

  // CoinPaprika full-metrics fallback (zero API key, full mcap/1h/24h/7d/volume)
  try {
    const res = await fetch("https://api.coinpaprika.com/v1/tickers?limit=20", {
      headers: { Accept: "application/json", "User-Agent": "DearLocalhost/1.0" },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (res.ok) {
      const rows = (await res.json()) as Array<{
        id?: string;
        name?: string;
        symbol?: string;
        rank?: number;
        total_supply?: number;
        last_updated?: string;
        quotes?: {
          USD?: {
            price?: number;
            volume_24h?: number;
            market_cap?: number;
            percent_change_1h?: number;
            percent_change_24h?: number;
            percent_change_7d?: number;
            ath_price?: number;
            percent_from_price_ath?: number;
          };
        };
      }>;

      const out: MarketAssetItem[] = [];
      for (const r of rows) {
        const q = r.quotes?.USD;
        if (!r.symbol || !q || typeof q.price !== "number" || q.price <= 0) continue;
        const sym = r.symbol.toUpperCase();
        const price = Number(q.price.toFixed(q.price >= 1 ? 2 : 4));
        const c7d = typeof q.percent_change_7d === "number" ? Number(q.percent_change_7d.toFixed(2)) : 0;
        const c24h = typeof q.percent_change_24h === "number" ? Number(q.percent_change_24h.toFixed(2)) : 0;
        const c1h = typeof q.percent_change_1h === "number" ? Number(q.percent_change_1h.toFixed(2)) : 0;
        const start7d = price / (1 + c7d / 100 || 1);
        const dayAgo = price / (1 + c24h / 100 || 1);
        const hourAgo = price / (1 + c1h / 100 || 1);

        out.push({
          symbol: sym,
          name: r.name || sym,
          kind: "crypto",
          coingeckoId: COINGECKO_ID_BY_SYMBOL.get(sym),
          rank: r.rank ?? out.length + 1,
          price,
          change1h: c1h,
          change24h: c24h,
          change7d: c7d,
          marketCap: typeof q.market_cap === "number" ? q.market_cap : null,
          volume24h: typeof q.volume_24h === "number" ? q.volume_24h : null,
          circulatingSupply: typeof r.total_supply === "number" ? r.total_supply : null,
          ath: typeof q.ath_price === "number" ? q.ath_price : null,
          athChangePct:
            typeof q.percent_from_price_ath === "number"
              ? Number(q.percent_from_price_ath.toFixed(2))
              : null,
          sparkline: [start7d, (start7d + dayAgo) / 2, dayAgo, hourAgo, price],
          sourceLabel: "CoinPaprika Live",
          isLive: true,
          updatedAt: r.last_updated || new Date().toISOString(),
        });
      }
      if (out.length > 0) return out;
    }
  } catch {
    // Fall through to Kraken ticker universe.
  }

  // Kraken public multi-pair fallback
  try {
    const pairParam = KRAKEN_CRYPTO_UNIVERSE.map((c) => c.keys[0]).join(",");
    const res = await fetch(
      `https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(pairParam)}`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    if (res.ok) {
      const payload = (await res.json()) as {
        result?: Record<
          string,
          { c?: [string, string]; h?: [string, string]; l?: [string, string]; o?: string; v?: [string, string] }
        >;
      };
      const result = payload.result ?? {};
      const now = new Date().toISOString();
      const out: MarketAssetItem[] = [];
      KRAKEN_CRYPTO_UNIVERSE.forEach((meta, idx) => {
        const entry = meta.keys.map((k) => result[k]).find(Boolean);
        const last = entry?.c?.[0] ? Number(entry.c[0]) : NaN;
        const open = entry?.o ? Number(entry.o) : NaN;
        if (!Number.isFinite(last) || last <= 0) return;
        const change24h =
          Number.isFinite(open) && open > 0
            ? Number((((last - open) / open) * 100).toFixed(2))
            : 0;
        const high24h = entry?.h?.[1] ? Number(entry.h[1]) : last;
        const low24h = entry?.l?.[1] ? Number(entry.l[1]) : last;
        const volUnits = entry?.v?.[1] ? Number(entry.v[1]) : 0;
        out.push({
          symbol: meta.symbol,
          name: meta.name,
          kind: "crypto",
          coingeckoId: meta.cgId,
          rank: idx + 1,
          price: Number(last.toFixed(last >= 1 ? 2 : 4)),
          change24h,
          high24h,
          low24h,
          volume24h: volUnits > 0 ? Math.round(volUnits * last) : null,
          sparkline: Number.isFinite(open)
            ? [open, (open + low24h) / 2, (low24h + high24h) / 2, (last + open) / 2, last]
            : [last],
          sourceLabel: "Kraken Live",
          isLive: true,
          updatedAt: now,
        });
      });
      if (out.length > 0) return out;
    }
  } catch {
    // Fall back to DB snapshots below.
  }

  return [];
}

async function fetchNasdaqMarketCap(symbol: string): Promise<number | null> {
  try {
    const res = await fetch(
      `https://api.nasdaq.com/api/quote/${encodeURIComponent(symbol)}/summary?assetclass=stocks`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; DearLocalhost/1.0)",
        },
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      data?: { summaryData?: { MarketCap?: { value?: string } } };
    };
    const raw = payload.data?.summaryData?.MarketCap?.value;
    if (!raw || raw === "N/A") return null;
    const parsed = Number(raw.replace(/[^0-9.]/g, ""));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchEquityUniverse(): Promise<MarketAssetItem[]> {
  const now = new Date().toISOString();
  const results = await Promise.all(
    EQUITY_UNIVERSE.map(async ({ symbol, name }, idx): Promise<MarketAssetItem | null> => {
      try {
        const [chartRes, marketCap] = await Promise.all([
          fetch(
            `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1h&range=1mo`,
            {
              headers: { "User-Agent": "DearLocalhost/1.0" },
              signal: AbortSignal.timeout(5000),
              cache: "no-store",
            }
          ),
          fetchNasdaqMarketCap(symbol),
        ]);
        if (!chartRes.ok) return null;
        const payload = (await chartRes.json()) as {
          chart?: {
            result?: Array<{
              meta?: {
                regularMarketPrice?: number;
                regularMarketChangePercent?: number;
                chartPreviousClose?: number;
                regularMarketDayHigh?: number;
                regularMarketDayLow?: number;
                regularMarketVolume?: number;
                fiftyTwoWeekHigh?: number;
                fiftyTwoWeekLow?: number;
              };
              indicators?: {
                quote?: Array<{ close?: Array<number | null> }>;
              };
            }>;
          };
        };
        const r = payload.chart?.result?.[0];
        const meta = r?.meta;
        if (!meta || typeof meta.regularMarketPrice !== "number") return null;

        const price = Number(meta.regularMarketPrice.toFixed(2));
        const change24h = Number(
          (
            meta.regularMarketChangePercent ??
            (meta.chartPreviousClose
              ? ((price - meta.chartPreviousClose) / meta.chartPreviousClose) * 100
              : 0)
          ).toFixed(2)
        );
        const closes = (r?.indicators?.quote?.[0]?.close ?? []).filter(
          (v): v is number => typeof v === "number" && Number.isFinite(v)
        );
        const prevHour = closes.length >= 2 ? closes[closes.length - 2] : 0;
        const change1h =
          prevHour > 0 ? Number((((price - prevHour) / prevHour) * 100).toFixed(2)) : 0;

        const weekAnchor =
          closes.length >= 36
            ? closes[closes.length - 36]
            : closes.length >= 2
            ? closes[0]
            : 0;
        const change7d =
          weekAnchor > 0
            ? Number((((price - weekAnchor) / weekAnchor) * 100).toFixed(2))
            : null;

        return {
          symbol,
          name,
          kind: "tech",
          rank: idx + 1,
          price,
          change1h,
          change24h,
          change7d,
          high24h: meta.regularMarketDayHigh ?? null,
          low24h: meta.regularMarketDayLow ?? null,
          marketCap,
          volume24h:
            typeof meta.regularMarketVolume === "number"
              ? Math.round(meta.regularMarketVolume * price)
              : null,
          fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh ?? null,
          fiftyTwoWeekLow: meta.fiftyTwoWeekLow ?? null,
          sparkline: downsampleSparkline(closes.length >= 2 ? closes : [price], 24),
          sourceLabel: "Yahoo Finance Live",
          isLive: true,
          updatedAt: now,
        };
      } catch {
        return null;
      }
    })
  );

  return results.filter((x): x is MarketAssetItem => x !== null);
}

export async function fetchExpandedMarkets(forceRefresh = false): Promise<{
  assets: MarketAssetItem[];
  overview: MarketOverviewSummary;
}> {
  if (!forceRefresh && cachedMarketFeed && Date.now() < cachedMarketFeed.expiresAt) {
    return {
      assets: cachedMarketFeed.assets,
      overview: cachedMarketFeed.overview,
    };
  }

  const [cryptos, equities, dbSnapshots] = await Promise.all([
    fetchCryptoMarketsUniverse(),
    fetchEquityUniverse(),
    getMarketSnapshots(),
  ]);

  const fallbackCryptos: MarketAssetItem[] = dbSnapshots
    .filter((m) => m.kind === "crypto")
    .map((m, idx) => ({
      symbol: m.symbol,
      name: m.name,
      kind: "crypto",
      coingeckoId: COINGECKO_ID_BY_SYMBOL.get(m.symbol),
      rank: idx + 1,
      price: m.price,
      change24h: m.changePct,
      sparkline: m.sparkline,
      sourceLabel: m.isLive ? "CoinGecko Live" : "Snapshot",
      isLive: m.isLive,
      updatedAt: m.updatedAt,
    }));

  const fallbackEquities: MarketAssetItem[] = dbSnapshots
    .filter((m) => m.kind !== "crypto")
    .map((m, idx) => ({
      symbol: m.symbol,
      name: m.name,
      kind: "tech",
      rank: idx + 1,
      price: m.price,
      change24h: m.changePct,
      sparkline: m.sparkline,
      sourceLabel: m.isLive ? "Yahoo Finance Live" : "Snapshot",
      isLive: m.isLive,
      updatedAt: m.updatedAt,
    }));

  const finalCryptos = cryptos.length > 0 ? cryptos : fallbackCryptos;
  const finalEquities = equities.length > 0 ? equities : fallbackEquities;
  const assets = [...finalCryptos, ...finalEquities];

  const totalCryptoMarketCap = finalCryptos.reduce(
    (sum, c) => sum + (c.marketCap ?? 0),
    0
  );
  const totalCryptoVolume24h = finalCryptos.reduce(
    (sum, c) => sum + (c.volume24h ?? 0),
    0
  );
  const btcCap = finalCryptos.find((c) => c.symbol === "BTC")?.marketCap ?? 0;
  const btcDominancePct =
    totalCryptoMarketCap > 0 && btcCap > 0
      ? Number(((btcCap / totalCryptoMarketCap) * 100).toFixed(1))
      : null;

  const overview: MarketOverviewSummary = {
    totalCryptoMarketCap,
    totalCryptoVolume24h,
    btcDominancePct,
    advancers: assets.filter((a) => a.change24h >= 0).length,
    decliners: assets.filter((a) => a.change24h < 0).length,
    cryptoCount: finalCryptos.length,
    equityCount: finalEquities.length,
  };

  cachedMarketFeed = {
    expiresAt: Date.now() + 60_000,
    assets,
    overview,
  };

  return { assets, overview };
}

function buildAssetAnalysis(
  asset: MarketAssetItem,
  range: MarketChartRange,
  stats: MarketReportDetail["stats"]
): MarketReportDetail["analysis"] {
  const { periodReturnPct, high, low, avgPrice, volatilityPct } = stats;
  const regime: MarketReportDetail["analysis"]["regime"] =
    periodReturnPct >= 3
      ? "Bullish Momentum"
      : periodReturnPct <= -3
      ? "Pullback / Consolidation"
      : "Range-Bound";

  const positionInRange =
    high > low ? Math.round(((asset.price - low) / (high - low)) * 100) : 50;
  const vsAvgPct = avgPrice > 0 ? ((asset.price - avgPrice) / avgPrice) * 100 : 0;

  const summary =
    asset.kind === "crypto"
      ? `${asset.name} (${asset.symbol}) is trading at ${formatCompactMoney(asset.price)} (${periodReturnPct >= 0 ? "+" : ""}${periodReturnPct.toFixed(2)}% over ${range.toUpperCase()}), sitting at the ${positionInRange}th percentile of its period range (${formatCompactMoney(low)}–${formatCompactMoney(high)}) and ${Math.abs(vsAvgPct).toFixed(1)}% ${vsAvgPct >= 0 ? "above" : "below"} the period mean.`
      : `${asset.name} (${asset.symbol}) last traded at ${formatCompactMoney(asset.price)} (${periodReturnPct >= 0 ? "+" : ""}${periodReturnPct.toFixed(2)}% over ${range.toUpperCase()}), positioning at the ${positionInRange}th percentile of its ${range.toUpperCase()} band with ${volatilityPct.toFixed(2)}% realized step volatility.`;

  const keyLevels: string[] = [
    `Period Support: ${formatCompactMoney(low)}`,
    `Period Resistance: ${formatCompactMoney(high)}`,
    `Period Mean: ${formatCompactMoney(avgPrice)}`,
  ];

  if (asset.fiftyTwoWeekLow && asset.fiftyTwoWeekHigh) {
    keyLevels.push(
      `52W Band: ${formatCompactMoney(asset.fiftyTwoWeekLow)} – ${formatCompactMoney(asset.fiftyTwoWeekHigh)}`
    );
  } else if (asset.ath) {
    keyLevels.push(
      `All-Time High: ${formatCompactMoney(asset.ath)} (${asset.athChangePct?.toFixed(1) ?? "0"}%)`
    );
  }

  const highlights: string[] = [];
  if (asset.marketCap && asset.volume24h) {
    const turnover = (asset.volume24h / asset.marketCap) * 100;
    highlights.push(
      `24h Liquidity Turnover: ${turnover.toFixed(2)}% (${formatCompactMoney(asset.volume24h)} vol vs ${formatCompactMoney(asset.marketCap)} cap)`
    );
  } else if (asset.volume24h) {
    highlights.push(`24h Dollar Volume: ${formatCompactMoney(asset.volume24h)}`);
  }

  if (typeof asset.change7d === "number") {
    highlights.push(
      `7-Day Momentum: ${asset.change7d >= 0 ? "+" : ""}${asset.change7d.toFixed(2)}%`
    );
  }
  highlights.push(
    `Realized Swing Spread: ${high > 0 ? (((high - low) / low) * 100).toFixed(2) : "0.00"}% high-to-low range`
  );
  if (asset.circulatingSupply) {
    highlights.push(
      `Circulating Supply: ${Math.round(asset.circulatingSupply).toLocaleString("en-US")} ${asset.symbol}`
    );
  }

  return { regime, summary, keyLevels, highlights };
}

export async function fetchAssetReport(params: {
  symbol: string;
  range?: MarketChartRange;
  coingeckoId?: string;
}): Promise<MarketReportDetail | null> {
  const sym = params.symbol.trim().toUpperCase();
  const range: MarketChartRange = params.range ?? "7d";
  const cacheKey = `${sym}:${range}`;

  const cached = cachedCharts.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.detail;
  }

  const { assets } = await fetchExpandedMarkets();
  let asset = assets.find((a) => a.symbol === sym);

  const cgId =
    params.coingeckoId || asset?.coingeckoId || COINGECKO_ID_BY_SYMBOL.get(sym);

  if (!asset) {
    if (cgId) {
      asset = {
        symbol: sym,
        name: sym,
        kind: "crypto",
        coingeckoId: cgId,
        price: 0,
        change24h: 0,
        sparkline: [],
        sourceLabel: "CoinGecko Live",
        isLive: true,
        updatedAt: new Date().toISOString(),
      };
    } else {
      asset = {
        symbol: sym,
        name: sym,
        kind: "tech",
        price: 0,
        change24h: 0,
        sparkline: [],
        sourceLabel: "Yahoo Finance Live",
        isLive: true,
        updatedAt: new Date().toISOString(),
      };
    }
  }

  let points: Array<{ timestamp: number; price: number }> = [];

  if (asset.kind === "crypto" && cgId) {
    const daysMap: Record<MarketChartRange, string> = {
      "1d": "1",
      "7d": "7",
      "30d": "30",
      "90d": "90",
      "1y": "365",
    };
    try {
      const res = await fetch(
        `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(cgId)}/market_chart?vs_currency=usd&days=${daysMap[range]}`,
        {
          headers: { Accept: "application/json", "User-Agent": "DearLocalhost/1.0" },
          signal: AbortSignal.timeout(6000),
          cache: "no-store",
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { prices?: Array<[number, number]> };
        const raw = (data.prices ?? []).filter(
          (p) => Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number"
        );
        const maxPts = 96;
        const step = raw.length > maxPts ? (raw.length - 1) / (maxPts - 1) : 1;
        for (let i = 0; i < (raw.length > maxPts ? maxPts : raw.length); i++) {
          const [ts, val] = raw[Math.round(i * step)];
          points.push({
            timestamp: ts,
            price: Number(val.toFixed(val >= 10 ? 2 : 4)),
          });
        }
      }
    } catch {
      // Fall back to sparkline below if CoinGecko chart is throttled.
    }
  } else {
    const yahooParams: Record<MarketChartRange, { interval: string; range: string }> = {
      "1d": { interval: "5m", range: "1d" },
      "7d": { interval: "1h", range: "5d" },
      "30d": { interval: "1d", range: "1mo" },
      "90d": { interval: "1d", range: "3mo" },
      "1y": { interval: "1wk", range: "1y" },
    };
    const yp = yahooParams[range];
    try {
      const res = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${yp.interval}&range=${yp.range}`,
        {
          headers: { "User-Agent": "DearLocalhost/1.0" },
          signal: AbortSignal.timeout(6000),
          cache: "no-store",
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          chart?: {
            result?: Array<{
              meta?: {
                regularMarketPrice?: number;
                fiftyTwoWeekHigh?: number;
                fiftyTwoWeekLow?: number;
                regularMarketDayHigh?: number;
                regularMarketDayLow?: number;
              };
              timestamp?: number[];
              indicators?: { quote?: Array<{ close?: Array<number | null> }> };
            }>;
          };
        };
        const r = data.chart?.result?.[0];
        const timestamps = r?.timestamp ?? [];
        const closes = r?.indicators?.quote?.[0]?.close ?? [];
        for (let i = 0; i < Math.min(timestamps.length, closes.length); i++) {
          const c = closes[i];
          if (typeof c === "number" && Number.isFinite(c)) {
            points.push({
              timestamp: timestamps[i] * 1000,
              price: Number(c.toFixed(2)),
            });
          }
        }
        if (r?.meta?.regularMarketPrice && asset.price === 0) {
          asset = {
            ...asset,
            price: Number(r.meta.regularMarketPrice.toFixed(2)),
            fiftyTwoWeekHigh: r.meta.fiftyTwoWeekHigh ?? asset.fiftyTwoWeekHigh,
            fiftyTwoWeekLow: r.meta.fiftyTwoWeekLow ?? asset.fiftyTwoWeekLow,
            high24h: r.meta.regularMarketDayHigh ?? asset.high24h,
            low24h: r.meta.regularMarketDayLow ?? asset.low24h,
          };
        }
      }
    } catch {
      // Fall back to sparkline below.
    }
  }

  if (points.length < 2 && asset.sparkline.length >= 2) {
    const nowMs = Date.now();
    const spanMs = 7 * 86_400_000;
    const sparkLen = asset.sparkline.length;
    points = asset.sparkline.map((p, idx) => ({
      timestamp: nowMs - spanMs + Math.round((idx / (sparkLen - 1)) * spanMs),
      price: p,
    }));
  }

  if (points.length === 0 && asset.price > 0) {
    points = [
      { timestamp: Date.now() - 3_600_000, price: asset.price },
      { timestamp: Date.now(), price: asset.price },
    ];
  }

  if (points.length === 0) return null;

  const prices = points.map((p) => p.price);
  const open = prices[0];
  const latest = asset.price > 0 ? asset.price : prices[prices.length - 1];
  if (asset.price === 0) asset = { ...asset, price: latest };

  const high = Math.max(...prices);
  const low = Math.min(...prices);
  const avgPrice = prices.reduce((s, v) => s + v, 0) / prices.length;
  const periodReturnPct = open > 0 ? ((latest - open) / open) * 100 : 0;

  let sqDiffSum = 0;
  let stepCount = 0;
  for (let i = 1; i < prices.length; i++) {
    if (prices[i - 1] > 0) {
      const ret = ((prices[i] - prices[i - 1]) / prices[i - 1]) * 100;
      sqDiffSum += ret * ret;
      stepCount++;
    }
  }
  const volatilityPct = stepCount > 0 ? Math.sqrt(sqDiffSum / stepCount) : 0;

  const stats = {
    open: Number(open.toFixed(open >= 10 ? 2 : 4)),
    high: Number(high.toFixed(high >= 10 ? 2 : 4)),
    low: Number(low.toFixed(low >= 10 ? 2 : 4)),
    avgPrice: Number(avgPrice.toFixed(avgPrice >= 10 ? 2 : 4)),
    periodReturnPct: Number(periodReturnPct.toFixed(2)),
    volatilityPct: Number(volatilityPct.toFixed(2)),
  };

  const detail: MarketReportDetail = {
    asset,
    range,
    points,
    stats,
    analysis: buildAssetAnalysis(asset, range, stats),
  };

  cachedCharts.set(cacheKey, {
    expiresAt: Date.now() + 60_000,
    detail,
  });

  return detail;
}
