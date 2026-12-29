import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, UI, headerTitleStyle } from '~/shared/styles';

export function SupportHeader({ title, onBack }: { title: string; onBack?: () => void }) {
  const t = useAppTranslation();
  return (
    <View style={styles.header}>
      {onBack && (
        <TouchableOpacity
          accessibilityLabel={t('뒤로 가기')}
          accessibilityRole="button"
          onPress={onBack}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </TouchableOpacity>
      )}
      <Text style={headerTitleStyle} accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: UI.headerHeight,
    paddingHorizontal: 60,
    justifyContent: 'center',
    backgroundColor: UI.background,
  },
  back: {
    position: 'absolute',
    left: UI.padding,
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
});
