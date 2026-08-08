import type {
  EvaluatedSpumAnimationPose,
  EvaluatedSpumNodePose,
  SpumVector3,
} from '../animation';

export interface SpumSpriteReference {
  fileID?: string;
  guid?: string;
  type?: number;
}

export interface SpumMatchingElementForRender {
  unitType: string;
  partType: string;
  partSubType: string;
  index: number;
  dir: string;
  structure: string;
  itemPath: string;
  maskIndex: number;
}

export interface SpumSpriteRendererForRender {
  fileID?: string;
  sortingOrder: number;
  sprite: SpumSpriteReference | null;
  /** SpriteRenderer.m_Color — 유니티 충실 경로만 소비 (그림자·눈·헤어 착색). 흰색이면 생략 */
  color?: { r: number; g: number; b: number; a: number };
  matching?: SpumMatchingElementForRender;
}

export interface SpumPrefabNodeForRender {
  fileID: string;
  transformFileID: string;
  name: string;
  path: string;
  isActive?: boolean;
  parentTransformFileID?: string;
  childrenTransformFileIDs: string[];
  localPosition: SpumVector3;
  localScale: SpumVector3;
  /** 프리팹 기본 회전 (z각 도) — 커브가 덮지 않는 노드(어깨·무기·방패)의 기본값 */
  localEulerAngles?: SpumVector3;
  spriteRenderer?: SpumSpriteRendererForRender;
}

export interface SpumPrefabForRender {
  source: string;
  nodes: SpumPrefabNodeForRender[];
}

export interface SpumWorldTransform2D {
  position: SpumVector3;
  scale: SpumVector3;
  rotationDegrees: number;
}

export interface SpumRenderPart {
  path: string;
  name: string;
  sprite: SpumSpriteReference | null;
  sortingOrder: number;
  matching?: SpumMatchingElementForRender;
  visible: boolean;
  inheritedVisible: boolean;
  worldTransform: SpumWorldTransform2D;
}

interface ComputedNodeTransform {
  worldTransform: SpumWorldTransform2D;
  visible: boolean;
  inheritedVisible: boolean;
}

const ZERO_VECTOR: SpumVector3 = { x: 0, y: 0, z: 0 };
const ONE_VECTOR: SpumVector3 = { x: 1, y: 1, z: 1 };
const ROOT_PARENT_IDS = new Set(['', '0', undefined]);

const degreesToRadians = (degrees: number): number => (degrees * Math.PI) / 180;

const rotate2D = (position: SpumVector3, rotationDegrees: number): SpumVector3 => {
  const radians = degreesToRadians(rotationDegrees);
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  return {
    x: position.x * cos - position.y * sin,
    y: position.x * sin + position.y * cos,
    z: position.z,
  };
};

const multiplyVector = (left: SpumVector3, right: SpumVector3): SpumVector3 => ({
  x: left.x * right.x,
  y: left.y * right.y,
  z: left.z * right.z,
});

const addVector = (left: SpumVector3, right: SpumVector3): SpumVector3 => ({
  x: left.x + right.x,
  y: left.y + right.y,
  z: left.z + right.z,
});

const roundFloat = (value: number): number => {
  const rounded = Number(value.toFixed(10));
  return Object.is(rounded, -0) ? 0 : rounded;
};

const roundVector = (value: SpumVector3): SpumVector3 => ({
  x: roundFloat(value.x),
  y: roundFloat(value.y),
  z: roundFloat(value.z),
});

const getLocalPosition = (
  node: SpumPrefabNodeForRender,
  poseNode: EvaluatedSpumNodePose | undefined
): SpumVector3 => poseNode?.localPosition ?? node.localPosition ?? ZERO_VECTOR;

const getLocalScale = (
  node: SpumPrefabNodeForRender,
  poseNode: EvaluatedSpumNodePose | undefined
): SpumVector3 => poseNode?.localScale ?? node.localScale ?? ONE_VECTOR;

const getLocalRotation = (
  node: SpumPrefabNodeForRender,
  poseNode: EvaluatedSpumNodePose | undefined
): number => poseNode?.localEulerAngles?.z ?? node.localEulerAngles?.z ?? 0;

