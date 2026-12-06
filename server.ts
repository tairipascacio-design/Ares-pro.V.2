import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const HYPERLIQUID_INFO_URL = 'https://api.hyperliquid.xyz/info';

const ALLOWED_COINS = new Set(['ZEC', 'BTC', 'ETH', 'SOL', 'HYPE', 'ARB', 'DOGE', 'SUI']);
const INTERVAL_MS: Record<string, number> = {
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '1h': 3_600_000,
  '4h': 14_400_000,
};

interface HyperliquidUniverseItem {
  name: string;
  szDecimals: number;
  maxLeverage: number;
}

interface HyperliquidAssetCtx {
  funding: string;
  openInterest: string;
  prevDayPx: string;
  dayNtlVlm: string;
  premium?: string;
  oraclePx: string;
  markPx: string;
  midPx?: string | null;
}

interface HyperliquidCandle {
  t: number;
  T: number;
  s: string;
  i: string;
  o: string;
  c: string;
  h: string;
  l: string;
  v: string;
  n: number;
}

interface HyperliquidBookLevel {
  px: string;
  sz: string;
  n: number;
}

interface HyperliquidL2Book {
  coin: string;
  time: number;
  levels: [HyperliquidBookLevel[], HyperliquidBookLevel[]];
}

async function hlPost<T>(payload: Record<string, unknown>): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(HYPERLIQUID_INFO_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Hyperliquid HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

async function getMarketSnapshot(coin: string, interval: string) {
  const safeCoin = ALLOWED_COINS.has(coin.toUpperCase()) ? coin.toUpperCase() : 'ZEC';
  const safeInterval = INTERVAL_MS[interval] ? interval : '5m';
  const now = Date.now();
  const stepMs = INTERVAL_MS[safeInterval];
  const startTime = now - stepMs * 80;
  const btcStartTime = now - INTERVAL_MS['5m'] * 48;

  const [metaTuple, l2Book, candles, btcCandles] = await Promise.all([
    hlPost<[{ universe: HyperliquidUniverseItem[] }, HyperliquidAssetCtx[]]>({
      type: 'metaAndAssetCtxs',
    }),
    hlPost<HyperliquidL2Book>({
      type: 'l2Book',
      coin: safeCoin,
    }),
    hlPost<HyperliquidCandle[]>({
      type: 'candleSnapshot',
      req: { coin: safeCoin, interval: safeInterval, startTime, endTime: now },
    }),
    hlPost<HyperliquidCandle[]>({
      type: 'candleSnapshot',
      req: { coin: 'BTC', interval: '5m', startTime: btcStartTime, endTime: now },
    }),
  ]);

  const universe = metaTuple[0]?.universe ?? [];
  const ctxs = metaTuple[1] ?? [];

  const tickers: Record<
    string,
    {
      coin: string;
      markPx: number;
      midPx: number;
      prevDayPx: number;
      change24hPct: number;
      fundingRate: number;
      openInterest: number;
      dayVolumeUsd: number;
      maxLeverage: number;
    }
  > = {};

  universe.forEach((item, idx) => {
    if (!ALLOWED_COINS.has(item.name)) return;
    const ctx = ctxs[idx];
    if (!ctx) return;
    const markPx = Number(ctx.markPx);
    const midPx = ctx.midPx ? Number(ctx.midPx) : markPx;
    const prevDayPx = Number(ctx.prevDayPx);
    const change24hPct = prevDayPx > 0 ? ((markPx - prevDayPx) / prevDayPx) * 100 : 0;
    tickers[item.name] = {
      coin: item.name,
      markPx,
      midPx,
      prevDayPx,
      change24hPct,
      fundingRate: Number(ctx.funding) * 100,
      openInterest: Number(ctx.openInterest) * markPx,
      dayVolumeUsd: Number(ctx.dayNtlVlm),
      maxLeverage: item.maxLeverage,
    };
  });

  const bids = (l2Book?.levels?.[0] ?? []).slice(0, 14).map((lvl) => ({
    px: Number(lvl.px),
    sz: Number(lvl.sz),
    n: lvl.n,
  }));
  const asks = (l2Book?.levels?.[1] ?? []).slice(0, 14).map((lvl) => ({
    px: Number(lvl.px),
    sz: Number(lvl.sz),
    n: lvl.n,
  }));

  const formatCandles = (list: HyperliquidCandle[]) =>
    (list ?? []).map((c) => ({
      time: c.t,
      open: Number(c.o),
      high: Number(c.h),
      low: Number(c.l),
      close: Number(c.c),
      volume: Number(c.v),
      trades: c.n,
    }));

  return {
    timestamp: now,
    coin: safeCoin,
    interval: safeInterval,
    tickers,
    orderbook: {
      bids,
      asks,
      time: l2Book?.time ?? now,
    },
    candles: formatCandles(candles),
    btcCandles: formatCandles(btcCandles),
  };
}

async function createServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, network: 'Hyperliquid L1 Mainnet', timestamp: Date.now() });
  });

  app.get('/api/market', async (req: Request, res: Response) => {
    const coin = typeof req.query.coin === 'string' ? req.query.coin : 'ZEC';
    const interval = typeof req.query.interval === 'string' ? req.query.interval : '5m';
    try {
      const snapshot = await getMarketSnapshot(coin, interval);
      res.json(snapshot);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Error consultando Hyperliquid L1';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/stream', (req: Request, res: Response) => {
    const rawCoin = typeof req.query.coin === 'string' ? req.query.coin.toUpperCase() : 'ZEC';
    const coin = ALLOWED_COINS.has(rawCoin) ? rawCoin : 'ZEC';

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;

    const pushTick = async () => {
      if (closed) return;
      try {
        const [allMids, l2Book] = await Promise.all([
          hlPost<Record<string, string>>({ type: 'allMids' }),
          hlPost<HyperliquidL2Book>({ type: 'l2Book', coin }),
        ]);

        if (closed) return;

        const mids: Record<string, number> = {};
        for (const sym of ALLOWED_COINS) {
          if (allMids[sym]) {
            mids[sym] = Number(allMids[sym]);
          }
        }

        const bids = (l2Book?.levels?.[0] ?? []).slice(0, 12).map((lvl) => ({
          px: Number(lvl.px),
          sz: Number(lvl.sz),
          n: lvl.n,
        }));
        const asks = (l2Book?.levels?.[1] ?? []).slice(0, 12).map((lvl) => ({
          px: Number(lvl.px),
          sz: Number(lvl.sz),
          n: lvl.n,
        }));

        const payload = JSON.stringify({
          type: 'telemetry',
          timestamp: Date.now(),
          coin,
          mids,
          orderbook: { bids, asks },
        });
        res.write(`data: ${payload}\n\n`);
      } catch (err) {
        if (!closed) {
          const msg = err instanceof Error ? err.message : 'Stream timeout';
          res.write(`data: ${JSON.stringify({ type: 'error', message: msg })}\n\n`);
        }
      }
    };

    void pushTick();
    const timer = setInterval(() => {
      void pushTick();
    }, 2000);

    req.on('close', () => {
      closed = true;
      clearInterval(timer);
    });
  });

  app.post('/api/kill-switch', (req: Request, res: Response) => {
    const count = typeof req.body?.positionsCount === 'number' ? req.body.positionsCount : 0;
    const realizedPnl = typeof req.body?.realizedPnl === 'number' ? req.body.realizedPnl : 0;
    res.json({
      ok: true,
      action: 'kill_switch',
      liquidatedCount: count,
      realizedPnl,
      timestamp: Date.now(),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ARES/PRO v2 // TUG777] Terminal activo en http://0.0.0.0:${PORT}`);
  });
}

void createServer();
