export type InquiryType = 'GENERAL' | 'ERROR';

export interface InquiryRequest {
  type: InquiryType;
  title: string;
  content: string;
  replyEmail: string;
  appVersion?: string;
  buildNumber?: string;
  deviceModel?: string;
  osName?: string;
  osVersion?: string;
  errorCode?: string;
  screenName?: string;
}

export interface InquiryResponse {
  trackingNo: string;
}

export function validateInquiry(content: string, replyEmail: string, title?: string): string {
  if (title !== undefined) {
    if (!title.trim()) return '제목을 입력해주세요.';
    if (title.trim().length > 254) return '제목은 254자 이내로 입력해주세요.';
  }
  if (!content.trim()) return '문의 내용을 입력해주세요.';
  const email = replyEmail.trim();
  if (email.length > 254) return '회신 이메일은 254자 이내로 입력해주세요.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return '답변 받을 이메일을 확인해주세요.';
  return '';
}
