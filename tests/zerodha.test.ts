import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { runImportPipeline } from "../src/pipeline/run.js";
import { TradeSchema } from "../src/schema.js";

const zerodhaCSV = readFileSync(
  join(import.meta.dirname, "fixtures/zerodha.csv"),
  "utf-8",
);

describe("Zerodha — full CSV from assignment", () => {
  const result = runImportPipeline(zerodhaCSV);

  it("identifies broker as zerodha", () => {
    expect(result.broker).toBe("zerodha");
  });

  it("reports correct summary counts: 5 valid, 2 skipped, 7 total", () => {
    expect(result.summary.total).toBe(7);
    expect(result.summary.valid).toBe(5);
    expect(result.summary.skipped).toBe(2);
  });

  it("returns exactly 5 trades", () => {
    expect(result.trades).toHaveLength(5);
  });

  it("returns exactly 2 errors", () => {
    expect(result.errors).toHaveLength(2);
  });

  it("row 6 error reason contains 'Invalid date'", () => {
    const err = result.errors.find((e) => e.row === 7);
    expect(err).toBeDefined();
    expect(err?.reason).toMatch(/invalid date/i);
  });

  it("row 6 error rawData contains original values", () => {
    const err = result.errors.find((e) => e.row === 7);
    expect(err?.rawData["symbol"]).toBe("BAJAJ");
    expect(err?.rawData["trade_date"]).toBe("invalid_date");
  });

  it("row 7 error reason contains 'Quantity must be positive'", () => {
    const err = result.errors.find((e) => e.row === 8);
    expect(err).toBeDefined();
    expect(err?.reason).toMatch(/Quantity must be positive/i);
  });

  it("row 7 error rawData contains original values", () => {
    const err = result.errors.find((e) => e.row === 8);
    expect(err?.rawData["symbol"]).toBe("ONGC");
    expect(err?.rawData["quantity"]).toBe("-5");
  });

  it("all valid trades have currency: 'INR'", () => {
    result.trades.forEach((t) => expect(t.currency).toBe("INR"));
  });

  it("all valid trades have executedAt as valid ISO 8601 string", () => {
    result.trades.forEach((t) => {
      expect(() => new Date(t.executedAt)).not.toThrow();
      expect(new Date(t.executedAt).toISOString()).toBe(t.executedAt);
    });
  });

  it("all valid trades pass TradeSchema.safeParse", () => {
    result.trades.forEach((t) => {
      const parsed = TradeSchema.safeParse(t);
      expect(parsed.success).toBe(true);
    });
  });

  it("WIPRO row (SELL) has side: 'SELL'", () => {
    const wipro = result.trades.find((t) => t.symbol === "WIPRO");
    expect(wipro).toBeDefined();
    expect(wipro?.side).toBe("SELL");
  });

  it("WIPRO SELL trade has negative totalAmount", () => {
    const wipro = result.trades.find((t) => t.symbol === "WIPRO");
    expect(wipro).toBeDefined();
    expect(wipro!.totalAmount).toBeLessThan(0);
    expect(wipro!.totalAmount).toBeCloseTo(-9000, 2);
  });

  it("HDFC row (empty isin) parses correctly", () => {
    const hdfc = result.trades.find((t) => t.symbol === "HDFC");
    expect(hdfc).toBeDefined();
    expect(hdfc?.side).toBe("BUY");
    expect(hdfc?.quantity).toBe(8);
    expect(hdfc?.price).toBeCloseTo(1650.75, 2);
  });

  it("HDFC row rawData preserves empty isin", () => {
    const hdfc = result.trades.find((t) => t.symbol === "HDFC");
    expect(hdfc?.rawData["isin"]).toBe("");
  });

  it("RELIANCE BUY trade has correct positive totalAmount", () => {
    const reliance = result.trades.find((t) => t.symbol === "RELIANCE");
    expect(reliance).toBeDefined();
    expect(reliance!.totalAmount).toBeCloseTo(25000, 2);
  });

  it("all 5 valid symbols are present", () => {
    const symbols = result.trades.map((t) => t.symbol);
    expect(symbols).toContain("RELIANCE");
    expect(symbols).toContain("INFY");
    expect(symbols).toContain("TCS");
    expect(symbols).toContain("HDFC");
    expect(symbols).toContain("WIPRO");
  });

  it("lowercase 'buy' rows are normalized to 'BUY'", () => {
    const reliance = result.trades.find((t) => t.symbol === "RELIANCE");
    expect(reliance?.side).toBe("BUY");
  });
});
