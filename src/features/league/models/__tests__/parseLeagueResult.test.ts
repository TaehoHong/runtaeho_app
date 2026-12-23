import { LeagueResultStatus, LeagueTierType } from '../League';
import { parseLeagueResult } from '../parseLeagueResult';

const result = {
  previousTier: LeagueTierType.CHALLENGER,
  currentTier: LeagueTierType.GOLD,
  resultStatus: LeagueResultStatus.REBIRTH,
  finalRank: 0,
  totalParticipants: 0,
  totalDistance: 0,
  rewardPoints: 200,
  participants: [{ id: 1, rank: 0, distance: 0, nickname: null, profileImageUrl: null, isMe: true, isBot: false }],
};

describe('parseLeagueResult', () => {
  it('accepts a cross-tier result with nullable rewards and profile fields', () => {
    const input = { ...result, rewardPoints: null, extraServerField: true };
    expect(parseLeagueResult(JSON.stringify(input))).toEqual(input);
  });

  it.each(['{', 'null', [JSON.stringify(result)]])('rejects malformed or ambiguous route parameters: %p', (parameter) => {
    expect(parseLeagueResult(parameter)).toBeNull();
  });

  it.each([
    ['unknown previous tier', { ...result, previousTier: 'UNKNOWN' }],
    ['null current tier', { ...result, currentTier: null }],
    ['unknown status', { ...result, resultStatus: 'UNKNOWN' }],
    ['non-numeric rank', { ...result, finalRank: '0' }],
    ['missing reward', { ...result, rewardPoints: undefined }],
    ['null participant', { ...result, participants: [null] }],
    ['non-boolean isMe', { ...result, participants: [{ ...result.participants[0], isMe: 'true' }] }],
    ['non-string nickname', { ...result, participants: [{ ...result.participants[0], nickname: 1 }] }],
  ] as const)('rejects a result with %s', (_case, input) => {
    expect(parseLeagueResult(JSON.stringify(input))).toBeNull();
  });

  it('rejects a nonfinite number parsed from valid JSON', () => {
    expect(parseLeagueResult(JSON.stringify(result).replace('"totalDistance":0', '"totalDistance":1e400'))).toBeNull();
  });
});
