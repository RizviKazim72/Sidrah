// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  // Existing playback code uses imperative native audio objects and refs.
  // Existing screens synchronize form state with selected records and API responses.
  {
    files: ['App.tsx', 'src/components/{FullPlayerModal,MiniPlayer,TrackActionModal}.tsx', 'src/context/PlayerContext.tsx', 'src/screens/{HomeScreen,LibraryScreen}.tsx'],
    rules: {
      'react-hooks/refs': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },
]);
