import { SupportHeader } from '../components/SupportHeader';
import { t as translateNow, useAppTranslation } from '~/i18n';
import { useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Platform,
  ScrollView,
  StyleSheet,
  type TextInput as NativeInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { CONTACT } from '~/shared/constants';
import { UI, cardStyle, GREY, RED } from '~/shared/styles';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { validateInquiry, type InquiryValidationError } from '../models/Inquiry';
import { inquiryService } from '../api/inquiryApi';

export const InquiryScreen: React.FC = () => {
  const t = useAppTranslation();
  const router = useRouter();
  const captureLifetime = useScreenLifetime();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [replyEmail, setReplyEmail] = useState('');
  const [error, setError] = useState<InquiryValidationError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const fields = {
    title: useRef<NativeInput>(null),
    content: useRef<NativeInput>(null),
    replyEmail: useRef<NativeInput>(null),
  };
  const fieldTops = useRef({ title: 0, content: 0, replyEmail: 0 });

  function fieldProps(field: InquiryValidationError['field']) {
    return {
      ref: fields[field],
      error: error?.field === field ? t(error.message) : '',
      onLayout: (event: LayoutChangeEvent) => {
        fieldTops.current[field] = event.nativeEvent.layout.y;
      },
    };
  }

  const submit = async () => {
    if (submittingRef.current) return;
    const issue = validateInquiry(content, replyEmail, title);
    if (issue) {
      setError(issue);
      fields[issue.field].current?.focus();
      scrollRef.current?.scrollTo({ y: fieldTops.current[issue.field], animated: true });
      return;
    }

    const isScreenCurrent = captureLifetime();
    const session = getSessionSnapshot();
    const isCurrent = () => isScreenCurrent() && isSessionCurrent(session);
    if (!isCurrent()) return;
    submittingRef.current = true;
    setError(null);
    setSubmitting(true);
    try {
      const result = await inquiryService.submit(
        {
          type: 'GENERAL',
          title: title.trim(),
          content: content.trim(),
          replyEmail: replyEmail.trim(),
        },
        session,
      );
      if (!isCurrent()) return;
      router.replace(
        `/user/inquiry-done?trackingNo=${encodeURIComponent(result.trackingNo)}` as Href,
      );
    } catch {
      if (!isCurrent()) return;
      Alert.alert(
        translateNow('문의 접수 실패'),
        translateNow('문의를 접수하지 못했어요. 잠시 후 다시 보내주세요.'),
        [{ text: translateNow('확인') }],
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.container}>
      <SupportHeader title={t('1:1 문의')} onBack={() => router.back()} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <Field
              label={t('제목')}
              value={title}
              {...fieldProps('title')}
              onChangeText={(value) => {
                if (submittingRef.current) return;
                setTitle(value);
                if (error?.field === 'title') setError(null);
              }}
              editable={!submitting}
              placeholder={t('문의 제목을 입력해주세요.')}
              returnKeyType="next"
            />
            <View style={styles.line} />
            <Field
              label={t('문의 내용')}
              value={content}
              {...fieldProps('content')}
              onChangeText={(value) => {
                if (submittingRef.current) return;
                setContent(value);
                if (error?.field === 'content') setError(null);
              }}
              editable={!submitting}
              placeholder={t('궁금한 점을 자세히 적어주세요.')}
              multiline
              inputStyle={styles.contentInput}
              textAlignVertical="top"
            />
            <View style={styles.line} />
            <Field
              label={t('답변 받을 이메일')}
              value={replyEmail}
              {...fieldProps('replyEmail')}
              onChangeText={(value) => {
                if (submittingRef.current) return;
                setReplyEmail(value);
                if (error?.field === 'replyEmail') setError(null);
              }}
              editable={!submitting}
              placeholder="email@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
          <Text style={styles.hours}>{CONTACT.OPERATING_HOURS}</Text>
        </ScrollView>
        <View style={styles.footer}>
          <ActionButton label={t('문의 보내기')} onPress={submit} busy={submitting} spinner />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

interface FieldProps {
  label: string;
  ref: React.Ref<NativeInput>;
  onLayout: (event: LayoutChangeEvent) => void;
  error: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  inputStyle?: object;
  editable?: boolean;
  multiline?: boolean;
  keyboardType?: 'default' | 'email-address';
  autoCapitalize?: 'none' | 'sentences';
  returnKeyType?: 'next';
  textAlignVertical?: 'top';
}

const Field: React.FC<FieldProps> = ({ label, error, onLayout, inputStyle, ...props }) => (
  <View style={styles.field} onLayout={onLayout}>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      style={[styles.input, inputStyle]}
      accessibilityLabel={label}
      accessibilityHint={error}
      placeholderTextColor={GREY[600]}
      {...props}
    />
    {error ? (
      <Text accessibilityRole="alert" style={styles.error}>
        {error}
      </Text>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  content: {
    paddingHorizontal: UI.margin,
    paddingTop: 16,
    paddingBottom: 24,
  },
  card: { ...cardStyle, paddingVertical: 0 },
  field: {
    paddingVertical: 14,
  },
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
  contentInput: {
    minHeight: 132,
    lineHeight: 20,
  },
  line: {
    height: 1,
    backgroundColor: GREY[100],
  },
  error: {
    marginTop: 8,
    lineHeight: 16,
    fontSize: UI.label,
    fontWeight: '500',
    color: RED.DEFAULT,
  },
  hours: {
    marginTop: UI.gap,
    marginHorizontal: UI.padding,
    fontSize: UI.label,
    color: GREY[700],
  },
  footer: { paddingHorizontal: UI.margin, paddingVertical: 12 },
});
