import { useAppLanguage, useAppTranslation } from '~/i18n';
import React, { useRef, useEffect, useCallback } from 'react';
import { PRIMARY, GREY } from '~/shared/styles';
import {
  View,
  StyleSheet,
  ScrollView,
  Dimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  TouchableOpacity,
} from 'react-native';
import { Text } from '~/shared/components/typography';
import { Icon } from '~/shared/components/ui/Icon';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import type { Shoe } from '~/features/shoes/models';

const { width: screenWidth } = Dimensions.get('window');
const CARD_WIDTH = 204; // 204 (content) + 4 (borderWidth 2px * 2)
const CARD_GAP = 20;
const INTERVAL = CARD_WIDTH + CARD_GAP;
const BUCKET = INTERVAL; // each item occupies a fixed bucket
const bucketSidePadding = Math.round((screenWidth - BUCKET) / 2);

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
  const scrollViewRef = useRef<ScrollView>(null);

  const scrollToShoe = useCallback(
    (shoeId: number, animated: boolean) => {
      const targetIndex = shoes.findIndex((shoe) => shoe.id === shoeId);
      if (targetIndex === -1) {
        return;
      }

      scrollViewRef.current?.scrollTo({
        x: targetIndex * BUCKET,
        animated,
      });
    },
    [shoes],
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
      const index = Math.round(scrollX / BUCKET);
      if (index >= 0 && index < shoes.length) {
        const shoeId = shoes[index]?.id;
        if (shoeId !== undefined && shoeId !== selectedShoeId) {
          onShoeSelect?.(shoeId);
        }
      }
    },
    [disabled, shoes, selectedShoeId, onShoeSelect],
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
      contentContainerStyle={[{ paddingHorizontal: bucketSidePadding }]}
      snapToInterval={INTERVAL}
      decelerationRate="fast"
      scrollEnabled={!disabled}
      onScroll={handleScroll}
      scrollEventThrottle={16}
    >
      {shoes.map((shoe, index) => (
        <View key={shoe.id} style={styles.itemContainer}>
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
      <View style={[styles.shoeCard, isActive && styles.shoeCardActive]}>
        {/* 신발 이미지 */}
        {/* <View style={styles.verticalGuide}/> */}
        <View style={[styles.shoeImageContainer, isRecordDetail && styles.detailImageContainer]}>
          <Icon name="shoe" size={64} />
          {!isRecordDetail && <Text style={styles.shoeImageText}>{t('Image Coming Soon')}</Text>}
        </View>

        {/* 신발 정보 */}
        <View style={styles.shoeInfo}>
          {/* 브랜드명과 "현재 착용" 배지 */}
          <View style={styles.shoeHeader}>
            <Text style={[styles.shoeBrand, isRecordDetail && styles.detailSecondary]}>
              {shoe.brand}
            </Text>
            {isMain && (
              <View style={[styles.badge, isRecordDetail && styles.detailBadge]}>
                <Text style={[styles.badgeText, isRecordDetail && styles.detailBadgeText]}>
                  {t('현재 착용')}
                </Text>
              </View>
            )}
          </View>

          {/* 모델명 */}
          <Text style={styles.shoeModel}>{shoe.model}</Text>

          {/* 누적 거리 (meters → km 변환) */}
          <Text style={[styles.shoeDistance, isRecordDetail && styles.detailSecondary]}>
            {t('누적 거리 ')}
            {distance}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  detailImageContainer: {
    height: 126,
  },
  detailSecondary: {
    fontSize: 12,
    lineHeight: 18,
    color: '#657067',
    fontWeight: '500',
  },
  detailBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  detailBadgeText: {
    fontSize: 11,
    lineHeight: 16,
    color: PRIMARY[950],
  },
  itemContainer: {
    width: INTERVAL,
    alignItems: 'center',
  },
  shoeCard: {
    width: CARD_WIDTH,
    backgroundColor: GREY.WHITE,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  shoeCardActive: {
    borderColor: PRIMARY[700],
  },
  shoeImageContainer: {
    height: 113,
    margin: 12,
    backgroundColor: GREY[50],
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  shoeImageText: {
    fontSize: 13,
    color: GREY[700],
    fontWeight: '400',
    fontFamily: 'Cafe24Proup',
  },
  shoeInfo: {
    padding: 12,
    gap: 4,
  },
  shoeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 2,
  },
  shoeBrand: {
    fontSize: 10,
    color: GREY[500],
    fontWeight: '600',
  },
  badge: {
    backgroundColor: PRIMARY[50],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 24,
  },
  badgeText: {
    fontSize: 8,
    color: PRIMARY[800],
    fontWeight: '500',
  },
  shoeModel: {
    fontSize: 14,
    fontWeight: '600',
    color: GREY[900],
    marginBottom: 4,
  },
  shoeDistance: {
    fontSize: 10,
    color: GREY[300],
    fontWeight: '500',
  },
  verticalGuide: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 1,
    backgroundColor: 'blue',
    opacity: 0.3,
    zIndex: 9999,
  },
});
