/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/src"],
  testMatch: [
    "<rootDir>/src/contract/__tests__/**/*.test.ts",
    "<rootDir>/src/core/__tests__/**/*.test.ts",
    "<rootDir>/src/tests/**/*.test.ts",
    "<rootDir>/tests/**/*.test.ts",
  ],
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: "<rootDir>/tsconfig.json",
      },
    ],
  },
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json"],
  collectCoverageFrom: ["src/**/*.ts", "!src/**/*.d.ts"],
  coverageDirectory: ".development/coverage",
  coverageReporters: ["text", "lcov", "json-summary"],
  verbose: true,
};
