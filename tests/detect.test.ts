import { describe, it, expect } from "vitest";
import { detectBroker } from "../src/pipeline/detect.js";
import { ZerodhaConfig } from "../src/brokers/zerodha.config.js";
import { IBKRConfig } from "../src/brokers/ibkr.config.js";
import { UnknownBrokerError } from "../src/errors.js";


const ZERODHA_HEADERS = [
  "symbol",
  "isin",
  "trade_date",
  "exchange",
  "quantity",
  "price",
  "trade_type",
];

const IBKR_HEADERS = [
  "TradeID",
  "AccountID",
  "Symbol",
  "AssetClass",
  "DateTime",
  "Quantity",
  "TradePrice",
  "Currency",
  "Buy/Sell",
  "NetAmount",
  "Commission",
];


describe("detectBroker()", () => {
  it("detects zerodha from exact headers", () => {
    const csvText = ZERODHA_HEADERS.join(",") + "\n";
    const config = detectBroker(csvText);
    expect(config.brokerName).toBe("zerodha");
  });

  it("detects ibkr from exact headers", () => {
    const csvText = IBKR_HEADERS.join(",") + "\n";
    const config = detectBroker(csvText);
    expect(config.brokerName).toBe("ibkr");
  });

  it("throws UnknownBrokerError for unrecognised headers", () => {
    const csvText = "date,ticker,amount,direction\n";
    expect(() => detectBroker(csvText)).toThrow(UnknownBrokerError);
  });

  it("UnknownBrokerError exposes the parsed headers", () => {
    const csvText = "date,ticker,amount,direction\n";
    try {
      detectBroker(csvText);
    } catch (e) {
      expect(e).toBeInstanceOf(UnknownBrokerError);
      if (e instanceof UnknownBrokerError) {
        expect(e.headers).toEqual(["date", "ticker", "amount", "direction"]);
      }
    }
  });

  it("detects zerodha when headers are in a different order", () => {
    const shuffled = ["exchange", "trade_date", "price", "isin", "symbol", "quantity", "trade_type"];
    const csvText = shuffled.join(",") + "\n";
    const config = detectBroker(csvText);
    expect(config.brokerName).toBe("zerodha");
  });

  it("detects ibkr when headers are in a different order", () => {
    const shuffled = ["Symbol", "Buy/Sell", "AccountID", "TradeID", "TradePrice"];
    const csvText = shuffled.join(",") + "\n";
    const config = detectBroker(csvText);
    expect(config.brokerName).toBe("ibkr");
  });

  it("handles headers with surrounding whitespace", () => {
    const csvText = "  symbol , isin , trade_date , exchange , quantity , price , trade_type  \n";
    const config = detectBroker(csvText);
    expect(config.brokerName).toBe("zerodha");
  });

  it("handles CRLF line endings", () => {
    const csvText = ZERODHA_HEADERS.join(",") + "\r\n";
    const config = detectBroker(csvText);
    expect(config.brokerName).toBe("zerodha");
  });

  it("detects from CSV with data rows (not just header)", () => {
    const csvText =
      IBKR_HEADERS.join(",") +
      "\nT001,U123456,AAPL,STK,2026-01-15T10:30:00,100,185.50,USD,BOT,-18550.00,2.50\n";
    const config = detectBroker(csvText);
    expect(config.brokerName).toBe("ibkr");
  });

  it("throws for completely empty input", () => {
    expect(() => detectBroker("")).toThrow(UnknownBrokerError);
  });
});


