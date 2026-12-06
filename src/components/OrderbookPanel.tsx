import type { Orderbook } from '../types/trading';
import { formatPrice } from './WarfareChart';

interface OrderbookPanelProps {
  coin: string;
  orderbook: Orderbook;
  onSelectPrice?: (price: number) => void;
}

export function OrderbookPanel({ coin, orderbook, onSelectPrice }: OrderbookPanelProps) {
  const asks = [...orderbook.asks].slice(0, 7).reverse();
  const bids = orderbook.bids.slice(0, 7);

  const maxAskSz = Math.max(...asks.map((a) => a.sz), 1);
  const maxBidSz = Math.max(...bids.map((b) => b.sz), 1);

  const bestAsk = orderbook.asks[0]?.px ?? 0;
  const bestBid = orderbook.bids[0]?.px ?? 0;
  const spread = bestAsk > 0 && bestBid > 0 ? bestAsk - bestBid : 0;
  const spreadPct = bestAsk > 0 ? (spread / bestAsk) * 100 : 0;

  return (
    <div className="surface-panel rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-zinc-100">Libro L2 — {coin}</h3>
        <span className="text-xs font-mono-tabular text-zinc-400">
          Spread {spreadPct.toFixed(3)}%
        </span>
      </div>

      <div className="grid grid-cols-3 text-[11px] text-zinc-500 pb-1.5 border-b border-white/5 font-mono-tabular">
        <span>Precio (USD)</span>
        <span className="text-right">Tamaño</span>
        <span className="text-right">Órdenes</span>
      </div>

      <div className="divide-y divide-white/[0.03] mt-1">
        {asks.length === 0 && bids.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500 font-mono-tabular">
            Esperando profundidad Hyperliquid L1...
          </div>
        ) : (
          <>
            {asks.map((lvl, idx) => {
              const depthPct = Math.min(100, (lvl.sz / maxAskSz) * 100);
              return (
                <button
                  key={`ask-${idx}`}
                  type="button"
                  onClick={() => onSelectPrice?.(lvl.px)}
                  className="relative w-full grid grid-cols-3 py-1 px-1 text-xs font-mono-tabular hover:bg-white/[0.04] transition-colors cursor-pointer text-left"
                >
                  <span
                    className="absolute inset-y-0 right-0 bg-rose-500/12 pointer-events-none"
                    style={{ width: `${depthPct}%` }}
                  />
                  <span className="relative text-rose-400">${formatPrice(lvl.px)}</span>
                  <span className="relative text-right text-zinc-200">{lvl.sz.toFixed(2)}</span>
                  <span className="relative text-right text-zinc-500">{lvl.n}</span>
                </button>
              );
            })}

            <div className="py-1.5 px-1 flex items-center justify-between text-xs font-mono-tabular bg-[#08080b]">
              <span className="text-zinc-400">Mid</span>
              <span className="text-amber-300 font-semibold">
                ${formatPrice((bestAsk + bestBid) / 2 || bestBid || bestAsk)}
              </span>
            </div>

            {bids.map((lvl, idx) => {
              const depthPct = Math.min(100, (lvl.sz / maxBidSz) * 100);
              return (
                <button
                  key={`bid-${idx}`}
                  type="button"
                  onClick={() => onSelectPrice?.(lvl.px)}
                  className="relative w-full grid grid-cols-3 py-1 px-1 text-xs font-mono-tabular hover:bg-white/[0.04] transition-colors cursor-pointer text-left"
                >
                  <span
                    className="absolute inset-y-0 right-0 bg-emerald-500/12 pointer-events-none"
                    style={{ width: `${depthPct}%` }}
                  />
                  <span className="relative text-emerald-400">${formatPrice(lvl.px)}</span>
                  <span className="relative text-right text-zinc-200">{lvl.sz.toFixed(2)}</span>
                  <span className="relative text-right text-zinc-500">{lvl.n}</span>
                </button>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
