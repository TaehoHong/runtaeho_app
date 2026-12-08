import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import type { LeagueParticipant } from '../../models/League';

const TOTAL_ANIMATION_DURATION = 1200; // 전체 애니메이션 시간 (ms) - 이동 거리와 무관하게 고정

export function useRankMovement(
  participants: LeagueParticipant[],
  previousRank: number | undefined,
  rowHeight: number,
) {
  const [isAnimating, setIsAnimating] = useState(false);
  const [displayOrder, setDisplayOrder] = useState<LeagueParticipant[]>(() => [...participants]);

  // "나" 애니메이션 값
  const myAnimatedY = useRef(new Animated.Value(0)).current;
  const myAnimatedScale = useRef(new Animated.Value(1)).current;

  const animationOperation = useRef(0);
  const displacedAnimations = useMemo(
    () => Array.from({ length: participants.length }, () => new Animated.Value(0)),
    [participants.length],
  );

  // "나" 참가자 찾기
  const myIndex = participants.findIndex((p) => p.isMe);
  const myCurrentRank = participants[myIndex]?.rank ?? 0;

  // "나"의 초기 인덱스 (애니메이션 시작 위치)
  const myInitialIndex = displayOrder.findIndex((p) => p.isMe);

  // 실제 시작 위치 (참가자 수 초과 시 마지막 위치로 제한)
  const effectiveStartRank =
    previousRank !== undefined ? Math.min(previousRank, participants.length) : myCurrentRank;

  // 이동해야 할 칸 수
  const totalSteps = effectiveStartRank - myCurrentRank;

  // 애니메이션 실행
  useEffect(() => {
    const operation = ++animationOperation.current;
    if (previousRank === undefined || myCurrentRank <= 0 || totalSteps <= 0) {
      setDisplayOrder([...participants]);
      setIsAnimating(false);
      return;
    }

    // 초기 순서 설정 (나를 previousRank 위치에 배치)
    const reordered = createInitialOrder(participants, previousRank);
    setDisplayOrder(reordered);
    setIsAnimating(true);

    // 애니메이션 값 초기화
    myAnimatedY.setValue(0);
    myAnimatedScale.setValue(1);
    displacedAnimations.forEach((anim) => anim.setValue(0));

    // 각 스텝당 시간 (전체 시간을 스텝 수로 나눔)
    const stepDuration = TOTAL_ANIMATION_DURATION / totalSteps;

    // "나"의 이동 애니메이션 (연속, 가감속 적용)
    const myMoveAnimation = Animated.timing(myAnimatedY, {
      toValue: -rowHeight * totalSteps,
      duration: TOTAL_ANIMATION_DURATION,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: true,
    });

    // 스케일 업 애니메이션 (시작할 때)
    const scaleUpAnimation = Animated.timing(myAnimatedScale, {
      toValue: 1.1,
      duration: 200,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });

    // 밀려나는 항목들의 애니메이션 (시차 적용)
    // 배열 인덱스 초과 방지를 위해 최대 개수 제한
    const maxDisplacedAnimations = Math.min(totalSteps, displacedAnimations.length);
    const displacedMoveAnimations: Animated.CompositeAnimation[] = [];
    for (let i = 0; i < maxDisplacedAnimations; i++) {
      const animValue = displacedAnimations[i];
      if (!animValue) continue;
      const delay = stepDuration * i;
      displacedMoveAnimations.push(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(animValue, {
            toValue: rowHeight,
            duration: stepDuration,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      );
    }

    // 스케일 다운 애니메이션 (끝날 때)
    const scaleDownAnimation = Animated.timing(myAnimatedScale, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });

    // 전체 애니메이션 실행
    const animation = Animated.sequence([
      Animated.parallel([scaleUpAnimation, myMoveAnimation, ...displacedMoveAnimations]),
      scaleDownAnimation,
    ]);

    animation.start(({ finished }) => {
      if (!finished || operation !== animationOperation.current) return;
      setIsAnimating(false);
      setDisplayOrder([...participants]);
    });

    // 컴포넌트 언마운트 시 애니메이션 정리
    return () => {
      animationOperation.current += 1;
      animation.stop();
    };
  }, [
    previousRank,
    myCurrentRank,
    totalSteps,
    participants,
    displacedAnimations,
    myAnimatedScale,
    rowHeight,
    myAnimatedY,
  ]);

  return {
    displayOrder,
    displacedAnimations,
    isAnimating,
    myAnimatedScale,
    myAnimatedY,
    myCurrentRank,
    myIndex,
    myInitialIndex,
    totalSteps,
  };
}

/**
 * 초기 순서 생성: "나"를 previousRank 위치에 배치
 * previousRank가 참가자 수를 초과하면 마지막 위치에 배치
 */
function createInitialOrder(
  participants: LeagueParticipant[],
  previousRank: number,
): LeagueParticipant[] {
  const myParticipant = participants.find((p) => p.isMe);
  if (!myParticipant) return [...participants];

  const others = participants.filter((p) => !p.isMe);
  const targetIndex = Math.min(previousRank - 1, participants.length - 1);

  const result: LeagueParticipant[] = [];
  let otherIndex = 0;

  for (let i = 0; i < participants.length; i++) {
    if (i === targetIndex) {
      result.push(myParticipant);
    } else {
      if (otherIndex < others.length) {
        result.push(others[otherIndex]!);
        otherIndex++;
      }
    }
  }

  return result;
}
