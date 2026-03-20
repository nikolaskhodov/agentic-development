import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { buildCoordinatorContext, buildSubAgentContext } from "./context";
import { coordJsonPath, implJsonPath } from "./state";

// Tools scoped per agent role
const COORDINATOR_TOOLS = ["Read", "Write", "Glob", "Grep"];
const CODER_TOOLS = ["Read", "Write", "Edit", "Bash", "Glob", "Grep"];
const TESTER_TOOLS = ["Read", "Write", "Edit", "Bash", "Glob", "Grep"];
const DOCKER_IMAGE = "ai-cli";

function loadSystemPrompt(agent: "coordinator" | "coder" | "tester"): string {
  const p = path.resolve(`.agents/${agent}.md`);
  if (!fs.existsSync(p)) throw new Error(`Agent definition not found: ${p}`);
  return fs.readFileSync(p, "utf8");
}

type StreamMessage =
  | { type: "assistant"; message: { content: ContentBlock[] } }
  | { type: "result"; subtype: string };

type ContentBlock =
  | { type: "text"; text: string }
  | {
      type: "tool_use";
      name: string;
      input: Record<string, unknown>;
    }
  | { type: "thinking"; thinking: string };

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

  const claudeArgs = [
    "--print",
    "--output-format",
    "stream-json",
    "--system-prompt",
    systemPrompt,
    "--allowed-tools",
    allowedTools.join(","),
    "--max-turns",
    String(maxTurns),
    "--verbose",
  ];

  const cwd = process.cwd();
  const home = process.env.HOME ?? "/root";
  const uid = process.getuid?.() ?? 1000;
  const gid = process.getgid?.() ?? 1000;

  const dockerArgs = [
    "run",
    "--rm",
    "-i",
    "-u",
    `${uid}:${gid}`,
    "-e",
    "HOME=/tmp",
    "-w",
    "/workspace",
    "-v",
    `${cwd}:/workspace`,
    "-v",
    `${home}/.claude:/tmp/.claude`,
    "-v",
    `${home}/.claude.json:/tmp/.claude.json`,
    DOCKER_IMAGE,
    "claude",
    "--allow-dangerously-skip-permissions",
    ...claudeArgs,
  ];

  return new Promise((resolve, reject) => {
    const child = spawn("docker", dockerArgs, {
      cwd,
      stdio: ["pipe", "pipe", "pipe"],
    });

    // Deliver user prompt via stdin
    child.stdin.write(userPrompt);
    child.stdin.end();

    let buffer = "";

    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const msg = JSON.parse(trimmed) as StreamMessage;
          handleMessage(msg, label);
        } catch {
          process.stdout.write(trimmed + "\n");
        }
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      process.stderr.write(chunk);
    });

    child.on("error", reject);

    child.on("close", (code) => {
      console.log(`\n✓ ${label} complete.`);
      if (code !== 0) {
        reject(new Error(`${label} exited with code ${code}`));
      } else {
        resolve();
      }
    });
  });
}

function handleMessage(msg: StreamMessage, _label: string): void {
  if (msg.type === "assistant") {
    for (const block of msg.message.content) {
      if (block.type === "text" && block.text.trim()) {
        process.stdout.write(block.text);
      } else if (block.type === "tool_use") {
        if ("file_path" in block.input) {
          process.stdout.write(`[tool] ${block.name} ${block.input.file_path}`);
        } else if ("command" in block.input && "description" in block.input) {
          process.stdout.write(`[tool] ${block.input.description}:\n`);
          process.stdout.write(`[tool]   ${block.input.command}\n`);
        } else {
          process.stdout.write(
            `[tool] ${block.name} ${JSON.stringify(block.input)}`,
          );
        }
      } else if (block.type === "thinking") {
        process.stdout.write(`[thinking] ${block.thinking}`);
      } else {
        process.stdout.write(`!!! [${block.type}] ${JSON.stringify(block)}`);
      }
      process.stdout.write("\n");
      process.stdout.write("\n");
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
