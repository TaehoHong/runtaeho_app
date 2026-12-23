import { QueryClient, type MutationCache } from '@tanstack/react-query';

const clients = new Set<QueryClient>();

export const createTestQueryClient = (mutationCache?: MutationCache) => {
  const client = new QueryClient({
    ...(mutationCache ? { mutationCache } : {}),
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
      },
      mutations: {
        retry: false,
        retryDelay: 0,
        gcTime: Infinity,
      },
    },
  });
  clients.add(client);
  return client;
};

// Hooks can override the default gcTime and leave timers running after unmount.
export const clearTestQueryClients = () => {
  for (const client of clients) client.clear();
  clients.clear();
};
