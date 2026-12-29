import { Platform, StyleSheet, type TextStyle } from 'react-native';

/**
 * fontWeight 값에 따라 적절한 Pretendard 폰트 패밀리를 반환합니다.
 */
export const getFontFamily = (fontWeight?: TextStyle['fontWeight']): string => {
  if (!fontWeight) {
    return 'Pretendard-Regular';
  }

  switch (fontWeight) {
    case '100':
    case 100:
      return 'Pretendard-Thin';
    case '200':
    case 200:
      return 'Pretendard-ExtraLight';
    case '300':
    case 300:
      return 'Pretendard-Light';
    case '400':
    case 400:
    case 'normal':
      return 'Pretendard-Regular';
    case '500':
    case 500:
      return 'Pretendard-Medium';
    case '600':
    case 600:
      return 'Pretendard-SemiBold';
    case '700':
    case 700:
    case 'bold':
      return 'Pretendard-Bold';
    case '800':
    case 800:
      return 'Pretendard-ExtraBold';
    case '900':
    case 900:
      return 'Pretendard-Black';
    default:
      return 'Pretendard-Regular';
  }
};

/** 개별 폰트 파일에 굵기를 다시 지정하면 iOS에서 다른 굵기도 Black으로 표시됩니다. */
export const getPlatformFontStyle = ({
  fontFamily,
  fontWeight,
}: TextStyle): TextStyle | undefined => {
  if (
    (Platform.OS === 'ios' || Platform.OS === 'android') &&
    fontFamily?.startsWith('Pretendard-')
  ) {
    return { fontFamily, fontWeight: 'normal' };
  }

  if (Platform.OS !== 'android') {
    return undefined;
  }

  if (fontFamily === 'Pretendard') {
    return { fontFamily: getFontFamily(fontWeight), fontWeight: 'normal' };
  }

  if (fontFamily === 'Cafe24PROUP' || fontFamily === 'Cafe24Proup') {
    return { fontFamily: 'Cafe24PROUP', fontWeight: 'normal' };
  }

  return undefined;
};

/** 숫자는 두 OS에서 같은 Pretendard 굵기 파일을 사용합니다. */
export const getNumberFontStyle = (
  fontWeight: TextStyle['fontWeight'] = 'normal',
): { fontFamily: string; fontWeight: NonNullable<TextStyle['fontWeight']> } => {
  const fontFamily = getFontFamily(fontWeight);
  return {
    fontFamily,
    fontWeight: getPlatformFontStyle({ fontFamily, fontWeight })?.fontWeight ?? fontWeight,
  };
};

/**
 * 공통 폰트 스타일 정의
 */
export const fontStyles = StyleSheet.create({
  default: {
    fontFamily: 'Pretendard-Regular',
  },
  thin: {
    fontFamily: 'Pretendard-Thin',
  },
  extraLight: {
    fontFamily: 'Pretendard-ExtraLight',
  },
  light: {
    fontFamily: 'Pretendard-Light',
  },
  regular: {
    fontFamily: 'Pretendard-Regular',
  },
  medium: {
    fontFamily: 'Pretendard-Medium',
  },
  semiBold: {
    fontFamily: 'Pretendard-SemiBold',
  },
  bold: {
    fontFamily: 'Pretendard-Bold',
  },
  extraBold: {
    fontFamily: 'Pretendard-ExtraBold',
  },
  black: {
    fontFamily: 'Pretendard-Black',
  },
});
