#!/usr/bin/env ts-node
/**
 * Multi-Agent TDD Orchestrator
 *
 * Usage:
 *   npm run agent               # Full cycle: coord → sub-agent (prompts to advance)
 *   npm run agent -- --coord    # Coordinator only
 *   npm run agent -- --sub      # Sub-agent only (reads assigned_to from coord JSON)
 *   npm run agent -- --auto     # Full cycle, auto-advance, loop until done
 */

import readline from "readline";
import {
  readIteration,
  advanceIteration,
  loadCoordJson,
  implJsonPath,
} from "./state";
import { runCoordinator, runCoder, runTester } from "./agents";

const args = new Set(process.argv.slice(2));

async function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function runSubAgent(iter: number): Promise<"coder" | "tester"> {
  const coord = loadCoordJson(iter);
  const assigned = coord.assigned_to;
  console.log(`\nDispatching: ${assigned} (iteration ${iter})`);

  if (assigned === "coder") {
    await runCoder(iter);
  } else if (assigned === "tester") {
    await runTester(iter);
  } else {
    throw new Error(`Unknown assigned_to value in coord JSON: "${assigned}"`);
  }

  return assigned;
}

async function runOnce(
  iter: number,
  mode: "full" | "coord" | "sub",
): Promise<void> {
  if (mode === "coord" || mode === "full") {
    await runCoordinator(iter);
  }

  if (mode === "sub" || mode === "full") {
    await runSubAgent(iter);
  }
}

async function main(): Promise<void> {
  if (args.has("--auto")) {
    // Automated loop: run iterations until tester recommends "proceed"
    for (;;) {
      const iter = readIteration();
      console.log(`\n${"═".repeat(50)}`);
      console.log(`  AUTO LOOP — Iteration ${iter}`);
      console.log("═".repeat(50));

      await runCoordinator(iter);
      await runSubAgent(iter);

      // Check tester recommendation to decide whether to continue
      const { readFileSync, existsSync } = await import("fs");
      const implPath = implJsonPath(iter);

      if (existsSync(implPath)) {
        const impl = JSON.parse(readFileSync(implPath, "utf8"));
        const rec: string | undefined = impl?.tester_report?.recommendation;
        if (rec === "proceed") {
          console.log('\n✓ Tester recommends "proceed". All done!');
          break;
        }
      }

      const next = advanceIteration();
      console.log(`\n→ Advancing to iteration ${next}`);
    }
  } else if (args.has("--coord")) {
    const iter = readIteration();
    await runOnce(iter, "coord");
    console.log(
      "\nRun `npm run agent -- --sub` to dispatch the assigned sub-agent.",
    );
  } else if (args.has("--sub")) {
    const iter = readIteration();
    await runOnce(iter, "sub");
    await offerAdvance();
  } else {
    // Default: full cycle (coord + sub), then offer to advance
    const iter = readIteration();
    await runOnce(iter, "full");
    await offerAdvance();
  }
}

async function offerAdvance(): Promise<void> {
  const iter = readIteration();
  const answer = await prompt(`\nAdvance to iteration ${iter + 1}? [y/N] `);
  if (answer.toLowerCase() === "y") {
    const next = advanceIteration();
    console.log(
      `✓ Iteration advanced to ${next}. Run 'npm run agent' to continue.`,
    );
  } else {
    console.log(`  Iteration remains at ${iter}.`);
  }
}

main().catch((err) => {
  console.error("\nFatal error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
