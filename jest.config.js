module.exports = {
  preset: '@react-native/jest-preset',
  // Three native modules this app needs: the keychain and the key-value store it signs in with,
  // and the camera view. Jest runs no native binary, so without these stubs the whole suite
  // fails at `import` and nothing is tested at all.
  setupFiles: ['<rootDir>/jest.setup.js'],
};
