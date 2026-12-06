import type { Candle, Orderbook } from '../types/trading';
import { formatPrice } from './WarfareChart';

interface SweepHunterProps {
  coin: string;
  candles: Candle[];
  orderbook: Orderbook;
  onTriggerLimitIdea: (side: 'LONG' | 'SHORT', price: number) => void;
}

export function SweepHunter({
  coin,
  candles,
  orderbook,
  onTriggerLimitIdea,
}: SweepHunterProps) {
  const totalBidVol = orderbook.bids.reduce((acc, b) => acc + b.sz, 0);
  const totalAskVol = orderbook.asks.reduce((acc, a) => acc + a.sz, 0);
  const totalVol = totalBidVol + totalAskVol || 1;
  const bidRatioPct = (totalBidVol / totalVol) * 100;

  const topBidWall = [...orderbook.bids].sort((a, b) => b.sz - a.sz)[0];
  const topAskWall = [...orderbook.asks].sort((a, b) => b.sz - a.sz)[0];

  const sweeps = candles
    .slice(-24)
    .map((c) => {
      const body = Math.max(Math.abs(c.close - c.open), c.close * 0.0002);
      const upperWick = c.high - Math.max(c.open, c.close);
      const lowerWick = Math.min(c.open, c.close) - c.low;
      if (lowerWick > body * 1.75) {
        return {
          time: c.time,
          type: 'Barrido Alcista (Stop-Hunt Inferior)',
          side: 'LONG' as const,
          price: c.low,
          ratio: (lowerWick / body).toFixed(1),
        };
      }
      if (upperWick > body * 1.75) {
        return {
          time: c.time,
          type: 'Barrido Bajista (Stop-Hunt Superior)',
          side: 'SHORT' as const,
          price: c.high,
          ratio: (upperWick / body).toFixed(1),
        };
      }
      return null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .reverse()
    .slice(0, 5);

  return (
    <div className="surface-panel rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">
            Sweep Hunter — Liquidez y Muros ({coin}-PERP)
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Escáner de barridos de liquidez en mechas y muros institucionales L2
          </p>
        </div>
        <div className="font-mono-tabular text-xs">
          <span className="text-zinc-400">Presión L2: </span>
          <span className={bidRatioPct >= 50 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
            {bidRatioPct.toFixed(1)}% Bids / {(100 - bidRatioPct).toFixed(1)}% Asks
          </span>
        </div>
      </div>

      {/* Imbalance Bar */}
      <div className="h-2 w-full rounded-full bg-rose-500/30 overflow-hidden mb-4">
        <div
          className="h-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${bidRatioPct}%` }}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <div className="surface-inset rounded-lg p-3 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-zinc-400">Mayor Muro Bid (Soporte)</div>
            <div className="text-base font-bold font-mono-tabular text-emerald-400 mt-0.5">
              {topBidWall ? `$${formatPrice(topBidWall.px)}` : '—'}
            </div>
            <div className="text-xs font-mono-tabular text-zinc-500">
              {topBidWall ? `${topBidWall.sz.toFixed(2)} ${coin}` : 'Sin lectura'}
            </div>
          </div>
          {topBidWall && (
            <button
              type="button"
              onClick={() => onTriggerLimitIdea('LONG', topBidWall.px)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-600/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Preparar Long
            </button>
          )}
        </div>

        <div className="surface-inset rounded-lg p-3 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-zinc-400">Mayor Muro Ask (Resistencia)</div>
            <div className="text-base font-bold font-mono-tabular text-rose-400 mt-0.5">
              {topAskWall ? `$${formatPrice(topAskWall.px)}` : '—'}
            </div>
            <div className="text-xs font-mono-tabular text-zinc-500">
              {topAskWall ? `${topAskWall.sz.toFixed(2)} ${coin}` : 'Sin lectura'}
            </div>
          </div>
          {topAskWall && (
            <button
              type="button"
              onClick={() => onTriggerLimitIdea('SHORT', topAskWall.px)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600/20 text-rose-300 border border-rose-500/30 hover:bg-rose-600/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Preparar Short
            </button>
          )}
        </div>
      </div>

      <div className="surface-inset rounded-lg p-3">
        <div className="text-xs font-semibold text-zinc-300 mb-2">
          Barridos Detectados en Velas Recientes
        </div>
        {sweeps.length === 0 ? (
          <div className="py-4 text-xs text-zinc-500 font-mono-tabular">
            Sin mechas anómalas (&gt;1.75x cuerpo) en las últimas 24 velas.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {sweeps.map((sw, idx) => (
              <div
                key={`${sw.time}-${idx}`}
                className="py-2 flex items-center justify-between gap-3 text-xs font-mono-tabular"
              >
                <div className="min-w-0">
                  <span className={sw.side === 'LONG' ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                    {sw.type}
                  </span>
                  <span className="text-zinc-500 ml-2">
                    Mecha {sw.ratio}x · {new Date(sw.time).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <span className="text-zinc-200 shrink-0">${formatPrice(sw.price)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
