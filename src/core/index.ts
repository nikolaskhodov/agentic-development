/**
 * Fetches and parses exchange rates from CNB.cz.
 * @param date - Optional date to fetch. Defaults to the latest available fixing.
 * @returns A promise resolving to an array of normalized currency objects.
 */
export async function getCNBExchangeRates(
  date?: Date,
): Promise<CNBExchangeRate[]> {
  // Build URL
  let url =
    "https://www.cnb.cz/en/financial-markets/foreign-exchange-market/central-bank-exchange-rate-fixing/central-bank-exchange-rate-fixing/daily.txt";
  if (date) {
    const dd = String(date.getUTCDate()).padStart(2, "0");
    const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = date.getUTCFullYear();
    url += `?date=${dd}.${mm}.${yyyy}`;
  }

  // Fetch with timeout and User-Agent
  const response = await fetch(url, {
    signal: AbortSignal.timeout(5000),
    headers: {
      "User-Agent": "CNB-Scraper-Bot/1.0 (+https://yourdomain.com)",
    },
  });

  if (response.status === 404) {
    throw new Error(
      `CNB exchange rate data not found for the requested date (HTTP 404): ${url}`,
    );
  }

  if (!response.ok) {
    throw new Error(
      `CNB server returned HTTP ${response.status} for URL: ${url}`,
    );
  }

  const text = await response.text();

  if (!text || text.trim().length === 0) {
    throw new Error(
      `CNB server returned an empty response body for URL: ${url}`,
    );
  }

  const lines = text.trim().split("\n");

  if (lines.length < 3) {
    throw new Error(
      `CNB response has too few lines to parse (expected at least 3, got ${lines.length})`,
    );
  }

  // Parse date from line 0, e.g. "16 Mar 2024 #54" or "17.Mar.2026 #99"
  const headerLine = lines[0].trim();
  const parsedDate = parseCNBHeaderDate(headerLine);

  // Line 1 is the column header row — skip it
  // Lines 2+ are data rows
  const results: CNBExchangeRate[] = [];

  for (let i = 2; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const parts = line.split("|");
    if (parts.length !== 5) {
      console.error(
        `CNB parser: skipping malformed row (expected 5 columns, got ${parts.length}): "${line}"`,
      );
      continue;
    }

    const [countryRaw, , amountRaw, codeRaw, rateRaw] = parts;

    const country = countryRaw.trim();
    const code = codeRaw.trim();

    const amount = parseLocaleNumber(amountRaw.trim());
    const rawRate = parseLocaleNumber(rateRaw.trim());

    if (isNaN(amount) || amount === 0) {
      console.error(
        `CNB parser: skipping row with invalid amount "${amountRaw}" for ${code}`,
      );
      continue;
    }

    if (isNaN(rawRate)) {
      console.error(
        `CNB parser: skipping row with invalid rate "${rateRaw}" for ${code}`,
      );
      continue;
    }

    const czkRatePerUnit = rawRate / amount;

    results.push({
      country,
      currency: code, // Use ISO code in currency field (matches contract test: rate.currency === "THB")
      amount,
      code,
      rate: czkRatePerUnit, // Per-unit CZK rate (raw_rate / amount)
      czkRatePerUnit,
      date: parsedDate,
    });
  }

  return results;
}

/**
 * Parses a number from a string, handling locale variants like "1.234,50" → 1234.50
 * CNB .txt files normally use English dot-decimal notation, but this handles edge cases.
 */
function parseLocaleNumber(value: string): number {
  // If there's a comma, it's a European decimal separator (e.g. "64,412" or "1.234,50")
  if (value.includes(",")) {
    // Remove any dot-based thousands separators, then convert comma decimal to dot
    return parseFloat(value.replace(/\./g, "").replace(",", "."));
  }
  // Standard English dot-decimal notation (e.g. "64.412", "100")
  return parseFloat(value);
}

/**
 * Parses the CNB header date line.
 * Supports formats like "16 Mar 2024 #54" or "17.Mar.2026 #99"
 * Returns a string in DD.MM.YYYY format.
 */
function parseCNBHeaderDate(headerLine: string): string {
  // Remove the sequence number part (e.g., "#54")
  const withoutSeq = headerLine.replace(/#\d+\s*$/, "").trim();

  // Try "DD Mon YYYY" format (e.g., "16 Mar 2024")
  const spaceFormat = /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/;
  // Try "DD.Mon.YYYY" format (e.g., "17.Mar.2026")
  const dotFormat = /^(\d{1,2})\.([A-Za-z]{3})\.(\d{4})$/;

  let day: string | undefined;
  let monthStr: string | undefined;
  let year: string | undefined;

  const spaceMatch = spaceFormat.exec(withoutSeq);
  const dotMatch = dotFormat.exec(withoutSeq);

  if (spaceMatch) {
    [, day, monthStr, year] = spaceMatch;
  } else if (dotMatch) {
    [, day, monthStr, year] = dotMatch;
  } else {
    // Return as-is if we can't parse
    return withoutSeq;
  }

  const monthMap: Record<string, string> = {
    Jan: "01",
    Feb: "02",
    Mar: "03",
    Apr: "04",
    May: "05",
    Jun: "06",
    Jul: "07",
    Aug: "08",
    Sep: "09",
    Oct: "10",
    Nov: "11",
    Dec: "12",
  };

  const monthNum = monthMap[monthStr!] ?? "00";
  const dd = String(day!).padStart(2, "0");

  return `${dd}.${monthNum}.${year}`;
}

export interface CNBExchangeRate {
  country: string;
  currency: string;
  amount: number; // Original amount (e.g., 100)
  code: string; // ISO Code (e.g., "JPY")
  rate: number; // Rate for the 'amount' (e.g., 15.502)
  czkRatePerUnit: number; // Calculated: rate / amount (e.g., 0.15502)
  date: string; // Validated date from the file header
}
