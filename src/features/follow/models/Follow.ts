import type { AvatarAppearance } from '~/features/character/skia/avatarImages';

export const FOLLOW_LISTS = ['following', 'followers'] as const;
export type FollowList = (typeof FOLLOW_LISTS)[number];

export interface FollowProfile {
  code: string;
  sharing: boolean;
  followingCount: number;
  followerCount: number;
}

export interface RunnerSummary {
  id: number;
  nickname: string;
  avatar: AvatarAppearance | null;
}

export interface RunnerLookup extends RunnerSummary {
  following: boolean;
}

export interface FriendRankingEntry extends RunnerSummary {
  distance: number;
  rank: number;
  me: boolean;
}

export interface FriendRankingResponse {
  startDate: string;
  endDate: string;
  followingCount: number;
  entries: FriendRankingEntry[];
}
