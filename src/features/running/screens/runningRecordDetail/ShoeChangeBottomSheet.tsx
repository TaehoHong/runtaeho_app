import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import type { Shoe } from '~/features/shoes/models';
import { useAppTranslation } from '~/i18n';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { Text } from '~/shared/components/typography';
import { GREY, sheetHandleStyle, sheetStyle, UI } from '~/shared/styles';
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
  const retryList = isError && !isLoading;
  const disabled =
    isSaving ||
    isLoading ||
    (!retryList && (selectedShoeId === null || selectedShoeId === currentShoeId));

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
        <View
          style={[
            styles.sheetContainer,
            { paddingBottom: Math.max(bottomInset, UI.margin) + UI.space },
          ]}
        >
          <View style={sheetHandleStyle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{t('연결 신발 변경')}</Text>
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
              <ActivityIndicator size="small" color={UI.accent} />
            </View>
          ) : isError ? (
            <View style={styles.sheetState}>
              <Text style={styles.sheetStateText}>{t('신발 목록을 불러오지 못했어요.')}</Text>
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

          <View style={styles.sheetSaveButton}>
            <ActionButton
              label={retryList ? t('다시 시도') : t('변경하기')}
              onPress={retryList ? onRetry : onSave}
              disabled={disabled}
              busy={isSaving || isLoading}
              spinner={Boolean(isSaving)}
            />
          </View>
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
    backgroundColor: UI.backdrop,
  },
  sheetContainer: {
    maxHeight: '82%',
    ...sheetStyle,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: UI.gap,
    paddingHorizontal: UI.margin,
    marginTop: -10,
    marginBottom: 3,
  },
  sheetTitle: {
    flexShrink: 1,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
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
    minHeight: 240,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  sheetStateText: {
    fontSize: UI.body,
    lineHeight: 20,
    fontWeight: '600',
    color: GREY[600],
    textAlign: 'center',
  },
  sheetErrorText: {
    marginHorizontal: UI.margin,
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#D92D20',
  },
  sheetSaveButton: {
    marginHorizontal: UI.margin,
    marginTop: 24,
  },
});
