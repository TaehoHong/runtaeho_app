import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { ShoeSnapCarousel } from '~/features/running/components/ShoeSnapCarousel';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

jest.mock('~/shared/components/ui/Icon', () => ({
  Icon: () => null,
}));

it.each(['default', 'recordDetail'] as const)(
  'selects the shoe at each %s snap position',
  (variant) => {
    const shoes = Array.from({ length: 5 }, (_, i) => ({
      id: i + 1,
      brand: 'Nike',
      model: 'Pegasus ' + (i + 1),
      totalDistance: 1200,
      isMain: i === 0,
      isEnabled: true,
    }));
    const onShoeSelect = jest.fn();
    renderWithProviders(
      <ShoeSnapCarousel
        shoes={shoes}
        selectedShoeId={1}
        mainShoeId={1}
        onShoeSelect={onShoeSelect}
        variant={variant}
      />,
    );
    const list = screen.UNSAFE_getByType(ScrollView);
    fireEvent.scroll(list, {
      nativeEvent: { contentOffset: { x: list.props.snapToInterval * 4, y: 0 } },
    });
    expect(onShoeSelect).toHaveBeenCalledWith(5);
    expect(
      screen.getByRole('button', { name: /Nike Pegasus 1, 현재 착용, 누적 거리 1.2 km/ }),
    ).toBeOnTheScreen();
  },
);

it('locks the detail carousel’s card presses and scroll selection while saving', () => {
  const shoes = [
    { id: 7, brand: 'Nike', model: 'Pegasus', totalDistance: 1200, isMain: true, isEnabled: true },
    {
      id: 8,
      brand: 'Asics',
      model: 'Novablast',
      totalDistance: 800,
      isMain: false,
      isEnabled: true,
    },
  ];
  const onShoeSelect = jest.fn();
  const view = renderWithProviders(
    <ShoeSnapCarousel
      shoes={shoes}
      selectedShoeId={7}
      onShoeSelect={onShoeSelect}
      variant="recordDetail"
      disabled
    />,
  );

  expect(
    screen.getByRole('button', { name: /Nike Pegasus/, selected: true, disabled: true }),
  ).toBeDisabled();
  expect(
    screen.getByRole('button', { name: /Asics Novablast/, selected: false, disabled: true }),
  ).toBeDisabled();
  const scrollView = screen.UNSAFE_getByType(ScrollView);
  expect(scrollView.props.scrollEnabled).toBe(false);
  fireEvent.press(screen.getByText('Novablast'));
  fireEvent.scroll(scrollView, { nativeEvent: { contentOffset: { x: 224, y: 0 } } });
  expect(onShoeSelect).not.toHaveBeenCalled();

  view.rerender(
    <ShoeSnapCarousel
      shoes={shoes}
      selectedShoeId={7}
      onShoeSelect={onShoeSelect}
      variant="recordDetail"
    />,
  );
  const novablast = screen.getByRole('button', { name: /Asics Novablast/, selected: false });
  expect(novablast).toBeEnabled();
  fireEvent.press(novablast);
  expect(onShoeSelect).toHaveBeenCalledWith(8);

  view.rerender(<ShoeSnapCarousel shoes={shoes} selectedShoeId={8} variant="recordDetail" />);
  expect(screen.getByRole('button', { name: /Asics Novablast/, selected: true })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /Nike Pegasus/, selected: false })).toBeOnTheScreen();
});
