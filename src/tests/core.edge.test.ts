import { parseSearchResults, scrapeAgentProfile, AgentProfile } from "../core";

// ─────────────────────────────────────────────────────────────────────────────
// parseSearchResults — purely structural / HTML-parsing tests (no network)
// ─────────────────────────────────────────────────────────────────────────────
describe("parseSearchResults — edge cases", () => {
  // 1. Empty HTML string
  it("returns [] for an empty HTML string", () => {
    const result = parseSearchResults("");
    expect(result).toEqual([]);
  });

  // 2. HTML with no <a> tags
  it("returns [] when HTML contains no <a> tags", () => {
    const html = "<html><body><p>No links here</p></body></html>";
    const result = parseSearchResults(html);
    expect(result).toEqual([]);
  });

  // 3. <a> tags present but none have an agentid param
  it("returns [] when <a> tags have hrefs but no agentid param", () => {
    const html = `
      <a href="/search.aspx?page=1">Page 1</a>
      <a href="https://example.com?foo=bar">External</a>
      <a href="/agent.aspx?id=999">Wrong param name</a>
    `;
    const result = parseSearchResults(html);
    expect(result).toEqual([]);
  });

  // 4. Duplicate agentid values are deduplicated
  it("deduplicates repeated agentid values", () => {
    const html = `
      <a href="/agent.aspx?agentid=42">Agent 42</a>
      <a href="/agent.aspx?agentid=42">Agent 42 duplicate</a>
      <a href="/agent.aspx?agentid=42&ref=search">Agent 42 again</a>
    `;
    const result = parseSearchResults(html);
    expect(result).toEqual(["42"]);
  });

  // 5. Mixed valid (numeric agentid) and invalid hrefs — only numeric IDs returned
  it("returns only numeric agentid values from mixed hrefs", () => {
    const html = `
      <a href="/agent.aspx?agentid=7">Valid</a>
      <a href="/agent.aspx?agentid=abc">Non-numeric — won't match regex</a>
      <a href="/agent.aspx?page=3">No agentid</a>
      <a href="/agent.aspx?agentid=99">Also valid</a>
      <a href="?agentid=">Empty value</a>
    `;
    const result = parseSearchResults(html);
    // Only "7" and "99" are valid: regex requires \d+
    expect(result).toContain("7");
    expect(result).toContain("99");
    expect(result).not.toContain("abc");
    expect(result.every((id) => /^\d+$/.test(id))).toBe(true);
  });

  // 6. Multiple distinct agentid links — all unique IDs are returned
  it("returns all unique IDs when multiple distinct agentid links are present", () => {
    const html = `
      <a href="/agent.aspx?agentid=1">A1</a>
      <a href="/agent.aspx?agentid=2">A2</a>
      <a href="/agent.aspx?agentid=3">A3</a>
      <a href="/agent.aspx?agentid=2">A2 dup</a>
    `;
    const result = parseSearchResults(html);
    expect(result.length).toBe(3);
    expect(result).toContain("1");
    expect(result).toContain("2");
    expect(result).toContain("3");
  });

  // Idempotency: calling parseSearchResults twice on the same input yields identical results
  it("is idempotent — same input produces identical output on repeated calls", () => {
    const html = `
      <a href="/agent.aspx?agentid=10">A10</a>
      <a href="/agent.aspx?agentid=20">A20</a>
    `;
    const first = parseSearchResults(html);
    const second = parseSearchResults(html);
    expect(first).toEqual(second);
  });

  // Case-insensitive agentid param matching (regex uses /i flag)
  it("matches agentid param case-insensitively", () => {
    const html = `
      <a href="/agent.aspx?AGENTID=55">Upper</a>
      <a href="/agent.aspx?AgentId=66">Mixed</a>
    `;
    const result = parseSearchResults(html);
    expect(result).toContain("55");
    expect(result).toContain("66");
  });

  // agentid in the middle of a query string
  it("extracts agentid when it appears mid-querystring (after another param)", () => {
    const html = `<a href="/agent.aspx?page=1&agentid=77&ref=search">Mid</a>`;
    const result = parseSearchResults(html);
    expect(result).toContain("77");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// scrapeAgentProfile — network-dependent edge cases
// ─────────────────────────────────────────────────────────────────────────────
describe("scrapeAgentProfile — edge cases (live network)", () => {
  jest.setTimeout(15000);

  // 7. Nonexistent agentid — the live site returns 200 with empty field content
  //    (ASP.NET pages typically render an empty template rather than 404).
  //    We accept EITHER: a thrown Error OR an AgentProfile with an empty name.
  it("handles a nonexistent agentid gracefully (throws or returns empty profile)", async () => {
    let profile: AgentProfile | null = null;
    let threw = false;

    try {
      profile = await scrapeAgentProfile("99999999");
    } catch (err) {
      threw = true;
      // If it throws, the error must be an Error instance
      expect(err).toBeInstanceOf(Error);
    }

    if (!threw) {
      // If it doesn't throw, the result must still be a valid AgentProfile shape
      expect(profile).not.toBeNull();
      expect(typeof profile!.name).toBe("string");
      expect(typeof profile!.agencyName).toBe("string");
      expect(typeof profile!.currentStatus).toBe("string");
      expect(typeof profile!.submissionGuidelines).toBe("string");
    }

    // At least one branch must have executed
    expect(threw || profile !== null).toBe(true);
  });

  // 8. agentid passed as a string of digits — verify the function accepts it
  //    and returns a fully shaped AgentProfile (contract agent 108)
  it("accepts agentid as a string and returns a typed AgentProfile", async () => {
    const profile = await scrapeAgentProfile("108");

    // Structural / type assertions
    expect(typeof profile.name).toBe("string");
    expect(typeof profile.agencyName).toBe("string");
    expect(typeof profile.emailAddress).toBe("string");
    expect(typeof profile.additionalDetails).toBe("string");
    expect(typeof profile.currentStatus).toBe("string");
    expect(typeof profile.submissionGuidelines).toBe("string");

    // The known stable value for agent 108
    expect(profile.name).toBe("Stephanie Abou");
  });

  // Idempotency: scraping the same agent twice returns the same name
  it("is idempotent — same agentid returns the same name on repeated calls", async () => {
    const [first, second] = await Promise.all([
      scrapeAgentProfile("108"),
      scrapeAgentProfile("108"),
    ]);
    expect(first.name).toBe(second.name);
    expect(first.agencyName).toBe(second.agencyName);
  });
});
