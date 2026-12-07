import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import type { Shoe } from '~/features/shoes/models';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';
import { ShoeSnapCarousel } from '../../components/ShoeSnapCarousel';

interface ShoeChangeBottomSheetProps {
  visible: boolean;
  currentShoeId: number | null;
  selectedShoeId: number | null;
  shoes: Shoe[];
  isLoading: boolean;
  isError: boolean;
  isSaving: boolean;
  hasSaveError: boolean;
  bottomInset: number;
  onClose: () => void;
  onSelectShoe: (shoeId: number) => void;
  onSave: () => void;
  onRetry: () => void;
}

export function ShoeChangeBottomSheet({
  visible,
  currentShoeId,
  selectedShoeId,
  shoes,
  isLoading,
  isError,
  isSaving,
  hasSaveError,
  bottomInset,
  onClose,
  onSelectShoe,
  onSave,
  onRetry,
}: ShoeChangeBottomSheetProps) {
  const t = useAppTranslation();
  const mainShoeId = shoes.find((shoe) => shoe.isMain)?.id ?? null;
  const canSave = selectedShoeId !== null && selectedShoeId !== currentShoeId && !isSaving;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.sheetOverlay}>
        <TouchableOpacity
          style={styles.sheetBackdrop}
          activeOpacity={1}
          disabled={isSaving}
          onPress={onClose}
        />
        <View style={[styles.sheetContainer, { paddingBottom: Math.max(bottomInset, 16) }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View>
              <Text style={styles.sheetTitle}>{t('연결 신발 변경')}</Text>
            </View>
            <TouchableOpacity
              style={styles.sheetCloseButton}
              onPress={onClose}
              activeOpacity={0.7}
              disabled={isSaving}
              accessibilityRole="button"
              accessibilityLabel={t('닫기')}
            >
              <Ionicons name="close" size={22} color={GREY[700]} />
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <View style={styles.sheetState}>
              <ActivityIndicator size="small" color={PRIMARY[600]} />
            </View>
          ) : isError ? (
            <View style={styles.sheetState}>
              <Text style={styles.sheetStateText}>{t('신발 목록을 불러오지 못했어요.')}</Text>
              <Text accessibilityRole="button" onPress={onRetry}>
                {t('다시 시도')}
              </Text>
            </View>
          ) : shoes.length === 0 ? (
            <View style={styles.sheetState}>
              <Text style={styles.sheetStateText}>{t('선택할 수 있는 활성 신발이 없어요.')}</Text>
            </View>
          ) : (
            <ShoeSnapCarousel
              shoes={shoes}
              selectedShoeId={selectedShoeId}
              mainShoeId={mainShoeId}
              onShoeSelect={onSelectShoe}
              variant="recordDetail"
              disabled={isSaving}
            />
          )}

          {hasSaveError ? (
            <Text style={styles.sheetErrorText}>
              {t('연결 신발을 변경하지 못했어요. 다시 시도해주세요.')}
            </Text>
          ) : null}

          <TouchableOpacity
            style={[styles.sheetSaveButton, !canSave && styles.sheetSaveButtonDisabled]}
            onPress={onSave}
            activeOpacity={0.8}
            disabled={!canSave}
          >
            {isSaving ? (
              <View style={styles.sheetSavingContent}>
                <ActivityIndicator size="small" color={GREY.WHITE} />
                <Text style={styles.sheetSaveButtonText}>{t('변경 중...')}</Text>
              </View>
            ) : (
              <Text style={styles.sheetSaveButtonText}>{t('변경하기')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  sheetContainer: {
    maxHeight: '82%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: GREY.WHITE,
    paddingTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 10,
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    backgroundColor: GREY[200],
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 12,
  },
  sheetTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: GREY[900],
  },
  sheetCloseButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GREY[50],
  },
  sheetState: {
    minHeight: 228,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  sheetStateText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: GREY[600],
    textAlign: 'center',
  },
  sheetErrorText: {
    marginHorizontal: 20,
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#D92D20',
  },
  sheetSaveButton: {
    height: 52,
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY[600],
  },
  sheetSaveButtonDisabled: {
    backgroundColor: GREY[200],
  },
  sheetSavingContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetSaveButtonText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: '#102318',
  },
});
