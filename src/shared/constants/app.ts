import { t } from '~/i18n';
/**
 * 앱 공통 상수
 * 앱 전반에서 사용되는 설정값 및 정보
 */

/**
 * 앱 연락처 정보
 */
export const CONTACT = {
  /** 고객 지원 이메일 */
  EMAIL: 'runtaeho@gmail.com',
  /** 운영 시간 */
  get OPERATING_HOURS() {
    return t('평일 09:00-18:00 운영 (주말 및 공휴일 휴무)');
  },
} as const;

/**
 * 앱 정보
 */
export const APP_INFO = {
  get NAME() {
    return t('달려라 태호군');
  },
  BUNDLE_ID: 'com.hongtaeho.app',
} as const;
