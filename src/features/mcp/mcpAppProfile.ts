import Constants from 'expo-constants';

export function getMcpPairingScheme(): 'app' | 'runtaeho-dev' | null {
  const config = Constants.expoConfig;
  const environment = config?.extra?.env;
  if (environment === 'production' && config?.scheme === 'app') return 'app';
  if (
    (environment === 'development' || environment === 'local') &&
    config?.scheme === 'runtaeho-dev'
  ) {
    return 'runtaeho-dev';
  }
  return null;
}
