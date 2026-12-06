import type { Candle, TickerInfo } from '../types/trading';
import { formatPrice } from './WarfareChart';

interface BtcOracleProps {
  coin: string;
  assetCandles: Candle[];
  btcCandles: Candle[];
  btcTicker?: TickerInfo;
  assetTicker?: TickerInfo;
}

function computeCorrelation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 4) return 0;
  const xs = a.slice(-n);
  const ys = b.slice(-n);
  const meanX = xs.reduce((acc, v) => acc + v, 0) / n;
  const meanY = ys.reduce((acc, v) => acc + v, 0) / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  return den > 0 ? num / den : 0;
}

export function BtcOracle({
  coin,
  assetCandles,
  btcCandles,
  btcTicker,
  assetTicker,
}: BtcOracleProps) {
  const sliceBtc = btcCandles.slice(-36);
  const sliceAsset = assetCandles.slice(-36);

  const btcReturns = sliceBtc.slice(1).map((c, i) => ((c.close - sliceBtc[i].close) / (sliceBtc[i].close || 1)) * 100);
  const assetReturns = sliceAsset.slice(1).map((c, i) => ((c.close - sliceAsset[i].close) / (sliceAsset[i].close || 1)) * 100);
  const corr = computeCorrelation(btcReturns, assetReturns);

  const btcBase = sliceBtc[0]?.close ?? 1;
  const assetBase = sliceAsset[0]?.close ?? 1;
  const btcNormalized = sliceBtc.map((c) => ((c.close - btcBase) / btcBase) * 100);
  const assetNormalized = sliceAsset.map((c) => ((c.close - assetBase) / assetBase) * 100);

  const allVals = [...btcNormalized, ...assetNormalized, 0];
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const range = maxVal - minVal || 1;

  const width = 820;
  const height = 220;
  const padX = 24;
  const padY = 20;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const buildPolyline = (series: number[]) =>
    series
      .map((v, i) => {
        const x = padX + (series.length > 1 ? (i / (series.length - 1)) * plotW : 0);
        const y = padY + plotH - ((v - minVal) / range) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const btcChange = btcTicker?.change24hPct ?? 0;
  const btcTrend = btcChange >= 0.6 ? 'Alcista Fuerte' : btcChange <= -0.6 ? 'Bajista Presión' : 'Consolidación';

  return (
    <div className="surface-panel rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">
            Oráculo BTC — Correlación Macro ({coin} vs BTC)
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Sincronización de retornos 5m en tiempo real desde Hyperliquid L1
          </p>
        </div>
        <div className="text-right font-mono-tabular">
          <div className="text-xs text-zinc-400">Régimen BTC</div>
          <div className={`text-sm font-bold ${btcChange >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {btcTrend} ({btcChange >= 0 ? '+' : ''}{btcChange.toFixed(2)}%)
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <div className="surface-inset rounded-lg p-3">
          <div className="text-[11px] text-zinc-400">BTC Mark Price</div>
          <div className="text-base font-bold font-mono-tabular text-zinc-100 mt-1">
            ${btcTicker ? formatPrice(btcTicker.markPx) : '—'}
          </div>
        </div>
        <div className="surface-inset rounded-lg p-3">
          <div className="text-[11px] text-zinc-400">Correlación (r)</div>
          <div className="text-base font-bold font-mono-tabular text-amber-300 mt-1">
            {corr.toFixed(2)}
          </div>
        </div>
        <div className="surface-inset rounded-lg p-3">
          <div className="text-[11px] text-zinc-400">Funding BTC (1h)</div>
          <div className="text-base font-bold font-mono-tabular text-zinc-100 mt-1">
            {btcTicker ? `${btcTicker.fundingRate >= 0 ? '+' : ''}${btcTicker.fundingRate.toFixed(4)}%` : '—'}
          </div>
        </div>
        <div className="surface-inset rounded-lg p-3">
          <div className="text-[11px] text-zinc-400">Funding {coin} (1h)</div>
          <div className="text-base font-bold font-mono-tabular text-zinc-100 mt-1">
            {assetTicker ? `${assetTicker.fundingRate >= 0 ? '+' : ''}${assetTicker.fundingRate.toFixed(4)}%` : '—'}
          </div>
        </div>
      </div>

      <div className="surface-inset rounded-lg p-3">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="text-zinc-400">Rendimiento normalizado (%)</span>
          <div className="flex items-center gap-4 font-mono-tabular">
            <span className="text-amber-300">● BTC-PERP</span>
            <span className="text-emerald-400">● {coin}-PERP</span>
          </div>
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[210px]">
          <line
            x1={padX}
            y1={padY + plotH - ((0 - minVal) / range) * plotH}
            x2={width - padX}
            y2={padY + plotH - ((0 - minVal) / range) * plotH}
            stroke="rgba(255,255,255,0.12)"
            strokeDasharray="4 4"
          />
          {btcNormalized.length > 1 && (
            <polyline
              fill="none"
              stroke="#f5af19"
              strokeWidth={2}
              points={buildPolyline(btcNormalized)}
            />
          )}
          {assetNormalized.length > 1 && (
            <polyline
              fill="none"
              stroke="#16a34a"
              strokeWidth={2}
              points={buildPolyline(assetNormalized)}
            />
          )}
        </svg>
      </div>
    </div>
  );
}
