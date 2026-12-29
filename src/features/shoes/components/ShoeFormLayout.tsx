import type { ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { GREY, headerTitleStyle, UI } from '~/shared/styles';

interface ShoeFormLayoutProps {
  children: ReactNode;
  footer: ReactNode;
  title: string;
  onClose?: (() => void) | undefined;
}

export function ShoeFormLayout({ children, footer, title, onClose }: ShoeFormLayoutProps) {
  const t = useAppTranslation();
  const insets = useSafeAreaInsets();
  return (
    <TopScreenSafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
      >
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.backButton}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('뒤로 가기')}
            disabled={!onClose}
          >
            <Ionicons name="chevron-back" size={24} color={GREY[900]} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{title}</Text>
          <View style={styles.headerRight} />
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        <View
          style={[styles.footer, Platform.OS === 'ios' && { paddingBottom: 12 + insets.bottom }]}
        >
          {footer}
        </View>
      </KeyboardAvoidingView>
    </TopScreenSafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  keyboardAvoid: {
    flex: 1,
  },

  // ===== 헤더 =====
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    minHeight: UI.headerHeight,
    backgroundColor: GREY[50],
  },
  backButton: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: { ...headerTitleStyle, flex: 1 },
  headerRight: {
    width: 24,
    height: 24,
  },

  // ===== 메인 컨텐츠 =====
  content: {
    paddingHorizontal: UI.margin,
    paddingVertical: UI.gap,
    gap: UI.gap,
  },
  footer: {
    paddingHorizontal: UI.margin,
    paddingVertical: 12,
  },
});
