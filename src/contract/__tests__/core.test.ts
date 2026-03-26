import { parseSearchResults, scrapeAgentProfile } from "../../core";

describe("AgentQuery Scraper - Core Immutable Tests", () => {
  // Note: Since we are doing real network requests, we may need to extend
  // Jest's default 5000ms timeout depending on the target server's response time.
  jest.setTimeout(15000);

  it("Search Results Parsing: Stable Heuristics on Deep Page", async () => {
    // Act: Fetch a deep historical page (page 100) to ensure DOM stability
    // avoiding page 1 where volatile updates cause test flakiness.
    const response = await fetch(
      "https://www.agentquery.com/search.aspx?page=100&l=1",
    );
    expect(response.status).toBe(200);

    const html = await response.text();
    const extractedIds = parseSearchResults(html);

    // Assert: Schema Validation
    expect(extractedIds.length).toBeGreaterThan(0);

    // Assert: Type Validation (Heuristic: Check if the first ID is a numeric string)
    const firstId = extractedIds[0];
    expect(firstId).toMatch(/^\d+$/);
  });

  it("Agent Profile Extraction: Fixed Anchor (Agent ID 108)", async () => {
    // Act: Target the known, fixed profile
    const targetAgentId = "108";
    const profile = await scrapeAgentProfile(targetAgentId);

    // Assert: Strict equality against immutable fields
    expect(profile.name).toBe("Kirsten Neuhaus");

    // Assert: Presence and basic type validation for volatile fields
    expect(profile.agencyName).toBeTruthy();
    expect(profile.currentStatus).toBeTruthy();
    expect(profile.submissionGuidelines.length).toBeGreaterThan(10);
  });
});
