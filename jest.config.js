/** @type {import('jest').Config} */
const config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: [
    '<rootDir>/src/contract/__tests__/**/*.test.ts',
    '<rootDir>/src/core/__tests__/**/*.test.ts',
    '<rootDir>/src/tests/**/*.test.ts',
  ],
  globalSetup: '<rootDir>/src/core/testSetup/globalSetup.ts',
  globalTeardown: '<rootDir>/src/core/testSetup/globalTeardown.ts',
  setupFiles: ['<rootDir>/src/core/testSetup/setEnv.ts'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      tsconfig: {
        module: 'CommonJS',
        moduleResolution: 'node',
      },
      diagnostics: false,
    }],
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.d.ts'],
  coverageDirectory: '.development/coverage',
  coverageReporters: ['text', 'lcov', 'json-summary'],
  verbose: true,
};

module.exports = config;
