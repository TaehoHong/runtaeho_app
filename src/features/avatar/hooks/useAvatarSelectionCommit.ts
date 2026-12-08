import { useCallback, useEffect, useRef, useState } from 'react';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import type { EquippedItemsMap } from '../models/Avatar';
import { usePurchaseItems, useUpdateEquippedItems } from '../queries/avatarQueries';

interface SelectionCommit {
  items: EquippedItemsMap;
  hairColor: string;
  purchaseItemIds?: readonly number[];
  onPurchased?: (items: EquippedItemsMap) => void;
}

type CommitFailure = 'purchase' | 'equip' | 'equip-after-purchase';

export function useAvatarSelectionCommit(avatarId: number, session: SessionSnapshot) {
  const purchase = usePurchaseItems();
  const equip = useUpdateEquippedItems();
  const inFlight = useRef<SessionSnapshot | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [purchasedIds, setPurchasedIds] = useState<ReadonlySet<number>>(() => new Set());

  useEffect(() => {
    inFlight.current = null;
    setIsSaving(false);
    setPurchasedIds(new Set());
  }, [session]);

  const hasCommitInProgress = useCallback(() => inFlight.current !== null, []);
  const commitSelection = useCallback(
    async ({
      items,
      hairColor,
      purchaseItemIds,
      onPurchased,
    }: SelectionCommit): Promise<CommitFailure | undefined> => {
      if (inFlight.current || !isSessionCurrent(session)) return;
      inFlight.current = session;
      setIsSaving(true);
      let stage: CommitFailure = purchaseItemIds?.length ? 'purchase' : 'equip';
      try {
        let equipped = items;
        if (purchaseItemIds?.length) {
          await purchase.mutateAsync({ itemIds: purchaseItemIds, sessionSnapshot: session });
          if (!isSessionCurrent(session)) return;
          stage = 'equip-after-purchase';
          setPurchasedIds((previous) => new Set([...previous, ...purchaseItemIds]));
          equipped = { ...items };
          for (const item of Object.values(items)) {
            if (item && purchaseItemIds.includes(item.id)) {
              equipped[item.itemType.id] = { ...item, isOwned: true };
            }
          }
          onPurchased?.(equipped);
        }

        await equip.mutateAsync({
          avatarId,
          itemIds: Object.values(equipped).flatMap((item) => (item?.id ? [item.id] : [])),
          hairColor,
          sessionSnapshot: session,
        });
        if (!isSessionCurrent(session)) return;
        const user = useUserStore.getState();
        user.setEquippedItems(equipped);
        user.setHairColor(hairColor);
      } catch {
        if (isSessionCurrent(session)) return stage;
      } finally {
        if (inFlight.current === session) {
          inFlight.current = null;
          setIsSaving(false);
        }
      }
    },
    [avatarId, equip, purchase, session],
  );

  return {
    commitSelection,
    hasCommitInProgress,
    isLoading: isSaving || purchase.isPending || equip.isPending,
    purchasedIds,
  };
}
