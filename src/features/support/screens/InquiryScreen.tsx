import { InquiryEmailField, InquiryField } from '../components/InquiryField';
import { InquiryForm } from '../components/InquiryForm';
import { t as translateNow, useAppTranslation } from '~/i18n';
import { useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { Text } from '~/shared/components/typography';
import { CONTACT } from '~/shared/constants';
import { GREY, UI } from '~/shared/styles';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { useInquiryValidation } from '../hooks/useInquiryValidation';
import { inquiryService } from '../api/inquiryApi';

export const InquiryScreen: React.FC = () => {
  const t = useAppTranslation();
  const router = useRouter();
  const captureLifetime = useScreenLifetime();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [replyEmail, setReplyEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const { fieldProps, scrollRef, validate } = useInquiryValidation(submittingRef);

  const submit = async () => {
    if (submittingRef.current || !validate(content, replyEmail, title)) return;

    const isScreenCurrent = captureLifetime();
    const session = getSessionSnapshot();
    const isCurrent = () => isScreenCurrent() && isSessionCurrent(session);
    if (!isCurrent()) return;
    submittingRef.current = true;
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
        {...fieldProps('title', setTitle)}
        editable={!submitting}
        placeholder={t('문의 제목을 입력해주세요.')}
        returnKeyType="next"
      />
      <InquiryField
        label={t('문의 내용')}
        value={content}
        {...fieldProps('content', setContent)}
        editable={!submitting}
        placeholder={t('궁금한 점을 자세히 적어주세요.')}
        multiline
      />
      <InquiryEmailField
        value={replyEmail}
        {...fieldProps('replyEmail', setReplyEmail)}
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
