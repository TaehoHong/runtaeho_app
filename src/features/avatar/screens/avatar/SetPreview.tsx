import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { Item } from '../../models/Item';
import { resolveAvatarItemImage } from '../../utils/avatarItemImageResolver';
import { ItemImage } from './ItemImage';

export function SetPreview({ parts, hair }: { parts: Item[]; hair: string }) {
  const [uri, setUri] = useState<string>();
  useEffect(() => {
    let current = true;
    setUri(undefined);
    // 기존 리그 썸네일 렌더러를 세트가 보일 때만 불러온다.
    async function load() {
      const { renderAvatarThumbnail } = await import('~/features/character/skia/avatarImages');
      const image = await renderAvatarThumbnail({
        hairColor: hair,
        equippedItems: parts.map(({ id, name, itemType, unityFilePath }) => ({
          id,
          name,
          itemTypeId: itemType.id,
          unityFilePath,
        })),
      });
      if (current) setUri(image);
    }
    void load().catch(() => {
      /* 지원하지 않는 착장은 구성품 이미지로 표시한다. */
    });
    return () => {
      current = false;
    };
  }, [parts, hair]);
  if (uri) return <Image source={{ uri }} style={styles.look} />;
  return (
    <>
      {parts.map((item) => {
        const image = resolveAvatarItemImage(item, hair);
        return (
          <View key={item.id} style={styles.part}>
            {image && <ItemImage source={image} gray={false} />}
          </View>
        );
      })}
    </>
  );
}
const styles = StyleSheet.create({
  look: { width: 108, height: 108 },
  part: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
});
