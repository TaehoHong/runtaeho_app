import { t, useAppLanguage } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useState, useCallback, useRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { useAuth } from '~/features/auth/hooks/useAuth';
import { Text, NativeTextInput as TextInput } from '~/shared/components/typography';
import { getPlatformFontStyle } from '~/shared/components/typography/fontUtils';
import { useMediaPicker } from '~/shared/hooks';
import { GREY, PRIMARY, RED, UI, headerTitleStyle } from '~/shared/styles';
import { useUserStore } from '~/stores/user/userStore';
import { useProfileImageSource } from '../hooks/useProfileImageSource';
import { buildFullImageUrl } from '../models/UserDataDto';
import { userService } from '../api/userApi';

/**
 * 프로필 편집 화면
 * 닉네임과 프로필 이미지 수정
 */
export const ProfileEditScreen: React.FC = () => {
  useAppLanguage();
  const { fontScale } = useWindowDimensions();
  const isLargeText = fontScale > 1.3;
  const router = useRouter();
  const captureLifetime = useScreenLifetime();
  const { user: currentUser, refreshUserData } = useAuth();

  const [nickname, setNickname] = useState(currentUser?.nickname || '');
  const [validateNickname, setValidateNickname] = useState(false);
  const nicknameChanged = nickname.trim() !== currentUser?.nickname;
  const invalidNickname = nicknameChanged && nickname.trim().length < 2;
  const nicknameError = validateNickname && invalidNickname;
  const [selectedImage, setSelectedImage] = useState<ImagePickerAsset | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const savingRef = useRef(false);

  const imageSource = useProfileImageSource(selectedImage?.uri ?? currentUser?.profileImageURL);

  /**
   * useMediaPicker 훅 사용 (SPOT 원칙)
   * - 1:1 비율 (프로필 이미지)
   * - 0.8 품질
   * - 성공 시 selectedImage 상태 업데이트
   */
  const { pickMedia } = useMediaPicker({
    defaultOptions: {
      aspect: [1, 1],
      quality: 0.8,
      allowsEditing: true,
    },
    messages: {
      cameraRequest: t('프로필 사진 촬영을 위해 카메라 권한이 필요합니다.'),
      cameraDenied: t('카메라 권한이 거부되었습니다. 설정에서 권한을 허용해주세요.'),
      galleryRequest: t('프로필 사진 선택을 위해 갤러리 권한이 필요합니다.'),
      galleryDenied: t('갤러리 권한이 거부되었습니다. 설정에서 권한을 허용해주세요.'),
    },
    onSuccess: (result) => {
      if (result.asset) {
        setSelectedImage(result.asset);
      }
    },
  });

  /**
   * 이미지 선택 옵션 표시
   */
  const handleImagePress = useCallback(() => {
    pickMedia();
  }, [pickMedia]);

  /**
   * 변경 사항 저장
   */
  const handleSave = async () => {
    if (savingRef.current) return;
    const imageChanged = selectedImage !== null;

    if (!nicknameChanged && !imageChanged) {
      router.back();
      return;
    }

    // 닉네임 유효성 검사
    if (invalidNickname) {
      setValidateNickname(true);
      return;
    }

    const isScreenCurrent = captureLifetime();
    const session = getSessionSnapshot();
    const isCurrent = () => isScreenCurrent() && isSessionCurrent(session);
    savingRef.current = true;
    setIsLoading(true);
    try {
      const updateParams: Parameters<typeof userService.updateProfile>[0] = {};

      if (nicknameChanged) {
        updateParams.nickname = nickname.trim();
      }

      if (selectedImage) {
        updateParams.profileImage = {
          uri: selectedImage.uri,
          type: selectedImage.mimeType || 'image/jpeg',
          name: selectedImage.fileName || `profile_${Date.now()}.jpg`,
        };
      }

      const saved = await userService.updateProfile(updateParams, session);
      if (!isSessionCurrent(session) || saved.id !== session.userId) return;
      const profileImageURL = buildFullImageUrl(saved.profileImageUrl);
      useUserStore.getState().updateProfile({
        nickname: saved.nickname,
        ...(profileImageURL && { profileImageURL }),
      });

      // 사용자 정보 새로고침
      await refreshUserData();

      if (!isCurrent()) return;
      Alert.alert(t('완료'), t('프로필이 수정되었습니다.'), [
        {
          text: t('확인'),
          onPress: () => {
            if (isCurrent()) router.back();
          },
        },
      ]);
    } catch (error) {
      if (!isCurrent()) return;
      console.error('프로필 수정 실패:', error);
      Alert.alert(t('오류'), t('프로필 수정에 실패했습니다. 다시 시도해주세요.'));
    } finally {
      savingRef.current = false;
      setIsLoading(false);
    }
  };

  /**
   * 뒤로가기 (변경사항 확인)
   */
  const handleBack = () => {
    if (savingRef.current) {
      router.back();
      return;
    }

    const isScreenCurrent = captureLifetime();
    const session = getSessionSnapshot();
    const imageChanged = selectedImage !== null;

    if (nicknameChanged || imageChanged) {
      Alert.alert(t('변경 사항 취소'), t('수정된 내용이 저장되지 않습니다. 나가시겠습니까?'), [
        { text: t('계속 편집'), style: 'cancel' },
        {
          text: t('나가기'),
          style: 'destructive',
          onPress: () => {
            if (isScreenCurrent() && isSessionCurrent(session)) router.back();
          },
        },
      ]);
    } else {
      router.back();
    }
  };

  const title = (
    <Text
      style={styles.headerTitle}
      numberOfLines={2}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
      lineBreakStrategyIOS="standard"
    >
      {t('프로필 편집')}
    </Text>
  );

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        {/* 헤더 */}
        <View style={styles.header}>
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={handleBack} style={styles.headerButton}>
              <Ionicons name="close" size={24} color={GREY[900]} />
            </TouchableOpacity>
            {!isLargeText && title}
            <TouchableOpacity onPress={handleSave} style={styles.headerButton} disabled={isLoading}>
              {isLoading ? (
                <ActivityIndicator size="small" color={PRIMARY[500]} />
              ) : (
                <Text style={styles.saveButtonText}>{t('저장')}</Text>
              )}
            </TouchableOpacity>
          </View>
          {isLargeText && title}
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          {/* 프로필 이미지 */}
          <TouchableOpacity
            style={styles.imageContainer}
            onPress={handleImagePress}
            disabled={isLoading}
          >
            <Image source={imageSource} style={styles.profileImage} contentFit="cover" />
            <View style={styles.cameraIconContainer}>
              <Ionicons name="camera" size={16} color={GREY.WHITE} />
            </View>
          </TouchableOpacity>

          {/* 닉네임 입력 */}
          <View style={styles.inputSection}>
            <Text style={styles.inputLabel}>{t('닉네임')}</Text>
            <TextInput
              style={[
                styles.textInput,
                getPlatformFontStyle(styles.textInput),
                nicknameError && styles.invalidInput,
              ]}
              value={nickname}
              onChangeText={setNickname}
              placeholder={t('닉네임을 입력하세요')}
              placeholderTextColor={GREY[400]}
              maxLength={20}
              autoCorrect={false}
              editable={!isLoading}
            />
            <View style={styles.inputFeedback}>
              {nicknameError && (
                <Text
                  style={styles.inputError}
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                >
                  {t('닉네임은 2자 이상이어야 합니다.')}
                </Text>
              )}
              <Text style={styles.charCount}>{nickname.length}/20</Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: UI.background,
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    minHeight: UI.headerHeight,
    justifyContent: 'center',
    gap: UI.space,
    paddingHorizontal: UI.padding,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: UI.space,
  },
  headerButton: {
    padding: 4,
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    ...headerTitleStyle,
    flexShrink: 1,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Pretendard',
    color: PRIMARY[950],
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    alignItems: 'center',
    paddingTop: UI.gap,
    paddingHorizontal: UI.margin,
  },
  imageContainer: {
    position: 'relative',
    marginBottom: UI.gap,
  },
  profileImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: GREY[100],
  },
  cameraIconContainer: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: GREY[700],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: GREY.WHITE,
  },
  inputSection: {
    width: '100%',
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: UI.label,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'Pretendard',
    color: GREY[700],
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1,
    borderColor: GREY[200],
    borderRadius: UI.radius,
    paddingHorizontal: 16,
    minHeight: UI.height,
    paddingVertical: UI.space,
    fontSize: UI.body,
    fontFamily: 'Pretendard',
    color: GREY[900],
    backgroundColor: GREY.WHITE,
  },
  invalidInput: {
    borderColor: RED[600],
  },
  inputFeedback: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'baseline',
    marginTop: UI.space,
    gap: UI.space,
  },
  inputError: {
    flex: 1,
    fontSize: UI.label,
    fontFamily: 'Pretendard',
    color: RED[600],
  },
  charCount: {
    fontSize: UI.label,
    fontFamily: 'Pretendard',
    color: GREY[700],
    textAlign: 'right',
  },
});
