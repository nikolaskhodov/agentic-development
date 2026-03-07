/**
 * Fetches and parses exchange rates from CNB.cz.
 * @param date - Optional date to fetch. Defaults to the latest available fixing.
 * @returns A promise resolving to an array of normalized currency objects.
 */
export async function getCNBExchangeRates(
  date?: Date,
): Promise<CNBExchangeRate[]> {
  // Implementation logic here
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
