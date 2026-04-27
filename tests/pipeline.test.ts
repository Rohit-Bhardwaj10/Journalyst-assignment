import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { runImportPipeline } from "../src/pipeline/run.js";
import { TradeSchema } from "../src/schema.js";
import { UnknownBrokerError } from "../src/errors.js";

const zerodhaCSV = readFileSync(
  join(import.meta.dirname, "fixtures/zerodha.csv"),
  "utf-8",
);
const ibkrCSV = readFileSync(
  join(import.meta.dirname, "fixtures/ibkr.csv"),
  "utf-8",
);
const emptyCSV = readFileSync(
  join(import.meta.dirname, "fixtures/empty.csv"),
  "utf-8",
);
const allInvalidCSV = readFileSync(
  join(import.meta.dirname, "fixtures/all-invalid.csv"),
  "utf-8",
);
const unknownCSV = readFileSync(
  join(import.meta.dirname, "fixtures/unknown.csv"),
  "utf-8",
);

describe("runImportPipeline — Zerodha", () => {
  const result = runImportPipeline(zerodhaCSV);

  it("returns broker: 'zerodha'", () => {
    expect(result.broker).toBe("zerodha");
  });

  it("summary: total=7, valid=5, skipped=2", () => {
    expect(result.summary).toEqual({ total: 7, valid: 5, skipped: 2 });
  });

  it("trades[] length matches summary.valid", () => {
    expect(result.trades).toHaveLength(result.summary.valid);
  });

  it("errors[] length matches summary.skipped", () => {
    expect(result.errors).toHaveLength(result.summary.skipped);
  });

  it("error row numbers are correct (1-indexed, skipping header)", () => {
    const rowNumbers = result.errors.map((e) => e.row).sort((a, b) => a - b);
    expect(rowNumbers).toEqual([7, 8]);
  });

  it("all trades pass TradeSchema.safeParse", () => {
    result.trades.forEach((t) => {
      expect(TradeSchema.safeParse(t).success).toBe(true);
    });
  });
});

describe("runImportPipeline — IBKR", () => {
  const result = runImportPipeline(ibkrCSV);

  it("returns broker: 'ibkr'", () => {
    expect(result.broker).toBe("ibkr");
  });

  it("summary: total=6, valid=5, skipped=1", () => {
    expect(result.summary).toEqual({ total: 6, valid: 5, skipped: 1 });
  });

  it("trades[] length matches summary.valid", () => {
    expect(result.trades).toHaveLength(result.summary.valid);
  });

  it("errors[] length matches summary.skipped", () => {
    expect(result.errors).toHaveLength(result.summary.skipped);
  });

  it("error row number for GOOGL (zero qty) is 6", () => {
    const err = result.errors[0];
    expect(err?.row).toBe(6);
  });

  it("all trades pass TradeSchema.safeParse", () => {
    result.trades.forEach((t) => {
      expect(TradeSchema.safeParse(t).success).toBe(true);
    });
  });
});

describe("runImportPipeline — empty CSV (header only)", () => {
  const result = runImportPipeline(emptyCSV);

  it("detects zerodha (has zerodha headers)", () => {
    expect(result.broker).toBe("zerodha");
  });

  it("summary: total=0, valid=0, skipped=0", () => {
    expect(result.summary).toEqual({ total: 0, valid: 0, skipped: 0 });
  });

  it("trades is empty array", () => {
    expect(result.trades).toHaveLength(0);
  });

  it("errors is empty array", () => {
    expect(result.errors).toHaveLength(0);
  });
});

describe("runImportPipeline — all-invalid CSV", () => {
  const result = runImportPipeline(allInvalidCSV);

  it("does not throw", () => {
    expect(() => runImportPipeline(allInvalidCSV)).not.toThrow();
  });

  it("valid=0, skipped=4 (all rows invalid)", () => {
    expect(result.summary.valid).toBe(0);
    expect(result.summary.skipped).toBe(4);
  });

  it("trades is empty array", () => {
    expect(result.trades).toHaveLength(0);
  });

  it("errors has one entry per row", () => {
    expect(result.errors).toHaveLength(4);
  });
});

describe("runImportPipeline — unknown broker", () => {
  it("throws UnknownBrokerError", () => {
    expect(() => runImportPipeline(unknownCSV)).toThrowError(UnknownBrokerError);
  });

  it("UnknownBrokerError.headers contains the unrecognized headers", () => {
    try {
      runImportPipeline(unknownCSV);
    } catch (err) {
      expect(err).toBeInstanceOf(UnknownBrokerError);
      if (err instanceof UnknownBrokerError) {
        expect(err.headers).toContain("date");
        expect(err.headers).toContain("ticker");
      }
    }
  });
});
