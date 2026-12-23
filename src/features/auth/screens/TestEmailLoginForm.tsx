import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { Text, TextInput } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';

type Props = {
  isLoading: boolean;
  onClose: () => void;
  onSignIn: (email: string, password: string) => Promise<void>;
};

export const TestEmailLoginForm = ({ isLoading, onClose, onSignIn }: Props) => {
  const t = useAppTranslation();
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
      <SafeAreaView style={styles.safeArea}>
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
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.button}
                disabled={isLoading}
                onPress={close}
              >
                <Text style={styles.buttonLabel}>{t('취소')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ disabled: !canSubmit, busy: isLoading }}
                style={[styles.button, canSubmit && styles.primaryButton]}
                disabled={!canSubmit}
                onPress={submit}
              >
                <Text style={styles.buttonLabel}>
                  {isLoading ? t('로그인 중...') : t('로그인')}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: GREY.WHITE },
  content: { padding: 24, gap: 16 },
  title: { color: GREY[900], fontSize: 22, fontWeight: '700' },
  input: {
    color: GREY[900],
    borderColor: GREY[200],
    borderWidth: 1,
    borderRadius: 6,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  button: {
    flex: 1,
    minHeight: 48,
    minWidth: 100,
    borderRadius: 6,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GREY[100],
  },
  primaryButton: { backgroundColor: PRIMARY[500] },
  buttonLabel: { color: GREY[900], fontWeight: '700', textAlign: 'center' },
});
