import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { mcpConnectionApi, type McpConnection } from '../api/mcpConnectionApi';

export function useMcpConnections(snapshot: SessionSnapshot, enabled: boolean) {
  const client = useQueryClient();
  const captureLifetime = useScreenLifetime();
  const revoking = useRef(false);
  const [isRevoking, setIsRevoking] = useState(false);
  const [hasRevokeError, setHasRevokeError] = useState(false);
  const key = ['mcpConnections', snapshot.userId, snapshot.generation] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => mcpConnectionApi.list(snapshot, signal),
    enabled,
    staleTime: 0,
    gcTime: 0,
  });
  const { refetch } = query;

  useFocusEffect(
    useCallback(() => {
      if (enabled && isSessionCurrent(snapshot)) void refetch();
    }, [enabled, refetch, snapshot]),
  );
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active' && enabled && isSessionCurrent(snapshot)) void refetch();
    });
    return () => listener.remove();
  }, [enabled, refetch, snapshot]);

  function refresh() {
    if (enabled && isSessionCurrent(snapshot)) {
      void client.invalidateQueries({ queryKey: key, exact: true });
    }
  }

  async function revoke(clientId: string) {
    const isFocused = captureLifetime();
    if (!enabled || revoking.current || !isFocused() || !isSessionCurrent(snapshot)) return;
    revoking.current = true;
    setIsRevoking(true);
    setHasRevokeError(false);
    try {
      await mcpConnectionApi.revoke(snapshot, clientId);
      if (!isSessionCurrent(snapshot)) return;
      await client.cancelQueries({ queryKey: key, exact: true });
      if (!isSessionCurrent(snapshot)) return;
      client.setQueryData<McpConnection[]>(key, (connections) =>
        connections?.filter((connection) => connection.clientId !== clientId),
      );
      refresh();
    } catch {
      if (isFocused() && isSessionCurrent(snapshot)) setHasRevokeError(true);
    } finally {
      revoking.current = false;
      if (isSessionCurrent(snapshot)) setIsRevoking(false);
    }
  }

  return { query, isRevoking, hasRevokeError, refresh, revoke };
}
