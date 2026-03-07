import fs from "fs";
import path from "path";

const LOGS_DIR = path.resolve(".development/logs");
const ITER_FILE = path.resolve(".development/current_iteration.txt");

export function readIteration(): number {
  return parseInt(fs.readFileSync(ITER_FILE, "utf8").trim(), 10) ?? 1;
}

export function writeIteration(n: number): void {
  fs.writeFileSync(ITER_FILE, String(n), "utf8");
}

export function advanceIteration(): number {
  const next = readIteration() + 1;
  writeIteration(next);
  return next;
}

export function coordJsonPath(iter: number): string {
  return path.join(LOGS_DIR, `iteration_${iter}_coord.json`);
}

export function implJsonPath(iter: number): string {
  return path.join(LOGS_DIR, `iteration_${iter}_impl.json`);
}

export interface CoordJson {
  iteration: number;
  assigned_to: "coder" | "tester";
  next_task: string;
  reasoning: string;
  contract_failures: string[];
  files_to_read: string[];
  files_to_write: string[];
}

export function loadCoordJson(iter: number): CoordJson {
  const p = coordJsonPath(iter);
  if (!fs.existsSync(p)) {
    throw new Error(
      `Coordinator log not found: ${p}\nRun the coordinator first with: npm run agent -- --coord`,
    );
  }
  return JSON.parse(fs.readFileSync(p, "utf8")) as CoordJson;
}
