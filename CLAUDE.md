# CLAUDE.md — Multi-Agent TDD System: Immutable Rules

This file is the source of truth for every Claude session that operates in this repository.
**All agents and all sessions must comply with these rules without exception.**

---

## 1. Always Log Iterations

Every agent action that modifies state MUST produce a corresponding log file in `.development/logs/`.

- The Coordinator writes: `.development/logs/iteration_{X}_coord.json`
- The Coder and Tester write/update: `.development/logs/iteration_{X}_impl.json`
- The current iteration number is always in: `.development/current_iteration.txt`

**Never act without logging. Never log without acting.**
If a log already exists for the current iteration, append or update it — do not overwrite silently.

---

## 2. Never Touch `contract/`

The `contract/__tests__/` directory is the immutable specification. It defines what the system must do.

- **No agent may modify, delete, rename, or add files in `contract/`.**
- If a contract test appears wrong, surface it in the coordinator log and flag it for human review.
- The only valid response to a failing contract test is to fix `src/`, not `contract/`.

---

## 3. Follow the State Chain

The iteration state machine must be respected:

```
.development/current_iteration.txt  →  X
    npm run agent:coord   → Coordinator subagent writes iteration_{X}_coord.json
                              (assigns: coder | tester)
    npm run agent:sub     → Dispatches assigned subagent
                              → writes/updates iteration_{X}_impl.json
    Human (or automation) advances X  →  X + 1

    npm run agent         → Full cycle (coord + sub), prompts to advance
    npm run agent:auto    → Automated loop until tester recommends "proceed"
```

The orchestrator lives in `orchestrator/` and uses the `@anthropic-ai/claude-code` SDK.
Each agent is spawned via `query()` with scoped tool permissions — no shell piping.

- **Do not skip iterations.** If iteration 3 is in progress, do not write to iteration 4 logs.
- **Do not go backwards.** Never decrement `current_iteration.txt`.
- **Coordinator always runs first** in any new iteration.

---

## 4. Agent Boundaries

| Agent       | Can Read                               | Can Write                                      | Cannot Touch                  |
| ----------- | -------------------------------------- | ---------------------------------------------- | ----------------------------- |
| Coordinator | `docs/`, `contract/`, `logs/`, `src/`  | `logs/iteration_{X}_coord.json`                | `src/`, `contract/`, `tests/` |
| Coder       | `contract/`, `logs/`, `docs/`, `src/`  | `src/index.ts`, `logs/iteration_{X}_impl.json` | `contract/`, `tests/`         |
| Tester      | `src/`, `tests/`, `contract/`, `logs/` | `tests/`, `logs/iteration_{X}_impl.json`       | `src/`, `contract/`           |

---

## 5. TypeScript & Test Standards

- All source code lives in `src/` and must be valid TypeScript (strict mode).
- All tests use Jest + ts-jest. Run with `npm test`.
- Contract tests are in `contract/__tests__/`. Edge-case tests are in `tests/`.
- Exports from `src/index.ts` must exactly match the imports in `contract/__tests__/`.

---

## 6. How to Start a New Session

1. Read this file first.
2. Run `cat .development/current_iteration.txt` to know where you are.
3. Check `.development/logs/` for the most recent logs to understand prior context.
4. Read `docs/requirements.txt` for the project specification.
5. Run `npm run agent` to begin the next planning cycle.

---

## 7. Completion Criteria

The project is complete when:

- All tests in `contract/__tests__/` pass.
- All tests in `tests/` pass.
- The Tester's last report has `"recommendation": "proceed"`.
- `npm test` exits with code 0.
