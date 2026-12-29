import type { Ref } from 'react';
import { StyleSheet, type TextInput as NativeInput, type TextInputProps, View } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { Text, TextInput } from '~/shared/components/typography';
import { GREY, RED, UI } from '~/shared/styles';

interface InquiryFieldProps extends Pick<
  TextInputProps,
  | 'onLayout'
  | 'value'
  | 'onChangeText'
  | 'editable'
  | 'multiline'
  | 'autoCapitalize'
  | 'keyboardType'
  | 'returnKeyType'
> {
  label: string;
  placeholder: string;
  error?: string;
  ref?: Ref<NativeInput>;
}

export function InquiryField({ label, error, onLayout, multiline, ...input }: InquiryFieldProps) {
  return (
    <View style={styles.field} onLayout={onLayout}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.contentInput]}
        accessibilityLabel={label}
        accessibilityHint={error}
        placeholderTextColor={GREY[600]}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : undefined}
        {...input}
      />
      {!!error && <InquiryError message={error} inline />}
    </View>
  );
}

export function InquiryEmailField(props: Omit<InquiryFieldProps, 'label' | 'placeholder'>) {
  const t = useAppTranslation();
  return (
    <InquiryField
      label={t('답변 받을 이메일')}
      placeholder="email@example.com"
      keyboardType="email-address"
      autoCapitalize="none"
      {...props}
    />
  );
}

export function InquiryError({ message, inline }: { message: string; inline?: boolean }) {
  return (
    <Text accessibilityRole="alert" style={[styles.error, inline && styles.inlineError]}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  field: { paddingVertical: 14 },
  label: {
    fontSize: UI.label,
    fontWeight: '600',
    color: GREY[700],
    marginBottom: 8,
  },
  input: {
    minHeight: 24,
    padding: 0,
    fontSize: UI.body,
    fontWeight: '400',
    color: GREY[900],
  },
  contentInput: { minHeight: 132, lineHeight: 20 },
  error: {
    marginTop: 12,
    fontSize: UI.label,
    fontWeight: '500',
    color: RED.DEFAULT,
  },
  inlineError: { marginTop: 8, lineHeight: 16 },
});
