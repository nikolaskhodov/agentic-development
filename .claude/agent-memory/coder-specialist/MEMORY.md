# Coder Specialist Memory

## Project Structure
- Implementation file: `src/core/index.ts`
- Contract tests: `src/contract/__tests__/core.test.ts`
- Contract test imports from `../../core` (resolves to `src/core/index.ts`)
- Implementation log path: `.development/logs/iteration_{X}_impl.json`
- Current iteration tracked in: `.development/current_iteration.txt`

## tsconfig / Jest Notes
- ts-jest warns about hybrid module kind (Node16/18/Next) without `isolatedModules: true` — this is a warning only, tests still run fine
- Run contract tests with: `npx jest --testPathPattern=contract`
- Run all tests with: `npm test`

## Impl Log Schema
Required fields: `iteration`, `agent`, `task_summary`, `files_modified`, `implementation_notes`, `contract_tests_passed` (bool), `test_output`, `status` ("success"/"partial"/"failed"), `recommendation` ("proceed_to_tester"/"retry")

## Patterns
- Always read contract tests FIRST to derive the exact export names and behavioral contracts
- Exports must match the import path in contract tests character-for-character
- Keep changes minimal — only implement what the contract tests require
