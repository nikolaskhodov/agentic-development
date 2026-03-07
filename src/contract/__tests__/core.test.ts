import { getCNBExchangeRates } from "../../core";

describe("exchange rate scraping", () => {
  it("parses the Thai baht rate on 16.03.2024", async () => {
    const rates = await getCNBExchangeRates(new Date("2024-03-16"));
    const bahtRate = rates.find((rate) => rate.currency === "THB");
    expect(bahtRate?.rate).toBe(64.412 / 100);
  });
});
