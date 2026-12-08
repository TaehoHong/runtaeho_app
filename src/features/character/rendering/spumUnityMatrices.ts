/**
 * 유니티 충실 합성 — 프리팹 본 계층을 2×3 아핀 행렬로 합성한다.
 * (docs/unity-composition-spec.md §3)
 *
 * 기존 spumRenderList의 (position, scale, rotation) 분해 합성은 미러(음수
 * 스케일)·비균일 스케일·전단을 표현하지 못한다 (명세 §7 G2·G3). 이 모듈은
 * 유니티와 동일하게 노드마다 M = M_parent · T(localPosition) · R(localEulerZ)
 * · S(localScale)를 행렬로 합성해 정보 손실이 없다. 기존 경로는 수정하지
 * 않는다 — 새 렌더 어댑터(renderCharacterUnity)만 이 모듈을 소비한다.
 */

import type {
  EvaluatedSpumAnimationPose,
  EvaluatedSpumNodePose,
} from '../animation/spumAnimationEvaluator';
import type { SpumPrefabNodeForRender, SpumPrefabForRender } from './spumRenderList';

/** 2×3 아핀: x' = a·x + c·y + e, y' = b·x + d·y + f (열벡터 규약) */
export interface Mat2x3 {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export const IDENTITY: Mat2x3 = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

export const multiplyMat = (left: Mat2x3, right: Mat2x3): Mat2x3 => ({
  a: left.a * right.a + left.c * right.b,
  b: left.b * right.a + left.d * right.b,
  c: left.a * right.c + left.c * right.d,
  d: left.b * right.c + left.d * right.d,
  e: left.a * right.e + left.c * right.f + left.e,
  f: left.b * right.e + left.d * right.f + left.f,
});

/** 유니티 로컬 TRS → 행렬. 회전은 z축(도), 반시계 양수 (y-up 좌표계) */
export const trsMat = (
  position: { x: number; y: number },
  rotationDegrees: number,
  scale: { x: number; y: number },
): Mat2x3 => {
  const radians = (rotationDegrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    a: cos * scale.x,
    b: sin * scale.x,
    c: -sin * scale.y,
    d: cos * scale.y,
    e: position.x,
    f: position.y,
  };
};

export const applyMat = (m: Mat2x3, x: number, y: number): { x: number; y: number } => ({
  x: m.a * x + m.c * y + m.e,
  y: m.b * x + m.d * y + m.f,
});

export const invertMat = (m: Mat2x3): Mat2x3 | null => {
  const det = m.a * m.d - m.c * m.b;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) {
    return null;
  }
  const a = m.d / det;
  const b = -m.b / det;
  const c = -m.c / det;
  const d = m.a / det;
  return {
    a,
    b,
    c,
    d,
    e: -(a * m.e + c * m.f),
    f: -(b * m.e + d * m.f),
  };
};

// --- 포즈 적용 규칙 (spumRenderList와 동일: 커브 값이 프리팹 기본값을 대체) ---

const getPoseNodeForPath = (
  pose: EvaluatedSpumAnimationPose,
  nodePath: string,
): EvaluatedSpumNodePose | undefined => {
  const exactPoseNode = pose.nodes[nodePath];
  if (exactPoseNode) {
    return exactPoseNode;
  }
  const firstSlashIndex = nodePath.indexOf('/');
  if (firstSlashIndex < 0) {
    return undefined;
  }
  return pose.nodes[nodePath.slice(firstSlashIndex + 1)];
};

const localMatrixOf = (
  node: SpumPrefabNodeForRender,
  poseNode: EvaluatedSpumNodePose | undefined,
): Mat2x3 => {
  const position = poseNode?.localPosition ?? node.localPosition ?? { x: 0, y: 0 };
  const scale = poseNode?.localScale ?? node.localScale ?? { x: 1, y: 1 };
  const rotation = poseNode?.localEulerAngles?.z ?? node.localEulerAngles?.z ?? 0;
  return trsMat(position, rotation, scale);
};

/**
 * 프리팹 + 평가된 포즈 → 노드 path별 월드 행렬.
 * 루트 부모가 없는 노드는 로컬 행렬이 곧 월드 행렬이다.
 */
export const composeUnityNodeMatrices = (
  prefab: SpumPrefabForRender,
  pose: EvaluatedSpumAnimationPose,
): Map<string, Mat2x3> => {
  const nodesByTransformID = new Map(prefab.nodes.map((node) => [node.transformFileID, node]));
  const matrixByTransformID = new Map<string, Mat2x3>();

  const computeMatrix = (node: SpumPrefabNodeForRender, stack: Set<string>): Mat2x3 => {
    const cached = matrixByTransformID.get(node.transformFileID);
    if (cached) {
      return cached;
    }
    if (stack.has(node.transformFileID)) {
      return IDENTITY; // 순환 방어 — 정상 프리팹에는 없음
    }
    stack.add(node.transformFileID);

    const local = localMatrixOf(node, getPoseNodeForPath(pose, node.path));
    const parent = nodesByTransformID.get(node.parentTransformFileID ?? '');
    const world = parent ? multiplyMat(computeMatrix(parent, stack), local) : local;

    stack.delete(node.transformFileID);
    matrixByTransformID.set(node.transformFileID, world);
    return world;
  };

  const matrixByPath = new Map<string, Mat2x3>();
  for (const node of prefab.nodes) {
    matrixByPath.set(node.path, computeMatrix(node, new Set()));
  }
  return matrixByPath;
};
