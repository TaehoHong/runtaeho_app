import { findMainShoe, type Shoe } from '../models/Shoe';
import { useGetAllShoes } from '../services/shoeQueries';

const EMPTY_SHOES: Shoe[] = [];

export function useActiveShoeChoices() {
  const query = useGetAllShoes({ isEnabled: true });
  const shoes = query.data ?? EMPTY_SHOES;

  return {
    shoes,
    mainShoe: findMainShoe(shoes),
    isLoadingShoes: query.data === undefined && query.isFetching,
    hasError: query.data === undefined && (query.isError || query.isPaused),
    retry: query.refetch,
  };
}
