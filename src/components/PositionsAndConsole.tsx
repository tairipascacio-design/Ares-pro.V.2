import { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import type { ConsoleLogEntry, Position } from '../types/trading';
import { formatPrice } from './WarfareChart';

interface PositionsAndConsoleProps {
  positions: Position[];
  mids: Record<string, number>;
  logs: ConsoleLogEntry[];
  onClosePosition: (id: string) => void;
  onKillSwitch: () => void;
  kachingFlash: boolean;
}

export function computePositionPnl(pos: Position, markPrice: number) {
  if (!markPrice || !pos.entryPrice) {
    return { pnlUsd: 0, roePct: 0 };
  }
  const dir = pos.side === 'LONG' ? 1 : -1;
  const priceDiffPct = ((markPrice - pos.entryPrice) / pos.entryPrice) * dir;
  const roePct = priceDiffPct * pos.leverage * 100;
  const pnlUsd = pos.marginUsd * (roePct / 100);
  return { pnlUsd, roePct };
}

export function PositionsAndConsole({
  positions,
  mids,
  logs,
  onClosePosition,
  onKillSwitch,
  kachingFlash,
}: PositionsAndConsoleProps) {
  const [confirmKill, setConfirmKill] = useState(false);

  const totalUnrealized = positions.reduce((sum, pos) => {
    const px = mids[pos.coin] ?? pos.entryPrice;
    return sum + computePositionPnl(pos, px).pnlUsd;
  }, 0);

  const handleKillClick = () => {
    if (!confirmKill) {
      setConfirmKill(true);
      setTimeout(() => setConfirmKill(false), 4500);
      return;
    }
    setConfirmKill(false);
    onKillSwitch();
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Posiciones Activas */}
      <div className={`surface-panel rounded-xl p-4 transition-shadow ${kachingFlash ? 'animate-kaching' : ''}`}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2 text-xs">
            <h3 className="text-sm font-semibold text-zinc-100">
              Posiciones Activas ({positions.length})
            </h3>
            <span className="text-zinc-600">·</span>
            <span className="text-zinc-400">Agent Wallet Paper Sync</span>
          </div>
          <div className="text-xs font-mono-tabular font-bold">
            <span className="text-zinc-400 mr-1.5">Total PnL:</span>
            <span className={totalUnrealized >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {totalUnrealized >= 0 ? '+' : ''}${totalUnrealized.toFixed(2)}
            </span>
          </div>
        </div>

        {positions.length === 0 ? (
          <div className="surface-inset rounded-lg py-8 px-4 text-center">
            <p className="text-xs text-zinc-400">
              Sin posiciones abiertas en el libro. Ejecuta una orden táctica para entrar al mercado.
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
            {positions.map((pos) => {
              const livePx = mids[pos.coin] ?? pos.entryPrice;
              const { pnlUsd, roePct } = computePositionPnl(pos, livePx);
              const isPositive = pnlUsd >= 0;

              return (
                <div
                  key={pos.id}
                  className="surface-inset rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-mono-tabular">
                      <span className="font-bold text-zinc-100">{pos.coin}-PERP</span>
                      <span className={pos.side === 'LONG' ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                        {pos.side} x{pos.leverage}
                      </span>
                      <span className="text-zinc-500">·</span>
                      <span className="text-zinc-400">${pos.marginUsd} Margen</span>
                    </div>
                    <div className="text-[11px] font-mono-tabular text-zinc-400 mt-1">
                      Entrada ${formatPrice(pos.entryPrice)} · Mark ${formatPrice(livePx)}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right font-mono-tabular">
                      <div className={`text-sm font-bold ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isPositive ? '+' : ''}${pnlUsd.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        ROE {isPositive ? '+' : ''}{roePct.toFixed(2)}%
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onClosePosition(pos.id)}
                      title="Cerrar posición"
                      className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Consola Táctica & Kill Switch */}
      <div className="surface-panel rounded-xl p-4 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-sm font-semibold text-zinc-100">Consola Táctica y Voz</h3>
            <span className="text-[11px] font-mono-tabular text-zinc-400">
              {logs.length} eventos
            </span>
          </div>

          <div className="surface-inset rounded-lg p-3 h-[142px] overflow-y-auto space-y-1.5 font-mono-tabular text-[11px]">
            {logs.map((entry) => {
              const timeStr = new Date(entry.timestamp).toLocaleTimeString('es-MX', {
                hour12: false,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              });
              const colorClass =
                entry.level === 'kaching'
                  ? 'text-amber-300 font-semibold'
                  : entry.level === 'alert'
                    ? 'text-rose-400 font-semibold'
                    : entry.level === 'voice'
                      ? 'text-sky-300'
                      : entry.level === 'trade'
                        ? 'text-emerald-300'
                        : 'text-zinc-300';

              return (
                <div key={entry.id} className={colorClass}>
                  <span className="text-zinc-500 mr-2">[{timeStr}]</span>
                  <span>{entry.message}</span>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleKillClick}
          className={`w-full py-2.5 px-4 rounded-lg text-xs font-bold tracking-wider uppercase transition-colors flex items-center justify-center gap-2 cursor-pointer border ${
            confirmKill
              ? 'bg-rose-600 text-white border-rose-400'
              : 'bg-rose-600/85 hover:bg-rose-600 text-white border-rose-500/60'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>
            {confirmKill
              ? 'Confirmar Kill Switch (Clic para liquidar todo ahora)'
              : 'Kill Switch — Liquidar Todo'}
          </span>
        </button>
      </div>
    </section>
  );
}
