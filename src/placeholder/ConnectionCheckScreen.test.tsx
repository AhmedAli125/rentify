import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { ConnectionCheckScreen } from './ConnectionCheckScreen';

// In-memory stand-in for the native Firestore module (the system boundary).
const mockStore = new Map<string, unknown>();
jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => ({}),
  doc: (_db: unknown, path: string) => ({ path }),
  setDoc: async (ref: { path: string }, data: unknown) => {
    mockStore.set(ref.path, data);
  },
  getDoc: async (ref: { path: string }) => ({
    exists: () => mockStore.has(ref.path),
    data: () => mockStore.get(ref.path),
  }),
  serverTimestamp: () => 'ts',
}));

beforeEach(() => mockStore.clear());

describe('ConnectionCheckScreen', () => {
  it('writes a document to Firestore and shows what it read back', async () => {
    await render(<ConnectionCheckScreen />);

    await fireEvent.press(screen.getByRole('button'));

    await waitFor(() => expect(screen.getByText(/Read back: /)).toBeTruthy());
    expect(mockStore.size).toBe(1);
  });

  it('shows the error when Firestore is unreachable', async () => {
    const firestore = jest.requireMock('@react-native-firebase/firestore');
    jest.spyOn(firestore, 'setDoc').mockRejectedValueOnce(new Error('permission-denied'));
    await render(<ConnectionCheckScreen />);

    await fireEvent.press(screen.getByRole('button'));

    await waitFor(() => expect(screen.getByText(/permission-denied/)).toBeTruthy());
  });
});
