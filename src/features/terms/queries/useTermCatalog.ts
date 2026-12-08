import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { isTermItem } from '../models/termDocuments';
import { termsApiService } from '../api/termsApi';

export function useTermCatalog() {
  const generation = useAuthStore((state) => state.sessionGeneration);
  return useQuery({
    queryKey: ['terms', 'catalog', generation],
    retry: false,
    queryFn: async () => {
      const response = await termsApiService.getAllTerms();
      return { terms: response.terms.filter(isTermItem) };
    },
  });
}
