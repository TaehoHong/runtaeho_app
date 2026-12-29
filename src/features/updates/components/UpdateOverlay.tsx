import { DialogActions } from '~/shared/components/ui/DialogActions';
import { t, useAppLanguage } from '~/i18n';
import React, { useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '~/shared/components/typography';
import { dialogStyle, dialogTitleStyle, GREY, PRIMARY, RED, UI } from '~/shared/styles';

/**
 * UpdateOverlay에서 사용하는 상태 (업데이트 진행 중인 상태만)
 */
type UpdateOverlayStatus = 'checking' | 'downloading' | 'applying' | 'error';

interface UpdateOverlayProps {
  /** 현재 업데이트 상태 (업데이트 진행 중인 상태만) */
  status: UpdateOverlayStatus;
  /** 다운로드 진행률 (0-100) */
  progress: number;
  /** 에러 정보 */
  error: Error | null;
  /** 현재 재시도 횟수 */
  retryCount: number;
  /** 최대 재시도 횟수 */
  maxRetries: number;
  /** 재시도 콜백 */
  onRetry: () => void;
  /** 건너뛰기 콜백 */
  onSkip: () => void;
}

/**
 * 업데이트 진행 상태를 표시하는 오버레이 컴포넌트
 *
 * 로그인 화면 위에 반투명 오버레이로 표시됨
 */
export function UpdateOverlay({
  status,
  progress,
  error,
  retryCount,
  maxRetries,
  onRetry,
  onSkip,
}: UpdateOverlayProps) {
  useAppLanguage();
  // 점 애니메이션 상태
  const [dots, setDots] = useState(1);

  // 점 애니메이션: checking 상태에서 "." -> ".." -> "..." 반복
  useEffect(() => {
    if (status !== 'checking') return;
    const interval = setInterval(() => {
      setDots((prev) => (prev % 3) + 1);
    }, 500);
    return () => clearInterval(interval);
  }, [status]);

  // 상태별 메시지
  const getStatusMessage = (): string => {
    switch (status) {
      case 'checking':
        return t('업데이트 확인중{{value0}}', { value0: '.'.repeat(dots) });
      case 'downloading':
        return t('다운로드 중... {{value0}}%', { value0: Math.round(progress) });
      case 'applying':
        return t('업데이트 완료 앱을 재실행합니다.');
      case 'error':
        return t('업데이트 실패');
      default:
        return '';
    }
  };

  // 에러 상태 UI (기존 카드 모달 유지)
  if (status === 'error') {
    return (
      <View style={styles.errorOverlay}>
        <View style={styles.errorContentContainer}>
          <View style={styles.errorIcon}>
            <Text style={styles.errorIconText}>!</Text>
          </View>

          <Text style={styles.errorStatusText}>{getStatusMessage()}</Text>

          {error && (
            <Text style={styles.errorMessage} numberOfLines={2}>
              {error.message}
            </Text>
          )}

          <DialogActions
            cancel={
              retryCount >= maxRetries ? { label: t('건너뛰기'), onPress: onSkip } : undefined
            }
            confirm={{ label: t('다시 시도'), onPress: onRetry }}
          />
        </View>
      </View>
    );
  }

  // 진행 중 상태 UI (checking, downloading, applying) - 픽셀 스타일
  return (
    <View style={styles.overlay}>
      <View style={styles.contentContainer}>
        {/* 1. 프로그레스바 */}
        <View style={styles.progressContainer}>
          <View style={styles.progressBackground}>
            <View
              style={[styles.progressFill, { width: `${Math.min(100, Math.max(0, progress))}%` }]}
            />
          </View>
        </View>

        {/* 2. 상태 텍스트 (중앙 정렬) */}
        <Text style={styles.statusText}>{getStatusMessage()}</Text>

        {/* 재시도 횟수 표시 */}
        {retryCount > 0 && (
          <Text style={[styles.statusText, styles.retryText]}>
            {t('재시도 중... (')}
            {retryCount}/{maxRetries})
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // 진행 중 상태 오버레이 (투명 배경, 하단 배치)
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
    alignItems: 'center',
    zIndex: 9999,
  },

  contentContainer: {
    backgroundColor: 'transparent',
    paddingHorizontal: 24,
    paddingBottom: 80,
    alignItems: 'center',
    width: '100%',
  },

  // 픽셀 스타일 프로그레스 바
  progressContainer: {
    width: '100%',
    marginBottom: 16,
  },

  progressBackground: {
    height: 32,
    backgroundColor: '#1a4d26',
    borderRadius: 4,
    borderWidth: 4,
    borderColor: GREY.WHITE,
    overflow: 'hidden',
  },

  progressFill: {
    height: '100%',
    backgroundColor: PRIMARY[400],
  },

  // 상태 텍스트
  statusText: {
    fontSize: UI.body,
    fontFamily: 'Pretendard-SemiBold',
    color: GREY[800],
    textAlign: 'center',
  },

  // 재시도 텍스트
  retryText: {
    marginTop: 8,
  },

  errorOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: UI.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    padding: UI.margin,
    zIndex: 9999,
  },
  errorContentContainer: {
    ...dialogStyle,
    borderRadius: 16,
    alignItems: 'center',
  },
  errorStatusText: {
    ...dialogTitleStyle,
    lineHeight: 22,
    marginBottom: 10,
  },
  errorIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: RED[500],
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },

  errorIconText: {
    fontSize: 28,
    fontFamily: 'Pretendard-Bold',
    color: GREY.WHITE,
  },

  errorMessage: {
    fontSize: UI.dialogBody,
    lineHeight: 22,
    fontFamily: 'Pretendard-Regular',
    color: GREY[600],
    textAlign: 'center',
    marginBottom: 10,
  },
});
