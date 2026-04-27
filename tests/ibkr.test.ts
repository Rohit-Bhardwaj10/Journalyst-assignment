import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { runImportPipeline } from "../src/pipeline/run.js";
import { TradeSchema } from "../src/schema.js";

const ibkrCSV = readFileSync(
  join(import.meta.dirname, "fixtures/ibkr.csv"),
  "utf-8",
);

describe("IBKR — full CSV from assignment", () => {
  const result = runImportPipeline(ibkrCSV);

  it("identifies broker as ibkr", () => {
    expect(result.broker).toBe("ibkr");
  });

  it("reports correct summary counts: 5 valid, 1 skipped, 6 total", () => {
    expect(result.summary.total).toBe(6);
    expect(result.summary.valid).toBe(5);
    expect(result.summary.skipped).toBe(1);
  });

  it("returns exactly 5 trades", () => {
    expect(result.trades).toHaveLength(5);
  });

  it("returns exactly 1 error", () => {
    expect(result.errors).toHaveLength(1);
  });

  it("GOOGL row (zero quantity) is skipped with correct error", () => {
    const err = result.errors.find((e) => e.rawData["Symbol"] === "GOOGL");
    expect(err).toBeDefined();
    expect(err?.reason).toMatch(/Quantity must be positive/i);
    expect(err?.row).toBe(6);
  });

  it("MSFT row (04/03/2026 date) parses correctly as ISO 8601", () => {
    const msft = result.trades.find((t) => t.symbol === "MSFT");
    expect(msft).toBeDefined();
    expect(msft?.executedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    const d = new Date(msft!.executedAt);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(3);
    expect([2, 3]).toContain(d.getUTCDate());
    expect(msft?.executedAt).toMatch(/2026-0[34]-0[23]T/);
  });

  it("EUR.USD → normalized to EUR/USD", () => {
    const eur = result.trades.find((t) => t.symbol === "EUR/USD");
    expect(eur).toBeDefined();
  });

  it("no trade retains dot notation in symbol", () => {
    result.trades.forEach((t) => {
      expect(t.symbol).not.toMatch(/\./);
    });
  });

  it("BOT → 'BUY'", () => {
    const aapl = result.trades.find((t) => t.symbol === "AAPL");
    expect(aapl?.side).toBe("BUY");
  });

  it("SLD → 'SELL'", () => {
    const tsla = result.trades.find((t) => t.symbol === "TSLA");
    expect(tsla?.side).toBe("SELL");
  });

  it("AAPL totalAmount comes from NetAmount column (-18550.00)", () => {
    const aapl = result.trades.find((t) => t.symbol === "AAPL");
    expect(aapl?.totalAmount).toBeCloseTo(-18550.0, 2);
  });

  it("TSLA totalAmount comes from NetAmount column (12537.50)", () => {
    const tsla = result.trades.find((t) => t.symbol === "TSLA");
    expect(tsla?.totalAmount).toBeCloseTo(12537.5, 2);
  });

  it("AMZN row (empty Commission) parses correctly", () => {
    const amzn = result.trades.find((t) => t.symbol === "AMZN");
    expect(amzn).toBeDefined();
    expect(amzn?.side).toBe("SELL");
    expect(amzn?.quantity).toBe(25);
    expect(amzn?.price).toBeCloseTo(185.0, 2);
  });

  it("AMZN rawData preserves empty Commission field", () => {
    const amzn = result.trades.find((t) => t.symbol === "AMZN");
    expect(
      amzn?.rawData["Commission"] === "" ||
        amzn?.rawData["Commission"] === undefined,
    ).toBe(true);
  });

  it("all valid trades have currency: 'USD'", () => {
    result.trades.forEach((t) => expect(t.currency).toBe("USD"));
  });

  it("all valid trades pass TradeSchema.safeParse", () => {
    result.trades.forEach((t) => {
      const parsed = TradeSchema.safeParse(t);
      expect(parsed.success).toBe(true);
    });
  });

  it("AAPL rawData contains TradeID, AccountID, AssetClass, Commission", () => {
    const aapl = result.trades.find((t) => t.symbol === "AAPL");
    expect(aapl?.rawData["TradeID"]).toBe("T001");
    expect(aapl?.rawData["AccountID"]).toBe("U123456");
    expect(aapl?.rawData["AssetClass"]).toBe("STK");
    expect(aapl?.rawData["Commission"]).toBe("2.50");
  });

  it("AAPL executedAt is correct ISO from 2026-01-15T10:30:00", () => {
    const aapl = result.trades.find((t) => t.symbol === "AAPL");
    expect(aapl?.executedAt).toContain("2026-01-15");
  });
});