describe("ZerodhaConfig", () => {
  describe("detect()", () => {
    it("returns true for exact Zerodha headers", () => {
      expect(ZerodhaConfig.detect(ZERODHA_HEADERS)).toBe(true);
    });

    it("returns false when trade_date is missing", () => {
      const headers = ["symbol", "isin", "exchange", "quantity", "price", "trade_type"];
      expect(ZerodhaConfig.detect(headers)).toBe(false);
    });

    it("returns false when isin is missing", () => {
      const headers = ["symbol", "trade_date", "exchange", "quantity", "price", "trade_type"];
      expect(ZerodhaConfig.detect(headers)).toBe(false);
    });

    it("returns false when exchange is missing", () => {
      const headers = ["symbol", "isin", "trade_date", "quantity", "price", "trade_type"];
      expect(ZerodhaConfig.detect(headers)).toBe(false);
    });

    it("returns false for IBKR headers", () => {
      expect(ZerodhaConfig.detect(IBKR_HEADERS)).toBe(false);
    });

    it("is case-insensitive for its own headers", () => {
      const mixedCase = ["Symbol", "ISIN", "Trade_Date", "Exchange", "Quantity", "Price", "Trade_Type"];
      expect(ZerodhaConfig.detect(mixedCase)).toBe(true);
    });
  });

  describe("parseDate()", () => {
    it("parses valid DD-MM-YYYY date", () => {
      const date = ZerodhaConfig.parseDate("15-01-2024");
      expect(date).not.toBeNull();
      expect(date?.getFullYear()).toBe(2024);
      expect(date?.getMonth()).toBe(0); // January = 0
      expect(date?.getDate()).toBe(15);
    });

    it("returns null for 'invalid_date' string", () => {
      expect(ZerodhaConfig.parseDate("invalid_date")).toBeNull();
    });

    it("returns null for ISO 8601 string (wrong format)", () => {
      expect(ZerodhaConfig.parseDate("2024-01-15")).toBeNull();
    });

    it("returns null for empty string", () => {
      expect(ZerodhaConfig.parseDate("")).toBeNull();
    });

    it("trims whitespace before parsing", () => {
      const date = ZerodhaConfig.parseDate("  15-01-2024  ");
      expect(date).not.toBeNull();
    });

    it("parses dates across different months correctly", () => {
      const date = ZerodhaConfig.parseDate("10-02-2024");
      expect(date?.getMonth()).toBe(1); // February = 1
      expect(date?.getDate()).toBe(10);
    });
  });

  describe("normalizeSide()", () => {
    it("normalises lowercase 'buy' to 'BUY'", () => {
      expect(ZerodhaConfig.normalizeSide("buy")).toBe("BUY");
    });

    it("normalises uppercase 'SELL' to 'SELL'", () => {
      expect(ZerodhaConfig.normalizeSide("SELL")).toBe("SELL");
    });

    it("normalises mixed-case 'Buy' to 'BUY'", () => {
      expect(ZerodhaConfig.normalizeSide("Buy")).toBe("BUY");
    });

    it("returns null for unrecognised side 'HOLD'", () => {
      expect(ZerodhaConfig.normalizeSide("HOLD")).toBeNull();
    });

    it("returns null for empty string", () => {
      expect(ZerodhaConfig.normalizeSide("")).toBeNull();
    });

    it("handles leading/trailing whitespace", () => {
      expect(ZerodhaConfig.normalizeSide("  buy  ")).toBe("BUY");
    });
  });

  describe("inferCurrency()", () => {
    it("returns INR for NSE exchange", () => {
      expect(ZerodhaConfig.inferCurrency?.({ exchange: "NSE" })).toBe("INR");
    });

    it("returns INR for BSE exchange", () => {
      expect(ZerodhaConfig.inferCurrency?.({ exchange: "BSE" })).toBe("INR");
    });

    it("returns INR for lowercase 'nse'", () => {
      expect(ZerodhaConfig.inferCurrency?.({ exchange: "nse" })).toBe("INR");
    });

    it("returns null for unknown exchange", () => {
      expect(ZerodhaConfig.inferCurrency?.({ exchange: "NYSE" })).toBeNull();
    });

    it("returns null when exchange is missing from row", () => {
      expect(ZerodhaConfig.inferCurrency?.({})).toBeNull();
    });
  });

  describe("fieldMap", () => {
    it("maps symbol to 'symbol'", () => {
      expect(ZerodhaConfig.fieldMap.symbol).toBe("symbol");
    });

    it("maps side to 'trade_type'", () => {
      expect(ZerodhaConfig.fieldMap.side).toBe("trade_type");
    });

    it("maps executedAt to 'trade_date'", () => {
      expect(ZerodhaConfig.fieldMap.executedAt).toBe("trade_date");
    });

    it("has no currency field in fieldMap (inferred instead)", () => {
      expect(ZerodhaConfig.fieldMap.currency).toBeUndefined();
    });
  });
});


