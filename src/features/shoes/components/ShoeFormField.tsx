import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { NativeTextInput, Text } from '~/shared/components/typography';
import { getPlatformFontStyle } from '~/shared/components/typography/fontUtils';
import { GREY, RED, UI } from '~/shared/styles';

interface ShoeFormFieldProps {
  label: string;
  placeholder?: string;
  value: string;
  onChangeText: (text: string) => void;
  editable: boolean;
  keyboardType?: 'default' | 'numeric';
  error?: string | undefined;
}

export function ShoeFormField({
  label,
  placeholder,
  value,
  onChangeText,
  editable,
  keyboardType = 'default',
  error,
}: ShoeFormFieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.inputContainer}>
      <Text style={styles.inputLabel}>{label}</Text>
      <NativeTextInput
        style={[
          styles.input,
          editable && focused && styles.inputFocused,
          error ? styles.inputError : undefined,
          getPlatformFontStyle(styles.input),
        ]}
        accessibilityLabel={label}
        accessibilityState={{ disabled: !editable }}
        placeholder={placeholder}
        placeholderTextColor={placeholder === undefined ? undefined : GREY[300]}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        editable={editable}
        keyboardType={keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  inputContainer: {
    gap: UI.space,
  },
  inputLabel: {
    fontSize: UI.label,
    fontWeight: '400',
    color: GREY[900],
    fontFamily: 'Pretendard',
    lineHeight: 14,
  },
  input: {
    minHeight: UI.height,
    backgroundColor: GREY.WHITE,
    borderRadius: UI.radius,
    borderWidth: 1,
    borderColor: GREY[200],
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: UI.body,
    fontWeight: '400',
    color: GREY[900],
    fontFamily: 'Pretendard',
    lineHeight: 20,
  },

  inputFocused: { borderColor: GREY[800] },
  inputError: { borderColor: RED[400] },

  errorText: {
    fontSize: UI.label,
    fontWeight: '400',
    color: RED[400],
    fontFamily: 'Pretendard',
    lineHeight: 16,
  },
});
