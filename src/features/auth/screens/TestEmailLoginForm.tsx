import { ActionButton } from '~/shared/components/ui/ActionButton';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { Text, TextInput } from '~/shared/components/typography';
import { GREY, UI } from '~/shared/styles';

type Props = {
  isLoading: boolean;
  onClose: () => void;
  onSignIn: (email: string, password: string) => Promise<void>;
};

export const TestEmailLoginForm = ({ isLoading, onClose, onSignIn }: Props) => {
  const t = useAppTranslation();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const canSubmit = !isLoading && email.trim().length > 0 && password.length > 0;
  const close = () => {
    if (!isLoading) onClose();
  };
  const submit = () => {
    if (canSubmit) void onSignIn(email.trim(), password);
  };

  return (
    <Modal animationType="slide" onRequestClose={close}>
      <SafeAreaView
        edges={['left', 'right', 'bottom']}
        style={[styles.safeArea, { paddingTop: insets.top }]}
      >
        <KeyboardAvoidingView
          style={styles.safeArea}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={styles.title}>
              {t('이메일로 로그인')}
            </Text>
            <TextInput
              style={styles.input}
              accessibilityLabel={t('이메일')}
              placeholder={t('이메일')}
              placeholderTextColor={GREY[600]}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={128}
              editable={!isLoading}
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={styles.input}
              accessibilityLabel={t('비밀번호')}
              placeholder={t('비밀번호')}
              placeholderTextColor={GREY[600]}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={72}
              editable={!isLoading}
              value={password}
              onChangeText={setPassword}
              returnKeyType="go"
              onSubmitEditing={submit}
            />
            <View style={styles.actions}>
              <View style={styles.button}>
                <ActionButton
                  variant="neutral"
                  label={t('취소')}
                  onPress={close}
                  disabled={isLoading}
                />
              </View>
              <View style={styles.button}>
                <ActionButton
                  label={isLoading ? t('로그인 중...') : t('로그인')}
                  busy={isLoading}
                  spinner
                  disabled={!canSubmit}
                  onPress={submit}
                />
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: UI.background },
  content: { paddingHorizontal: UI.margin, paddingVertical: 24, gap: UI.gap },
  title: { color: GREY[900], fontSize: UI.title, lineHeight: 27, fontWeight: '700' },
  input: {
    color: GREY[900],
    borderColor: GREY[200],
    borderWidth: 1,
    borderRadius: UI.radius,
    backgroundColor: GREY.WHITE,
    fontSize: UI.body,
    minHeight: UI.height,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  button: { flex: 1, minWidth: 100 },
});
