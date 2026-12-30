it('declares the bundled Sprout catalog to the API', () => {
  const { API_CONFIG } = jest.requireActual<typeof import('../config')>('../config');
  expect(API_CONFIG.DEFAULT_HEADERS['X-Avatar-Assets']).toBe('sprout-12-store');
});

describe('release API logging', () => {
  const original = process.env;
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, '__DEV__');

  beforeEach(() => {
    jest.resetModules();
    Object.defineProperty(globalThis, '__DEV__', { value: false, configurable: true });
    process.env = {
      ...original,
      EXPO_PUBLIC_ENV: 'production',
      EXPO_PUBLIC_API_BASE_URL: 'https://dev-api-run-taeho.com:12643/api/v1',
    };
    jest.doMock('expo-application', () => ({ applicationId: 'com.runtaeho.runtaeho' }));
  });

  afterEach(() => {
    process.env = original;
    if (descriptor) Object.defineProperty(globalThis, '__DEV__', descriptor);
    jest.dontMock('expo-application');
  });

  const loadConfig = () => jest.requireActual<typeof import('../config')>('../config').API_CONFIG;

  it('keeps the released catalog while billing is development only', () => {
    jest.isolateModules(() => {
      expect(loadConfig().DEFAULT_HEADERS['X-Avatar-Assets']).toBe('sprout-11-shoes');
    });
  });

  it('requires an explicit profile for release binaries', () => {
    process.env = { ...process.env, EXPO_PUBLIC_ENV: undefined };
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://dev-api-run-taeho.com:12653/api/v1';
    jest.doMock('expo-application', () => ({ applicationId: 'com.runtaeho.runtaeho.dev' }));
    jest.isolateModules(() => {
      expect(loadConfig).toThrow('지원하지 않는 앱 환경');
    });
  });

  it('does not enable payload logging in a release even when env requests it', () => {
    process.env.EXPO_PUBLIC_ENABLE_LOGGING = 'true';
    jest.isolateModules(() => {
      expect(loadConfig().LOGGING.ENABLED).toBe(false);
    });
  });

  it('blocks a develop OTA in the production binary even with matching develop variables', () => {
    process.env.EXPO_PUBLIC_ENV = 'develop';
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://dev-api-run-taeho.com:12653/api/v1';
    jest.isolateModules(() => {
      expect(loadConfig).toThrow('앱과 API 환경');
    });
  });

  it('blocks the production endpoint in the develop binary', () => {
    jest.doMock('expo-application', () => ({ applicationId: 'com.runtaeho.runtaeho.dev' }));
    process.env.EXPO_PUBLIC_ENV = 'develop';
    jest.isolateModules(() => {
      expect(loadConfig).toThrow('앱과 API 환경');
    });
  });
});
