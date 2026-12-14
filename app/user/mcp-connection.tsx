import { Redirect, useLocalSearchParams } from 'expo-router';
import { isMcpPairingCode } from '~/features/mcp/api/mcpConnectionApi';
import { getMcpPairingScheme } from '~/features/mcp/mcpAppProfile';
import { McpConnectionScreen } from '~/features/mcp/screens/McpConnectionScreen';

export default function McpConnectionRoute() {
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const scheme = getMcpPairingScheme();
  const code = isMcpPairingCode(params.code) ? params.code : '';
  const allowManualEntry = scheme === 'runtaeho-dev';
  if (!scheme || (!allowManualEntry && (!code || Object.keys(params).length !== 1))) {
    return <Redirect href="/user/settings" />;
  }
  return <McpConnectionScreen initialCode={code} allowManualEntry={allowManualEntry} />;
}
