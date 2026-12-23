import React from 'react';
import { screen } from '@testing-library/react-native';
import type { Item } from '~/features/avatar/models/Item';
import { AvatarItemCard } from '~/features/avatar/screens/avatar/ItemCard';
import { Icon } from '~/shared/components/ui';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

function createItem(id: number): Item {
  return {
    id,
    itemType: {
      id: 1,
      name: '머리',
    },
    name: `New_Hair_${id}`,
    unityFilePath: `Assets/05.Resource/Hair/New_Hair_${id}.png`,
    filePath: `/assets/items/Hair/New_Hair_${id}.png`,
    point: 100,
    createdAt: new Date().toISOString(),
    isOwned: false,
  };
}

describe('AvatarItemCard layout', () => {
  it('shows a coin price tag until the item is owned, including during preview', () => {
    const item = { ...createItem(1), point: 1000 };
    const props = { hairColor: '#000000', isSelected: true, onPress: jest.fn() };
    const { rerender } = renderWithProviders(
      <AvatarItemCard item={item} {...props} />
    );
    expect(screen.getByRole('button', { name: 'New_Hair_1, 1,000 P', selected: true })).toBeTruthy();
    expect(screen.UNSAFE_getByType(Icon).props.name).toBe('point');

    rerender(<AvatarItemCard item={{ ...item, isOwned: true }} {...props} />);
    expect(screen.getByRole('button', { name: 'New_Hair_1, 보유', selected: true })).toBeTruthy();
    expect(screen.UNSAFE_queryByType(Icon)).toBeNull();
  });

  it('shows a free label for an unowned zero-price item', () => {
    renderWithProviders(
      <AvatarItemCard item={{ ...createItem(1), point: 0 }} hairColor="#000000" isSelected={false} onPress={jest.fn()} />
    );
    expect(screen.getByText('무료')).toBeTruthy();
    expect(screen.UNSAFE_queryByType(Icon)).toBeNull();
  });
});
