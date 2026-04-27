import { BROKER_REGISTRY } from "../brokers/registry.js";
import { UnknownBrokerError } from "../errors.js";
import type { BrokerConfig } from "../types.js";

/**
 * Detects which broker produced a CSV by inspecting its header row.
 *
 * CONTRACT:
 * - Headers are trimmed of surrounding whitespace but NOT lowercased.
 * - Each broker's detect() owns its own casing strategy.
 * - Detection is header-only — no data rows are read. This means an empty
 *   file (just a header) can still be detected correctly.
 *
 * @throws {UnknownBrokerError} when no registered broker matches the headers.
 */
export function detectBroker(csvText: string): BrokerConfig {
  const firstLine = csvText.split(/\r?\n/)[0] ?? "";
  const headers = firstLine.split(",").map((h) => h.trim());

  const match = BROKER_REGISTRY.find((config) => config.detect(headers));

  if (match === undefined) {
    throw new UnknownBrokerError(headers);
  }

  return match;
}
