# Broker CSV Trade Import Service

A Node.js/TypeScript REST API that accepts broker-exported CSV files and normalises them into a canonical trade format. Auto-detects the broker from column headers, processes every row independently (bad rows never kill the import), and returns structured JSON with validated trades and per-row error details.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Install](#install)
3. [Run — Dev Server](#run--dev-server)
4. [Run — Tests](#run--tests)
5. [Build & Run Production](#build--run-production)
6. [API Usage](#api-usage)
7. [Response Shape](#response-shape)
8. [Error Responses](#error-responses)
9. [Supported Brokers](#supported-brokers)
10. [Adding a New Broker](#adding-a-new-broker)
11. [Design Decisions](#design-decisions)
12. [Project Structure](#project-structure)

---

## Prerequisites

- **Node.js >= 18** (required for native ESM and `import.meta.dirname`)
- **npm >= 9**

---

## Install

```bash
git clone https://github.com/Rohit-Bhardwaj10/Journalyst-assignmnet
cd Journalyst-assignmnet
npm install
```

---

## Run — Dev Server

```bash
npm run dev
```

Starts the server at `http://localhost:3000` with file-watching via `tsx`.

Set a custom port with the `PORT` environment variable:

```bash
PORT=4000 npm run dev
```

---

## Run — Tests

```bash
npm test
```

Runs the full Vitest suite (175 unit + integration tests across 6 test files). Expected output:

```
Test Files  6 passed (6)
     Tests  175 passed (175)
  Duration  ~3s
```

Watch mode (re-runs on file change):

```bash
npm run test:watch
```

---

## Build & Run Production

```bash
# Compile TypeScript to dist/
npm run build

# Start the compiled server
npm start
```

---

## API Usage

### `POST /import`

Upload a broker CSV file as `multipart/form-data`. The field name **must** be `file`.

#### Zerodha CSV

```bash
curl -X POST http://localhost:3000/import \
  -F "file=@tests/fixtures/zerodha.csv"
```

#### IBKR CSV

```bash
curl -X POST http://localhost:3000/import \
  -F "file=@tests/fixtures/ibkr.csv"
```

#### Windows (use `curl.exe` in PowerShell)

```powershell
curl.exe -X POST http://localhost:3000/import -F "file=@tests/fixtures/zerodha.csv"
```

---

## Response Shape

**200 OK** — returned when the file was valid and the broker was recognised, even if every single row failed validation.

```jsonc
{
  "broker": "zerodha",
  "summary": {
    "total": 7,       // total data rows (excluding header)
    "valid": 5,       // rows that produced a Trade
    "skipped": 2      // rows that produced a RowError
  },
  "trades": [
    {
      "symbol": "RELIANCE",
      "side": "BUY",
      "quantity": 10,
      "price": 2500.00,
      "currency": "INR",
      "totalAmount": 25000.00,              // positive for BUY, negative for SELL
      "executedAt": "2024-01-15T00:00:00.000Z",  // always ISO 8601 UTC
      "rawData": {                          // original CSV row, verbatim — for auditing
        "symbol": "RELIANCE",
        "isin": "INE002A01018",
        "trade_date": "15-01-2024",
        "exchange": "NSE",
        "quantity": "10",
        "price": "2500.00",
        "trade_type": "buy"
      }
    }
  ],
  "errors": [
    {
      "row": 7,                            // 1-indexed, not counting the header row
      "reason": "Invalid date: 'invalid_date'",
      "rawData": {                          // original row preserved for debugging
        "symbol": "BAJAJ",
        "trade_date": "invalid_date"
      }
    }
  ]
}
```

---

## Error Responses

| Scenario | HTTP Status | Body |
|---|---|---|
| No `file` field in request | `400` | `{ "error": "No file uploaded" }` |
| File is not a CSV | `400` | `{ "error": "Invalid file type — only CSV files are accepted" }` |
| File is empty (0 bytes) | `400` | `{ "error": "File is empty" }` |
| Broker headers not recognised | `422` | `{ "error": "Unrecognized broker format", "headers": ["date", "ticker", ...] }` |
| Unexpected server error | `500` | `{ "error": "Internal server error" }` |

> The `422` response includes the **exact headers found** in the file so the caller can immediately see why detection failed, without needing server logs.

---

## Supported Brokers

### Zerodha

| Canonical field | CSV column | Notes |
|---|---|---|
| `symbol` | `symbol` | Used as-is |
| `side` | `trade_type` | `buy` / `BUY` / `SELL` → normalised to uppercase |
| `quantity` | `quantity` | Must be a positive number |
| `price` | `price` | Must be a positive number |
| `currency` | *(inferred)* | `NSE` or `BSE` exchange → `"INR"` |
| `executedAt` | `trade_date` | Format: `DD-MM-YYYY` |

**Detection**: headers must contain `trade_date`, `isin`, and `exchange` (comparison is case-insensitive).

---

### IBKR (Interactive Brokers)

| Canonical field | CSV column | Notes |
|---|---|---|
| `symbol` | `Symbol` | Dot-notation converted: `EUR.USD` → `EUR/USD` |
| `side` | `Buy/Sell` | `BOT` → `BUY`, `SLD` → `SELL` |
| `quantity` | `Quantity` | Must be a positive number |
| `price` | `TradePrice` | Must be a positive number |
| `currency` | `Currency` | Read directly from column |
| `executedAt` | `DateTime` | ISO 8601 or `MM/dd/yyyy` — both handled |
| `totalAmount` | `NetAmount` | Used directly when present; falls back to `±(qty × price)` |

**Detection**: headers must contain `TradeID`, `AccountID`, and `Buy/Sell` (exact case — IBKR uses PascalCase, lowercasing must not be applied).

---

## Adding a New Broker

Adding support for a new broker requires **exactly two steps**. The pipeline never changes.

### Step 1 — Create `src/brokers/yourbroker.config.ts`

```ts
import type { BrokerConfig } from "../types.js";

export const YourBrokerConfig: BrokerConfig = {
  brokerName: "yourbroker",

  detect(headers: string[]): boolean {
    // Own your casing logic here — the pipeline passes headers as-is
    return headers.includes("YourUniqueColumn") && headers.includes("AnotherColumn");
  },

  fieldMap: {
    symbol:     "YourSymbolColumn",
    side:       "YourSideColumn",
    quantity:   "YourQtyColumn",
    price:      "YourPriceColumn",
    currency:   "YourCurrencyColumn",  // omit and use inferCurrency() if not a direct column
    executedAt: "YourDateColumn",
  },

  parseDate(raw: string): Date | null {
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : d;
  },

  normalizeSide(raw: string): "BUY" | "SELL" | null {
    const v = raw.trim().toUpperCase();
    if (v === "BUY" || v === "B") return "BUY";
    if (v === "SELL" || v === "S") return "SELL";
    return null;
  },
};
```

### Step 2 — Register it in `src/brokers/registry.ts`

```ts
import { ZerodhaConfig }    from "./zerodha.config.js";
import { IBKRConfig }        from "./ibkr.config.js";
import { YourBrokerConfig }  from "./yourbroker.config.js";  // ← add
import type { BrokerConfig } from "../types.js";

export const BROKER_REGISTRY: BrokerConfig[] = [
  ZerodhaConfig,
  IBKRConfig,
  YourBrokerConfig,   // ← add
];
```

### Step 3 — Write tests

Add `tests/fixtures/yourbroker.csv` and `tests/yourbroker.test.ts` following the same patterns as `zerodha.test.ts`.

---

## Design Decisions

### 1. Config-Driven Architecture

Each broker is a **plain config object** (`BrokerConfig`) — not a class, not a switch statement. The pipeline (`detect → parse → normalize → validate`) is written once. Adding a new broker means one new file and one new line in `registry.ts`. Nothing in the pipeline ever changes.

This is the core architectural guarantee: **Broker C cannot break Broker A or B**.

### 2. `normalizeRow` Never Throws

Every failure in `normalizeRow()` returns a typed `RowError` through the discriminated union:

```ts
type NormalizeResult =
  | { success: true;  trade: Trade }
  | { success: false; error: RowError }
```

A single bad row **never crashes the import**. All rows are always processed. Callers use `if (result.success)` — no try/catch needed anywhere in the pipeline.

### 3. `rawData` Is Always the Original Row

Every `Trade` and every `RowError` carries the **untransformed CSV row** as `rawData`. If normalisation has a bug, or a broker silently changes their format, the original values are always recoverable from the API response — no need to go back to the file.

### 4. Zod as the Final Gate

After all broker-specific validation, every trade candidate goes through `TradeSchema.safeParse()`. The Zod schema is the **single source of truth** for what constitutes a valid trade. It catches anything our manual checks missed and ensures the output type is always correct.

### 5. Header-Only Broker Detection

`detectBroker()` reads only the **first line** (the header row) and never inspects data values. This makes detection:

- **O(1)** regardless of file size
- **Deterministic** — no false positives from shared data values
- **Correct on empty files** — works even when there are no data rows at all

### 6. Casing Ownership Per Broker

`detectBroker()` passes headers **as-is** (only `.trim()` applied). Each broker owns its own casing logic:

- **Zerodha** lowercases internally — all its columns are snake_case
- **IBKR** compares against exact PascalCase strings (`TradeID`, `AccountID`, `Buy/Sell`)

This prevents Zerodha's lowercase pass from mangling IBKR's `TradeID` → `tradeid`, which could cause silent detection collisions with future brokers.

### 7. No Database Persistence — Deliberate, Not an Oversight

The service is intentionally **stateless**. The API parses the CSV, normalises the rows, and returns the full structured result in the HTTP response. Nothing is written to a database.

**Why:**

- The assignment spec defines the output as a JSON response (`ParseResult`) — no persistence requirement was stated.
- A stateless design keeps the service a **pure transformation layer**: the caller (a frontend, another service, a script) decides what to do with the trades — store them, display them, pipe them onward.
- Adding a persistence layer without a spec for it would mean making arbitrary decisions about schema, upsert vs insert, deduplication strategy, and transaction boundaries — all of which depend on the broader system this service lives inside.
- The `rawData` field on every trade means **the original CSV values are always in the response**. If the caller wants to store data, they have everything they need — both the normalised form and the source record.

**If persistence were required**, the natural extension point is `run.ts` — after `runImportPipeline()` returns its `ParseResult`, a caller could pass `result.trades` to a repository layer. The pipeline itself would not change.

---

## Project Structure

```
zerodha-assignment/
├── src/
│   ├── schema.ts                  # Zod TradeSchema — single source of truth for Trade shape
│   ├── types.ts                   # BrokerConfig, NormalizeResult, ParseResult, RowError
│   ├── errors.ts                  # UnknownBrokerError (typed, instanceof-safe)
│   ├── server.ts                  # Express app (no listen — keeps it testable)
│   ├── index.ts                   # Entry point — app.listen()
│   ├── brokers/
│   │   ├── registry.ts            # BROKER_REGISTRY — only file that changes per new broker
│   │   ├── zerodha.config.ts      # Zerodha field mappings, date parsing, side normalisation
│   │   └── ibkr.config.ts         # IBKR field mappings, dual date format, symbol normalisation
│   ├── pipeline/
│   │   ├── detect.ts              # detectBroker() — header-based, O(1)
│   │   ├── parse-csv.ts           # Raw CSV text → array of raw row objects
│   │   ├── normalize.ts           # normalizeRow() — 10 steps, never throws, always NormalizeResult
│   │   └── run.ts                 # runImportPipeline() — orchestrator
│   └── routes/
│       └── import.ts              # POST /import — multer, validation, error mapping
├── tests/
│   ├── fixtures/
│   │   ├── zerodha.csv            # Exact CSV from assignment spec
│   │   ├── ibkr.csv               # Exact CSV from assignment spec
│   │   ├── empty.csv              # Header-only — zero data rows
│   │   ├── unknown.csv            # Unrecognised broker headers
│   │   └── all-invalid.csv        # All rows fail validation (different failure modes)
│   ├── schema.test.ts             # TradeSchema + UnknownBrokerError unit tests
│   ├── detect.test.ts             # detectBroker() + broker config function unit tests
│   ├── zerodha.test.ts            # Full Zerodha CSV integration tests
│   ├── ibkr.test.ts               # Full IBKR CSV integration tests
│   ├── pipeline.test.ts           # runImportPipeline() orchestrator tests
│   └── edge-cases.test.ts         # CRLF, whitespace, empty file, row number accuracy
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── README.md
```
