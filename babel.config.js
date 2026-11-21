module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // Must be last. Turns gesture callbacks / animated styles into UI-thread worklets (Reanimated 4).
  plugins: ['react-native-worklets/plugin'],
};
