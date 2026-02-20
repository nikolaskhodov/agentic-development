# QA Tester Agent Memory

## Project: agentic-development (Multi-Agent TDD System)

### Key File Paths
- Iteration number: `.development/current_iteration.txt`
- Coord log: `.development/logs/iteration_{X}_coord.json`
- Impl/tester log: `.development/logs/iteration_{X}_impl.json`
- Source: `src/core/index.ts`
- Contract tests (read-only): `src/contract/__tests__/`
- Edge-case tests (Tester writes here): `tests/`

### Jest Configuration
- Config at: `jest.config.js` (root level, NOT in src/)
- Original roots only included `<rootDir>/src`. Must add `<rootDir>/tests` to roots AND testMatch to pick up files in `tests/`.
- Run with: `npx jest` (full suite) — never partial runs
- ts-jest warns about `module: NodeNext` + missing `isolatedModules: true` — this is a warning only, tests still run

### Test Import Pattern
- Tests in `tests/` import from `"../src/core"` (relative path, not package name)
- Contract tests import from `"../../core"` (relative from inside src/)

### Tester Report Structure
Append `tester_report` key to `.development/logs/iteration_{X}_impl.json`. Fields:
`agent`, `new_tests_added`, `test_cases_written`, `full_suite_passed`, `failing_tests`, `coverage_notes`, `recommendation`, `test_output`

### Edge-Case Categories Checklist
1. Negative numbers (both negative, mixed sign, cancellation to zero)
2. Zero values (first arg, second arg, both args)
3. Large numbers (billion-scale, MAX_SAFE_INTEGER boundary, Infinity, -Infinity, Infinity+-Infinity=NaN)
4. Floating-point (simple decimals, precision with toBeCloseTo, Number.EPSILON)
5. Idempotency (same args twice = same result, commutativity)
6. NaN propagation (NaN as first, second, or both args)
7. Type coercion — only relevant if function accepts `any`; TypeScript enforces types at compile time

### Historical Bugs Found
- Iteration 1: No bugs found in `mathOperation`. Implementation `a + b` is correct for all numeric inputs.

### Coder Blind Spots (observed)
- Iteration 1 coder did not flag any edge cases — the function is trivial addition
