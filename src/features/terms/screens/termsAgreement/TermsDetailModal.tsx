import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, UI, headerTitleStyle } from '~/shared/styles';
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
        <View style={styles.header}>
          <View style={styles.headerButton} />
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          <TouchableOpacity
            onPress={onClose}
            style={styles.headerButton}
            accessibilityRole="button"
            accessibilityLabel={t('닫기')}
          >
            <Ionicons name="close" size={24} color={GREY[900]} />
          </TouchableOpacity>
        </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: UI.padding,
    minHeight: UI.headerHeight,
    backgroundColor: UI.background,
  },
  headerButton: {
    width: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    ...headerTitleStyle,
    flexShrink: 1,
  },
});
