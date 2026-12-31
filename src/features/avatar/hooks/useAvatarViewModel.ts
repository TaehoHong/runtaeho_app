/**
 * 아바타 ViewModel Hook
 *
 * 원칙:
 * - SRP: 아바타 화면의 비즈니스 로직만 담당
 * - UI 로직과 분리: 상태 관리 + 비즈니스 로직만
 * - 선언적 API: Hook으로 깔끔한 API 제공
 *
 * iOS AvatarManagementViewModel 포팅
 */

import { useAppTranslation } from '~/i18n';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  isSessionCurrent,
  useAuthStore,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { characterService } from '~/features/character/session/services/CharacterService';
import { useUserStore } from '~/stores/user/userStore';
import { useAvatarSelectionCommit } from './useAvatarSelectionCommit';
import type { EquippedItemsMap } from '../models/Avatar';
import {
  ERROR_MESSAGES,
  expandHairColorHex,
  ITEM_CATEGORIES,
  type HairColor,
} from '../models/avatarConstants';
import { usePaidCurrencyBalance } from '~/features/wallet/queries/paidCurrencyQueries';
import { itemCheckout } from '../models/itemPurchase';
import { isBillingSupported } from '~/features/billing/BillingContext';
import { useRunningBackgrounds } from './useRunningBackgrounds';
import { ItemTypeId, ItemStatus, type Item } from '../models/Item';

// ===================================
// Helper Functions (로컬 유틸리티)
// ===================================

/**
 * 입력을 EquippedItemsMap (Record)로 정규화
 */
function normalizeEquippedMap(input: unknown): EquippedItemsMap {
  if (!input) return {} as EquippedItemsMap;

  // Map 객체인 경우 Record로 변환
  if (input instanceof Map) {
    const record: Record<number, Item | undefined> = {};
    for (const [key, value] of input.entries()) {
      record[key as number] = value;
    }
    return record as EquippedItemsMap;
  }

  // 이미 Record인 경우
  return input as EquippedItemsMap;
}

/**
 * ViewModel 반환 타입
 */
export interface AvatarViewModel {
  // State
  readonly actionError: string | null;
  readonly categories: readonly { type: number; displayName: string }[];
  readonly catalog: ReturnType<typeof useRunningBackgrounds>;
  readonly background: ReturnType<typeof useRunningBackgrounds>['selected'];
  readonly cashBackground: boolean;
  readonly backgroundChanged: boolean;
  readonly shopEnabled: boolean;
  selectBackground: (id: number | null) => void;
  readonly selectedCategoryIndex: number;
  readonly selectedCategory: number;
  readonly previewItems: EquippedItemsMap;
  readonly changedItems: readonly Item[];
  readonly totalPoint: number;
  readonly hasChanges: boolean;
  readonly shouldShowPurchaseButton: boolean;
  readonly itemsToPurchase: readonly Item[];
  readonly totalPurchasePrice: number;
  readonly paidTotal: number;
  readonly paidBalance: number | undefined;
  readonly retryBalance: (() => void) | undefined;
  readonly paidItemIds: ReadonlySet<number>;
  readonly canConfirmPurchase: boolean;
  selectPayment: (itemId: number, paid: boolean) => void;
  readonly remainingPoints: number;
  readonly showPurchaseModal: boolean;
  readonly showInsufficientPointsAlert: boolean;
  readonly isLoading: boolean;

  // Hair Color State
  readonly pendingHairColor: string;
  readonly hasHairColorChanged: boolean;
  readonly isHairCategory: boolean;

  // Actions
  selectCategory: (index: number) => void;
  resolveListItem: (item: Item) => Item;
  selectItem: (item: Item) => void;
  isItemSelected: (itemId: number) => boolean;
  attemptPurchase: () => void;
  confirmPurchase: () => Promise<void>;
  confirmChanges: () => Promise<void>;
  cancelChanges: () => void;
  setShowPurchaseModal: (show: boolean) => void;
  setShowInsufficientPointsAlert: (show: boolean) => void;
  selectHairColor: (color: HairColor) => void;
}

/**
 * 아바타 ViewModel Hook
 *
 * iOS AvatarManagementViewModel의 로직 구현
 */
