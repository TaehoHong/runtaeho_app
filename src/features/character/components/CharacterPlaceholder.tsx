import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { GREY, PRIMARY } from '~/shared/styles';

export type CharacterPlaceholderVariant = 'running' | 'avatar' | 'league';

interface CharacterPlaceholderProps {
  variant: CharacterPlaceholderVariant;
}

const CharacterSilhouette: React.FC<{ size?: number; color?: string }> = ({
  size = 80,
  color = GREY[300],
}) => {
  const headSize = size * 0.35;
  const bodyWidth = size * 0.5;
  const bodyHeight = size * 0.5;

  return (
    <View style={[silhouetteStyles.container, { width: size, height: size }]}>
      <View
        style={[
          silhouetteStyles.head,
          {
            width: headSize,
            height: headSize,
            borderRadius: headSize / 2,
            backgroundColor: color,
          },
        ]}
      />
      <View
        style={[
          silhouetteStyles.body,
          {
            width: bodyWidth,
            height: bodyHeight,
            borderRadius: bodyWidth / 2,
            backgroundColor: color,
            marginTop: -size * 0.05,
          },
        ]}
      />
    </View>
  );
};

export const CharacterPlaceholder: React.FC<CharacterPlaceholderProps> = ({ variant }) => {
  const backgroundColor = variant === 'avatar' ? GREY.WHITE : GREY[100];
  const showText = variant === 'running';
  const showSpinner = variant === 'league';

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <View style={styles.content}>
        <CharacterSilhouette
          size={variant === 'avatar' ? 100 : 80}
          color={GREY[300]}
        />

        {showText && (
          <Text style={styles.loadingText}>캐릭터 로딩 중</Text>
        )}

        {showSpinner && (
          <ActivityIndicator
            size="small"
            color={PRIMARY[600]}
            style={styles.spinner}
          />
        )}
      </View>
    </View>
  );
};

const silhouetteStyles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  head: {},
  body: {},
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 14,
    fontFamily: 'Pretendard-Medium',
    fontWeight: '500',
    color: GREY[500],
  },
  spinner: {
    marginTop: 12,
  },
});

export default CharacterPlaceholder;
