import { ScreenHeader } from '~/shared/components/ui/ScreenHeader';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { GREY, UI } from '~/shared/styles';
import { TermsWebContent } from '../../components/TermsWebContent';

interface TermsDetailModalProps {
  url: string;
  title: string;
  onClose: () => void;
}

export const TermsDetailModal: React.FC<TermsDetailModalProps> = ({ url, title, onClose }) => {
  const t = useAppTranslation();
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <ScreenHeader
          title={title}
          titleProps={{ numberOfLines: 1 }}
          right={
            <TouchableOpacity
              onPress={onClose}
              style={styles.headerButton}
              accessibilityRole="button"
              accessibilityLabel={t('닫기')}
            >
              <Ionicons name="close" size={24} color={GREY[900]} />
            </TouchableOpacity>
          }
        />
        <TermsWebContent key={url} url={url} />
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: UI.background,
  },
  headerButton: {
    width: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
});
