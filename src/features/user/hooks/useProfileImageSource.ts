import { useMemo } from 'react';
import { useAvatarThumbnail } from '~/features/character/skia/useAvatarThumbnail';
import { useUserStore } from '~/stores/user/userStore';

export function useProfileImageSource(photoUri?: string) {
  const userId = useUserStore((state) => state.currentUser?.id);
  const equippedItems = useUserStore((state) => state.equippedItems);
  const hairColor = useUserStore((state) => state.hairColor);

  const avatar = useMemo(() => {
    if (photoUri || userId == null) return null;
    const items = Object.values(equippedItems);
    if (!items.length && !hairColor) return null;
    return {
      hairColor,
      equippedItems: items.map(({ id, name, itemType, unityFilePath }) => ({
        id,
        name,
        itemTypeId: itemType.id,
        unityFilePath,
      })),
    };
  }, [photoUri, userId, equippedItems, hairColor]);

  const thumbnail = useAvatarThumbnail(avatar);
  const uri = photoUri || thumbnail;
  return uri ? { uri } : require('assets/images/default-profile-image.png');
}
