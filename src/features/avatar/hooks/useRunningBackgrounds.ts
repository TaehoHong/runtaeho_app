import { runningBackgrounds } from '~/features/character/skia/runningBackgrounds';
import { useAppStore } from '~/stores/app/appStore';
import { useUserStore } from '~/stores/user/userStore';
import { ItemTypeId } from '../models/Item';
import { useAvatarItems } from '../queries/avatarQueries';

export function useRunningBackgrounds(enabled = true) {
  const session = useAppStore((state) => state.authenticatedNavigationSession);
  const userId = useUserStore((state) => state.currentUser?.id);
  const preference = useUserStore((state) => state.runningBackground);
  const active = enabled && !!userId && session?.userId === userId;
  const catalog = useAvatarItems('catalog', { itemTypeId: ItemTypeId.BACKGROUND }, active);
  const items = new Map(
    (active && catalog.isSuccess ? catalog.data.pages : [])
      .flatMap((page) => page.content)
      .filter((item) => item.itemType.id === ItemTypeId.BACKGROUND)
      .map((item) => [item.name, item]),
  );
  const backgrounds = runningBackgrounds.flatMap((scene, index) => {
    const item = items.get(scene.itemName);
    return item
      ? [
          {
            ...scene,
            name: item.displayName || scene.name,
            index,
            item,
            itemId: item.id,
            isOwned: item.isOwned,
          },
        ]
      : [];
  });
  const owned = backgrounds.filter((background) => background.isOwned);
  const selected =
    preference && preference.userId === userId
      ? owned.find((background) => background.itemId === preference.itemId)
      : undefined;

  function select(itemId: number | null) {
    if (!active || session !== useAppStore.getState().authenticatedNavigationSession) return;
    if (itemId !== null && !owned.some((background) => background.itemId === itemId)) return;
    useUserStore.setState({ runningBackground: itemId === null ? null : { userId, itemId } });
  }

  return {
    backgrounds,
    night: backgrounds.find((bg) => bg.itemName === 'han-night'),
    owned,
    selected,
    select,
    isPending: !active || catalog.isPending,
    isError: catalog.isError,
    retry: catalog.retryItems,
  };
}
