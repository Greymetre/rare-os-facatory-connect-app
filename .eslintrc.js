module.exports = {
  root: true,
  extends: '@react-native',
  rules: {
    // `void promise` is how this app marks a promise it deliberately does not await -- a tap
    // handler cannot be async. Without it the alternative is an unmarked floating promise,
    // which is the thing worth warning about.
    'no-void': 'off',
    // `src/jwt.ts` decodes base64url by hand, because the type definitions have no `atob`.
    // That is shifts and masks; there is no other way to write it.
    'no-bitwise': 'off',
  },
};
