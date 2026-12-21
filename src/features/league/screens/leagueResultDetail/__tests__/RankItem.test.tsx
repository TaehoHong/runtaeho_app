import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Image } from 'expo-image';
import { RankItem } from '../RankItem';

const mockRenderAvatar = jest.fn();
jest.mock('~/features/character/skia/avatarImages', () => ({
  renderAvatarThumbnail: (...args: unknown[]) => mockRenderAvatar(...args),
}));

const participant = {
  id: 1, rank: 1, nickname: 'Runner', distance: 1200, isMe: false, isBot: false,
  profileImageUrl: 'https://example.invalid/profile.png',
};
const avatar = { hairColor: '#ffffff', equippedItems: [] };
const imageSource = () => screen.UNSAFE_getByType(Image).props.source;

beforeEach(() => { mockRenderAvatar.mockReset(); });

it('keeps the newest outfit in the result row when a previous thumbnail finishes late', async () => {
  let finishOld!: (uri: string) => void;
  mockRenderAvatar.mockImplementationOnce(() => new Promise<string>(resolve => { finishOld = resolve; }))
    .mockResolvedValueOnce('data:image/png;base64,new');
  const view = render(<RankItem participant={{ ...participant, avatar }} resultRow />);
  await waitFor(() => expect(mockRenderAvatar).toHaveBeenCalledWith(avatar));
  view.rerender(<RankItem participant={{ ...participant, avatar: { ...avatar, hairColor: null } }} resultRow />);
  await waitFor(() => expect(imageSource()).toEqual({ uri: 'data:image/png;base64,new' }));
  await act(async () => finishOld('data:image/png;base64,old'));
  expect(imageSource()).toEqual({ uri: 'data:image/png;base64,new' });
  view.rerender(<RankItem participant={participant} resultRow />);
  expect(imageSource()).toEqual({ uri: participant.profileImageUrl });
});

it('preserves profile fallbacks for unsupported outfits and older responses', async () => {
  mockRenderAvatar.mockRejectedValue(new Error('unsupported sprite'));
  const view = render(<RankItem participant={{ ...participant, avatar }} />);
  await waitFor(() => expect(mockRenderAvatar).toHaveBeenCalledTimes(1));
  expect(imageSource()).toEqual({ uri: participant.profileImageUrl });
  view.rerender(<RankItem participant={{ ...participant, isBot: true, avatar: null, profileImageUrl: null }} />);
  expect(imageSource()).toEqual(require('assets/images/default-profile-image.png'));
  view.rerender(<RankItem participant={participant} />);
  expect(imageSource()).toEqual({ uri: participant.profileImageUrl });
  expect(mockRenderAvatar).toHaveBeenCalledTimes(1);
});

it.each([false, true])('renders a bot outfit supplied by the server (result row %s)', async (resultRow) => {
  mockRenderAvatar.mockResolvedValue('data:image/png;base64,bot');
  render(<RankItem participant={{ ...participant, isBot: true, avatar, profileImageUrl: null }} resultRow={resultRow} />);
  await waitFor(() => expect(imageSource()).toEqual({ uri: 'data:image/png;base64,bot' }));
});
