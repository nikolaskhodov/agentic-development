import fs from "fs";
import path from "path";
import { coordJsonPath, implJsonPath } from "./state";

function readFileOr(filePath: string, fallback: string): string {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : fallback;
}

function readDirFiles(dir: string): string {
  if (!fs.existsSync(dir)) return "[directory not found]";
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".ts") || f.endsWith(".js"))
    .sort();
  if (files.length === 0) return "[no files yet]";
  return files
    .map((f) => {
      const full = path.join(dir, f);
      return `--- ${full} ---\n${fs.readFileSync(full, "utf8")}`;
    })
    .join("\n\n");
}

export function buildCoordinatorContext(iter: number): string {
  const prevCoord =
    iter > 1
      ? readFileOr(coordJsonPath(iter - 1), "[none]")
      : "[first iteration]";
  const prevImpl =
    iter > 1
      ? readFileOr(implJsonPath(iter - 1), "[none]")
      : "[first iteration]";
  const currImpl = readFileOr(implJsonPath(iter), "[not yet created]");

  return `\
You are running as the Coordinator agent (iteration ${iter}).

Current requirements.iteration: ${iter}
Expected output file: ${coordJsonPath(iter)}

=== REQUIREMENTS (src/docs/txt) ===
${readFileOr("src/docs/requirements.txt", "[file not yet created]")}

=== CONTRACT TESTS (src/contract/__tests__/) ===
${readDirFiles("src/contract/__tests__")}

=== EDGE TESTS (src/tests/) ===
${readDirFiles("src/tests")}

=== PREVIOUS ITERATION — COORDINATOR LOG ===
${prevCoord}

=== PREVIOUS ITERATION — IMPL LOG ===
${prevImpl}

=== CURRENT ITERATION IMPL LOG (if exists) ===
${currImpl}

Follow your agent identity precisely.
Write your JSON output to: ${coordJsonPath(iter)}`;
}

export function buildSubAgentContext(
  iter: number,
  agent: "coder" | "tester",
): string {
  const coordJson = readFileOr(
    coordJsonPath(iter),
    "[coordinator log missing — run coordinator first]",
  );
  const currentSrc = readFileOr(
    "src/core/index.ts",
    "[file does not exist yet]",
  );

  return `\
You are running as the '${agent}' agent (iteration ${iter}).

Current iteration: ${iter}
Expected output file: ${implJsonPath(iter)}

=== COORDINATOR PLAN ===
${coordJson}

=== CURRENT src/core/index.ts ===
${currentSrc}

=== CONTRACT TESTS (src/contract/__tests__/) ===
${readDirFiles("src/contract/__tests__")}

=== EXISTING EDGE-CASE TESTS (src/tests/) ===
${readDirFiles("src/tests")}

Follow your agent identity precisely.
Write/update your JSON output to: ${implJsonPath(iter)}`;
}