export function useAvatarViewModel(): AvatarViewModel {
  // ===================================
  // Global State (Zustand)
  // ===================================
  const t = useAppTranslation();
  const avatarId = useUserStore((state) => state.avatarId);
  const globalEquippedItems = useUserStore((state) => state.equippedItems);
  const totalPoint = useUserStore((state) => state.totalPoint);
  const globalHairColor = expandHairColorHex(useUserStore((state) => state.hairColor));
  const sessionGeneration = useAuthStore((state) => state.sessionGeneration);
  const userId = useUserStore((state) => state.currentUser?.id);
  const viewSession = useMemo<SessionSnapshot>(
    () => ({
      generation: sessionGeneration,
      userId: userId ?? null,
    }),
    [sessionGeneration, userId],
  );

  // 전역 equippedItems를 항상 Map으로 정규화해 사용
  const globalEquippedMap = useMemo<EquippedItemsMap>(
    () => normalizeEquippedMap(globalEquippedItems),
    [globalEquippedItems],
  );

  // ===================================
  // Local State
  // ===================================
  const [selectedCategoryIndex, setSelectedCategoryIndex] = useState(0);
  const shopEnabled = isBillingSupported();
  const catalog = useRunningBackgrounds(shopEnabled);
  const [draftBackground, setDraftBackground] = useState<number | null>();
  const background =
    draftBackground === undefined
      ? catalog.selected
      : catalog.backgrounds.find((bg) => bg.itemId === draftBackground);
  const backgroundChanged =
    (background?.itemId ?? null) !== (catalog.selected?.itemId ?? null) &&
    (draftBackground === null || !!background);
  const cashBackground =
    !!background && !background.isOwned && background.item.purchaseMethod === 'CASH';
  const [draftItems, setDraftItems] = useState<EquippedItemsMap>();
  const [draftHairColor, setDraftHairColor] = useState<string>();
  const pendingEquippedItems = draftItems ?? globalEquippedMap;
  const pendingHairColor = draftHairColor ?? globalHairColor;
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [showInsufficientPointsAlert, setShowInsufficientPointsAlert] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);

  // 카테고리 정의
  const categories = shopEnabled
    ? [...ITEM_CATEGORIES, { type: ItemTypeId.BACKGROUND, displayName: t('배경') }]
    : ITEM_CATEGORIES;

  const selectedCategory = categories[selectedCategoryIndex]?.type ?? ItemTypeId.HAIR;

  // ===================================
  const { commitSelection, hasCommitInProgress, isLoading, purchasedIds } =
    useAvatarSelectionCommit(avatarId, viewSession);

  // ===================================
  // Computed Values
  // ===================================

  const isOwned = useCallback(
    (item: Item) =>
      item.isOwned === true ||
      purchasedIds.has(item.id) ||
      Object.values(globalEquippedMap).some((equipped) => equipped?.id === item.id),
    [purchasedIds, globalEquippedMap],
  );

  // 선택(미리보기)과 실제 착용 상태는 별도로 표시한다.
  const resolveListItem = useCallback(
    (item: Item): Item => {
      const owned = isOwned(item);
      return {
        ...item,
        isOwned: owned,
        status:
          globalEquippedMap[item.itemType.id]?.id === item.id
            ? ItemStatus.EQUIPPED
            : owned
              ? ItemStatus.OWNED
              : ItemStatus.NOT_OWNED,
      };
    },
    [isOwned, globalEquippedMap],
  );

  // 캐릭터 프리뷰용 아이템
  const previewItems = pendingEquippedItems;

  // 헤어 카테고리 여부 (카테고리 type 1 = 머리)
  const isHairCategory = selectedCategory === 1;

  // 헤어 색상 변경 여부
  const hasHairColorChanged = pendingHairColor.toLowerCase() !== globalHairColor.toLowerCase();

  // 변경 여부 확인 (아이템 + 헤어 색상)
  const changedOutfit = useMemo(
    () =>
      Object.values(pendingEquippedItems).filter(
        (item): item is Item => !!item && item.id !== globalEquippedMap[item.itemType.id]?.id,
      ),
    [pendingEquippedItems, globalEquippedMap],
  );
  const saveOutfit = hasHairColorChanged || changedOutfit.length > 0;
  const hasChanges = saveOutfit || backgroundChanged;
  const changedItems =
    backgroundChanged && background ? [...changedOutfit, background.item] : changedOutfit;

  // 구매해야 할 아이템
  const itemsToPurchase = changedItems.filter(
    (item) => !(cashBackground && item.id === background?.itemId) && !isOwned(item),
  );

  const shouldShowPurchaseButton = itemsToPurchase.length > 0;

  const [paidItemIds, setPaidItemIds] = useState<ReadonlySet<number>>(() => new Set());
  const checkout = itemCheckout(itemsToPurchase, paidItemIds);
  const { points: totalPurchasePrice, paidCurrency: paidTotal } = checkout;
  const wallet = usePaidCurrencyBalance(
    viewSession,
    shopEnabled || (showPurchaseModal && (checkout.hasChoice || paidTotal > 0)),
  );
  const paidBalance = wallet.isSuccess ? wallet.data : undefined;
  const canConfirmPurchase =
    !cashBackground &&
    checkout.available &&
    totalPoint >= totalPurchasePrice &&
    (paidTotal === 0 || (paidBalance !== undefined && paidBalance >= paidTotal));

  const selectPayment = useCallback((itemId: number, paid: boolean) => {
    setPaidItemIds((current) => {
      const next = new Set(current);
      if (paid) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!showPurchaseModal) setPaidItemIds(new Set());
  }, [showPurchaseModal, viewSession]);

  // 잔여 포인트
  const remainingPoints = totalPoint - totalPurchasePrice;

  // ===================================
  // Effects
  // ===================================

  // Keep a failed selection available for retry when the server refreshes the saved outfit.
  const clearDraft = useCallback(() => {
    setDraftBackground(undefined);
    setDraftItems(undefined);
    setDraftHairColor(undefined);
  }, []);

  useEffect(() => {
    clearDraft();
    setActionError(null);
    setShowPurchaseModal(false);
    setShowInsufficientPointsAlert(false);
  }, [clearDraft, viewSession]);

  // ===================================
  // Actions
  // ===================================

  /**
   * 카테고리 선택
   */
  const selectCategory = useCallback(
    (index: number) => {
      if (!hasCommitInProgress()) setSelectedCategoryIndex(index);
    },
    [hasCommitInProgress],
  );

  /**
   * 헤어 색상 선택
   * 캐릭터 동기화는 AvatarPreview에서 처리 (SPOT 원칙)
   */
  const selectHairColor = useCallback(
    (color: HairColor) => {
      if (hasCommitInProgress()) return;
      setActionError(null);
      // 같은 색상 재선택 시 무시
      if (pendingHairColor.toLowerCase() === color.hex.toLowerCase()) {
        return;
      }

      // Pending 상태 업데이트 - 캐릭터 동기화는 AvatarPreview에서 처리
      setDraftHairColor(color.hex);

      if (__DEV__) {
        console.log(`🎨 [AvatarViewModel] Hair color selected: ${color.name} (${color.hex})`);
      }
    },
    [hasCommitInProgress, pendingHairColor],
  );

  /**
   * 아이템 선택
   * 캐릭터 동기화는 AvatarPreview에서 처리 (SPOT 원칙)
   */
  const selectItem = useCallback(
    (item: Item) => {
      if (hasCommitInProgress()) return;
      setActionError(null);
      // 같은 아이템 재선택 시 무시
      if (pendingEquippedItems[item.itemType.id]?.id === item.id) {
        return;
      }

      // Pending 상태 업데이트 - 캐릭터 동기화는 AvatarPreview에서 처리
      setDraftItems((prev) => ({
        ...(prev ?? globalEquippedMap),
        [item.itemType.id]: item,
      }));
    },
    [globalEquippedMap, hasCommitInProgress, pendingEquippedItems],
  );

  /**
   * 아이템 선택 여부 확인
   */
  const isItemSelected = useCallback(
    (itemId: number) => {
      return Object.values(pendingEquippedItems).some((item) => item?.id === itemId);
    },
    [pendingEquippedItems],
  );

  /**
   * 구매 시도
   * iOS: attemptPurchase()
   */
  const attemptPurchase = useCallback(() => {
    if (hasCommitInProgress()) return;
    setActionError(null);
    if (totalPoint < totalPurchasePrice && !checkout.hasChoice) {
      setShowInsufficientPointsAlert(true);
      return;
    }
    setShowPurchaseModal(true);
  }, [checkout.hasChoice, hasCommitInProgress, totalPoint, totalPurchasePrice]);

  const finishSelection = useCallback(() => {
    // 보유품 또는 구매 성공이 확인된 배경만 이 세션의 러닝 화면에 반영한다.
    if (backgroundChanged && userId) {
      useUserStore.setState({
        runningBackground: background ? { userId, itemId: background.itemId } : null,
      });
    }
    clearDraft();
  }, [background, backgroundChanged, clearDraft, userId]);

  const confirmPurchase = useCallback(async () => {
    if (hasCommitInProgress() || !isSessionCurrent(viewSession) || itemsToPurchase.length === 0)
      return;
    if (totalPoint < totalPurchasePrice) {
      setShowPurchaseModal(false);
      setShowInsufficientPointsAlert(true);
      return;
    }
    if (!canConfirmPurchase) return;
    setActionError(null);
    const failure = await commitSelection({
      saveOutfit,
      items: pendingEquippedItems,
      hairColor: pendingHairColor,
      purchaseRequest: {
        ...(itemsToPurchase.some((item) => item.itemType.id === ItemTypeId.BACKGROUND)
          ? { itemTypeId: ItemTypeId.BACKGROUND }
          : {}),
        itemIds: itemsToPurchase.map((item) => item.id),
        ...(itemsToPurchase.some((item) => item.purchaseMethod !== undefined)
          ? { items: checkout.payments }
          : {}),
      },
      onPurchased: (ownedSelection) => {
        setDraftItems(ownedSelection);
        setShowPurchaseModal(false);
      },
    });
    if (!isSessionCurrent(viewSession)) return;
    if (!failure) return finishSelection();
    setShowPurchaseModal(false);
    if (failure === 'version-blocked') return;
    setActionError(ERROR_MESSAGES.ACTION_FAILED);
  }, [
    finishSelection,
    saveOutfit,
    commitSelection,
    hasCommitInProgress,
    canConfirmPurchase,
    checkout.payments,
    itemsToPurchase,
    pendingEquippedItems,
    pendingHairColor,
    totalPoint,
    totalPurchasePrice,
    viewSession,
  ]);

  const confirmChanges = useCallback(async () => {
    if (hasCommitInProgress() || !isSessionCurrent(viewSession) || !hasChanges || cashBackground)
      return;
    if (shouldShowPurchaseButton) {
      attemptPurchase();
      return;
    }
    setActionError(null);
    const failure = await commitSelection({
      saveOutfit,
      items: pendingEquippedItems,
      hairColor: pendingHairColor,
    });
    if (!isSessionCurrent(viewSession)) return;
    if (!failure) return finishSelection();
    if (failure === 'version-blocked') return;
    setActionError(ERROR_MESSAGES.ACTION_FAILED);
  }, [
    attemptPurchase,
    cashBackground,
    finishSelection,
    saveOutfit,
    commitSelection,
    hasChanges,
    hasCommitInProgress,
    pendingEquippedItems,
    pendingHairColor,
    shouldShowPurchaseButton,
    viewSession,
  ]);

  /**
   * 취소
   */
  const cancelChanges = useCallback(() => {
    if (hasCommitInProgress()) return;
    setActionError(null);
    setShowPurchaseModal(false);
    setShowInsufficientPointsAlert(false);
    clearDraft();

    // 캐릭터 프리뷰 복원 (원래 상태로)
    const items = Object.values(globalEquippedItems).filter((item): item is Item => !!item);
    void characterService.syncAvatar(items, globalHairColor, { waitForReady: true });
  }, [clearDraft, globalEquippedItems, globalHairColor, hasCommitInProgress]);

  // ===================================
  // Return ViewModel
  // ===================================
  return {
    // State
    actionError,
    catalog,
    background,
    backgroundChanged,
    cashBackground,
    shopEnabled,
    selectBackground: (id) => {
      if (hasCommitInProgress()) return;
      setActionError(null);
      setDraftBackground(id);
    },
    categories,
    selectedCategoryIndex,
    selectedCategory,
    resolveListItem,
    previewItems,
    changedItems,
    totalPoint,
    hasChanges,
    shouldShowPurchaseButton,
    itemsToPurchase,
    totalPurchasePrice,
    paidTotal,
    paidBalance,
    retryBalance: wallet.isError ? () => void wallet.refetch() : undefined,
    paidItemIds,
    canConfirmPurchase,
    selectPayment,
    remainingPoints,
    showPurchaseModal,
    showInsufficientPointsAlert,
    isLoading,

    // Hair Color State
    pendingHairColor,
    hasHairColorChanged,
    isHairCategory,

    // Actions
    selectCategory,
    selectItem,
    isItemSelected,
    attemptPurchase,
    confirmPurchase,
    confirmChanges,
    cancelChanges,
    setShowPurchaseModal,
    setShowInsufficientPointsAlert,
    selectHairColor,
  };
}
