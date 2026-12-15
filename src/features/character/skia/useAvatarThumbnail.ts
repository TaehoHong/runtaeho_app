import { useEffect, useState } from 'react';
import type { AvatarAppearance } from './avatarImages';

export function useAvatarThumbnail(avatar: AvatarAppearance | null | undefined) {
  const [thumbnail, setThumbnail] = useState<{ avatar: AvatarAppearance; uri: string } | null>(
    null,
  );

  useEffect(() => {
    if (!avatar) return;
    let active = true;
    const load = async () => {
      try {
        // Load Skia only when the server supplies an outfit.
        const images =
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require('./avatarImages') as typeof import('./avatarImages');
        const uri = await images.renderAvatarThumbnail(avatar);
        if (active) setThumbnail({ avatar, uri });
      } catch {
        if (active) setThumbnail(null);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [avatar]);

  return thumbnail && thumbnail.avatar === avatar ? thumbnail.uri : null;
}