const getLocalVisible = (
  node: SpumPrefabNodeForRender,
  poseNode: EvaluatedSpumNodePose | undefined
): boolean => {
  const activeProperty = poseNode?.properties.m_IsActive;
  if (typeof activeProperty === 'number') {
    return activeProperty >= 0.5;
  }

  return node.isActive !== false;
};

const getPoseNodeForPath = (
  pose: EvaluatedSpumAnimationPose,
  nodePath: string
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

const isRootNode = (
  node: SpumPrefabNodeForRender,
  nodesByTransformID: Map<string, SpumPrefabNodeForRender>
): boolean =>
  ROOT_PARENT_IDS.has(node.parentTransformFileID) ||
  !nodesByTransformID.has(node.parentTransformFileID ?? '');

const computeNodeTransform = ({
  node,
  nodesByTransformID,
  pose,
  computedByTransformID,
}: {
  node: SpumPrefabNodeForRender;
  nodesByTransformID: Map<string, SpumPrefabNodeForRender>;
  pose: EvaluatedSpumAnimationPose;
  computedByTransformID: Map<string, ComputedNodeTransform>;
}): ComputedNodeTransform => {
  const cached = computedByTransformID.get(node.transformFileID);
  if (cached) {
    return cached;
  }

  const poseNode = getPoseNodeForPath(pose, node.path);
  const localPosition = getLocalPosition(node, poseNode);
  const localScale = getLocalScale(node, poseNode);
  const localRotation = getLocalRotation(node, poseNode);
  const localVisible = getLocalVisible(node, poseNode);
  const parentNode = nodesByTransformID.get(node.parentTransformFileID ?? '');

  if (!parentNode || isRootNode(node, nodesByTransformID)) {
    const rootTransform = {
      worldTransform: {
        position: roundVector(localPosition),
        scale: roundVector(localScale),
        rotationDegrees: roundFloat(localRotation),
      },
      visible: localVisible,
      inheritedVisible: true,
    };
    computedByTransformID.set(node.transformFileID, rootTransform);
    return rootTransform;
  }

  const parentTransform = computeNodeTransform({
    node: parentNode,
    nodesByTransformID,
    pose,
    computedByTransformID,
  });
  const scaledLocalPosition = multiplyVector(
    localPosition,
    parentTransform.worldTransform.scale
  );
  const rotatedLocalPosition = rotate2D(
    scaledLocalPosition,
    parentTransform.worldTransform.rotationDegrees
  );
  const transform = {
    worldTransform: {
      position: roundVector(
        addVector(parentTransform.worldTransform.position, rotatedLocalPosition)
      ),
      scale: roundVector(multiplyVector(parentTransform.worldTransform.scale, localScale)),
      rotationDegrees: roundFloat(
        parentTransform.worldTransform.rotationDegrees + localRotation
      ),
    },
    visible: localVisible && parentTransform.visible,
    inheritedVisible: parentTransform.visible,
  };
  computedByTransformID.set(node.transformFileID, transform);
  return transform;
};

export const buildSpumRenderList = (
  prefab: SpumPrefabForRender,
  pose: EvaluatedSpumAnimationPose
): SpumRenderPart[] => {
  const nodesByTransformID = new Map(
    prefab.nodes.map((node) => [node.transformFileID, node])
  );
  const computedByTransformID = new Map<string, ComputedNodeTransform>();

  return prefab.nodes
    .filter((node) => node.spriteRenderer)
    .map((node) => {
      const computed = computeNodeTransform({
        node,
        nodesByTransformID,
        pose,
        computedByTransformID,
      });

      return {
        path: node.path,
        name: node.name,
        sprite: node.spriteRenderer?.sprite ?? null,
        sortingOrder: node.spriteRenderer?.sortingOrder ?? 0,
        ...(node.spriteRenderer?.matching
          ? { matching: node.spriteRenderer.matching }
          : {}),
        visible: computed.visible,
        inheritedVisible: computed.inheritedVisible,
        worldTransform: computed.worldTransform,
      };
    })
    .sort((left, right) => left.sortingOrder - right.sortingOrder);
};
