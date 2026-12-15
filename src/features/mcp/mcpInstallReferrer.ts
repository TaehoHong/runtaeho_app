import { getInstallReferrerAsync } from 'expo-application';
import * as SecureStore from 'expo-secure-store';
import { isMcpInstallId } from './api/mcpConnectionApi';

const CHECKED = 'mcp-install-referrer-checked';
const PREFIX = 'mcp_install=';

export async function readFirstMcpInstallId(
  initialUrl: Promise<string | null>,
  canResume: () => boolean,
): Promise<string | null> {
  try {
    // This installation marker survives session and AsyncStorage cleanup.
    if ((await SecureStore.getItemAsync(CHECKED)) !== null) return null;
    await SecureStore.setItemAsync(CHECKED, '1');
    if ((await initialUrl) !== null || !canResume()) return null;

    const referrer = await getInstallReferrerAsync();
    const installId = referrer.slice(PREFIX.length);
    return canResume() && referrer.startsWith(PREFIX) && isMcpInstallId(installId)
      ? installId
      : null;
  } catch {
    return null;
  }
}
