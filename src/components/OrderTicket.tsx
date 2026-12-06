import { useState, type FormEvent } from 'react';
import type { CoinSymbol } from '../types/trading';
import { formatPrice } from './WarfareChart';

interface OrderTicketProps {
  coin: CoinSymbol;
  markPrice: number | null;
  maxLeverage: number;
  selectedSide: 'LONG' | 'SHORT';
  onSideChange: (side: 'LONG' | 'SHORT') => void;
  onExecuteOrder: (params: {
    coin: CoinSymbol;
    side: 'LONG' | 'SHORT';
    leverage: number;
    marginUsd: number;
    tpPct?: number;
    slPct?: number;
  }) => void;
}

export function OrderTicket({
  coin,
  markPrice,
  maxLeverage,
  selectedSide,
  onSideChange,
  onExecuteOrder,
}: OrderTicketProps) {
  const [leverage, setLeverage] = useState(3);
  const [marginUsd, setMarginUsd] = useState('250');
  const [tpPct, setTpPct] = useState('12');
  const [slPct, setSlPct] = useState('6');

  const safeMaxLev = Math.min(25, Math.max(3, maxLeverage || 20));
  const clampedLev = Math.min(leverage, safeMaxLev);
  const parsedMargin = Math.max(10, Number(marginUsd) || 0);
  const notional = parsedMargin * clampedLev;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!markPrice || parsedMargin <= 0) return;
    onExecuteOrder({
      coin,
      side: selectedSide,
      leverage: clampedLev,
      marginUsd: parsedMargin,
      tpPct: Number(tpPct) > 0 ? Number(tpPct) : undefined,
      slPct: Number(slPct) > 0 ? Number(slPct) : undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="surface-panel rounded-xl p-4 space-y-3.5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-zinc-100">Ejecución Táctica</h3>
        <span className="text-xs font-mono-tabular text-zinc-400">
          {markPrice ? `$${formatPrice(markPrice)}` : 'Cargando...'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#08080b] border border-white/5">
        <button
          type="button"
          onClick={() => onSideChange('LONG')}
          className={`py-2 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            selectedSide === 'LONG'
              ? 'bg-emerald-600 text-white'
              : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          LONG
        </button>
        <button
          type="button"
          onClick={() => onSideChange('SHORT')}
          className={`py-2 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            selectedSide === 'SHORT'
              ? 'bg-rose-600 text-white'
              : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          SHORT
        </button>
      </div>

      <div>
        <div className="flex items-center justify-between text-xs mb-1">
          <label htmlFor="margin-input" className="text-zinc-400">Margen (USDT)</label>
          <span className="font-mono-tabular text-zinc-300">
            Notional ${notional.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </span>
        </div>
        <input
          id="margin-input"
          type="number"
          min={10}
          step={10}
          value={marginUsd}
          onChange={(e) => setMarginUsd(e.target.value)}
          className="w-full rounded-lg bg-[#08080b] border border-white/10 px-3 py-2 text-sm font-mono-tabular text-zinc-100 focus:outline-none focus:border-amber-400"
        />
      </div>

      <div>
        <div className="flex items-center justify-between text-xs mb-1">
          <label htmlFor="lev-range" className="text-zinc-400">Apalancamiento</label>
          <span className="font-mono-tabular font-bold text-amber-300">x{clampedLev}</span>
        </div>
        <input
          id="lev-range"
          type="range"
          min={1}
          max={safeMaxLev}
          value={clampedLev}
          onChange={(e) => setLeverage(Number(e.target.value))}
          className="w-full accent-amber-400 cursor-pointer"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="tp-input" className="block text-[11px] text-zinc-400 mb-1">
            Take Profit (%)
          </label>
          <input
            id="tp-input"
            type="number"
            min={0}
            step={1}
            value={tpPct}
            onChange={(e) => setTpPct(e.target.value)}
            className="w-full rounded-lg bg-[#08080b] border border-white/10 px-2.5 py-1.5 text-xs font-mono-tabular text-emerald-300 focus:outline-none focus:border-emerald-400"
          />
        </div>
        <div>
          <label htmlFor="sl-input" className="block text-[11px] text-zinc-400 mb-1">
            Stop Loss (%)
          </label>
          <input
            id="sl-input"
            type="number"
            min={0}
            step={1}
            value={slPct}
            onChange={(e) => setSlPct(e.target.value)}
            className="w-full rounded-lg bg-[#08080b] border border-white/10 px-2.5 py-1.5 text-xs font-mono-tabular text-rose-300 focus:outline-none focus:border-rose-400"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={!markPrice}
        className={`w-full py-2.5 px-4 rounded-lg text-xs font-bold tracking-wide transition-colors cursor-pointer disabled:opacity-50 ${
          selectedSide === 'LONG'
            ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
            : 'bg-rose-600 hover:bg-rose-500 text-white'
        }`}
      >
        Abrir {coin}-PERP {selectedSide} x{clampedLev}
      </button>
    </form>
  );
}
