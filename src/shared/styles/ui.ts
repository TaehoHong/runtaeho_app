import type { TextStyle, ViewStyle } from 'react-native';
import { GREY, PRIMARY } from './colors';

export const UI = {
  accent: PRIMARY[500],
  background: GREY[50],
  radius: 8,
  margin: 20,
  padding: 16,
  gap: 16,
  space: 8,
  height: 48,
  title: 16,
  body: 14,
  label: 12,
  headerHeight: 56,
  dialogWidth: 324,
  dialogBody: 16,
  backdrop: 'rgba(0, 0, 0, 0.5)',
} as const;

export const cardShadow = {
  boxShadow: `0px 2px 0px ${GREY[100]}`,
} satisfies ViewStyle;

export const cardSurface = {
  ...cardShadow,
  backgroundColor: GREY.WHITE,
  borderRadius: UI.radius,
} satisfies ViewStyle;

export const cardStyle = {
  ...cardSurface,
  padding: UI.padding,
} satisfies ViewStyle;

// 가운데 팝업의 기존 모서리 반경은 각 화면에서 유지한다.
export const dialogStyle = {
  width: '100%',
  maxWidth: UI.dialogWidth,
  backgroundColor: GREY.WHITE,
  padding: UI.margin,
} satisfies ViewStyle;

export const sheetStyle = {
  backgroundColor: GREY.WHITE,
  borderTopLeftRadius: UI.radius,
  borderTopRightRadius: UI.radius,
  boxShadow: '0px -4px 14px rgba(0, 0, 0, 0.12)',
} satisfies ViewStyle;

export const sheetHandleStyle = {
  width: 42,
  height: 4,
  borderRadius: 2,
  backgroundColor: GREY[200],
  alignSelf: 'center',
  marginTop: 10,
  marginBottom: 15,
} satisfies ViewStyle;

export const dialogTitleStyle = {
  fontSize: 18,
  lineHeight: 26,
  fontWeight: '700',
  color: GREY[900],
  textAlign: 'center',
} satisfies TextStyle;

export const headerTitleStyle = {
  fontSize: UI.title,
  lineHeight: 24,
  fontWeight: '600',
  color: GREY[900],
  textAlign: 'center',
} satisfies TextStyle;

export const menuRowStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  minHeight: UI.height,
  paddingVertical: UI.space,
} satisfies ViewStyle;

export const menuLabelStyle = {
  fontSize: UI.body,
  fontWeight: '500',
  fontFamily: 'Pretendard',
  color: GREY[800],
} satisfies TextStyle;
