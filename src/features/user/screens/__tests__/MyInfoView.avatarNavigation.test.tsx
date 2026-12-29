import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { MyInfoScreen } from '~/features/user/screens/MyInfoScreen';
import { routerMock } from '~/test-utils/mocks/native';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }));
jest.mock('~/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      nickname: '러너',
      profileImageURL: null,
    },
    totalPoint: 1200,
  }),
}));

jest.mock('~/features/point/screens/PointHistoryScreen', () => ({
  PointHistoryScreen: () => null,
}));

jest.mock('~/features/shoes/screens/shoesList/ShoesListScreen', () => ({
  ShoesListScreen: () => null,
}));

jest.mock('~/shared/components/ui', () => ({
  Icon: () => null,
}));

describe('MyInfoView avatar navigation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('groups the point balance in thousands alongside its unit', () => {
    renderWithProviders(<MyInfoScreen />);

    expect(screen.getByText('1,200 P')).toBeVisible();
  });

  it('opens the avatar editor through the user avatar route instead of an RN modal', () => {
    renderWithProviders(<MyInfoScreen />);

    fireEvent.press(screen.getByText('아바타'));

    expect(routerMock.push).toHaveBeenCalledTimes(1);
    expect(routerMock.push).toHaveBeenCalledWith('/user/avatar');
  });
});
