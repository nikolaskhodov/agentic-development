import fs from "fs";
import path from "path";
import { query, type SDKMessage } from "@anthropic-ai/claude-code";
import { buildCoordinatorContext, buildSubAgentContext } from "./context";
import { coordJsonPath, implJsonPath } from "./state";

// Tools scoped per agent role
const COORDINATOR_TOOLS = ["Read", "Write", "Glob", "Grep"];
const CODER_TOOLS = ["Read", "Write", "Edit", "Bash", "Glob", "Grep"];
const TESTER_TOOLS = ["Read", "Write", "Edit", "Bash", "Glob", "Grep"];

function loadSystemPrompt(agent: "coordinator" | "coder" | "tester"): string {
  const p = path.resolve(`.agents/${agent}.md`);
  if (!fs.existsSync(p)) throw new Error(`Agent definition not found: ${p}`);
  return fs.readFileSync(p, "utf8");
}

async function runAgent(params: {
  label: string;
  systemPrompt: string;
  userPrompt: string;
  allowedTools: string[];
  maxTurns?: number;
}): Promise<void> {
  const {
    label,
    systemPrompt,
    userPrompt,
    allowedTools,
    maxTurns = 40,
  } = params;

  console.log(`\n${"━".repeat(50)}`);
  console.log(`  ${label}`);
  console.log("━".repeat(50));

  let turnCount = 0;
  let lastToolName = "";

  for await (const message of query({
    prompt: userPrompt,
    options: {
      systemPrompt,
      allowedTools,
      maxTurns,
      cwd: process.cwd(),
    },
  })) {
    handleMessage(message, label, {
      turnCount: ++turnCount,
      lastToolName: (t) => {
        lastToolName = t;
      },
    });
  }

  console.log(`\n✓ ${label} complete.`);
}

function handleMessage(
  msg: SDKMessage,
  _label: string,
  ctx: { turnCount: number; lastToolName: (n: string) => void },
): void {
  if (msg.type === "assistant") {
    const content = msg.message.content;
    for (const block of content) {
      if (block.type === "text" && block.text.trim()) {
        // Print non-empty text blocks from the agent
        process.stdout.write(block.text);
      } else if (block.type === "tool_use") {
        ctx.lastToolName(block.name);
        process.stdout.write(`\n  [tool] ${block.name}`);
        if ("path" in (block.input as Record<string, unknown>)) {
          process.stdout.write(
            ` → ${(block.input as Record<string, unknown>).path}`,
          );
        }
        process.stdout.write("\n");
      }
    }
  } else if (msg.type === "result") {
    if (msg.subtype === "error_max_turns") {
      console.warn(
        "\n⚠ Max turns reached. Agent may not have completed all work.",
      );
    }
  }
}

export async function runCoordinator(iter: number): Promise<void> {
  await runAgent({
    label: `COORDINATOR — Iteration ${iter}`,
    systemPrompt: loadSystemPrompt("coordinator"),
    userPrompt: buildCoordinatorContext(iter),
    allowedTools: COORDINATOR_TOOLS,
  });

  // Confirm output was written
  const out = coordJsonPath(iter);
  if (!fs.existsSync(out)) {
    console.warn(`⚠ Warning: expected ${out} was not written by coordinator.`);
  } else {
    console.log(`  Log: ${out}`);
  }
}

export async function runCoder(iter: number): Promise<void> {
  await runAgent({
    label: `CODER — Iteration ${iter}`,
    systemPrompt: loadSystemPrompt("coder"),
    userPrompt: buildSubAgentContext(iter, "coder"),
    allowedTools: CODER_TOOLS,
  });

  const out = implJsonPath(iter);
  if (!fs.existsSync(out)) {
    console.warn(`⚠ Warning: expected ${out} was not written by coder.`);
  } else {
    console.log(`  Log: ${out}`);
  }
}

export async function runTester(iter: number): Promise<void> {
  await runAgent({
    label: `TESTER — Iteration ${iter}`,
    systemPrompt: loadSystemPrompt("tester"),
    userPrompt: buildSubAgentContext(iter, "tester"),
    allowedTools: TESTER_TOOLS,
  });

  const out = implJsonPath(iter);
  if (!fs.existsSync(out)) {
    console.warn(`⚠ Warning: expected ${out} was not written by tester.`);
  } else {
    console.log(`  Log: ${out}`);
  }
}
