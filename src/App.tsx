import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, BarChart3, Coins, Compass, Crosshair, Mic, MicOff } from 'lucide-react';
import { BtcOracle } from './components/BtcOracle';
import { OrderbookPanel } from './components/OrderbookPanel';
import { OrderTicket } from './components/OrderTicket';
import { computePositionPnl, PositionsAndConsole } from './components/PositionsAndConsole';
import { SweepHunter } from './components/SweepHunter';
import { formatPrice, WarfareChart } from './components/WarfareChart';
import type {
  Candle,
  CoinSymbol,
  ConsoleLogEntry,
  MarketSnapshot,
  ModuleView,
  Orderbook,
  Position,
  TickerInfo,
  TimeInterval,
} from './types/trading';
import { hablar, playClick, playKaChing, playKillAlert } from './utils/audio';

const COINS: CoinSymbol[] = ['ZEC', 'BTC', 'ETH', 'SOL', 'HYPE'];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function formatCompactUsd(val: number): string {
  if (!Number.isFinite(val) || val === 0) return '$0';
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(0)}`;
}

export default function App() {
  const [coin, setCoin] = useState<CoinSymbol>('ZEC');
  const [interval, setIntervalState] = useState<TimeInterval>('5m');
  const [activeModule, setActiveModule] = useState<ModuleView>('chart');
  const [selectedSide, setSelectedSide] = useState<'LONG' | 'SHORT'>('LONG');

  const [tickers, setTickers] = useState<Record<string, TickerInfo>>({});
  const [mids, setMids] = useState<Record<string, number>>({});
  const [candles, setCandles] = useState<Candle[]>([]);
  const [btcCandles, setBtcCandles] = useState<Candle[]>([]);
  const [orderbook, setOrderbook] = useState<Orderbook>({ bids: [], asks: [] });

  const [loadingMarket, setLoadingMarket] = useState(true);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [streamStatus, setStreamStatus] = useState<'connected' | 'reconnecting' | 'error'>('reconnecting');

  const [positions, setPositions] = useState<Position[]>([]);
  const seededInitialRef = useRef(false);

  const [voiceActive, setVoiceActive] = useState(false);
  const voiceActiveRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  const [kachingFlash, setKachingFlash] = useState(false);
  const [realizedPnlSession, setRealizedPnlSession] = useState(0);

  const [logs, setLogs] = useState<ConsoleLogEntry[]>([
    {
      id: 'init-1',
      timestamp: Date.now(),
      level: 'system',
      message: 'Ares/Pro. v2 y TUG777 enlazados al feed real de Hyperliquid L1.',
    },
  ]);

  const appendLog = useCallback((level: ConsoleLogEntry['level'], message: string) => {
    setLogs((prev) => [
      ...prev.slice(-60),
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        level,
        message,
      },
    ]);
  }, []);

  const triggerKachingEffect = useCallback((profitAmount: number, reason: string) => {
    playKaChing();
    setKachingFlash(true);
    setTimeout(() => setKachingFlash(false), 750);
    setRealizedPnlSession((prev) => prev + profitAmount);
    appendLog('kaching', `${reason} +$${profitAmount.toFixed(2)} USDT`);
    hablar(`¡Ka-chín! ${profitAmount.toFixed(0)} dólares en la bolsa, chico. El mundo es tuyo.`);
  }, [appendLog]);

  // Fetch initial & interval-switched market snapshot from Hyperliquid L1 proxy
  const fetchMarket = useCallback(async (targetCoin: CoinSymbol, targetInterval: TimeInterval) => {
    setLoadingMarket(true);
    setMarketError(null);
    try {
      const res = await fetch(`/api/market?coin=${targetCoin}&interval=${targetInterval}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as MarketSnapshot;
      setTickers(data.tickers);
      setOrderbook(data.orderbook);
      setCandles(data.candles);
      setBtcCandles(data.btcCandles);

      const nextMids: Record<string, number> = {};
      for (const [sym, t] of Object.entries(data.tickers)) {
        nextMids[sym] = t.midPx || t.markPx;
      }
      setMids((prev) => ({ ...prev, ...nextMids }));

      // Seed one realistic ZEC-PERP x3 LONG position anchored to real Hyperliquid price on first load
      if (!seededInitialRef.current && data.tickers['ZEC']) {
        seededInitialRef.current = true;
        const zecMark = data.tickers['ZEC'].markPx;
        setPositions([
          {
            id: 'pos-zec-core',
            coin: 'ZEC',
            side: 'LONG',
            leverage: 3,
            entryPrice: Number((zecMark * 0.958).toFixed(2)),
            marginUsd: 300,
            openedAt: Date.now() - 1_800_000,
          },
        ]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error consultando Hyperliquid L1';
      setMarketError(msg);
      appendLog('alert', `Fallo de lectura Hyperliquid L1: ${msg}`);
    } finally {
      setLoadingMarket(false);
    }
  }, [appendLog]);

  useEffect(() => {
    void fetchMarket(coin, interval);
  }, [coin, interval, fetchMarket]);

  // Real-time Server-Sent Events stream from Hyperliquid L1
  useEffect(() => {
    setStreamStatus('reconnecting');
    const es = new EventSource(`/api/stream?coin=${coin}`);

    es.onopen = () => {
      setStreamStatus('connected');
    };

    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as {
          type: string;
          coin?: string;
          mids?: Record<string, number>;
          orderbook?: Orderbook;
          message?: string;
        };

        if (payload.type === 'telemetry' && payload.mids) {
          setStreamStatus('connected');
          setMids((prev) => ({ ...prev, ...payload.mids }));
          if (payload.orderbook) {
            setOrderbook(payload.orderbook);
          }

          const liveCoinPx = payload.mids[coin];
          if (liveCoinPx) {
            setCandles((prev) => {
              if (prev.length === 0) return prev;
              const updated = [...prev];
              const last = { ...updated[updated.length - 1] };
              last.close = liveCoinPx;
              if (liveCoinPx > last.high) last.high = liveCoinPx;
              if (liveCoinPx < last.low) last.low = liveCoinPx;
              updated[updated.length - 1] = last;
              return updated;
            });
          }
        } else if (payload.type === 'error') {
          setStreamStatus('reconnecting');
        }
      } catch {
        // Ignore malformed tick
      }
    };

    es.onerror = () => {
      setStreamStatus('error');
    };

    return () => {
      es.close();
    };
  }, [coin]);

  // Auto-check TP/SL hits against real Hyperliquid prices
  useEffect(() => {
    if (positions.length === 0) return;

    const triggered: Array<{ pos: Position; pnlUsd: number; reason: string }> = [];
    for (const pos of positions) {
      const px = mids[pos.coin];
      if (!px) continue;
      if (pos.tpPrice) {
        const hitTp = pos.side === 'LONG' ? px >= pos.tpPrice : px <= pos.tpPrice;
        if (hitTp) {
          const { pnlUsd } = computePositionPnl(pos, px);
          triggered.push({ pos, pnlUsd, reason: `Take Profit ${pos.coin}-PERP` });
          continue;
        }
      }
      if (pos.slPrice) {
        const hitSl = pos.side === 'LONG' ? px <= pos.slPrice : px >= pos.slPrice;
        if (hitSl) {
          const { pnlUsd } = computePositionPnl(pos, px);
          triggered.push({ pos, pnlUsd, reason: `Stop Loss ${pos.coin}-PERP` });
        }
      }
    }

    if (triggered.length > 0) {
      const triggeredIds = new Set(triggered.map((t) => t.pos.id));
      setPositions((prev) => prev.filter((p) => !triggeredIds.has(p.id)));
      for (const item of triggered) {
        if (item.pnlUsd >= 0) {
          triggerKachingEffect(item.pnlUsd, `[${item.reason}]`);
        } else {
          playKillAlert();
          setRealizedPnlSession((prev) => prev + item.pnlUsd);
          appendLog('alert', `[${item.reason}] Cerrado en $${item.pnlUsd.toFixed(2)} USDT`);
        }
      }
    }
  }, [mids, positions, appendLog, triggerKachingEffect]);

  const handleClosePosition = useCallback((id: string) => {
    playClick();
    setPositions((prev) => {
      const target = prev.find((p) => p.id === id);
      if (!target) return prev;
      const livePx = mids[target.coin] ?? target.entryPrice;
      const { pnlUsd } = computePositionPnl(target, livePx);
      if (pnlUsd >= 0) {
        triggerKachingEffect(pnlUsd, `[CIERRE ${target.coin}-PERP]`);
      } else {
        setRealizedPnlSession((s) => s + pnlUsd);
        appendLog('trade', `Posición ${target.coin}-PERP cerrada en ${pnlUsd.toFixed(2)} USDT`);
        hablar(`Posición cerrada en ${target.coin}. Seguimos en pie, chico.`);
      }
      return prev.filter((p) => p.id !== id);
    });
  }, [mids, appendLog, triggerKachingEffect]);

  const handleKillSwitch = useCallback(async () => {
    playKillAlert();
    const count = positions.length;
    const totalClosePnl = positions.reduce((sum, p) => {
      const px = mids[p.coin] ?? p.entryPrice;
      return sum + computePositionPnl(p, px).pnlUsd;
    }, 0);

    setPositions([]);
    setRealizedPnlSession((prev) => prev + totalClosePnl);
    appendLog(
      'alert',
      `KILL SWITCH EJECUTADO: ${count} posiciones liquidadas (${totalClosePnl >= 0 ? '+' : ''}$${totalClosePnl.toFixed(2)} USDT).`
    );
    hablar('Kill switch activado, chico. Todo liquidado al instante. Nadie toca nuestro dinero.');

    try {
      await fetch('/api/kill-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ positionsCount: count, realizedPnl: totalClosePnl }),
      });
    } catch {
      // Already logged locally
    }
  }, [positions, mids, appendLog]);

  const handleSimulateKaChing = useCallback(() => {
    const simulatedProfit = Number((Math.random() * 240 + 85).toFixed(2));
    triggerKachingEffect(simulatedProfit, '[CA-CHÍN TEST]');
  }, [triggerKachingEffect]);

  const handleExecuteOrder = useCallback(
    (params: {
      coin: CoinSymbol;
      side: 'LONG' | 'SHORT';
      leverage: number;
      marginUsd: number;
      tpPct?: number;
      slPct?: number;
    }) => {
      playClick();
      const entry = mids[params.coin] ?? tickers[params.coin]?.markPx;
      if (!entry) return;

      const dir = params.side === 'LONG' ? 1 : -1;
      const tpPrice = params.tpPct
        ? entry * (1 + (dir * params.tpPct) / (100 * params.leverage))
        : undefined;
      const slPrice = params.slPct
        ? entry * (1 - (dir * params.slPct) / (100 * params.leverage))
        : undefined;

      const newPos: Position = {
        id: `pos-${Date.now()}`,
        coin: params.coin,
        side: params.side,
        leverage: params.leverage,
        entryPrice: entry,
        marginUsd: params.marginUsd,
        tpPrice,
        slPrice,
        openedAt: Date.now(),
      };

      setPositions((prev) => [newPos, ...prev]);
      appendLog(
        'trade',
        `Orden ejecutada: ${params.coin}-PERP ${params.side} x${params.leverage} @ $${formatPrice(entry)} ($${params.marginUsd} margen)`
      );
      hablar(`Adentro en ${params.coin} ${params.side}. Vamos con todo.`);
    },
    [mids, tickers, appendLog]
  );

  // Voice Control Toggle
  const toggleVoiceControl = useCallback(() => {
    playClick();
    if (voiceActiveRef.current) {
      voiceActiveRef.current = false;
      setVoiceActive(false);
      recognitionRef.current?.stop();
      appendLog('voice', 'Control de voz táctico desactivado.');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      appendLog('alert', 'Este navegador no soporta SpeechRecognition para comandos de voz.');
      hablar('Tu navegador no soporta micrófono táctico, chico.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'es-MX';
    rec.continuous = true;
    rec.interimResults = false;

    rec.onstart = () => {
      voiceActiveRef.current = true;
      setVoiceActive(true);
      appendLog('voice', 'Control de voz táctico activado. Comandos: "kill switch", "cachín", "oráculo", "sweep", "gráfico".');
      hablar('Control de voz táctico activado. Dime qué quieres hacer, chico.');
    };

    rec.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      const cmd = last?.[0]?.transcript?.trim().toLowerCase() ?? '';
      if (!cmd) return;
      appendLog('voice', `Comando detectado: "${cmd}"`);

      if (cmd.includes('kill switch') || cmd.includes('cerrar todo') || cmd.includes('liquidar')) {
        void handleKillSwitch();
      } else if (cmd.includes('cachín') || cmd.includes('kachin') || cmd.includes('dinero')) {
        handleSimulateKaChing();
      } else if (cmd.includes('oráculo') || cmd.includes('oraculo')) {
        setActiveModule('oracle');
      } else if (cmd.includes('sweep') || cmd.includes('liquidez')) {
        setActiveModule('sweep');
      } else if (cmd.includes('gráfico') || cmd.includes('grafico')) {
        setActiveModule('chart');
      } else if (cmd.includes('bitcoin') || cmd.includes('btc')) {
        setCoin('BTC');
      } else if (cmd.includes('zec')) {
        setCoin('ZEC');
      } else if (cmd.includes('solana') || cmd.includes('sol')) {
        setCoin('SOL');
      } else if (cmd.includes('ethereum') || cmd.includes('eth')) {
        setCoin('ETH');
      }
    };

    rec.onerror = () => {
      voiceActiveRef.current = false;
      setVoiceActive(false);
    };

    rec.onend = () => {
      if (voiceActiveRef.current) {
        try {
          rec.start();
        } catch {
          voiceActiveRef.current = false;
          setVoiceActive(false);
        }
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      appendLog('alert', 'No se pudo iniciar el micrófono.');
    }
  }, [appendLog, handleKillSwitch, handleSimulateKaChing]);

  useEffect(() => {
    return () => {
      voiceActiveRef.current = false;
      recognitionRef.current?.stop();
    };
  }, []);

  const currentTicker = tickers[coin];
  const livePrice = mids[coin] ?? currentTicker?.markPx ?? null;
  const change24h = currentTicker?.change24hPct ?? 0;

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="border-b border-white/[0.07] bg-[#0a0a0e]">
        <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="/"
            className="text-base md:text-lg font-display-gold tracking-wider whitespace-nowrap shrink-0"
          >
            Ares/Pro. v2
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {COINS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => {
                  playClick();
                  setCoin(sym);
                }}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 cursor-pointer ${
                  coin === sym
                    ? 'text-amber-300 border-b border-amber-400'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {sym}-PERP
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-4 shrink-0">
            <span className="text-sm md:text-base font-display-gold tracking-widest whitespace-nowrap shrink-0">
              TUG777
            </span>
            <button
              type="button"
              onClick={toggleVoiceControl}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                voiceActive
                  ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-[#121218] hover:bg-[#1a1a22] text-zinc-200 border-white/10'
              }`}
            >
              {voiceActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-zinc-400" />}
              <span>{voiceActive ? 'VOZ ON' : 'VOZ OFF'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] w-full mx-auto px-4 md:px-6 py-5 space-y-4 flex-1">
        {/* Mobile Asset Switcher */}
        <div className="flex md:hidden items-center gap-2 overflow-x-auto pb-1">
          {COINS.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => {
                playClick();
                setCoin(sym);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono-tabular whitespace-nowrap shrink-0 cursor-pointer border ${
                coin === sym
                  ? 'bg-amber-400 text-black font-bold border-amber-400'
                  : 'bg-[#0e0e12] text-zinc-300 border-white/10'
              }`}
            >
              {sym}-PERP
            </button>
          ))}
        </div>

        {/* Market Strip & Live Hyperliquid Telemetry */}
        <section className="surface-panel rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 md:gap-6">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg md:text-xl font-bold tracking-tight text-white">
                  {coin}-PERP
                </h1>
                <span className="text-xs font-mono-tabular text-amber-300">
                  x{currentTicker?.maxLeverage ?? 20} Max
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-zinc-400 mt-0.5">
                <span
                  className={`inline-block w-1.5 h-1.5 rounded-full ${
                    streamStatus === 'connected'
                      ? 'bg-emerald-400'
                      : streamStatus === 'reconnecting'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-rose-500'
                  }`}
                />
                <span>
                  {streamStatus === 'connected'
                    ? 'Hyperliquid L1 En Vivo'
                    : streamStatus === 'reconnecting'
                      ? 'Sincronizando Hyperliquid L1...'
                      : 'Enlace L1 interrumpido'}
                </span>
                <span>·</span>
                <span className="font-mono-tabular">
                  PnL Sesión: {realizedPnlSession >= 0 ? '+' : ''}${realizedPnlSession.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="h-8 w-px bg-white/10 hidden sm:block" />

            <div className="flex flex-wrap items-center gap-5 md:gap-7 font-mono-tabular">
              <div>
                <div className="text-[11px] text-zinc-400">Precio Mark</div>
                <div className="text-lg font-bold text-white">
                  {livePrice ? `$${formatPrice(livePrice)}` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Cambio 24h</div>
                <div className={`text-sm font-bold ${change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {currentTicker ? `${change24h >= 0 ? '+' : ''}${change24h.toFixed(2)}%` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Funding 1h</div>
                <div className="text-sm font-semibold text-zinc-200">
                  {currentTicker
                    ? `${currentTicker.fundingRate >= 0 ? '+' : ''}${currentTicker.fundingRate.toFixed(4)}%`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Volumen 24h</div>
                <div className="text-sm font-semibold text-zinc-200">
                  {currentTicker ? formatCompactUsd(currentTicker.dayVolumeUsd) : '—'}
                </div>
              </div>
              <div className="hidden sm:block">
                <div className="text-[11px] text-zinc-400">Open Interest</div>
                <div className="text-sm font-semibold text-zinc-200">
                  {currentTicker ? formatCompactUsd(currentTicker.openInterest) : '—'}
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSimulateKaChing}
            className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-black text-xs font-extrabold tracking-wide transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Coins className="w-4 h-4" />
            <span>&quot;Cachín&quot; Test</span>
          </button>
        </section>

        {marketError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-200">
            <span>Error conectando a Hyperliquid L1: {marketError}</span>
            <button
              type="button"
              onClick={() => void fetchMarket(coin, interval)}
              className="px-3 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {/* Module Switcher */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              playClick();
              setActiveModule('chart');
            }}
            className={`surface-panel rounded-xl px-4 py-3 text-left flex items-center justify-between transition-colors cursor-pointer ${
              activeModule === 'chart'
                ? 'border-amber-400/70 bg-[#14141a]'
                : 'hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <BarChart3 className={`w-4 h-4 ${activeModule === 'chart' ? 'text-amber-300' : 'text-zinc-400'}`} />
              <span className="text-xs font-bold text-zinc-100">Gráfico Bélico</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-emerald-400">LIVE</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              setActiveModule('oracle');
            }}
            className={`surface-panel rounded-xl px-4 py-3 text-left flex items-center justify-between transition-colors cursor-pointer ${
              activeModule === 'oracle'
                ? 'border-amber-400/70 bg-[#14141a]'
                : 'hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Compass className={`w-4 h-4 ${activeModule === 'oracle' ? 'text-amber-300' : 'text-zinc-400'}`} />
              <span className="text-xs font-bold text-zinc-100">Oráculo BTC</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-amber-300">SYNC</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              setActiveModule('sweep');
            }}
            className={`surface-panel rounded-xl px-4 py-3 text-left flex items-center justify-between transition-colors cursor-pointer ${
              activeModule === 'sweep'
                ? 'border-amber-400/70 bg-[#14141a]'
                : 'hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Crosshair className={`w-4 h-4 ${activeModule === 'sweep' ? 'text-amber-300' : 'text-zinc-400'}`} />
              <span className="text-xs font-bold text-zinc-100">Sweep Hunter</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-zinc-300 flex items-center gap-1">
              <Activity className="w-3 h-3 text-amber-300" />
              L2 SCAN
            </span>
          </button>
        </section>

        {/* Main Trading Viewport */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8">
            {activeModule === 'chart' && (
              <WarfareChart
                coin={coin}
                candles={candles}
                livePrice={livePrice}
                interval={interval}
                onIntervalChange={(tf) => {
                  playClick();
                  setIntervalState(tf);
                }}
                activePositions={positions}
                loading={loadingMarket}
              />
            )}
            {activeModule === 'oracle' && (
              <BtcOracle
                coin={coin}
                assetCandles={candles}
                btcCandles={btcCandles}
                btcTicker={tickers['BTC']}
                assetTicker={currentTicker}
              />
            )}
            {activeModule === 'sweep' && (
              <SweepHunter
                coin={coin}
                candles={candles}
                orderbook={orderbook}
                onTriggerLimitIdea={(side, price) => {
                  playClick();
                  setSelectedSide(side);
                  appendLog(
                    'system',
                    `Sweep Hunter marcó nivel ${side} en ${coin}-PERP @ $${formatPrice(price)}`
                  );
                }}
              />
            )}
          </div>

          <div className="lg:col-span-4 space-y-4">
            <OrderbookPanel
              coin={coin}
              orderbook={orderbook}
              onSelectPrice={(px) => {
                playClick();
                appendLog('system', `Nivel L2 seleccionado en ${coin}-PERP: $${formatPrice(px)}`);
              }}
            />
            <OrderTicket
              coin={coin}
              markPrice={livePrice}
              maxLeverage={currentTicker?.maxLeverage ?? 20}
              selectedSide={selectedSide}
              onSideChange={(s) => {
                playClick();
                setSelectedSide(s);
              }}
              onExecuteOrder={handleExecuteOrder}
            />
          </div>
        </section>

        {/* Active Positions + Tactical Console & Kill Switch */}
        <PositionsAndConsole
          positions={positions}
          mids={mids}
          logs={logs}
          onClosePosition={handleClosePosition}
          onKillSwitch={() => void handleKillSwitch()}
          kachingFlash={kachingFlash}
        />
      </main>
    </div>
  );
}
