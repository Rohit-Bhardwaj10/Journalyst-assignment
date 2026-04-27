import { TradeSchema } from "../schema.js";
import type { BrokerConfig, NormalizeResult, RowError } from "../types.js";

/**
 * Normalizes a single raw CSV row using the given broker config into a
 * validated Trade or a RowError.
 *
 * This function NEVER throws. Every failure path returns
 * `{ success: false, error: RowError }` so the pipeline can keep going.
 *
 * Steps:
 *  1. Extract symbol, apply normalizeSymbol if defined
 *  2. Normalize side — null → RowError
 *  3. Parse quantity — NaN or <= 0 → RowError
 *  4. Parse price    — NaN or <= 0 → RowError
 *  5. Parse date     — null → RowError; convert to ISO string
 *  6. Resolve currency (column or inferCurrency) — null → RowError
 *  7. Compute totalAmount
 *  8. Build candidate Trade object
 *  9. Run TradeSchema.safeParse — failure → RowError
 * 10. Return validated trade
 *
 * @param row      — raw key/value pairs from csv-parse
 * @param config   — the matched BrokerConfig
 * @param rowIndex — 1-indexed row number (not counting the header) for error reporting
 */
export function normalizeRow(
  row: Record<string, string>,
  config: BrokerConfig,
  rowIndex: number,
): NormalizeResult {
  const { fieldMap } = config;

  let symbol = (row[fieldMap.symbol] ?? "").trim();
  if (config.normalizeSymbol) {
    symbol = config.normalizeSymbol(symbol);
  }

  const rawSide = (row[fieldMap.side] ?? "").trim();
  const side = config.normalizeSide(rawSide);
  if (side === null) {
    return makeError(rowIndex, `Unrecognized side value: '${rawSide}'`, row);
  }

  const rawQty = (row[fieldMap.quantity] ?? "").trim();
  const quantity = parseFloat(rawQty);
  if (isNaN(quantity) || quantity <= 0) {
    return makeError(rowIndex, `Quantity must be positive, got ${rawQty}`, row);
  }

  const rawPrice = (row[fieldMap.price] ?? "").trim();
  const price = parseFloat(rawPrice);
  if (isNaN(price) || price <= 0) {
    return makeError(rowIndex, `Price must be positive, got ${rawPrice}`, row);
  }

  const rawDate = (row[fieldMap.executedAt] ?? "").trim();
  const parsedDate = config.parseDate(rawDate);
  if (parsedDate === null) {
    return makeError(rowIndex, `Invalid date: '${rawDate}'`, row);
  }
  const executedAt = parsedDate.toISOString();

  let currency: string | null = null;
  if (fieldMap.currency) {
    const col = (row[fieldMap.currency] ?? "").trim();
    currency = col.length > 0 ? col : null;
  }
  if (currency === null && config.inferCurrency) {
    currency = config.inferCurrency(row);
  }
  if (currency === null) {
    return makeError(rowIndex, "Could not determine currency", row);
  }

  let totalAmount: number;
  if (config.computeTotalAmount) {
    totalAmount = config.computeTotalAmount(row, quantity, price);
  } else {
    totalAmount = side === "SELL" ? -(quantity * price) : quantity * price;
  }

  const candidate = {
    symbol,
    side,
    quantity,
    price,
    currency,
    totalAmount,
    executedAt,
    rawData: row,
  };

  const parsed = TradeSchema.safeParse(candidate);
  if (!parsed.success) {
    const zodMessage = parsed.error.errors
      .map((e) => `${e.path.join(".")}: ${e.message}`)
      .join("; ");
    return makeError(rowIndex, `Validation failed: ${zodMessage}`, row);
  }

  return { success: true, trade: parsed.data };
}

function makeError(
  row: number,
  reason: string,
  rawData: Record<string, string>,
): NormalizeResult {
  const error: RowError = { row, reason, rawData };
  return { success: false, error };
}
