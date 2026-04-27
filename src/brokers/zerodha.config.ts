import { parse, isValid } from "date-fns";
import type { BrokerConfig } from "../types.js";

/**
 * Zerodha broker configuration.
 *
 * Detection signature: all three columns `trade_date`, `isin`, and `exchange`
 * must be present. Zerodha uses snake_case headers exclusively, so it is safe
 * to lowercase all headers before comparing.
 *
 * Currency is NOT a column — it is inferred from the `exchange` value:
 *   NSE | BSE → "INR"
 */
export const ZerodhaConfig: BrokerConfig = {
  brokerName: "zerodha",

  detect(headers: string[]): boolean {
    const lower = headers.map((h) => h.toLowerCase());
    return (
      lower.includes("trade_date") &&
      lower.includes("isin") &&
      lower.includes("exchange")
    );
  },

  fieldMap: {
    symbol: "symbol",
    side: "trade_type",
    quantity: "quantity",
    price: "price",
    executedAt: "trade_date",
  },

  /**
   * Zerodha date format: DD-MM-YYYY (e.g. "15-01-2024").
   * Returns null for any unparseable value.
   */
  parseDate(raw: string): Date | null {
    const date = parse(raw.trim(), "dd-MM-yyyy", new Date());
    return isValid(date) ? date : null;
  },

  /**
   * Zerodha uses mixed-case values (e.g. "buy", "SELL").
   * Trim + uppercase handles all observed variants.
   */
  normalizeSide(raw: string): "BUY" | "SELL" | null {
    const normalised = raw.trim().toUpperCase();
    if (normalised === "BUY" || normalised === "SELL") return normalised;
    return null;
  },

  /**
   * Zerodha has no currency column. Infer from the `exchange` field:
   *   NSE | BSE → "INR"
   * All other exchanges → null (becomes a RowError in the pipeline).
   */
  inferCurrency(row: Record<string, string>): string | null {
    const exchange = (row["exchange"] ?? "").trim().toUpperCase();
    if (exchange === "NSE" || exchange === "BSE") return "INR";
    return null;
  },
};
