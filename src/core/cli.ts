#!/usr/bin/env node
import * as fs from "fs";
import * as path from "path";
import { parseSearchResults, scrapeAgentProfile, AgentProfile } from "./index";
import { REQUEST_DELAY_MS } from "../settings";

const STATE_FILE = path.resolve(process.cwd(), "scraper_data.json");
const SEARCH_URL = (page: number) =>
  `https://www.agentquery.com/search.aspx?page=${page}&l=1`;

interface ScraperState {
  last_page_processed: number;
  scraped_agents: Record<string, AgentProfile | { error: string }>;
}

function loadState(): ScraperState {
  if (fs.existsSync(STATE_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(STATE_FILE, "utf-8")) as ScraperState;
    } catch {
      console.error("Warning: failed to parse scraper_data.json, starting fresh.");
    }
  }
  return { last_page_processed: 0, scraped_agents: {} };
}

function saveState(state: ScraperState): void {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), "utf-8");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function run(): Promise<void> {
  const state = loadState();
  let page = state.last_page_processed + 1;

  console.log(`Resuming from page ${page}. State file: ${STATE_FILE}`);

  while (true) {
    console.log(`Fetching search page ${page}...`);

    let searchHtml: string;
    try {
      const res = await fetch(SEARCH_URL(page));
      if (!res.ok) {
        console.error(`Search page ${page} returned HTTP ${res.status}, stopping.`);
        break;
      }
      searchHtml = await res.text();
    } catch (err) {
      console.error(`Failed to fetch search page ${page}:`, err);
      break;
    }

    const agentIds = parseSearchResults(searchHtml);

    if (agentIds.length === 0) {
      console.log(`Page ${page} returned 0 agents. Scrape complete.`);
      state.last_page_processed = page;
      saveState(state);
      break;
    }

    console.log(`  Found ${agentIds.length} agents on page ${page}.`);

    for (const agentId of agentIds) {
      await sleep(REQUEST_DELAY_MS);
      try {
        const profile = await scrapeAgentProfile(agentId);
        state.scraped_agents[agentId] = profile;
        console.log(`  Scraped agent ${agentId}: ${profile.name}`);
      } catch (err) {
        console.error(`  Failed to scrape agent ${agentId}:`, err);
        state.scraped_agents[agentId] = {
          error: err instanceof Error ? err.message : String(err),
        };
      }
      saveState(state);
    }

    state.last_page_processed = page;
    saveState(state);

    await sleep(REQUEST_DELAY_MS);
    page++;
  }

  const total = Object.keys(state.scraped_agents).length;
  console.log(`Done. ${total} agents in ${STATE_FILE}`);
}

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
