import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { t } from '~/i18n';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import { AvatarVersionBlockedError } from '../api/avatarVersion';
import { avatarService } from '../api/avatarApi';
import type { Avatar, EquippedItemsMap } from '../models/Avatar';
import { getCategoryDisplayName } from '../models/avatarConstants';
import { usePurchaseItems, useUpdateEquippedItems } from '../queries/avatarQueries';

interface SelectionCommit {
  items: EquippedItemsMap;
  hairColor: string;
  purchaseItemIds?: readonly number[];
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
        const remaining = itemIds.filter((id) => !expired.has(id));
        const matchesSelection = (avatar: Avatar) =>
          isTarget(avatar) &&
          avatar.hairColor?.toLowerCase() === hairColor.toLowerCase() &&
          avatar.items?.length === remaining.length &&
          avatar.items.every(
            (item) => !expired.has(item.id) && equipped[item.itemType.id]?.id === item.id,
          ) &&
          new Set(avatar.items.map((item) => item.id)).size === remaining.length;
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
        if (remaining.length < itemIds.length) {
          setPurchasedIds((previous) => new Set([...previous].filter((id) => !expired.has(id))));
          const slots = Object.values(equipped)
            .filter((item) => expired.has(item.id))
            .map((item) => getCategoryDisplayName(item.itemType.id));
          Alert.alert(
            t('만료되었거나 사용할 수 없는 아이템이 있어요'),
            t('{{slots}} 아이템을 제외하고 나머지 변경사항을 저장했어요.', {
              slots: slots.join(' · '),
            }),
          );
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
