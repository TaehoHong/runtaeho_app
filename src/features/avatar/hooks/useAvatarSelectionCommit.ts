import { useCallback, useEffect, useRef, useState } from 'react';
import { notifyExpiredItems } from '../utils/notifyExpiredItems';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import { AvatarVersionBlockedError } from '../api/avatarVersion';
import { avatarService } from '../api/avatarApi';
import type { PurchaseItemsRequest } from '../models/Item';
import type { Avatar, EquippedItemsMap } from '../models/Avatar';
import { getCategoryDisplayName } from '../models/avatarConstants';
import { usePurchaseItems, useUpdateEquippedItems } from '../queries/avatarQueries';

interface SelectionCommit {
  items: EquippedItemsMap;
  hairColor: string;
  purchaseRequest?: PurchaseItemsRequest;
  saveOutfit: boolean;
  onPurchased?: (items: EquippedItemsMap) => void;
}

type CommitFailure = 'version-blocked' | 'purchase' | 'equip' | 'equip-after-purchase';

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
      purchaseRequest,
      saveOutfit,
      onPurchased,
    }: SelectionCommit): Promise<CommitFailure | undefined> => {
      if (inFlight.current || !isSessionCurrent(session)) return;
      inFlight.current = session;
      setIsSaving(true);
      let stage: CommitFailure = purchaseRequest?.itemIds.length ? 'purchase' : 'equip';
      try {
        let equipped = items;
        if (purchaseRequest?.itemIds.length) {
          const purchaseItemIds = purchaseRequest.itemIds;
          await purchase.mutateAsync({ ...purchaseRequest, sessionSnapshot: session });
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

        if (!saveOutfit) return;
        const itemIds = Object.values(equipped).map((item) => item.id);
        const isTarget = (avatar: Avatar) =>
          avatar.userId === session.userId && avatar.id === avatarId && avatar.isMain;
        let saved = await equip.mutateAsync({
          avatarId,
          itemIds,
          hairColor,
          sessionSnapshot: session,
        });
        if (!isSessionCurrent(session)) return;
        const expired = new Set(isTarget(saved) ? saved.expiredItemIds : []);
        const replacements = isTarget(saved) ? saved.replacements : undefined;
        const expected = new Map<number, number>();
        const expiredSlots: string[] = [];
        for (const item of Object.values(equipped)) {
          const slot = item.itemType.id;
          if (!expired.has(item.id)) {
            expected.set(slot, item.id);
            continue;
          }
          expiredSlots.push(getCategoryDisplayName(slot));
          const change = replacements?.find(
            (entry) => entry.expiredItemId === item.id && entry.itemTypeId === slot,
          );
          if (change?.replacementItemId != null) expected.set(slot, change.replacementItemId);
        }
        const matchesSelection = (avatar: Avatar) =>
          isTarget(avatar) &&
          avatar.hairColor?.toLowerCase() === hairColor.toLowerCase() &&
          avatar.items?.length === expected.size &&
          avatar.items.every(
            (item) => !expired.has(item.id) && expected.get(item.itemType.id) === item.id,
          ) &&
          new Set(avatar.items.map((item) => item.id)).size === expected.size;
        if (!matchesSelection(saved)) {
          saved = await avatarService.getMainAvatar(session);
          if (!isSessionCurrent(session)) return;
        }
        if (!isTarget(saved) || !saved.hairColor || !Array.isArray(saved.items)) return stage;
        const equippedItems = Object.fromEntries(
          saved.items.map((item) => [item.itemType.id, item]),
        );
        if (Object.keys(equippedItems).length !== saved.items.length) return stage;
        useUserStore.setState({ equippedItems, hairColor: saved.hairColor });
        if (!matchesSelection(saved)) return stage;
        if (expiredSlots.length) {
          setPurchasedIds((previous) => new Set([...previous].filter((id) => !expired.has(id))));
          notifyExpiredItems(replacements, expiredSlots);
        }
      } catch (error) {
        if (!isSessionCurrent(session)) return;
        if (error instanceof AvatarVersionBlockedError && stage !== 'equip-after-purchase') {
          return 'version-blocked';
        }
        return stage;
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
