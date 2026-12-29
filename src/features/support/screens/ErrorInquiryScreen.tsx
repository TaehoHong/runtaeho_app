import { InquiryEmailField, InquiryError, InquiryField } from '../components/InquiryField';
import { InquiryForm } from '../components/InquiryForm';
import { t as translateNow, useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Alert, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '~/shared/components/typography';
import { SystemInfoManager } from '~/shared/utils/SystemInfoManager';
import { GREY, UI } from '~/shared/styles';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { inquiryService } from '../api/inquiryApi';
import { validateInquiry, type InquiryRequest } from '../models/Inquiry';

export const ErrorInquiryScreen: React.FC = () => {
  const t = useAppTranslation();
  const router = useRouter();
  const captureLifetime = useScreenLifetime();
  const params = useLocalSearchParams<{
    errorCode?: string | string[];
    screenName?: string | string[];
  }>();
  const [content, setContent] = useState('');
  const [replyEmail, setReplyEmail] = useState('');
  const [sendInfo, setSendInfo] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const submit = async () => {
    if (submittingRef.current) return;
    const issue = validateInquiry(content, replyEmail);
    if (issue) {
      setError(issue.message);
      return;
    }

    const isScreenCurrent = captureLifetime();
    const session = getSessionSnapshot();
    const isCurrent = () => isScreenCurrent() && isSessionCurrent(session);
    if (!isCurrent()) return;
    submittingRef.current = true;
    setError('');
    setSubmitting(true);
    try {
      const result = await inquiryService.submit(
        {
          type: 'ERROR',
          title: t('오류 문의'),
          content: content.trim(),
          replyEmail: replyEmail.trim(),
          ...(sendInfo ? diagnostics(params) : {}),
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
        translateNow('오류 문의를 접수하지 못했어요. 잠시 후 다시 보내주세요.'),
        [{ text: translateNow('확인') }],
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <InquiryForm
      title={t('오류 문의')}
      onBack={() => router.back()}
      submitLabel={t('오류 문의 보내기')}
      onSubmit={submit}
      submitting={submitting}
      belowCard={error ? <InquiryError message={t(error)} /> : null}
    >
      <InquiryField
        label={t('어떤 문제가 있었나요?')}
        value={content}
        onChangeText={(value) => {
          if (!submittingRef.current) setContent(value);
        }}
        editable={!submitting}
        placeholder={t('문제가 발생한 상황을 적어주세요.')}
        multiline
      />
      <InquiryEmailField
        value={replyEmail}
        onChangeText={(value) => {
          if (!submittingRef.current) setReplyEmail(value);
        }}
        editable={!submitting}
      />
      <TouchableOpacity
        style={styles.checkRow}
        onPress={() => {
          if (!submittingRef.current) setSendInfo((value) => !value);
        }}
        disabled={submitting}
        activeOpacity={0.8}
        testID="diagnostics-toggle"
        accessibilityRole="checkbox"
        accessibilityState={{ checked: sendInfo, disabled: submitting }}
      >
        <View style={[styles.checkbox, sendInfo && styles.checkboxOn]}>
          {sendInfo && <Ionicons name="checkmark" size={15} color={GREY[900]} />}
        </View>
        <View style={styles.checkText}>
          <Text style={styles.checkTitle}>{t('진단 정보 함께 보내기')}</Text>
          <Text style={styles.checkDesc}>
            {t('앱 버전, 기기 정보, 오류 코드, 발생 화면만 포함돼요.')}
          </Text>
          <Text style={styles.checkDesc}>
            {t('위치 기록, 운동 기록, 개인정보는 보내지 않아요.')}
          </Text>
        </View>
      </TouchableOpacity>
    </InquiryForm>
  );
};

const diagnostics = (params: {
  errorCode?: string | string[];
  screenName?: string | string[];
}): Partial<InquiryRequest> => {
  const info = SystemInfoManager.getInstance().getSystemInfo();
  const errorCode = first(params.errorCode);
  const screenName = first(params.screenName);
  const request: Partial<InquiryRequest> = {
    appVersion: info.appVersion,
    buildNumber: info.buildNumber,
    deviceModel: info.deviceModel,
    osName: info.osName,
    osVersion: info.osVersion,
  };

  if (errorCode) {
    request.errorCode = errorCode;
  }

  if (screenName) {
    request.screenName = screenName;
  }

  return request;
};

const first = (value?: string | string[]): string | undefined => {
  return Array.isArray(value) ? value[0] : value;
};

const styles = StyleSheet.create({
  checkRow: {
    flexDirection: 'row',
    paddingVertical: 16,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: GREY[300],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  checkboxOn: {
    borderColor: UI.accent,
    backgroundColor: UI.accent,
  },
  checkText: {
    flex: 1,
  },
  checkTitle: {
    fontSize: UI.body,
    fontWeight: '600',
    color: GREY[700],
    lineHeight: 22,
    marginBottom: 8,
  },
  checkDesc: {
    fontSize: UI.label,
    fontWeight: '400',
    color: GREY[700],
    lineHeight: 18,
  },
});
