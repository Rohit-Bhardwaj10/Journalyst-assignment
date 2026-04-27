import { parse } from "csv-parse/sync";

/**
 * Parses a raw CSV string into an array of row objects.
 *
 * Options:
 *   - `columns: true`          — uses the first row as property keys
 *   - `skip_empty_lines: true` — ignores blank lines
 *   - `trim: true`             — strips leading/trailing whitespace from every cell
 *   - `relax_column_count`     — tolerates rows with fewer columns
 *
 * Returns an empty array when the CSV has a header but no data rows.
 * Never throws for content issues — only for fundamentally malformed CSV
 * (handled upstream in the route handler).
 */
export function parseCsv(csvText: string): Record<string, string>[] {
  const rows = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  }) as Record<string, string>[];

  return rows;
}
