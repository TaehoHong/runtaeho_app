import { useAppLanguage, useAppTranslation } from '~/i18n';
import React, { useRef, useEffect, useCallback } from 'react';
import { cardShadow, PRIMARY, GREY, UI } from '~/shared/styles';
import {
  View,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  TouchableOpacity,
} from 'react-native';
import { Text } from '~/shared/components/typography';
import { Icon } from '~/shared/components/ui/Icon';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import type { Shoe } from '~/features/shoes/models';

export interface ShoeSnapCarouselProps {
  shoes: Shoe[];
  selectedShoeId: number | null;
  mainShoeId?: number | null;
  onShoeSelect?: (shoeId: number) => void;
  variant?: 'default' | 'recordDetail';
  disabled?: boolean;
}

export const ShoeSnapCarousel: React.FC<ShoeSnapCarouselProps> = ({
  shoes,
  selectedShoeId,
  mainShoeId = null,
  onShoeSelect,
  variant = 'default',
  disabled = false,
}) => {
  useAppLanguage();
  const { width } = useWindowDimensions();
  const detail = variant === 'recordDetail';
  const inset = UI.margin;
  const cardWidth = Math.min(detail ? 215 : 282, width - 2 * inset);
  const gap = detail ? 12 : 16;
  const interval = cardWidth + gap;
  const scrollViewRef = useRef<ScrollView>(null);

  const scrollToShoe = useCallback(
    (shoeId: number, animated: boolean) => {
      const targetIndex = shoes.findIndex((shoe) => shoe.id === shoeId);
      if (targetIndex === -1) {
        return;
      }

      scrollViewRef.current?.scrollTo({
        x: targetIndex * interval,
        animated,
      });
    },
    [shoes, interval],
  );

  useEffect(() => {
    if (selectedShoeId !== null) {
      scrollToShoe(selectedShoeId, false);
    }
  }, [selectedShoeId, scrollToShoe]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (disabled) return;

      const scrollX = event.nativeEvent.contentOffset.x;
      const index = Math.round(scrollX / interval);
      if (index >= 0 && index < shoes.length) {
        const shoeId = shoes[index]?.id;
        if (shoeId !== undefined && shoeId !== selectedShoeId) {
          onShoeSelect?.(shoeId);
        }
      }
    },
    [disabled, shoes, selectedShoeId, onShoeSelect, interval],
  );

  const handleCardPress = useCallback(
    (index: number) => {
      if (disabled) return;

      const shoe = shoes[index];
      if (!shoe) {
        return;
      }

      scrollToShoe(shoe.id, true);
      onShoeSelect?.(shoe.id);
    },
    [disabled, shoes, scrollToShoe, onShoeSelect],
  );

  return (
    <ScrollView
      ref={scrollViewRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.list}
      contentContainerStyle={{
        gap,
        paddingLeft: inset,
        paddingRight: width - cardWidth - inset,
        paddingBottom: detail ? 0 : 2,
      }}
      snapToInterval={interval}
      decelerationRate="fast"
      scrollEnabled={!disabled}
      onScroll={handleScroll}
      scrollEventThrottle={16}
    >
      {shoes.map((shoe, index) => (
        <View key={shoe.id} style={{ width: cardWidth }}>
          <ShoeSelectionCard
            shoe={shoe}
            isActive={shoe.id === selectedShoeId}
            isMain={shoe.id === mainShoeId}
            onPress={() => handleCardPress(index)}
            variant={variant}
            disabled={disabled}
          />
        </View>
      ))}
    </ScrollView>
  );
};

interface ShoeSelectionCardProps {
  shoe: Shoe;
  isActive: boolean;
  isMain: boolean;
  onPress: () => void;
  variant?: ShoeSnapCarouselProps['variant'];
  disabled?: boolean;
}

const ShoeSelectionCard: React.FC<ShoeSelectionCardProps> = ({
  shoe,
  isActive,
  isMain,
  onPress,
  variant = 'default',
  disabled = false,
}) => {
  const t = useAppTranslation();
  const isRecordDetail = variant === 'recordDetail';
  const distance = RunningStatusFormat.distance(shoe.totalDistance, { fractionDigits: 1 });
  const label = [
    `${shoe.brand} ${shoe.model}`,
    ...(isMain ? [t('현재 착용')] : []),
    `${t('누적 거리 ')}${distance}`,
  ].join(', ');
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isActive, disabled }}
    >
      <View
        style={[
          styles.shoeCard,
          isRecordDetail && styles.detailCard,
          isActive && (isRecordDetail ? styles.detailActive : styles.shoeCardActive),
        ]}
      >
        <Icon name="shoe" size={isRecordDetail ? 42 : 40} />
        <View style={styles.shoeInfo}>
          <View style={styles.shoeHeader}>
            {isRecordDetail ? (
              <Text style={styles.shoeBrand}>{shoe.brand}</Text>
            ) : (
              <Text style={styles.shoeModel}>
                {shoe.brand} {shoe.model}
              </Text>
            )}
            {isMain && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{t('현재 착용')}</Text>
              </View>
            )}
          </View>
          {isRecordDetail && <Text style={styles.detailModel}>{shoe.model}</Text>}
          <Text style={[styles.shoeDistance, isRecordDetail && styles.detailDistance]}>
            {t('누적 거리 ')}
            {distance}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  list: { flexGrow: 0 },
  shoeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 74,
    ...cardShadow,
    padding: 14,
    gap: UI.gap,
    backgroundColor: GREY.WHITE,
    borderRadius: UI.radius,
    borderWidth: 2,
    borderColor: GREY[200],
  },
  detailCard: {
    minHeight: 171,
    flexDirection: 'column',
    alignItems: 'flex-start',
    boxShadow: 'none',
    padding: 14,
    gap: UI.space,
  },
  shoeCardActive: { borderColor: PRIMARY[700] },
  detailActive: { borderColor: UI.accent },
  shoeInfo: {
    flexShrink: 1,
    alignSelf: 'stretch',
    justifyContent: 'center',
    gap: 4,
  },
  shoeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  shoeBrand: {
    color: '#657067',
    fontSize: 13,
    fontWeight: '500',
  },
  badge: {
    minWidth: 58,
    minHeight: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY[50],
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 11,
    lineHeight: 16,
    color: PRIMARY[950],
    fontWeight: '500',
  },
  shoeModel: {
    fontSize: 16,
    fontWeight: '700',
    color: GREY[900],
  },
  detailModel: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    color: '#102318',
  },
  shoeDistance: {
    fontSize: UI.body,
    lineHeight: 18,
    color: '#657067',
    fontWeight: '500',
  },
  detailDistance: {
    fontSize: UI.body,
    lineHeight: 21,
  },
});
