import { useMemo } from 'react';
import { findMainShoe } from '../models/Shoe';
import { useInfiniteShoes } from '../services/shoeQueries';

export function useShoeList(isEnabled?: boolean) {
  const query = useInfiniteShoes({ isEnabled, size: 20 });
  const shoes = useMemo(
    () => query.data?.pages.flatMap((page) => page.content) ?? [],
    [query.data],
  );
  const mainShoe = useMemo(() => findMainShoe(shoes), [shoes]);

  return {
    query,
    shoes,
    mainShoe,
    isLoadingShoes: query.isLoading,
    hasError: Boolean(query.error),
  };
}
