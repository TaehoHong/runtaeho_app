import { Image } from 'expo-image';
import type { ImageStyle } from 'react-native';
import type { AvatarAppearance } from '../skia/avatarImages';
import { useAvatarThumbnail } from '../skia/useAvatarThumbnail';
import { listAvatarStyle } from './listAvatarStyle';

interface ListAvatarImageProps {
  runner: { id: number; avatar?: AvatarAppearance | null };
  photoUri?: string | undefined;
  style: ImageStyle;
  framed?: boolean;
}

export function ListAvatarImage({ runner, photoUri, style, framed = true }: ListAvatarImageProps) {
  const thumbnail = useAvatarThumbnail(runner.avatar);
  const uri = thumbnail ?? photoUri;

  // Android에서 이전 기본 이미지 요청이 늦게 끝나도 착장을 덮지 않도록 뷰를 분리한다.
  return (
    <Image
      key={thumbnail ? 'outfit' : 'fallback'}
      accessible={false}
      source={uri ? { uri } : require('assets/images/default-profile-image.png')}
      recyclingKey={String(runner.id)}
      style={[style, thumbnail && framed && listAvatarStyle]}
      contentFit="cover"
      cachePolicy="memory-disk"
    />
  );
}
