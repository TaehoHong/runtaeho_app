import { Card } from '~/shared/components/ui/Card';
import { SupportHeader } from '../components/SupportHeader';
import { useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { CONTACT } from '~/shared/constants';
import { UI, GREY, PRIMARY } from '~/shared/styles';

export const InquiryDoneScreen: React.FC = () => {
  const t = useAppTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ trackingNo?: string | string[] }>();
  const trackingNo = Array.isArray(params.trackingNo) ? params.trackingNo[0] : params.trackingNo;

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.container}>
      <SupportHeader title={t('문의 완료')} />

      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <View style={styles.confirmation}>
            <View style={styles.iconBox}>
              <Ionicons name="checkmark" size={24} color={PRIMARY[950]} />
            </View>
            <View style={styles.message}>
              <Text style={styles.title}>{t('문의가 접수됐어요')}</Text>
              <Text style={styles.desc}>{t('답변은 입력한 이메일로 안내드릴게요.')}</Text>
              <Text style={[styles.desc, styles.hours]}>{CONTACT.OPERATING_HOURS}</Text>
            </View>
          </View>

          <View style={styles.noBox}>
            <Text style={styles.noLabel}>{t('접수번호')}</Text>
            <Text style={styles.noValue}>{trackingNo ?? '-'}</Text>
          </View>
        </Card>
      </ScrollView>

      <View style={styles.footer}>
        <ActionButton
          label={t('고객센터로 돌아가기')}
          onPress={() => router.replace('/user/customer-service')}
        />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  content: {
    paddingHorizontal: UI.margin,
    paddingTop: 16,
  },

  confirmation: { flexDirection: 'row', gap: UI.gap },
  message: { flex: 1 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY[50],
  },
  title: {
    fontSize: UI.title,
    fontWeight: '700',
    color: GREY[900],
    marginBottom: UI.space,
  },
  desc: {
    fontSize: UI.body,
    fontWeight: '400',
    color: GREY[700],
    lineHeight: 19,
  },
  hours: { fontSize: UI.label },
  noBox: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: GREY[100],
    paddingTop: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 20,
    rowGap: 6,
  },
  noLabel: {
    fontSize: UI.label,
    fontWeight: '500',
    color: GREY[700],
  },
  noValue: {
    fontSize: UI.body,
    fontWeight: '700',
    color: GREY[900],
  },
  footer: { paddingHorizontal: UI.margin, paddingVertical: 12 },
});
