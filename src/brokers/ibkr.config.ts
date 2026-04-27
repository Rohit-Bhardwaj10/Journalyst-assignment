import { parse, isValid } from "date-fns";
import type { BrokerConfig } from "../types.js";

/**
 * IBKR (Interactive Brokers) broker configuration.
 *
 * Detection signature: `TradeID`, `AccountID`, and `Buy/Sell` must all be
 * present. IBKR uses PascalCase and mixed-case headers — do NOT lowercase
 * before comparing, as that would break disambiguation from other brokers.
 *
 * Currency IS a column (`Currency`) so no inferCurrency needed.
 * Symbols use dot notation (e.g. "EUR.USD") — normalised to slash notation.
 * IBKR provides a pre-computed `NetAmount` column used for totalAmount.
 */
export const IBKRConfig: BrokerConfig = {
  brokerName: "ibkr",

  detect(headers: string[]): boolean {
    return (
      headers.includes("TradeID") &&
      headers.includes("AccountID") &&
      headers.includes("Buy/Sell")
    );
  },

  fieldMap: {
    symbol: "Symbol",
    side: "Buy/Sell",
    quantity: "Quantity",
    price: "TradePrice",
    currency: "Currency",
    executedAt: "DateTime",
  },

  /**
   * IBKR uses two date formats in the wild:
   *   1. ISO 8601 with time:  "2026-01-15T10:30:00"  → parsed by new Date()
   *   2. US short date:       "04/03/2026"            → parsed by date-fns
   */
  parseDate(raw: string): Date | null {
    const trimmed = raw.trim();

    const isoDate = new Date(trimmed);
    if (!isNaN(isoDate.getTime())) return isoDate;

    const altDate = parse(trimmed, "MM/dd/yyyy", new Date());
    if (isValid(altDate)) return altDate;

    return null;
  },

  /**
   * IBKR uses activity codes instead of plain words:
   *   BOT → BUY  (short for "bought")
   *   SLD → SELL (short for "sold")
   */
  normalizeSide(raw: string): "BUY" | "SELL" | null {
    const code = raw.trim().toUpperCase();
    if (code === "BOT") return "BUY";
    if (code === "SLD") return "SELL";
    return null;
  },

  /**
   * IBKR uses dot notation for FX pairs (e.g. "EUR.USD").
   * Canonical form uses a slash (e.g. "EUR/USD").
   */
  normalizeSymbol(raw: string): string {
    return raw.trim().replaceAll(".", "/");
  },

  /**
   * IBKR provides a pre-computed `NetAmount` column.
   * Use it directly when available (already signed correctly by IBKR).
   * Falls back to ±(quantity × price) derived from the Buy/Sell code.
   */
  computeTotalAmount(
    row: Record<string, string>,
    quantity: number,
    price: number,
  ): number {
    const netAmountRaw = (row["NetAmount"] ?? "").trim();
    const netAmount = parseFloat(netAmountRaw);
    if (netAmountRaw !== "" && !isNaN(netAmount)) return netAmount;

    const isSell = (row["Buy/Sell"] ?? "").trim().toUpperCase() === "SLD";
    const amount = quantity * price;
    return isSell ? -amount : amount;
  },
};
