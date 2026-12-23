import React from 'react';
import { render } from '@testing-library/react-native';
import { CharacterPlaceholder } from '../CharacterPlaceholder';

describe('CharacterPlaceholder loading feedback', () => {
  it('announces the busy character state for running without exposing decorative elements', () => {
    const { getByRole, queryAllByRole } = render(<CharacterPlaceholder variant="running" />);

    expect(getByRole('progressbar', { name: '캐릭터 로딩 중' })).toHaveAccessibilityState({
      busy: true,
    });
    expect(queryAllByRole('image')).toHaveLength(0);
  });
});
