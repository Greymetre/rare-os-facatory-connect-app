// The keychain and the key-value store are native; in a test they are a Map and a Map.
// Nothing here fakes a rule -- the rules under test are plain functions.

jest.mock('react-native-keychain', () => {
  const kept = new Map();
  return {
    getGenericPassword: jest.fn(async ({ service }) =>
      kept.has(service) ? { username: 'refresh', password: kept.get(service) } : false,
    ),
    setGenericPassword: jest.fn(async (user, password, { service }) => {
      kept.set(service, password);
      return true;
    }),
    resetGenericPassword: jest.fn(async ({ service }) => kept.delete(service)),
    ACCESSIBLE: {
      WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WhenUnlockedThisDeviceOnly',
    },
  };
});

jest.mock('@react-native-async-storage/async-storage', () => {
  const stored = new Map();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key) => (stored.has(key) ? stored.get(key) : null)),
      setItem: jest.fn(async (key, value) => void stored.set(key, value)),
      removeItem: jest.fn(async (key) => void stored.delete(key)),
      getAllKeys: jest.fn(async () => [...stored.keys()]),
    },
  };
});

// The camera is a native view. Jest renders no native views, and the rules worth testing around
// it -- what a scanned code means, and when the lens may be open -- are plain functions in
// `src/scan.ts`. So the view is a stub and the rules are tested directly.
jest.mock('react-native-camera-kit', () => {
  const { View } = require('react-native');
  return { Camera: View, CameraType: { Front: 'front', Back: 'back' } };
});
