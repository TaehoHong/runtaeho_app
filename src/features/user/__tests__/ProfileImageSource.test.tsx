import React from 'react';
import { Image } from 'expo-image';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { renderAvatarThumbnail } from '~/features/character/skia/avatarImages';
import { createUser } from '../models/User';
import { MyInfoScreen } from '../screens/MyInfoScreen';
import { ProfileEditScreen } from '../screens/ProfileEditScreen';

jest.mock('~/features/character/skia/avatarImages', () => ({ renderAvatarThumbnail: jest.fn() }));
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => false }));
jest.mock('~/features/ads/AdBanner', () => ({ AdBanner: () => null }));
jest.mock('~/shared/components/ui', () => ({ Icon: () => null }));
jest.mock('~/shared/hooks', () => ({
  useMediaPicker: ({ onSuccess }: { onSuccess: (result: unknown) => void }) => ({
    pickMedia: () => onSuccess({ asset: { uri: 'file:///picked.jpg' } }),
  }),
}));

const shirt = {
  id: 3,
  itemType: { id: 2, name: '상의' },
  name: 'New_Cloth_10',
  unityFilePath: 'Cloth/',
  filePath: '',
  point: 0,
};
const user = createUser({ id: 7, nickname: 'QA' });
const source = () => screen.UNSAFE_getByType(Image).props.source;
const thumbnail = jest.mocked(renderAvatarThumbnail);

beforeEach(() => {
  useUserStore.setState({ currentUser: user, equippedItems: { 2: shirt }, hairColor: '#000000' });
  thumbnail
    .mockReset()
    .mockImplementation(async ({ equippedItems, hairColor }) =>
      [equippedItems[0]?.itemTypeId, equippedItems[0]?.name, hairColor].join('/'),
    );
});

it.each([MyInfoScreen, ProfileEditScreen])(
  'updates %p after saving clothes or dye',
  async (Screen) => {
    renderWithProviders(<Screen />);
    await waitFor(() => expect(source()).toEqual({ uri: '2/New_Cloth_10/#000000' }));
    await act(async () => {
      useUserStore.getState().setEquippedItems({ 2: { ...shirt, id: 4, name: 'New_Cloth_02' } });
    });
    await waitFor(() => expect(source()).toEqual({ uri: '2/New_Cloth_02/#000000' }));
    await act(async () => {
      useUserStore.getState().setHairColor('#8B4513');
    });
    await waitFor(() => expect(source()).toEqual({ uri: '2/New_Cloth_02/#8B4513' }));
  },
);

it('prioritizes the saved photo and then the new photo picked in the editor', () => {
  const profileImageURL = 'https://example.invalid/profile.jpg';
  useUserStore.setState({ currentUser: { ...user, profileImageURL } });
  const view = renderWithProviders(<MyInfoScreen />);
  expect(source()).toEqual({ uri: profileImageURL });
  view.unmount();
  renderWithProviders(<ProfileEditScreen />);
  expect(source()).toEqual({ uri: profileImageURL });
  fireEvent.press(screen.UNSAFE_getByType(Image));
  expect(source()).toEqual({ uri: 'file:///picked.jpg' });
});

it('ignores a delayed thumbnail from the previous account', async () => {
  let finish!: (uri: string) => void;
  thumbnail.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  renderWithProviders(<MyInfoScreen />);
  await act(async () => {
    useUserStore.setState({
      currentUser: createUser({ id: 8, nickname: 'Runner' }),
      equippedItems: { 2: { ...shirt, id: 4, name: 'New_Cloth_02' } },
    });
  });
  await waitFor(() => expect(source()).toEqual({ uri: '2/New_Cloth_02/#000000' }));
  await act(async () => finish('previous-account'));
  expect(source()).toEqual({ uri: '2/New_Cloth_02/#000000' });
});

it('uses the bundled image when rendering the saved outfit fails', async () => {
  thumbnail.mockRejectedValueOnce(new Error('unsupported outfit'));
  renderWithProviders(<ProfileEditScreen />);
  await waitFor(() => expect(thumbnail).toHaveBeenCalled());
  expect(source()).toEqual(require('assets/images/default-profile-image.png'));
});
