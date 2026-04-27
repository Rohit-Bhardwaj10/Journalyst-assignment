import type { BrokerConfig } from "../types.js";
import { ZerodhaConfig } from "./zerodha.config.js";
import { IBKRConfig } from "./ibkr.config.js";

/**
 * Central registry of all supported broker configurations.
 *
 * The pipeline's detectBroker() iterates this array in order and returns
 * the first config whose detect() returns true.
 *
 * To add a new broker:
 *   1. Create `src/brokers/<name>.config.ts` implementing BrokerConfig.
 *   2. Import it here and add it to the array below.
 *   3. Write tests in `tests/<name>.test.ts`.
 */
export const BROKER_REGISTRY: BrokerConfig[] = [ZerodhaConfig, IBKRConfig];
