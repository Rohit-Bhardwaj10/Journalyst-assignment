import { z } from "zod";

/**
 * TradeSchema — the authoritative shape of a normalised trade record.
 *
 * Every row that survives the broker-specific normalization pipeline must
 * satisfy this schema before it is included in the `trades[]` output.
 *
 * IMPORTANT: Do not modify this file to work around a broker quirk.
 * Fix it in the broker config instead.
 */
export const TradeSchema = z.object({
  /** Canonical ticker / instrument symbol (e.g. "RELIANCE", "EUR/USD") */
  symbol: z.string().min(1),

  /** Normalised direction — always uppercase */
  side: z.enum(["BUY", "SELL"]),

  /** Number of units traded — must be a positive finite number */
  quantity: z.number().positive().finite(),

  /** Price per unit — must be a positive finite number */
  price: z.number().positive().finite(),

  /** ISO 4217 currency code (e.g. "INR", "USD") */
  currency: z.string().min(1),

  /**
   * Signed total value of the trade.
   * Positive for BUY, negative for SELL.
   */
  totalAmount: z.number().finite(),

  /** Execution timestamp as an ISO 8601 string (e.g. "2024-01-15T00:00:00.000Z") */
  executedAt: z.string().datetime(),

  /**
   * The original, untransformed CSV row.
   * Preserved verbatim so callers can audit exactly what the source file contained.
   */
  rawData: z.record(z.string(), z.string()),
});

/** Inferred TypeScript type from the Zod schema — use this everywhere, not a hand-written interface. */
export type Trade = z.infer<typeof TradeSchema>;
