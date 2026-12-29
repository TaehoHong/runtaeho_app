import { ScreenHeader } from '~/shared/components/ui/ScreenHeader';
import { TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { GREY } from '~/shared/styles';
import { useAppTranslation } from '~/i18n';
import { styles } from './notificationStyles';

export function Header({ title, settings = false }: { title: string; settings?: boolean }) {
  const translate = useAppTranslation();
  return (
    <ScreenHeader
      title={title}
      onBack={() => router.back()}
      backLabel={translate('뒤로')}
      right={
        settings && (
          <TouchableOpacity
            accessibilityLabel={translate('알림 설정')}
            accessibilityRole="button"
            style={styles.settingsIcon}
            onPress={() => router.push('/user/notification-settings')}
          >
            <Ionicons name="settings-outline" size={22} color={GREY[900]} />
          </TouchableOpacity>
        )
      }
    />
  );
}

export function OfflineNotice() {
  const t = useAppTranslation();
  return (
    <Text accessibilityRole="alert" style={styles.note}>
      {t('네트워크 연결을 확인해주세요.')}
    </Text>
  );
}

export function Retry({ onPress }: { onPress: () => void }) {
  const translate = useAppTranslation();
  return (
    <View style={styles.message}>
      <Text>{translate('알림을 불러오지 못했어요.')}</Text>
      <ActionButton onPress={onPress} label={translate('다시 시도')} />
    </View>
  );
}
