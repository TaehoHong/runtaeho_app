import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { CharacterPlaceholder, type CharacterPlaceholderVariant } from './CharacterPlaceholder';

interface CharacterLoadingStateProps {
  isLoading: boolean;
  variant: CharacterPlaceholderVariant;
  minDisplayTime?: number;
  fadeDuration?: number;
  children: React.ReactNode;
}

export const CharacterLoadingState: React.FC<CharacterLoadingStateProps> = ({
  isLoading,
  variant,
  minDisplayTime = 300,
  fadeDuration = 250,
  children,
}) => {
  const [showPlaceholder, setShowPlaceholder] = useState(isLoading);
  const [loadingStartTime, setLoadingStartTime] = useState<number | null>(
    isLoading ? Date.now() : null,
  );
  const placeholderOpacity = useSharedValue(isLoading ? 1 : 0);
  const contentOpacity = useSharedValue(isLoading ? 0 : 1);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isLoading) {
      return;
    }

    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }

    setLoadingStartTime(Date.now());
    setShowPlaceholder(true);
    placeholderOpacity.value = 1;
    contentOpacity.value = 0;
  }, [contentOpacity, isLoading, placeholderOpacity]);

  useEffect(() => {
    if (isLoading) {
      return;
    }

    const startTransition = () => {
      placeholderOpacity.value = withTiming(0, {
        duration: fadeDuration,
        easing: Easing.out(Easing.ease),
      });

      contentOpacity.value = withTiming(
        1,
        {
          duration: fadeDuration,
          easing: Easing.out(Easing.ease),
        },
        (finished) => {
          if (finished) {
            scheduleOnRN(setShowPlaceholder, false);
          }
        },
      );
    };

    if (loadingStartTime === null) {
      startTransition();
      return;
    }

    const elapsed = Date.now() - loadingStartTime;
    const remainingTime = Math.max(0, minDisplayTime - elapsed);

    if (remainingTime > 0) {
      transitionTimerRef.current = setTimeout(() => {
        transitionTimerRef.current = null;
        startTransition();
      }, remainingTime);
    } else {
      startTransition();
    }

    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
    };
  }, [
    contentOpacity,
    fadeDuration,
    isLoading,
    loadingStartTime,
    minDisplayTime,
    placeholderOpacity,
  ]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const placeholderAnimatedStyle = useAnimatedStyle(() => ({
    opacity: placeholderOpacity.value,
  }));

  const contentAnimatedStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
  }));

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.contentContainer, contentAnimatedStyle]}>
        {children}
      </Animated.View>

      {showPlaceholder && (
        <Animated.View style={[styles.placeholderContainer, placeholderAnimatedStyle]}>
          <CharacterPlaceholder variant={variant} />
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  contentContainer: {
    flex: 1,
  },
  placeholderContainer: {
    ...StyleSheet.absoluteFill,
  },
});

export default CharacterLoadingState;
