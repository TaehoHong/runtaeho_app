import React from 'react';
import { render } from '@testing-library/react-native';
import { CharacterPlaceholder, type CharacterPlaceholderVariant } from '../CharacterPlaceholder';

describe('CharacterPlaceholder loading feedback', () => {
  it('uses the body label below the running character', () => {
    const { getByText } = render(<CharacterPlaceholder variant="running" />);
    expect(getByText('캐릭터 로딩 중')).toHaveStyle({
      fontSize: 14,
      lineHeight: 17,
      color: '#606060',
    });
  });

  it.each<CharacterPlaceholderVariant>(['running', 'avatar', 'league'])(
    'announces the busy character state for %s without exposing decorative elements',
    (variant) => {
      const { getByRole, queryAllByRole } = render(<CharacterPlaceholder variant={variant} />);

      expect(getByRole('progressbar', { name: '캐릭터 로딩 중' })).toHaveAccessibilityState({
        busy: true,
      });
      expect(queryAllByRole('image')).toHaveLength(0);
    },
  );
});
