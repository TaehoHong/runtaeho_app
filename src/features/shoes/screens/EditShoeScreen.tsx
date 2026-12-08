import { useAppTranslation } from '~/i18n';
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';
import { ShoeFormField } from '../components/ShoeFormField';
import { ShoeFormLayout } from '../components/ShoeFormLayout';
import { createPatchShoeDto, type ShoeViewModel } from '../models/Shoe';
import { usePatchShoe } from '../queries/shoeQueries';
import {
  isShoeTargetDistanceInputValid,
  shoeTargetDistanceInputToMeters,
} from '../models/shoeTargetDistanceInput';

/**
 * 신발 수정 화면
 * Figma: #4_마이페이지_내 신발_신발수정하기
 */
interface EditShoeViewProps {
  shoe: ShoeViewModel;
  onClose?: () => void;
  onSuccess?: () => void;
}

export const EditShoeScreen: React.FC<EditShoeViewProps> = ({ shoe, onClose, onSuccess }) => {
  const t = useAppTranslation();
  const captureLifetime = useScreenLifetime();
  const { mutateAsync: patchShoe } = usePatchShoe();
  const [brand, setBrand] = useState(shoe.brand);
  const [model, setModel] = useState(shoe.model);
  const originalTargetDistance = shoe.targetDistance ? String(shoe.targetDistance / 1000) : '';
  const [targetDistance, setTargetDistance] = useState(originalTargetDistance);
  const [hasEditedTargetDistance, setHasEditedTargetDistance] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasChanges =
    brand !== shoe.brand || model !== shoe.model || targetDistance !== originalTargetDistance;

  // 브랜드 입력 처리
  const handleBrandChange = (text: string) => {
    if (isSubmitting) return;
    setBrand(text);
  };

  // 모델명 입력 처리
  const handleModelChange = (text: string) => {
    if (isSubmitting) return;
    setModel(text);
  };

  // 목표 거리 입력 처리
  const handleTargetDistanceChange = (text: string) => {
    if (isSubmitting) return;
    setTargetDistance(text);
    setHasEditedTargetDistance(true);
  };

  const isTargetDistanceValid = isShoeTargetDistanceInputValid(targetDistance);
  const targetDistanceError =
    hasEditedTargetDistance && targetDistance !== '' && !isTargetDistanceValid
      ? t('목표 거리는 숫자로만 입력이 가능해요.')
      : undefined;

  const isFormValid =
    brand.trim().length > 0 && model.trim().length > 0 && isTargetDistanceValid && hasChanges;

  // 신발 수정 처리
  const handleSubmit = async () => {
    if (!isFormValid || isSubmitting) return;

    const isScreenCurrent = captureLifetime();
    const session = getSessionSnapshot();
    const isCurrent = () => isScreenCurrent() && isSessionCurrent(session);
    try {
      setIsSubmitting(true);
      const dto = createPatchShoeDto(shoe.id, {
        brand: brand.trim(),
        model: model.trim(),
        targetDistance: shoeTargetDistanceInputToMeters(targetDistance),
      });

      await patchShoe(dto);
      console.log('✅ [EditShoeView] 신발 수정 완료');

      // 성공 콜백 호출
      if (!isCurrent()) return;
      onSuccess?.();
      onClose?.();
    } catch (error) {
      console.error('❌ [EditShoeView] 신발 수정 실패:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaProvider>
      <ShoeFormLayout title={t('신발 수정')} onClose={onClose}>
        {/* 브랜드 입력 */}
        <ShoeFormField
          label={t('브랜드')}
          placeholder={t('신발의 브랜드를 입력해주세요.')}
          value={brand}
          onChangeText={handleBrandChange}
          editable={!isSubmitting}
        />

        {/* 모델명 입력 */}
        <ShoeFormField
          label={t('모델명')}
          placeholder={t('신발의 모델명을 입력해주세요.')}
          value={model}
          onChangeText={handleModelChange}
          editable={!isSubmitting}
        />

        {/* 목표 거리 입력 */}
        <ShoeFormField
          label={t('목표 거리 (km)')}
          placeholder={t('목표 거리를 입력해주세요.')}
          value={targetDistance}
          onChangeText={handleTargetDistanceChange}
          editable={!isSubmitting}
          keyboardType="numeric"
          error={targetDistanceError}
        />

        {/* 수정 버튼 */}
        <TouchableOpacity
          style={[styles.submitButton, !isFormValid && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          accessibilityRole="button"
          accessibilityState={{ busy: isSubmitting }}
          disabled={!isFormValid || isSubmitting}
        >
          <Text style={styles.submitButtonText}>{t('신발 수정하기')}</Text>
        </TouchableOpacity>
      </ShoeFormLayout>
    </SafeAreaProvider>
  );
};

const styles = StyleSheet.create({
  // ===== 수정 버튼 =====
  submitButton: {
    minHeight: 56,
    paddingVertical: 16,
    backgroundColor: PRIMARY[600],
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },
  submitButtonDisabled: {
    backgroundColor: GREY[200],
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: GREY.WHITE,
    fontFamily: 'Pretendard',
    lineHeight: 24,
  },
});
