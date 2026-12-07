import { StyleSheet, View } from 'react-native';
import { NativeTextInput, Text } from '~/shared/components/typography';
import { getAndroidFontStyle } from '~/shared/components/typography/fontUtils';
import { GREY, RED } from '~/shared/styles';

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
  return (
    <View style={styles.inputContainer}>
      <Text style={styles.inputLabel}>{label}</Text>
      <NativeTextInput
        style={[
          styles.input,
          error ? styles.inputError : undefined,
          getAndroidFontStyle(styles.input),
        ]}
        accessibilityLabel={label}
        accessibilityState={{ disabled: !editable }}
        placeholder={placeholder}
        placeholderTextColor={placeholder === undefined ? undefined : GREY[300]}
        value={value}
        onChangeText={onChangeText}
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
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: GREY[900],
    fontFamily: 'Pretendard',
    lineHeight: 16,
    marginBottom: 4,
  },
  input: {
    minHeight: 48,
    backgroundColor: GREY.WHITE,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: GREY[200],
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '400',
    color: GREY[900],
    fontFamily: 'Pretendard',
    lineHeight: 20,
  },

  inputError: { borderColor: RED[400] },

  errorText: {
    fontSize: 12,
    fontWeight: '400',
    color: RED[400],
    fontFamily: 'Pretendard',
    lineHeight: 16,
    marginTop: 4,
  },
});
