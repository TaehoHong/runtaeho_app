/**
 * 리그 결과 상세 화면 라우트
 * /league/result-detail
 *
 * 정책:
 * - 뒤로가기 블록 (스와이프, 하드웨어 백버튼 차단)
 * - 반드시 '확인' 버튼을 눌러야 함
 */

import { Redirect, useLocalSearchParams } from 'expo-router';
import { useLeagueResultBackGuard } from '~/features/league/hooks/useLeagueResultBackGuard';
import { LeagueResultDetailScreen } from '~/features/league/screens/leagueResultDetail/LeagueResultDetailScreen';
import { parseLeagueResult } from '~/features/league/models/parseLeagueResult';

export default function LeagueResultDetailRoute() {
  const params = useLocalSearchParams<{ resultData?: string; participantId?: string }>();
  useLeagueResultBackGuard();

  const result = parseLeagueResult(params.resultData);
  if (!result) {
    console.warn('[LEAGUE_RESULT_DETAIL] 유효하지 않은 결과, 리다이렉트');
    return <Redirect href="/(tabs)/league" />;
  }

  console.log('🏆 [LEAGUE_RESULT_DETAIL] 리그 결과 상세 화면 렌더링');

  return (
    <LeagueResultDetailScreen
      result={result}
      participantId={params.participantId ? Number(params.participantId) : undefined}
    />
  );
}
