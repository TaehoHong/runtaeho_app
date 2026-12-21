import { Alert } from 'react-native';
import { i18n, t } from '~/i18n';
import type { Avatar } from '../models/Avatar';
import { getCategoryDisplayName } from '../models/avatarConstants';

export function notifyExpiredItems(changes: Avatar['replacements'], removedSlots: string[] = []) {
  const language = i18n.resolvedLanguage === 'ja' ? 'ja' : 'ko';
  const lines = changes?.map((change) => {
    const slot = getCategoryDisplayName(change.itemTypeId);
    const old = change.expiredNames[language] || slot;
    if (!change.expiredNames[language] && change.replacementItemId == null) {
      return t('{{slots}} 아이템을 제외하고 나머지 변경사항을 저장했어요.', { slots: slot });
    }
    if (change.replacementItemId == null) {
      return t('{{item}}의 사용 기간이 만료되어 착용을 해제했어요.', { item: old });
    }
    const item = change.replacementNames[language] || slot;
    const last = item.charCodeAt(item.length - 1) - 0xac00;
    const hasFinal = last >= 0 && last <= 11171 && last % 28 !== 0;
    return t(
      hasFinal
        ? '{{old}}의 사용 기간이 만료되어 {{item}}을 자동으로 장착했어요.'
        : '{{old}}의 사용 기간이 만료되어 {{item}}를 자동으로 장착했어요.',
      { old, item },
    );
  });
  if (!lines?.length && !removedSlots.length) return;
  Alert.alert(
    t('만료되었거나 사용할 수 없는 아이템이 있어요'),
    lines?.join('\n') ||
      t('{{slots}} 아이템을 제외하고 나머지 변경사항을 저장했어요.', {
        slots: removedSlots.join(' · '),
      }),
  );
}
