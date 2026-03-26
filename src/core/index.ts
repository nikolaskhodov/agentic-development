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
 * @returns Array of agent ID strings.
 */
export function parseSearchResults(html: string): string[] {
  // TODO: Claude Code implements cheerio parsing here
  throw new Error("Not implemented");
}

/**
 * Fetches and parses an individual agent's profile HTML to extract precise fields.
 * @param agentId The unique ID of the agent (e.g., "108").
 * @returns A strictly typed AgentProfile object.
 */
export async function scrapeAgentProfile(
  agentId: string,
): Promise<AgentProfile> {
  // TODO: Claude Code implements fetch and cheerio parsing here
  throw new Error("Not implemented");
}
