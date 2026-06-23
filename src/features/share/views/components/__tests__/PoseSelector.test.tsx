import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { PoseSelector } from '../PoseSelector';
import { POSE_OPTIONS } from '../../../constants/shareOptions';

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) =>
    callback(...args),
}));

jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    __esModule: true,
    default: {
      View,
    },
    useAnimatedStyle: (updater: () => object) => updater(),
    useSharedValue: <T,>(value: T) => React.useRef({ value }).current,
  };
});

jest.mock('react-native-gesture-handler', () => {
  const React = require('react');
  const { View } = require('react-native');

  const createGesture = () => ({
    enabled: jest.fn().mockReturnThis(),
    onEnd: jest.fn().mockReturnThis(),
    onStart: jest.fn().mockReturnThis(),
    onUpdate: jest.fn().mockReturnThis(),
  });

  return {
    GestureDetector: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(View, null, children),
    Gesture: {
      Pan: jest.fn(createGesture),
      Race: jest.fn((...gestures: unknown[]) => ({ gestures })),
      Tap: jest.fn(createGesture),
    },
  };
});

jest.mock('expo-linear-gradient', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    LinearGradient: ({
      children,
      ...props
    }: {
      children?: React.ReactNode;
      [key: string]: unknown;
    }) => React.createElement(View, props, children),
  };
});

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { Text } = require('react-native');

  return {
    Ionicons: ({ name }: { name: string }) =>
      React.createElement(Text, null, name),
  };
});

describe('PoseSelector', () => {
  it('exposes stable native identifiers for every required pose and the timeline slider', () => {
    render(
      <PoseSelector
        selectedPose={POSE_OPTIONS[0]!}
        onSelect={jest.fn()}
        sliderValue={0.35}
        onSliderChange={jest.fn()}
      />
    );

    for (const option of POSE_OPTIONS) {
      const poseButton = screen.getByTestId(`share-pose-option-${option.trigger}`);
      expect(poseButton.props.nativeID).toBe(`share-pose-option-${option.trigger}`);
    }

    expect(screen.getByTestId('share-pose-timeline-slider').props.nativeID)
      .toBe('share-pose-timeline-slider');
  });

  it('updates the normalized timeline through accessibility actions', () => {
    const onSliderChange = jest.fn();

    render(
      <PoseSelector
        selectedPose={POSE_OPTIONS[0]!}
        onSelect={jest.fn()}
        sliderValue={0.35}
        onSliderChange={onSliderChange}
      />
    );

    screen.getByTestId('share-pose-timeline-slider').props.onAccessibilityAction({
      nativeEvent: { actionName: 'increment' },
    });

    expect(onSliderChange.mock.calls[0]?.[0]).toBeCloseTo(0.45);
  });
});
