import type { ParseResult, RowError } from "../types.js";
import type { Trade } from "../schema.js";
import { detectBroker } from "./detect.js";
import { parseCsv } from "./parse-csv.js";
import { normalizeRow } from "./normalize.js";

/**
 * runImportPipeline — the top-level orchestrator.
 *
 * Given a raw CSV string it:
 *   1. Detects the broker (throws UnknownBrokerError if no match)
 *   2. Parses the CSV into raw row objects
 *   3. Normalizes each row, collecting trades and errors separately
 *   4. Returns a ParseResult summary
 *
 * A single bad row never kills the whole import.
 */
export function runImportPipeline(csvText: string): ParseResult {
  const config = detectBroker(csvText);
  const rows = parseCsv(csvText);

  const trades: Trade[] = [];
  const errors: RowError[] = [];

  rows.forEach((row, index) => {
    const result = normalizeRow(row, config, index + 2);
    if (result.success) {
      trades.push(result.trade);
    } else {
      errors.push(result.error);
    }
  });

  return {
    broker: config.brokerName,
    summary: {
      total: rows.length,
      valid: trades.length,
      skipped: errors.length,
    },
    trades,
    errors,
  };
}
