import { StatusBar } from 'expo-status-bar';

import { ScaffoldScreen } from './src/placeholder/ScaffoldScreen';
import { ConnectionCheckScreen } from './src/placeholder/ConnectionCheckScreen';

export default function App() {
  return (
    <>
      <ScaffoldScreen />
      <ConnectionCheckScreen />
      <StatusBar style="auto" />
    </>
  );
}
