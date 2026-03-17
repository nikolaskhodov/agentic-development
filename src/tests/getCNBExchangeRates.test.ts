/**
 * Edge-case / adversarial tests for getCNBExchangeRates.
 * These tests mock `fetch` — no real network calls are made.
 */
import { getCNBExchangeRates } from "../core";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal realistic CNB text body. */
function makeCNBBody(headerLine: string, dataRows: string[]): string {
  return [headerLine, "Country|Currency|Amount|Code|Rate", ...dataRows].join(
    "\n",
  );
}

/** Create a minimal Response-like object understood by the implementation. */
function makeFetchResponse(
  body: string,
  ok = true,
  status = 200,
): Promise<Response> {
  const resp = {
    ok,
    status,
    text: async () => body,
  } as unknown as Response;
  return Promise.resolve(resp);
}

const BASE_URL =
  "https://www.cnb.cz/en/financial-markets/foreign-exchange-market/central-bank-exchange-rate-fixing/central-bank-exchange-rate-fixing/daily.txt";

const VALID_BODY = makeCNBBody("16 Mar 2024 #54", [
  "Thailand|baht|100|THB|64.412",
]);

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe("getCNBExchangeRates — edge-case tests", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  // -------------------------------------------------------------------------
  // 1. HTTP error handling
  // -------------------------------------------------------------------------
  describe("HTTP error handling", () => {
    it("throws an error containing '404' when the server returns HTTP 404", async () => {
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse("", false, 404) as never);
      await expect(getCNBExchangeRates()).rejects.toThrow(/404/);
    });

    it("throws an error containing '503' when the server returns HTTP 503", async () => {
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse("", false, 503) as never);
      await expect(getCNBExchangeRates()).rejects.toThrow(/503/);
    });

    it("throws an error containing '500' when the server returns HTTP 500", async () => {
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse("", false, 500) as never);
      await expect(getCNBExchangeRates()).rejects.toThrow(/500/);
    });
  });

  // -------------------------------------------------------------------------
  // 2. Empty response body
  // -------------------------------------------------------------------------
  describe("empty response body", () => {
    it("throws a descriptive error when the body is an empty string", async () => {
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse("", true, 200) as never);
      await expect(getCNBExchangeRates()).rejects.toThrow(/empty/i);
    });

    it("throws a descriptive error when the body is only whitespace", async () => {
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(
          makeFetchResponse("   \n   \n  ", true, 200) as never,
        );
      await expect(getCNBExchangeRates()).rejects.toThrow(/empty/i);
    });
  });

  // -------------------------------------------------------------------------
  // 3. Too-few-lines response
  // -------------------------------------------------------------------------
  describe("too-few-lines response", () => {
    it("throws when the body has only 1 line", async () => {
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(
          makeFetchResponse("16 Mar 2024 #54", true, 200) as never,
        );
      await expect(getCNBExchangeRates()).rejects.toThrow(/too few lines/i);
    });

    it("throws when the body has only 2 lines (header + column header)", async () => {
      const body = "16 Mar 2024 #54\nCountry|Currency|Amount|Code|Rate";
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body, true, 200) as never);
      await expect(getCNBExchangeRates()).rejects.toThrow(/too few lines/i);
    });
  });

  // -------------------------------------------------------------------------
  // 4. Malformed row handling — skip and continue
  // -------------------------------------------------------------------------
  describe("malformed row handling (skip + continue)", () => {
    it("returns empty array when a data row has only 4 columns (not 5)", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", ["Thailand|baht|100|THB"]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result).toEqual([]);
    });

    it("returns empty array when a data row has 6 columns (extra pipe)", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|64.412|extra",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result).toEqual([]);
    });

    it("skips row with non-numeric amount ('X') without throwing", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|X|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result).toEqual([]);
    });

    it("skips row with non-numeric rate ('N/A') without throwing", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|N/A",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result).toEqual([]);
    });

    it("skips row with amount=0 (division-by-zero guard)", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|0|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result).toEqual([]);
    });

    it("skips malformed row but keeps valid rows in the same response", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|64.412",
        "BROKEN|row|only|four",
        "United States|dollar|1|USD|23.5",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result).toHaveLength(2);
      expect(result[0].currency).toBe("THB");
      expect(result[1].currency).toBe("USD");
    });
  });

  // -------------------------------------------------------------------------
  // 5. Rate normalization (czkRatePerUnit = rawRate / amount)
  // -------------------------------------------------------------------------
  describe("rate normalization", () => {
    it("divides raw rate by amount when amount=100 (64.412 / 100 = 0.64412)", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].rate).toBeCloseTo(0.64412, 5);
      expect(result[0].czkRatePerUnit).toBeCloseTo(0.64412, 5);
    });

    it("returns rate as-is when amount=1 (23.5 / 1 = 23.5)", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "United States|dollar|1|USD|23.5",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].rate).toBe(23.5);
      expect(result[0].czkRatePerUnit).toBe(23.5);
    });

    it("divides raw rate by amount when amount=1000 (150.0 / 1000 = 0.15)", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", ["Japan|yen|1000|JPY|150.0"]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].rate).toBeCloseTo(0.15, 5);
      expect(result[0].czkRatePerUnit).toBeCloseTo(0.15, 5);
    });

    it("rate and czkRatePerUnit are always identical", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].rate).toBe(result[0].czkRatePerUnit);
    });
  });

  // -------------------------------------------------------------------------
  // 6. Locale-variant decimal handling
  // -------------------------------------------------------------------------
  describe("locale-variant decimal handling", () => {
    it("handles European comma decimal '64,412' with amount=100 → 0.64412", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|64,412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].rate).toBeCloseTo(0.64412, 5);
    });

    it("handles European thousands+decimal '1.234,50' with amount=1 → 1234.5", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "SomeCountry|somecurrency|1|XXX|1.234,50",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].rate).toBeCloseTo(1234.5, 2);
    });

    it("handles comma-only decimal '1,5' with amount=1 → 1.5", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "SomeCountry|unit|1|YYY|1,5",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].rate).toBeCloseTo(1.5, 5);
    });
  });

  // -------------------------------------------------------------------------
  // 7. Date parsing from the header line
  // -------------------------------------------------------------------------
  describe("date parsing from header", () => {
    it("parses 'DD Mon YYYY #N' format: '16 Mar 2024 #54' → '16.03.2024'", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].date).toBe("16.03.2024");
    });

    it("parses 'DD.Mon.YYYY #N' format: '17.Mar.2026 #99' → '17.03.2026'", async () => {
      const body = makeCNBBody("17.Mar.2026 #99", [
        "Thailand|baht|100|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].date).toBe("17.03.2026");
    });

    it("all rows in a multi-row response share the same parsed date", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|64.412",
        "United States|dollar|1|USD|23.5",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      const dates = result.map((r) => r.date);
      expect(new Set(dates).size).toBe(1);
      expect(dates[0]).toBe("16.03.2024");
    });

    it("single-digit day is zero-padded: '5 Jan 2025 #1' → '05.01.2025'", async () => {
      const body = makeCNBBody("5 Jan 2025 #1", [
        "Thailand|baht|100|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].date).toBe("05.01.2025");
    });
  });

  // -------------------------------------------------------------------------
  // 8. URL construction
  // -------------------------------------------------------------------------
  describe("URL construction", () => {
    it("does NOT append ?date= when called with no date argument", async () => {
      const spy = jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(VALID_BODY) as never);
      await getCNBExchangeRates();
      const calledUrl = spy.mock.calls[0][0] as string;
      expect(calledUrl).not.toContain("?date=");
      expect(calledUrl).toBe(BASE_URL);
    });

    it("appends ?date=DD.MM.YYYY when called with a Date object", async () => {
      const spy = jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(VALID_BODY) as never);
      await getCNBExchangeRates(new Date("2024-03-16"));
      const calledUrl = spy.mock.calls[0][0] as string;
      expect(calledUrl).toContain("?date=16.03.2024");
    });

    it("uses UTC date methods: new Date('2024-01-01T00:00:00Z') → ?date=01.01.2024", async () => {
      const spy = jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(VALID_BODY) as never);
      await getCNBExchangeRates(new Date("2024-01-01T00:00:00Z"));
      const calledUrl = spy.mock.calls[0][0] as string;
      expect(calledUrl).toContain("?date=01.01.2024");
    });

    it("correctly formats month 12: new Date('2024-12-25T00:00:00Z') → ?date=25.12.2024", async () => {
      const spy = jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(VALID_BODY) as never);
      await getCNBExchangeRates(new Date("2024-12-25T00:00:00Z"));
      const calledUrl = spy.mock.calls[0][0] as string;
      expect(calledUrl).toContain("?date=25.12.2024");
    });
  });

  // -------------------------------------------------------------------------
  // 9. Multiple currencies in one response
  // -------------------------------------------------------------------------
  describe("multiple currencies in one response", () => {
    it("returns 3 entries for a body with 3 valid data rows", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "United States|dollar|1|USD|23.5",
        "EMU|euro|1|EUR|25.8",
        "Thailand|baht|100|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result).toHaveLength(3);
    });

    it("each entry has correct currency, country, amount, rate, czkRatePerUnit, and date", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "United States|dollar|1|USD|23.5",
        "EMU|euro|1|EUR|25.8",
        "Thailand|baht|100|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();

      const usd = result.find((r) => r.currency === "USD")!;
      expect(usd.country).toBe("United States");
      expect(usd.amount).toBe(1);
      expect(usd.rate).toBe(23.5);
      expect(usd.czkRatePerUnit).toBe(23.5);
      expect(usd.date).toBe("16.03.2024");

      const eur = result.find((r) => r.currency === "EUR")!;
      expect(eur.country).toBe("EMU");
      expect(eur.amount).toBe(1);
      expect(eur.rate).toBe(25.8);

      const thb = result.find((r) => r.currency === "THB")!;
      expect(thb.amount).toBe(100);
      expect(thb.rate).toBeCloseTo(0.64412, 5);
    });
  });

  // -------------------------------------------------------------------------
  // 10. `currency` field must be ISO code, not the currency name
  // -------------------------------------------------------------------------
  describe("currency field is ISO code", () => {
    it("uses the code column ('THB'), not the currency name column ('baht')", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].currency).toBe("THB");
      expect(result[0].currency).not.toBe("baht");
    });

    it("code field and currency field are identical (both set to ISO code)", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result[0].currency).toBe(result[0].code);
    });
  });

  // -------------------------------------------------------------------------
  // 11. Idempotency — calling the function twice with the same mock yields
  //     the same result (no hidden mutation between calls)
  // -------------------------------------------------------------------------
  describe("idempotency", () => {
    it("returns identical results when called twice with the same mocked data", async () => {
      const body = makeCNBBody("16 Mar 2024 #54", [
        "Thailand|baht|100|THB|64.412",
      ]);
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const first = await getCNBExchangeRates();
      const second = await getCNBExchangeRates();
      expect(first).toEqual(second);
    });
  });

  // -------------------------------------------------------------------------
  // 12. Empty data rows (blank lines between data) are silently skipped
  // -------------------------------------------------------------------------
  describe("blank line handling", () => {
    it("ignores blank lines between data rows", async () => {
      const body = [
        "16 Mar 2024 #54",
        "Country|Currency|Amount|Code|Rate",
        "Thailand|baht|100|THB|64.412",
        "",
        "United States|dollar|1|USD|23.5",
      ].join("\n");
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(makeFetchResponse(body) as never);
      const result = await getCNBExchangeRates();
      expect(result).toHaveLength(2);
    });
  });
});
