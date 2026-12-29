import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { TopScreenSafeAreaView } from '~/shared/components';
import { ScreenHeader } from '~/shared/components/ui/ScreenHeader';
import { GREY, UI } from '~/shared/styles';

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
        <ScreenHeader
          title={title}
          onBack={() => onClose?.()}
          backDisabled={!onClose}
          backLabel={t('뒤로 가기')}
        />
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
