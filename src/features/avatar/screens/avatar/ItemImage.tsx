import React, { useId } from 'react';
import { Image, type ImageSourcePropType, StyleSheet } from 'react-native';
import Svg, { Defs, Filter, FeColorMatrix, Image as SvgImage } from 'react-native-svg';

export function ItemImage({ source, gray }: { source: ImageSourcePropType; gray: boolean }) {
  const id = 'gray' + useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!gray) return <Image source={source} style={styles.image} />;
  return (
    <Svg width="76%" height="76%" viewBox="0 0 100 100">
      <Defs>
        <Filter id={id}>
          <FeColorMatrix type="saturate" values="0" />
        </Filter>
      </Defs>
      <SvgImage href={source} width={100} height={100} filter={'url(#' + id + ')'} />
    </Svg>
  );
}
const styles = StyleSheet.create({ image: { width: '76%', height: '76%', resizeMode: 'contain' } });
