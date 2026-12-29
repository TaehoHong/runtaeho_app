import type { ReactNode } from 'react';
import { ScrollView, View, type ViewProps, type ViewStyle } from 'react-native';
import { sheetHandleStyle, sheetStyle, UI } from '~/shared/styles';

interface BottomSheetPanelProps extends Pick<
  ViewProps,
  'accessibilityViewIsModal' | 'onAccessibilityEscape'
> {
  children: ReactNode;
  maxHeight?: ViewStyle['maxHeight'];
  minHeight?: number;
  bottomInset?: number;
  padded?: boolean;
  centered?: boolean;
  spaciousHandle?: boolean;
  // 손잡이도 본문과 함께 스크롤하는 시트에서만 사용한다.
  scroll?: {
    padded?: boolean;
    bottomInset?: number;
    keyboardShouldPersistTaps?: 'handled';
  };
}

export function sheetBottomPadding(bottomInset: number) {
  return Math.max(bottomInset, UI.margin) + UI.space;
}

export function BottomSheetPanel({
  children,
  maxHeight,
  minHeight,
  bottomInset,
  padded,
  centered,
  spaciousHandle,
  scroll,
  accessibilityViewIsModal,
  onAccessibilityEscape,
}: BottomSheetPanelProps) {
  const content = (
    <>
      <View style={[sheetHandleStyle, spaciousHandle && { marginBottom: UI.margin }]} />
      {children}
    </>
  );

  return (
    <View
      style={[
        sheetStyle,
        { maxHeight, minHeight },
        padded && { paddingHorizontal: UI.margin },
        centered && { alignItems: 'center' },
        bottomInset != null && {
          paddingBottom: sheetBottomPadding(bottomInset),
        },
      ]}
      accessibilityViewIsModal={accessibilityViewIsModal}
      onAccessibilityEscape={onAccessibilityEscape}
    >
      {scroll ? (
        <ScrollView
          bounces={false}
          keyboardShouldPersistTaps={scroll.keyboardShouldPersistTaps}
          contentContainerStyle={[
            scroll.padded && { paddingHorizontal: UI.margin },
            scroll.bottomInset != null && {
              paddingBottom: sheetBottomPadding(scroll.bottomInset),
            },
          ]}
        >
          {content}
        </ScrollView>
      ) : (
        content
      )}
    </View>
  );
}
