import { DialogPanel, DialogScrollBody } from '~/shared/components/ui/DialogPanel';
import { useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { dialogTitleStyle, GREY, PRIMARY, UI } from '~/shared/styles';

type HealthPermissionModalProps = {
  visible: boolean;
  onRequestPermission: () => void;
};

export const HealthPermissionModal: React.FC<HealthPermissionModalProps> = ({
  visible,
  onRequestPermission,
}) => {
  const t = useAppTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => undefined}
    >
      <DialogPanel radius={20} insets={insets} style={styles.card}>
        <DialogScrollBody
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          bounces={false}
        >
          <View style={styles.iconBox}>
            <Ionicons name="fitness-outline" size={22} color={UI.accent} />
          </View>
          <Text style={styles.title}>
            {Platform.OS === 'ios' ? t('Apple 건강 연동') : t('Health Connect 연동')}
          </Text>
          <Text style={styles.message} lineBreakStrategyIOS="hangul-word">
            {t('러닝 기록을 가져와 기록과 통계에 표시합니다.')}
          </Text>
        </DialogScrollBody>
        <ActionButton label={t('계속')} onPress={onRequestPermission} />
      </DialogPanel>
    </Modal>
  );
};

const styles = StyleSheet.create({
  card: {
    maxHeight: '100%',
  },
  body: {
    width: '100%',
  },
  bodyContent: {
    alignItems: 'center',
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY[50],
    marginBottom: 16,
  },
  title: {
    ...dialogTitleStyle,
    lineHeight: 22,
    marginBottom: 10,
  },
  message: {
    fontSize: UI.dialogBody,
    fontWeight: '400',
    fontFamily: 'Pretendard',
    color: GREY[700],
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 20,
  },
});
