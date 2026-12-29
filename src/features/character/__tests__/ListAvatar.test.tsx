import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { RankItem } from '~/features/league/screens/leagueResultDetail/RankItem';
import { RunnerAvatar } from '~/features/follow/components/FollowControls';
import { useAvatarThumbnail } from '../skia/useAvatarThumbnail';

jest.mock('../skia/useAvatarThumbnail', () => ({ useAvatarThumbnail: jest.fn() }));

const runner = { id: 1, nickname: 'Runner', avatar: { hairColor: null, equippedItems: [] } };
const participant = {
  ...runner,
  rank: 1,
  distance: 1200,
  isMe: false,
  isBot: false,
  profileImageUrl: 'https://example.invalid/user.png',
};

function transform() {
  return StyleSheet.flatten(screen.UNSAFE_getByType(Image).props.style).transform;
}

it('uses one fixed framing for rankings and friend rows, regardless of outfit', () => {
  jest.mocked(useAvatarThumbnail).mockReturnValue('outfit-a');
  render(<RankItem participant={participant} />);
  const framing = transform();
  expect(framing).toEqual([{ translateY: '-8.7890625%' }, { scale: 1.25 }]);
  jest.mocked(useAvatarThumbnail).mockReturnValue('outfit-b');
  const view = render(<RunnerAvatar runner={runner} />);
  expect(transform()).toEqual(framing);
  view.rerender(<RunnerAvatar runner={runner} size={58} />);
  expect(transform()).toBeUndefined();
});

it('leaves profile photos and placeholder images unscaled', () => {
  jest.mocked(useAvatarThumbnail).mockReturnValue(null);
  render(<RankItem participant={participant} />);
  expect(transform()).toBeUndefined();
  render(<RunnerAvatar runner={runner} />);
  expect(transform()).toBeUndefined();
});

it.each(['friend', 'ranking'])('isolates the %s thumbnail from late placeholder loads', (row) => {
  const renderRow = () =>
    row === 'friend' ? <RunnerAvatar runner={runner} /> : <RankItem participant={participant} />;
  jest.mocked(useAvatarThumbnail).mockReturnValue(null);
  const view = render(renderRow());
  const initial = screen.UNSAFE_getByType(Image);

  jest.mocked(useAvatarThumbnail).mockReturnValue('outfit-a');
  view.rerender(renderRow());
  const loaded = screen.UNSAFE_getByType(Image);
  expect(loaded).not.toBe(initial);
  expect(loaded.props.source).toEqual({ uri: 'outfit-a' });
});
