export type CoinSymbol = 'ZEC' | 'BTC' | 'ETH' | 'SOL' | 'HYPE' | 'ARB' | 'DOGE' | 'SUI';

export type TimeInterval = '1m' | '5m' | '15m' | '1h' | '4h';

export type ModuleView = 'chart' | 'oracle' | 'sweep';

export interface TickerInfo {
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

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades: number;
}

export interface OrderbookLevel {
  px: number;
  sz: number;
  n: number;
}

export interface Orderbook {
  bids: OrderbookLevel[];
  asks: OrderbookLevel[];
  time?: number;
}

export interface MarketSnapshot {
  timestamp: number;
  coin: CoinSymbol;
  interval: TimeInterval;
  tickers: Record<string, TickerInfo>;
  orderbook: Orderbook;
  candles: Candle[];
  btcCandles: Candle[];
}

export interface Position {
  id: string;
  coin: CoinSymbol;
  side: 'LONG' | 'SHORT';
  leverage: number;
  entryPrice: number;
  marginUsd: number;
  tpPrice?: number;
  slPrice?: number;
  openedAt: number;
}

export interface ConsoleLogEntry {
  id: string;
  timestamp: number;
  level: 'system' | 'kaching' | 'alert' | 'voice' | 'trade';
  message: string;
}
