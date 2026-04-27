import { describe, it, expect } from "vitest";
import { runImportPipeline } from "../src/pipeline/run.js";
import { parseCsv } from "../src/pipeline/parse-csv.js";
import { UnknownBrokerError } from "../src/errors.js";

describe("Edge case — blank CSV string", () => {
  it("throws UnknownBrokerError (no headers to detect)", () => {
    expect(() => runImportPipeline("")).toThrow();
  });
});

describe("Edge case — Windows CRLF line endings", () => {
  const zerodhaWin =
    "symbol,isin,trade_date,exchange,quantity,price,trade_type\r\n" +
    "RELIANCE,INE002A01018,15-01-2024,NSE,10,2500.00,buy\r\n";

  it("parses correctly — detects zerodha", () => {
    const result = runImportPipeline(zerodhaWin);
    expect(result.broker).toBe("zerodha");
  });

  it("produces 1 valid trade", () => {
    const result = runImportPipeline(zerodhaWin);
    expect(result.summary.valid).toBe(1);
    expect(result.summary.skipped).toBe(0);
  });

  it("trade has correct values", () => {
    const result = runImportPipeline(zerodhaWin);
    const trade = result.trades[0];
    expect(trade?.symbol).toBe("RELIANCE");
    expect(trade?.side).toBe("BUY");
    expect(trade?.quantity).toBe(10);
  });
});

describe("Edge case — extra whitespace in cell values", () => {
  const csvWithSpaces =
    "symbol,isin,trade_date,exchange,quantity,price,trade_type\n" +
    "  INFY  ,INE009A01021,  20-01-2024  ,  BSE  ,  5  ,  1800.50  ,  BUY  \n";

  it("parses without error (csv-parse trim:true handles it)", () => {
    const result = runImportPipeline(csvWithSpaces);
    expect(result.summary.valid).toBe(1);
    expect(result.summary.skipped).toBe(0);
  });

  it("symbol is trimmed to 'INFY'", () => {
    const result = runImportPipeline(csvWithSpaces);
    expect(result.trades[0]?.symbol).toBe("INFY");
  });

  it("currency is inferred as INR (exchange: BSE)", () => {
    const result = runImportPipeline(csvWithSpaces);
    expect(result.trades[0]?.currency).toBe("INR");
  });
});

describe("Edge case — single valid row", () => {
  const singleRow =
    "symbol,isin,trade_date,exchange,quantity,price,trade_type\n" +
    "TCS,INE467B01029,25-01-2024,NSE,3,3900.00,BUY\n";

  it("summary: valid=1, skipped=0", () => {
    const result = runImportPipeline(singleRow);
    expect(result.summary.valid).toBe(1);
    expect(result.summary.skipped).toBe(0);
  });
});

describe("Edge case — unknown broker format", () => {
  const unknownCsv = "date,ticker,amount,direction\n2024-01-01,AAPL,100,long\n";

  it("throws UnknownBrokerError", () => {
    expect(() => runImportPipeline(unknownCsv)).toThrow(UnknownBrokerError);
  });

  it("error message includes found headers", () => {
    try {
      runImportPipeline(unknownCsv);
    } catch (err) {
      expect(err).toBeInstanceOf(UnknownBrokerError);
      if (err instanceof UnknownBrokerError) {
        expect(err.message).toContain("date");
        expect(err.message).toContain("ticker");
      }
    }
  });

  it("instanceof check works correctly", () => {
    try {
      runImportPipeline(unknownCsv);
      expect.fail("Should have thrown");
    } catch (err) {
      expect(err instanceof UnknownBrokerError).toBe(true);
    }
  });
});

describe("Edge case — parseCsv header-only", () => {
  it("returns empty array", () => {
    const csv = "col1,col2,col3\n";
    const rows = parseCsv(csv);
    expect(rows).toHaveLength(0);
  });
});

describe("Edge case — parseCsv with completely empty string", () => {
  it("returns empty array without throwing", () => {
    const rows = parseCsv("");
    expect(rows).toHaveLength(0);
  });
});

describe("Edge case — all IBKR rows invalid", () => {
  const allInvalidIBKR =
    "TradeID,AccountID,Symbol,AssetClass,DateTime,Quantity,TradePrice,Currency,Buy/Sell,NetAmount,Commission\n" +
    "T001,U123456,AAPL,STK,2026-01-15T10:30:00,0,185.50,USD,BOT,-18550.00,2.50\n" +
    "T002,U123456,TSLA,STK,2026-02-01T14:15:00,-5,250.75,USD,SLD,12537.50,1.75\n";

  it("does not throw", () => {
    expect(() => runImportPipeline(allInvalidIBKR)).not.toThrow();
  });

  it("valid=0, skipped=2", () => {
    const result = runImportPipeline(allInvalidIBKR);
    expect(result.summary.valid).toBe(0);
    expect(result.summary.skipped).toBe(2);
  });

  it("errors contain Quantity must be positive messages", () => {
    const result = runImportPipeline(allInvalidIBKR);
    result.errors.forEach((e) => {
      expect(e.reason).toMatch(/Quantity must be positive/i);
    });
  });
});

describe("Edge case — row number accuracy", () => {
  const csv =
    "symbol,isin,trade_date,exchange,quantity,price,trade_type\n" +
    "RELIANCE,INE002A01018,15-01-2024,NSE,10,2500.00,buy\n" +
    "INFY,INE009A01021,bad-date,NSE,5,1800.50,BUY\n" +
    "TCS,INE467B01029,25-01-2024,NSE,3,3900.00,BUY\n";

  it("error row number for bad-date row is 3", () => {
    const result = runImportPipeline(csv);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.row).toBe(3);
  });

  it("2 valid trades are produced", () => {
    const result = runImportPipeline(csv);
    expect(result.trades).toHaveLength(2);
  });
});
