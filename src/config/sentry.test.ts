import * as Sentry from '@sentry/react-native';
import { initializeSentry } from './sentry';

const sentryInit = Sentry.init as jest.Mock;

describe('initializeSentry', () => {
  const originalEnv = process.env.EXPO_PUBLIC_ENV;
  const originalDsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_ENV = 'development';
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://example@sentry.io/1';
  });

  afterEach(() => {
    process.env.EXPO_PUBLIC_ENV = originalEnv;
    process.env.EXPO_PUBLIC_SENTRY_DSN = originalDsn;
  });

  it('filters sensitive console breadcrumbs without throwing for non-string arguments', () => {
    initializeSentry();

    const options = sentryInit.mock.calls[0][0];
    const breadcrumb = options.beforeBreadcrumb({
      category: 'console',
      data: { arguments: ['ready', false, { status: 'ok' }] },
    });

    expect(breadcrumb).toEqual({
      category: 'console',
      data: { arguments: ['ready', false, { status: 'ok' }] },
    });
  });

  it('drops console breadcrumbs that contain sensitive values', () => {
    initializeSentry();

    const options = sentryInit.mock.calls[0][0];

    expect(
      options.beforeBreadcrumb({
        category: 'console',
        data: { arguments: ['refresh-token'] },
      })
    ).toBeNull();
    expect(
      options.beforeBreadcrumb({
        category: 'console',
        data: { arguments: [{ password: 'hidden' }] },
      })
    ).toBeNull();
  });
});
