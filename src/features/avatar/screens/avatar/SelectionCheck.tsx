import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GREY, PRIMARY } from '~/shared/styles';

export const SelectionCheck = ({ inset = false }: { inset?: boolean }) => (
  <View
    style={[styles.check, inset ? styles.inset : styles.corner]}
    pointerEvents="none"
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
  >
    <Text style={styles.text} allowFontScaling={false}>
      ✓
    </Text>
  </View>
);

const styles = StyleSheet.create({
  inset: { top: 4, right: 2 },
  corner: { bottom: -4, right: -4 },
  check: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: PRIMARY[500],
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    color: GREY.WHITE,
    fontSize: 10,
    fontWeight: 'bold',
  },
});