describe("IBKRConfig", () => {
  describe("detect()", () => {
    it("returns true for exact IBKR headers", () => {
      expect(IBKRConfig.detect(IBKR_HEADERS)).toBe(true);
    });

    it("returns false when TradeID is missing", () => {
      const headers = ["AccountID", "Symbol", "Buy/Sell", "TradePrice"];
      expect(IBKRConfig.detect(headers)).toBe(false);
    });

    it("returns false when AccountID is missing", () => {
      const headers = ["TradeID", "Symbol", "Buy/Sell", "TradePrice"];
      expect(IBKRConfig.detect(headers)).toBe(false);
    });

    it("returns false when Buy/Sell is missing", () => {
      const headers = ["TradeID", "AccountID", "Symbol", "TradePrice"];
      expect(IBKRConfig.detect(headers)).toBe(false);
    });

    it("returns false for Zerodha headers", () => {
      expect(IBKRConfig.detect(ZERODHA_HEADERS)).toBe(false);
    });

    it("is case-sensitive — rejects lowercase 'tradeid'", () => {
      const headers = ["tradeid", "accountid", "buy/sell"];
      expect(IBKRConfig.detect(headers)).toBe(false);
    });
  });

  describe("parseDate()", () => {
    it("parses ISO 8601 datetime string", () => {
      const date = IBKRConfig.parseDate("2026-01-15T10:30:00");
      expect(date).not.toBeNull();
      expect(date?.getFullYear()).toBe(2026);
      expect(date?.getMonth()).toBe(0);
      expect(date?.getDate()).toBe(15);
    });

    it("parses MM/dd/yyyy format (alternate date format)", () => {
      const date = IBKRConfig.parseDate("04/03/2026");
      expect(date).not.toBeNull();
      expect(date?.getFullYear()).toBe(2026);
      expect(date?.getMonth()).toBe(3); // April = 3
      expect(date?.getDate()).toBe(3);
    });

    it("returns null for completely invalid date string", () => {
      expect(IBKRConfig.parseDate("not-a-date")).toBeNull();
    });

    it("returns null for empty string", () => {
      expect(IBKRConfig.parseDate("")).toBeNull();
    });

    it("trims whitespace before parsing", () => {
      const date = IBKRConfig.parseDate("  2026-01-15T10:30:00  ");
      expect(date).not.toBeNull();
    });
  });

  describe("normalizeSide()", () => {
    it("maps BOT to BUY", () => {
      expect(IBKRConfig.normalizeSide("BOT")).toBe("BUY");
    });

    it("maps SLD to SELL", () => {
      expect(IBKRConfig.normalizeSide("SLD")).toBe("SELL");
    });

    it("maps lowercase 'bot' to BUY", () => {
      expect(IBKRConfig.normalizeSide("bot")).toBe("BUY");
    });

    it("maps lowercase 'sld' to SELL", () => {
      expect(IBKRConfig.normalizeSide("sld")).toBe("SELL");
    });

    it("returns null for unrecognised code 'BUY'", () => {
      // IBKR uses 'BOT', not 'BUY' — raw 'BUY' should be rejected
      expect(IBKRConfig.normalizeSide("BUY")).toBeNull();
    });

    it("returns null for empty string", () => {
      expect(IBKRConfig.normalizeSide("")).toBeNull();
    });

    it("handles surrounding whitespace", () => {
      expect(IBKRConfig.normalizeSide("  BOT  ")).toBe("BUY");
    });
  });

  describe("normalizeSymbol()", () => {
    it("converts EUR.USD to EUR/USD", () => {
      expect(IBKRConfig.normalizeSymbol?.("EUR.USD")).toBe("EUR/USD");
    });

    it("leaves plain equity symbols unchanged (no dot)", () => {
      expect(IBKRConfig.normalizeSymbol?.("AAPL")).toBe("AAPL");
    });

    it("trims whitespace from symbol", () => {
      expect(IBKRConfig.normalizeSymbol?.("  EUR.USD  ")).toBe("EUR/USD");
    });
  });

  describe("computeTotalAmount()", () => {
    it("uses NetAmount column when available", () => {
      const row = { NetAmount: "-18550.00", "Buy/Sell": "BOT" };
      expect(IBKRConfig.computeTotalAmount?.(row, 100, 185.5)).toBe(-18550);
    });

    it("uses positive NetAmount for SELL correctly", () => {
      const row = { NetAmount: "12537.50", "Buy/Sell": "SLD" };
      expect(IBKRConfig.computeTotalAmount?.(row, 50, 250.75)).toBe(12537.5);
    });

    it("falls back to +(qty * price) when NetAmount is missing", () => {
      const row = { NetAmount: "", "Buy/Sell": "BOT" };
      expect(IBKRConfig.computeTotalAmount?.(row, 10, 100)).toBe(1000);
    });

    it("falls back to -(qty * price) for SELL when NetAmount is missing", () => {
      const row = { NetAmount: "", "Buy/Sell": "SLD" };
      expect(IBKRConfig.computeTotalAmount?.(row, 10, 100)).toBe(-1000);
    });

    it("falls back when NetAmount is absent from row entirely", () => {
      const row = { "Buy/Sell": "BOT" };
      expect(IBKRConfig.computeTotalAmount?.(row, 75, 420)).toBe(31500);
    });
  });

  describe("fieldMap", () => {
    it("maps symbol to 'Symbol'", () => {
      expect(IBKRConfig.fieldMap.symbol).toBe("Symbol");
    });

    it("maps side to 'Buy/Sell'", () => {
      expect(IBKRConfig.fieldMap.side).toBe("Buy/Sell");
    });

    it("maps currency to 'Currency' (explicit column)", () => {
      expect(IBKRConfig.fieldMap.currency).toBe("Currency");
    });

    it("maps executedAt to 'DateTime'", () => {
      expect(IBKRConfig.fieldMap.executedAt).toBe("DateTime");
    });

    it("maps price to 'TradePrice'", () => {
      expect(IBKRConfig.fieldMap.price).toBe("TradePrice");
    });
  });
});
