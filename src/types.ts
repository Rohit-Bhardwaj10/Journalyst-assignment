/**
 * Core domain types for the broker import pipeline.
 *
 * Dependency direction:  types.ts  →  schema.ts
 * schema.ts must NEVER import from types.ts to avoid circular dependencies.
 */
import type { Trade } from "./schema.js";

/**
 * The contract every broker implementation must satisfy.
 *
 * Each broker is a plain config object — not a class — which makes it
 * trivially serialisable, mockable, and composable.
 *
 * To add a new broker:
 *   1. Create `src/brokers/<name>.config.ts` that satisfies BrokerConfig.
 *   2. Add it to `src/brokers/registry.ts`.
 *   3. Write tests in `tests/<name>.test.ts`.
 *   Nothing else in the pipeline changes.
 */
export interface BrokerConfig {
  /** Human-readable broker identifier returned in ParseResult.broker */
  brokerName: string;

  /**
   * Returns true when the given CSV headers belong to this broker.
   *
   * CONTRACT: receives the ORIGINAL (trimmed, un-lowercased) headers.
   * Each broker's detect() is responsible for its own casing strategy.
   * - Snake_case brokers (Zerodha): lowercase internally before checking.
   * - PascalCase brokers (IBKR): compare against original-case strings.
   */
  detect: (headers: string[]) => boolean;

  /**
   * Maps canonical field names to the broker's actual CSV column names.
   * `currency` is optional — omit it when the broker has no currency column
   * and currency must be derived from other row data via inferCurrency().
   */
  fieldMap: {
    symbol: string;
    side: string;
    quantity: string;
    price: string;
    currency?: string;
    executedAt: string;
  };

  /**
   * Parses a broker-specific date string into a JS Date.
   * Returns null on any parse failure — the pipeline converts null to a RowError.
   */
  parseDate: (raw: string) => Date | null;

  /**
   * Converts a broker-specific side value to the canonical "BUY" | "SELL".
   * Returns null for unrecognised values — the pipeline converts null to a RowError.
   */
  normalizeSide: (raw: string) => "BUY" | "SELL" | null;

  /**
   * Optional symbol normalizer.
   * Example: IBKR uses "EUR.USD"; we need "EUR/USD".
   */
  normalizeSymbol?: (raw: string) => string;

  /**
   * Called when fieldMap.currency is undefined.
   * Should derive the currency from other row data (e.g. exchange column).
   * Returns null if currency cannot be determined — becomes a RowError.
   */
  inferCurrency?: (row: Record<string, string>) => string | null;

  /**
   * Optional override for computing totalAmount.
   * Use when the broker provides a pre-computed net amount column (e.g. IBKR's NetAmount).
   * Falls back to: side === "SELL" ? -(quantity * price) : quantity * price
   */
  computeTotalAmount?: (
    row: Record<string, string>,
    quantity: number,
    price: number,
  ) => number;
}

/**
 * Describes a row that could not be converted to a Trade.
 * Includes the 1-indexed row number (excluding the header row),
 * a human-readable reason, and the unmodified raw CSV data for auditability.
 */
export interface RowError {
  /** 1-indexed row number, not counting the header row. */
  row: number;
  /** Human-readable description of why this row was rejected. */
  reason: string;
  /** The original, untransformed CSV row — preserved for auditing. */
  rawData: Record<string, string>;
}

/**
 * Discriminated union returned by normalizeRow().
 *
 * Using `success` as the discriminant lets TypeScript narrow the type
 * in the caller without any casting:
 *
 *   if (result.success) {
 *     result.trade  // Trade
 *   } else {
 *     result.error  // RowError
 *   }
 */
export type NormalizeResult =
  | { success: true; trade: Trade }
  | { success: false; error: RowError };

/**
 * The complete output of runImportPipeline().
 * Returned verbatim as the HTTP 200 response body.
 */
export interface ParseResult {
  /** The detected broker name (e.g. "zerodha", "ibkr"). */
  broker: string;
  summary: {
    /** Total rows in the CSV (excluding header). */
    total: number;
    /** Rows that passed validation and are in trades[]. */
    valid: number;
    /** Rows that failed validation and are in errors[]. */
    skipped: number;
  };
  trades: Trade[];
  errors: RowError[];
}
