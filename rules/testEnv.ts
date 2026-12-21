// Shared emulator bootstrap for the rules suites. Each suite gets its own projectId (the emulator keeps
// state per project), so suites never clear one another's data even if they ever run in parallel.
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { setLogLevel } from 'firebase/firestore';

setLogLevel('error'); // denied writes are the point; silence the SDK's warnings

export const FIRESTORE_EMULATOR = { host: '127.0.0.1', port: 8080 };

export function rulesEnv(suite: string): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: `rentify-rules-${suite}`,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), ...FIRESTORE_EMULATOR },
  });
}
