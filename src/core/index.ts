import * as cheerio from "cheerio";

export interface AgentProfile {
  name: string;
  agencyName: string;
  emailAddress: string;
  additionalDetails: string;
  currentStatus: string;
  submissionGuidelines: string;
}

/**
 * Parses search results HTML and extracts a list of agent IDs.
 * @param html The raw HTML string of the search results page.
 * @returns Array of deduplicated agent ID strings (numeric only).
 */
export function parseSearchResults(html: string): string[] {
  const $ = cheerio.load(html);
  const ids = new Set<string>();

  $("a[href]").each((_i, el) => {
    const href = $(el).attr("href") ?? "";
    const match = href.match(/[?&]agentid=(\d+)/i);
    if (match && match[1]) {
      ids.add(match[1]);
    }
  });

  return Array.from(ids);
}

/**
 * Fetches and parses an individual agent's profile HTML to extract precise fields.
 * @param agentId The unique ID of the agent (e.g., "108").
 * @returns A strictly typed AgentProfile object.
 */
export async function scrapeAgentProfile(
  agentId: string,
): Promise<AgentProfile> {
  const url = `https://www.agentquery.com/agent.aspx?agentid=${agentId}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch agent profile for ID ${agentId}: HTTP ${response.status}`,
    );
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  // --- Name ---
  const name = $("#ctl00_Agent1_lblName").text().trim();

  // --- Agency Name ---
  const agencyName = $("#ctl00_Agent1_lnkAgency").text().trim();

  // --- Email Address ---
  const emailAddress = $("#ctl00_Agent1_lblEmail").text().trim();

  // --- Additional Details (e.g. "Does not accept email queries") ---
  const additionalDetails = $("#ctl00_Agent1_lblNoEmailQueries")
    .text()
    .trim()
    .replace(/\s+/g, " ");

  // --- Current Status ---
  // The page uses either lblSeeksClientsYes or lblSeeksClientsNo.
  // Fall back to searching for the row labelled "CURRENT STATUS".
  let currentStatus =
    $("#ctl00_Agent1_lblSeeksClientsYes").text().trim().replace(/\s+/g, " ") ||
    $("#ctl00_Agent1_lblSeeksClientsNo").text().trim().replace(/\s+/g, " ");

  if (!currentStatus) {
    // Fallback: find the table row whose first cell contains "CURRENT STATUS"
    $("tr").each((_i, row) => {
      const cells = $(row).find("td");
      if (cells.first().text().includes("CURRENT STATUS")) {
        currentStatus = cells.eq(1).text().trim().replace(/\s+/g, " ");
      }
    });
  }

  // --- Submission Guidelines ---
  // Find the table row whose first cell contains "SUBMISSION GUIDELINES"
  let submissionGuidelines = "";
  $("tr").each((_i, row) => {
    const cells = $(row).find("td");
    if (cells.first().text().includes("SUBMISSION GUIDELINES")) {
      submissionGuidelines = cells.eq(1).text().trim().replace(/\s+/g, " ");
    }
  });

  return {
    name,
    agencyName,
    emailAddress,
    additionalDetails,
    currentStatus,
    submissionGuidelines,
  };
}
