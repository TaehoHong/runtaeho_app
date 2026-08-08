import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { GlobalJsCharacterHost } from './GlobalJsCharacterHost';

type MockCharacterViewport = {
  owner: 'running' | 'share' | 'avatar' | 'league';
  frame: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  borderRadius?: number;
};

type MockCharacterViewportState = {
  activeViewport: MockCharacterViewport | null;
  setRenderedViewport: jest.Mock;
};

let mockCharacterViewportState: MockCharacterViewportState;
const mockSpumSkiaCharacterSurface = jest.fn();

jest.mock('~/features/character/viewport/characterViewportStore', () => {
  const useCharacterViewportStore = Object.assign(
    (selector: (state: MockCharacterViewportState) => unknown) =>
      selector(mockCharacterViewportState),
    {
      getState: () => mockCharacterViewportState,
    }
  );

  return { useCharacterViewportStore };
});

jest.mock('./SpumUnityCharacterSurface', () => ({
  SpumUnityCharacterSurface: (props: unknown) => {
    const React = require('react');
    const { View } = require('react-native');
    mockSpumSkiaCharacterSurface(props);
    return React.createElement(View, {
      testID: 'mock-spum-skia-character-surface',
    });
  },
}));

describe('GlobalJsCharacterHost', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCharacterViewportState = {
      activeViewport: null,
      setRenderedViewport: jest.fn(),
    };
  });

  it('does not mount the JS surface before a viewport is published', () => {
    render(<GlobalJsCharacterHost />);

    expect(screen.queryByTestId('global-js-character-host-overlay')).toBeNull();
    expect(screen.queryByTestId('global-js-character-host-viewport')).toBeNull();
    expect(screen.queryByTestId('mock-spum-skia-character-surface')).toBeNull();
  });

  it('exposes stable identifiers for device JS host verification', async () => {
    mockCharacterViewportState.activeViewport = {
      owner: 'share',
      frame: { x: 16, y: 90, width: 328, height: 410 },
      borderRadius: 12,
    };

    render(<GlobalJsCharacterHost />);

    const overlay = await screen.findByTestId('global-js-character-host-overlay');
    const viewport = await screen.findByTestId('global-js-character-host-viewport');

    expect(overlay.props.nativeID).toBe('global-js-character-host-overlay');
    expect(viewport.props.nativeID).toBe('global-js-character-host-viewport-share');
    expect(viewport.props.collapsable).toBe(false);
    expect(screen.getByTestId('mock-spum-skia-character-surface')).toBeTruthy();
    await waitFor(() => {
      expect(mockSpumSkiaCharacterSurface).toHaveBeenCalledWith(
        expect.objectContaining({
          width: expect.any(Number),
          height: expect.any(Number),
        })
      );
    });
  });
});
