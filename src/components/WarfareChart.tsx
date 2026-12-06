import { useState, type MouseEvent } from 'react';
import type { Candle, Position, TimeInterval } from '../types/trading';

interface WarfareChartProps {
  coin: string;
  candles: Candle[];
  livePrice: number | null;
  interval: TimeInterval;
  onIntervalChange: (interval: TimeInterval) => void;
  activePositions: Position[];
  loading: boolean;
}

const INTERVALS: TimeInterval[] = ['1m', '5m', '15m', '1h', '4h'];

export function formatPrice(val: number): string {
  if (!Number.isFinite(val) || val === 0) return '0.00';
  if (val >= 1000) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 1) return val.toFixed(2);
  return val.toFixed(4);
}

export function WarfareChart({
  coin,
  candles,
  livePrice,
  interval,
  onIntervalChange,
  activePositions,
  loading,
}: WarfareChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const visibleCandles = candles.slice(-60);
  const width = 860;
  const height = 360;
  const padLeft = 14;
  const padRight = 76;
  const padTop = 18;
  const padBottom = 64;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const coinPositions = activePositions.filter((p) => p.coin === coin);

  let minPx = Infinity;
  let maxPx = -Infinity;
  let maxVol = 0;

  for (const c of visibleCandles) {
    if (c.low < minPx) minPx = c.low;
    if (c.high > maxPx) maxPx = c.high;
    if (c.volume > maxVol) maxVol = c.volume;
  }

  for (const pos of coinPositions) {
    if (pos.entryPrice < minPx) minPx = pos.entryPrice;
    if (pos.entryPrice > maxPx) maxPx = pos.entryPrice;
  }

  if (livePrice && livePrice > 0) {
    if (livePrice < minPx) minPx = livePrice;
    if (livePrice > maxPx) maxPx = livePrice;
  }

  if (!Number.isFinite(minPx) || !Number.isFinite(maxPx) || minPx === maxPx) {
    minPx = (livePrice ?? 100) * 0.99;
    maxPx = (livePrice ?? 100) * 1.01;
  }

  const priceMargin = (maxPx - minPx) * 0.08;
  minPx -= priceMargin;
  maxPx += priceMargin;

  const yForPrice = (px: number) => {
    const ratio = (px - minPx) / (maxPx - minPx || 1);
    return padTop + plotH - ratio * plotH;
  };

  const stepX = visibleCandles.length > 0 ? plotW / visibleCandles.length : plotW;
  const candleW = Math.max(3, Math.min(10, stepX * 0.65));

  const gridTicks = Array.from({ length: 5 }, (_, i) => {
    const frac = i / 4;
    const price = maxPx - frac * (maxPx - minPx);
    const y = padTop + frac * plotH;
    return { price, y };
  });

  const hoveredCandle = hoverIdx !== null && visibleCandles[hoverIdx] ? visibleCandles[hoverIdx] : visibleCandles[visibleCandles.length - 1];

  const handleMouseMove = (e: MouseEvent<SVGSVGElement>) => {
    if (visibleCandles.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width - padLeft;
    const idx = Math.floor(relX / stepX);
    if (idx >= 0 && idx < visibleCandles.length) {
      setHoverIdx(idx);
    } else {
      setHoverIdx(null);
    }
  };

  return (
    <div className="surface-panel rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <h3 className="text-sm font-semibold text-zinc-100 whitespace-nowrap">
            Gráfico Bélico — {coin}-PERP
          </h3>
          {hoveredCandle && (
            <div className="hidden xl:flex items-center gap-3 text-xs font-mono-tabular text-zinc-400">
              <span>O {formatPrice(hoveredCandle.open)}</span>
              <span>H {formatPrice(hoveredCandle.high)}</span>
              <span>L {formatPrice(hoveredCandle.low)}</span>
              <span className={hoveredCandle.close >= hoveredCandle.open ? 'text-emerald-400' : 'text-rose-400'}>
                C {formatPrice(hoveredCandle.close)}
              </span>
              <span>Vol {hoveredCandle.volume.toFixed(1)}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#08080b] border border-white/5">
          {INTERVALS.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => onIntervalChange(tf)}
              className={`px-2.5 py-1 text-xs font-mono-tabular rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                interval === tf
                  ? 'bg-amber-400 text-black font-bold'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {loading && visibleCandles.length === 0 ? (
        <div className="h-[360px] flex items-center justify-center text-xs text-zinc-400 font-mono-tabular">
          Sincronizando velas reales de Hyperliquid L1...
        </div>
      ) : visibleCandles.length === 0 ? (
        <div className="h-[360px] flex items-center justify-center text-xs text-zinc-400 font-mono-tabular">
          Sin datos de velas disponibles para este intervalo.
        </div>
      ) : (
        <div className="relative w-full">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-[340px] md:h-[360px] select-none cursor-crosshair"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {/* Grid Lines */}
            {gridTicks.map((tick, i) => (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={width - padRight}
                  y2={tick.y}
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="3 3"
                />
                <text
                  x={width - padRight + 8}
                  y={tick.y + 4}
                  fill="#a1a1aa"
                  fontSize="11"
                  className="font-mono-tabular"
                >
                  ${formatPrice(tick.price)}
                </text>
              </g>
            ))}

            {/* Volume Bars */}
            {visibleCandles.map((c, idx) => {
              const x = padLeft + idx * stepX + stepX / 2;
              const volH = maxVol > 0 ? (c.volume / maxVol) * 34 : 0;
              const isUp = c.close >= c.open;
              return (
                <rect
                  key={`vol-${c.time}`}
                  x={x - candleW / 2}
                  y={height - 22 - volH}
                  width={candleW}
                  height={volH}
                  fill={isUp ? 'rgba(22, 163, 74, 0.28)' : 'rgba(220, 38, 38, 0.28)'}
                  rx={1}
                />
              );
            })}

            {/* Candlesticks */}
            {visibleCandles.map((c, idx) => {
              const x = padLeft + idx * stepX + stepX / 2;
              const yHigh = yForPrice(c.high);
              const yLow = yForPrice(c.low);
              const yOpen = yForPrice(c.open);
              const yClose = yForPrice(c.close);
              const isUp = c.close >= c.open;
              const bodyTop = Math.min(yOpen, yClose);
              const bodyH = Math.max(2, Math.abs(yClose - yOpen));
              const color = isUp ? '#16a34a' : '#dc2626';
              const isHovered = hoverIdx === idx;

              return (
                <g key={c.time}>
                  {isHovered && (
                    <line
                      x1={x}
                      y1={padTop}
                      x2={x}
                      y2={height - 22}
                      stroke="rgba(245, 175, 25, 0.3)"
                      strokeDasharray="2 2"
                    />
                  )}
                  <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth={1.3} />
                  <rect
                    x={x - candleW / 2}
                    y={bodyTop}
                    width={candleW}
                    height={bodyH}
                    fill={color}
                    opacity={isHovered ? 1 : 0.9}
                    rx={1}
                  />
                </g>
              );
            })}

            {/* Active Position Entry & TP/SL Lines */}
            {coinPositions.map((pos) => {
              const entryY = yForPrice(pos.entryPrice);
              return (
                <g key={pos.id}>
                  <line
                    x1={padLeft}
                    y1={entryY}
                    x2={width - padRight}
                    y2={entryY}
                    stroke="#f5af19"
                    strokeWidth={1.4}
                    strokeDasharray="5 4"
                  />
                  <rect
                    x={padLeft + 4}
                    y={entryY - 10}
                    width={118}
                    height={18}
                    rx={4}
                    fill="#18181b"
                    stroke="#f5af19"
                    strokeOpacity={0.6}
                  />
                  <text
                    x={padLeft + 10}
                    y={entryY + 3}
                    fill="#fde68a"
                    fontSize="10"
                    className="font-mono-tabular font-semibold"
                  >
                    {pos.side} ${formatPrice(pos.entryPrice)}
                  </text>
                </g>
              );
            })}

            {/* Live Price Line */}
            {livePrice && livePrice > 0 && (
              <g>
                <line
                  x1={padLeft}
                  y1={yForPrice(livePrice)}
                  x2={width - padRight}
                  y2={yForPrice(livePrice)}
                  stroke="#eab308"
                  strokeWidth={1.2}
                  strokeOpacity={0.75}
                />
                <rect
                  x={width - padRight + 2}
                  y={yForPrice(livePrice) - 10}
                  width={70}
                  height={20}
                  rx={4}
                  fill="#f5af19"
                />
                <text
                  x={width - padRight + 8}
                  y={yForPrice(livePrice) + 4}
                  fill="#09090b"
                  fontSize="11"
                  fontWeight="700"
                  className="font-mono-tabular"
                >
                  ${formatPrice(livePrice)}
                </text>
              </g>
            )}

            {/* Time Axis Labels */}
            {[0, 0.25, 0.5, 0.75, 0.98].map((frac, idx) => {
              const cIdx = Math.min(
                visibleCandles.length - 1,
                Math.max(0, Math.floor(frac * (visibleCandles.length - 1)))
              );
              const candle = visibleCandles[cIdx];
              if (!candle) return null;
              const x = padLeft + cIdx * stepX + stepX / 2;
              const label = new Date(candle.time).toLocaleTimeString('es-MX', {
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <text
                  key={`time-${idx}`}
                  x={x}
                  y={height - 6}
                  textAnchor="middle"
                  fill="#71717a"
                  fontSize="10"
                  className="font-mono-tabular"
                >
                  {label}
                </text>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
