import { screen } from '@testing-library/react-native';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { getRiverScale } from '~/features/character/skia/sproutSprites';
import { LeagueResultStatus, LeagueTierType, type LeagueResult } from '../../../models/League';
import { LeagueResultDetailScreen } from '../LeagueResultDetailScreen';
import { resultSceneLayout } from '../resultSceneLayout';

jest.mock('../LeagueResultCharacterView', () => ({ LeagueResultCharacterView: () => null }));

const result: LeagueResult = {
  previousTier: LeagueTierType.GOLD,
  currentTier: LeagueTierType.PLATINUM,
  resultStatus: LeagueResultStatus.PROMOTED,
  finalRank: 3,
  totalParticipants: 32,
  totalDistance: 52300,
  rewardPoints: 500,
  participants: [],
};

it('lets the track and character behind the result screen show through', () => {
  renderWithProviders(<LeagueResultDetailScreen result={result} />);
  expect(screen.getByTestId('league-result-detail')).toHaveStyle({
    backgroundColor: 'transparent',
  });
});

it('keeps rank and distance available without a leaderboard and only awards positive promotion points', () => {
  const view = renderWithProviders(<LeagueResultDetailScreen result={result} />);
  expect(screen.getByLabelText('최종 순위 3위 / 32명, 총 거리 52.30 km')).toBeOnTheScreen();
  expect(screen.getByText('+500 P')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '확인' })).toBeEnabled();

  view.rerender(<LeagueResultDetailScreen result={{ ...result, rewardPoints: 0 }} />);
  expect(screen.queryByText('승격 보상 포인트')).toBeNull();
  view.rerender(
    <LeagueResultDetailScreen
      result={{ ...result, resultStatus: LeagueResultStatus.MAINTAINED, finalRank: 13 }}
    />,
  );
  expect(screen.queryByText('승격 보상 포인트')).toBeNull();
  expect(screen.getByLabelText('최종 순위 13위 / 32명, 총 거리 52.30 km')).toBeOnTheScreen();
});

it.each([
  [320, 568, 20],
  [375, 812, 44],
  [393, 852, 59],
  [430, 932, 59],
])(
  'keeps the board and jump inside the visible track at %d × %d with top inset %d',
  (width, height, top) => {
    const layout = resultSceneLayout(width, height, top);
    const { cameraWidth, cameraHeight, bottomCrop, boardScale, boardTop, sceneHeight } = layout;
    const unit = getRiverScale(cameraWidth, cameraHeight);
    const bottom = sceneHeight + bottomCrop;
    expect(bottom - 64 * unit).toBeGreaterThanOrEqual(top);
    expect(bottom - 12 * unit).toBeLessThan(sceneHeight);
    expect(boardTop).toBeGreaterThanOrEqual(top);
    expect(boardTop + 207 * boardScale).toBeLessThanOrEqual(sceneHeight);
    expect(170 * boardScale).toBeLessThanOrEqual(cameraWidth / 2 - 16 * unit);
    expect(cameraWidth / 2 + 16 * unit).toBeLessThanOrEqual(width);
  },
);
