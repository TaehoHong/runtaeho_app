import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useCharacterStore } from '~/stores/character/characterStore';
import { useUserStore } from '~/stores/user/userStore';
import { avatarService } from '../api/avatarApi';

export async function refreshMainAvatar(session: SessionSnapshot) {
  const before = useUserStore.getState();
  const canRefresh = () =>
    isSessionCurrent(session) && useCharacterStore.getState().activeViewport?.owner !== 'avatar';
  if (!before.avatarId || !canRefresh()) return;

  const avatar = await avatarService.getMainAvatar(session);
  const current = useUserStore.getState();
  if (
    !canRefresh() ||
    !avatar.isMain ||
    avatar.userId !== session.userId ||
    avatar.id !== before.avatarId ||
    avatar.id !== current.avatarId ||
    current.equippedItems !== before.equippedItems ||
    current.hairColor !== before.hairColor
  )
    return;

  // 만료된 착장은 교체 요청이 완료된 뒤 한 번만 반영한다.
  if (avatar.nextExpiryInMs === 0) return avatar;
  const sameOutfit =
    avatar.hairColor === current.hairColor &&
    avatar.items.length === Object.keys(current.equippedItems).length &&
    avatar.items.every((item) => current.equippedItems[item.itemType.id]?.id === item.id);
  if (!sameOutfit) {
    const equippedItems = Object.fromEntries(avatar.items.map((item) => [item.itemType.id, item]));
    useUserStore.setState({ equippedItems, hairColor: avatar.hairColor });
  }
  return avatar;
}
