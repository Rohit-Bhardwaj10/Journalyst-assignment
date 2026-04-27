import { describe, it, expect } from "vitest";
import { TradeSchema } from "../src/schema.js";
import { UnknownBrokerError } from "../src/errors.js";

const validTrade = {
  symbol: "RELIANCE",
  side: "BUY" as const,
  quantity: 10,
  price: 2500.0,
  currency: "INR",
  totalAmount: 25000.0,
  executedAt: "2024-01-15T00:00:00.000Z",
  rawData: { symbol: "RELIANCE", trade_type: "buy", quantity: "10" },
};

describe("TradeSchema", () => {
  describe("valid trade", () => {
    it("accepts a fully valid BUY trade", () => {
      const result = TradeSchema.safeParse(validTrade);
      expect(result.success).toBe(true);
    });

    it("accepts a fully valid SELL trade with negative totalAmount", () => {
      const result = TradeSchema.safeParse({
        ...validTrade,
        side: "SELL",
        totalAmount: -25000.0,
      });
      expect(result.success).toBe(true);
    });

    it("parsed trade has the correct shape", () => {
      const result = TradeSchema.safeParse(validTrade);
      if (!result.success) throw new Error("Should have succeeded");
      expect(result.data.symbol).toBe("RELIANCE");
      expect(result.data.side).toBe("BUY");
      expect(result.data.quantity).toBe(10);
      expect(result.data.currency).toBe("INR");
    });
  });

  describe("symbol validation", () => {
    it("rejects empty symbol", () => {
      const result = TradeSchema.safeParse({ ...validTrade, symbol: "" });
      expect(result.success).toBe(false);
    });

    it("accepts single-character symbol", () => {
      const result = TradeSchema.safeParse({ ...validTrade, symbol: "A" });
      expect(result.success).toBe(true);
    });
  });

  describe("side validation", () => {
    it("rejects lowercase 'buy'", () => {
      const result = TradeSchema.safeParse({ ...validTrade, side: "buy" });
      expect(result.success).toBe(false);
    });

    it("rejects unknown side value 'HOLD'", () => {
      const result = TradeSchema.safeParse({ ...validTrade, side: "HOLD" });
      expect(result.success).toBe(false);
    });

    it("accepts 'BUY'", () => {
      const result = TradeSchema.safeParse({ ...validTrade, side: "BUY" });
      expect(result.success).toBe(true);
    });

    it("accepts 'SELL'", () => {
      const result = TradeSchema.safeParse({ ...validTrade, side: "SELL" });
      expect(result.success).toBe(true);
    });
  });

  describe("quantity validation", () => {
    it("rejects zero quantity", () => {
      const result = TradeSchema.safeParse({ ...validTrade, quantity: 0 });
      expect(result.success).toBe(false);
    });

    it("rejects negative quantity", () => {
      const result = TradeSchema.safeParse({ ...validTrade, quantity: -5 });
      expect(result.success).toBe(false);
    });

    it("rejects NaN quantity", () => {
      const result = TradeSchema.safeParse({ ...validTrade, quantity: NaN });
      expect(result.success).toBe(false);
    });

    it("rejects Infinity quantity", () => {
      const result = TradeSchema.safeParse({
        ...validTrade,
        quantity: Infinity,
      });
      expect(result.success).toBe(false);
    });

    it("accepts fractional quantity", () => {
      const result = TradeSchema.safeParse({ ...validTrade, quantity: 0.5 });
      expect(result.success).toBe(true);
    });
  });

  describe("price validation", () => {
    it("rejects zero price", () => {
      const result = TradeSchema.safeParse({ ...validTrade, price: 0 });
      expect(result.success).toBe(false);
    });

    it("rejects negative price", () => {
      const result = TradeSchema.safeParse({ ...validTrade, price: -100 });
      expect(result.success).toBe(false);
    });
  });

  describe("currency validation", () => {
    it("rejects empty currency", () => {
      const result = TradeSchema.safeParse({ ...validTrade, currency: "" });
      expect(result.success).toBe(false);
    });

    it("accepts any non-empty string as currency", () => {
      const result = TradeSchema.safeParse({ ...validTrade, currency: "JPY" });
      expect(result.success).toBe(true);
    });
  });

  describe("executedAt validation", () => {
    it("rejects a plain date string (not ISO 8601 with time)", () => {
      const result = TradeSchema.safeParse({
        ...validTrade,
        executedAt: "2024-01-15",
      });
      expect(result.success).toBe(false);
    });

    it("rejects a non-date string", () => {
      const result = TradeSchema.safeParse({
        ...validTrade,
        executedAt: "invalid_date",
      });
      expect(result.success).toBe(false);
    });

    it("accepts a valid ISO 8601 datetime string", () => {
      const result = TradeSchema.safeParse({
        ...validTrade,
        executedAt: "2024-01-15T00:00:00.000Z",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("rawData validation", () => {
    it("accepts any Record<string, string> as rawData", () => {
      const result = TradeSchema.safeParse({
        ...validTrade,
        rawData: { foo: "bar", baz: "qux" },
      });
      expect(result.success).toBe(true);
    });

    it("accepts empty rawData object", () => {
      const result = TradeSchema.safeParse({ ...validTrade, rawData: {} });
      expect(result.success).toBe(true);
    });

    it("rejects rawData with numeric values", () => {
      const result = TradeSchema.safeParse({
        ...validTrade,
        rawData: { quantity: 10 },
      });
      expect(result.success).toBe(false);
    });
  });
});

describe("UnknownBrokerError", () => {
  it("is an instance of Error", () => {
    const err = new UnknownBrokerError(["foo", "bar"]);
    expect(err).toBeInstanceOf(Error);
  });

  it("is an instance of UnknownBrokerError", () => {
    const err = new UnknownBrokerError(["foo", "bar"]);
    expect(err).toBeInstanceOf(UnknownBrokerError);
  });

  it("has name UnknownBrokerError", () => {
    const err = new UnknownBrokerError(["foo"]);
    expect(err.name).toBe("UnknownBrokerError");
  });

  it("exposes the headers array", () => {
    const headers = ["TradeID", "AccountID", "Symbol"];
    const err = new UnknownBrokerError(headers);
    expect(err.headers).toEqual(headers);
  });

  it("message includes the headers", () => {
    const err = new UnknownBrokerError(["col_a", "col_b"]);
    expect(err.message).toContain("col_a");
    expect(err.message).toContain("col_b");
  });

  it("handles empty headers array gracefully", () => {
    const err = new UnknownBrokerError([]);
    expect(err.headers).toEqual([]);
    expect(err.message).toContain("[]");
  });

  it("instanceof works after re-throw", () => {
    const throwAndCatch = (): boolean => {
      try {
        throw new UnknownBrokerError(["x"]);
      } catch (e) {
        return e instanceof UnknownBrokerError;
      }
      return false;
    };
    expect(throwAndCatch()).toBe(true);
  });
});
