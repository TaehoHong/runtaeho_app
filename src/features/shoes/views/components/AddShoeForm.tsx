import { useAppTranslation } from '~/i18n';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { Text } from '~/shared/components/typography';
import { PRIMARY, GREY, RED } from '~/shared/styles';
import { ShoeFormField } from '../../components/ShoeFormField';
import { ShoeFormLayout } from '../../components/ShoeFormLayout';
import { createAddShoeDto, validateShoe, type ShoeValidationErrorKey } from '../../models/Shoe';
import {
  isShoeTargetDistanceInputValid,
  shoeTargetDistanceInputToMeters,
} from '../../models/shoeTargetDistanceInput';
import { useAddShoe } from '../../services/shoeQueries';

type AddShoeErrorKey = ShoeValidationErrorKey | '신발 추가에 실패했습니다. 다시 시도해주세요.';

/**
 * 신발 추가 모달 화면
 */
interface AddShoeFormProps {
  entry: 'route' | 'list';
  onClose?: (() => void) | undefined;
  onSuccess?: (() => void) | undefined;
}

export function AddShoeForm({ entry, onClose, onSuccess }: AddShoeFormProps) {
  const t = useAppTranslation();
  const captureLifetime = useScreenLifetime();
  const { mutateAsync: addShoe, isPending: isAddingShoe } = useAddShoe();
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const handleTargetDistanceChange = (text: string) => {
    if (submittingRef.current || isAddingShoe) return;
    setTargetDistance(text);
  };

  // Form State
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [targetDistance, setTargetDistance] = useState('');
  const [errorKeys, setErrorKeys] = useState<AddShoeErrorKey[]>([]);

  const isTargetDistanceValid = isShoeTargetDistanceInputValid(targetDistance);
  const targetDistanceError =
    entry === 'list' && targetDistance !== '' && !isTargetDistanceValid
      ? t('목표 거리는 숫자로만 입력이 가능해요.')
      : undefined;

  // Form Validation
  const isFormValid = brand.trim().length > 0 && model.trim().length > 0 && isTargetDistanceValid;

  // Submit Handler
  const handleSubmit = async () => {
    if (!isFormValid || isAddingShoe || submittingRef.current) return;
    const isScreenCurrent = captureLifetime();
    const session = getSessionSnapshot();
    const isCurrent = () => isScreenCurrent() && isSessionCurrent(session);
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      setErrorKeys([]);

      const targetDistanceMeters = shoeTargetDistanceInputToMeters(targetDistance);
      if (entry === 'route') {
        const validation = validateShoe({ brand, model, targetDistance: targetDistanceMeters });
        if (!validation.isValid) {
          setErrorKeys(validation.errorKeys);
          return;
        }
      }

      // Add Shoe
      await addShoe(
        createAddShoeDto(brand.trim(), model.trim(), targetDistanceMeters, entry === 'route'),
      );
      if (!isCurrent()) return;
      onSuccess?.();
      onClose?.();
    } catch {
      if (!isCurrent()) return;
      console.error('[AddShoeForm] 신발 추가 실패');
      if (entry === 'route') {
        setErrorKeys(['신발 추가에 실패했습니다. 다시 시도해주세요.']);
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <ShoeFormLayout title={t('신발 추가')} onClose={onClose}>
      {/* 브랜드 입력 */}
      <ShoeFormField
        label={t('브랜드')}
        value={brand}
        onChangeText={(text) => {
          if (!submittingRef.current && !isAddingShoe) setBrand(text);
        }}
        editable={!isSubmitting && !isAddingShoe}
      />

      {/* 모델명 입력 */}
      <ShoeFormField
        label={t('모델명')}
        value={model}
        onChangeText={(text) => {
          if (!submittingRef.current && !isAddingShoe) setModel(text);
        }}
        editable={!isSubmitting && !isAddingShoe}
      />

      {/* 목표 거리 입력 */}
      <ShoeFormField
        label={t('목표 거리 (km)')}
        value={targetDistance}
        onChangeText={handleTargetDistanceChange}
        editable={!isSubmitting && !isAddingShoe}
        error={targetDistanceError}
        keyboardType="numeric"
      />

      {/* Error Messages */}
      {errorKeys.length > 0 && (
        <View style={styles.errorContainer}>
          {errorKeys.map((errorKey) => (
            <Text key={errorKey} style={styles.errorText}>
              {t(errorKey)}
            </Text>
          ))}
        </View>
      )}

      {/* 저장 버튼 */}
      <TouchableOpacity
        style={[styles.submitButton, !isFormValid && styles.submitButtonDisabled]}
        onPress={handleSubmit}
        accessibilityRole="button"
        accessibilityLabel={t('신발 저장하기')}
        accessibilityState={{ busy: isAddingShoe || isSubmitting }}
        disabled={!isFormValid || isAddingShoe || isSubmitting}
        activeOpacity={entry === 'route' ? 0.7 : undefined}
      >
        {entry === 'route' && (isAddingShoe || isSubmitting) ? (
          <ActivityIndicator color={GREY.WHITE} />
        ) : (
          <Text style={styles.submitButtonText}>{t('신발 저장하기')}</Text>
        )}
      </TouchableOpacity>
    </ShoeFormLayout>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    gap: 4,
    marginTop: 4,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '400',
    color: RED[400],
    fontFamily: 'Pretendard',
    lineHeight: 16,
  },

  // ===== 저장 버튼 =====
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
