/**
 * Jest config for PURE logic tests (domain + application use cases).
 *
 * These tests run in plain Node with in-memory fakes and MUST NOT import
 * react-native, expo-*, or expo-sqlite — those native modules cannot load under
 * Jest. The pure layers only depend on port interfaces, which keeps this fast.
 *
 * ts-jest compiles to CommonJS (overriding the app's module: "preserve") so the
 * test files run directly under Node.
 */

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: {
          rootDir: '.',
          module: 'commonjs',
          moduleResolution: 'node10',
          // TS 6 flags node10 as deprecated; we opt in explicitly for Jest/CJS.
          ignoreDeprecations: '6.0',
          esModuleInterop: true,
          verbatimModuleSyntax: false,
          isolatedModules: true,
          strict: true,
          skipLibCheck: true,
          types: ['jest', 'node'],
        },
      },
    ],
  },
};
