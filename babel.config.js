module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    // Layer aliases (keep in sync with tsconfig.json "paths"). See docs/ARCHITECTURE.md.
    [
      'module-resolver',
      {
        root: ['./src'],
        extensions: ['.ts', '.tsx', '.js', '.json'],
        alias: {
          '@app': './src/app',
          '@core': './src/core',
          '@shared': './src/shared',
          '@features': './src/features',
        },
      },
    ],
    // Must be last. Turns gesture callbacks / animated styles into UI-thread worklets (Reanimated 4).
    'react-native-worklets/plugin',
  ],
};
