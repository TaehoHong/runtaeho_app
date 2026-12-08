import { TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Text } from '~/shared/components/typography';
import { GREY } from '~/shared/styles';
import { useAppTranslation } from '~/i18n';
import { styles } from './notificationStyles';

export function Header({ title, settings = false }: { title: string; settings?: boolean }) {
  const translate = useAppTranslation();
  return (
    <View style={styles.header}>
      <TouchableOpacity
        accessibilityLabel={translate('뒤로')}
        accessibilityRole="button"
        onPress={() => router.back()}
        style={styles.icon}
      >
        <Ionicons name="chevron-back" size={24} color={GREY[900]} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>{title}</Text>
      {settings ? (
        <TouchableOpacity
          accessibilityLabel={translate('알림 설정')}
          accessibilityRole="button"
          style={styles.icon}
          onPress={() => router.push('/user/notification-settings')}
        >
          <Ionicons name="settings-outline" size={22} color={GREY[900]} />
        </TouchableOpacity>
      ) : (
        <View style={styles.icon} />
      )}
    </View>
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
      <TouchableOpacity onPress={onPress} accessibilityRole="button" style={styles.button}>
        <Text>{translate('다시 시도')}</Text>
      </TouchableOpacity>
    </View>
  );
}
