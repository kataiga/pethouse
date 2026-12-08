import type { Config } from 'jest';

const config: Config = {
  testEnvironment: 'jsdom',
  testMatch: ['<rootDir>/src/**/*.spec.{ts,tsx}'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: { jsx: 'react-jsx' } }] },
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  // Unit tests cover the providers and the session; the screens are declarative React Admin and
  // are exercised in a browser (see CLAUDE.md). Catalogues and test helpers are not logic.
  collectCoverageFrom: ['src/**/*.{ts,tsx}'],
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/src/i18n/locales/',
    '<rootDir>/src/testing/',
    '<rootDir>/src/main.tsx',
  ],
};

export default config;
