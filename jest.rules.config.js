// Security-rules suite. Run with `yarn test:rules` (starts the Firestore emulator; needs Java).
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/rules/**/*.rules.test.ts'],
  testTimeout: 20000,
};
