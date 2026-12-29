import { InquiryEmailField, InquiryField } from '../components/InquiryField';
import { InquiryForm } from '../components/InquiryForm';
import { t as translateNow, useAppTranslation } from '~/i18n';
import { useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  Alert,
  type LayoutChangeEvent,
  type ScrollView,
  StyleSheet,
  type TextInput as NativeInput,
} from 'react-native';
import { Text } from '~/shared/components/typography';
import { CONTACT } from '~/shared/constants';
import { GREY, UI } from '~/shared/styles';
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
      scrollRef.current?.scrollTo({
        y: fieldTops.current[issue.field],
        animated: true,
      });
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
    <InquiryForm
      title={t('1:1 문의')}
      onBack={() => router.back()}
      submitLabel={t('문의 보내기')}
      onSubmit={submit}
      submitting={submitting}
      scrollRef={scrollRef}
      belowCard={<Text style={styles.hours}>{CONTACT.OPERATING_HOURS}</Text>}
    >
      <InquiryField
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
      <InquiryField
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
      />
      <InquiryEmailField
        value={replyEmail}
        {...fieldProps('replyEmail')}
        onChangeText={(value) => {
          if (submittingRef.current) return;
          setReplyEmail(value);
          if (error?.field === 'replyEmail') setError(null);
        }}
        editable={!submitting}
      />
    </InquiryForm>
  );
};

const styles = StyleSheet.create({
  hours: {
    marginTop: UI.gap,
    marginHorizontal: UI.padding,
    fontSize: UI.label,
    color: GREY[700],
  },
});
