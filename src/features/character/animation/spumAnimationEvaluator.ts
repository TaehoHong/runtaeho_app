export interface SpumVector3 {
  x: number;
  y: number;
  z: number;
}

export type SpumFiniteOrSerializedInfinity = number | 'Infinity' | '-Infinity';

export type SpumCurveValue = number | SpumVector3;
export type SpumSlopeValue = SpumFiniteOrSerializedInfinity | SpumVector3;

export interface SpumKeyframe {
  time: number;
  value: SpumCurveValue;
  inSlope?: SpumSlopeValue;
  outSlope?: SpumSlopeValue;
  tangentMode?: number;
  weightedMode?: number;
}

export interface SpumCurve {
  path: string;
  attribute?: string;
  keyframes: SpumKeyframe[];
}

export interface SpumAnimationClip {
  name: string;
  durationSeconds: number;
  curves: {
    euler: SpumCurve[];
    position: SpumCurve[];
    scale: SpumCurve[];
    float: SpumCurve[];
    objectReference: SpumCurve[];
  };
}

export interface EvaluatedSpumNodePose {
  localEulerAngles?: SpumVector3;
  localPosition?: SpumVector3;
  localScale?: SpumVector3;
  properties: Record<string, number>;
}

export interface EvaluatedSpumAnimationPose {
  sampleTimeSeconds: number;
  nodes: Record<string, EvaluatedSpumNodePose>;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(value, max));

const isVector3 = (value: SpumCurveValue | SpumSlopeValue | undefined): value is SpumVector3 =>
  typeof value === 'object' && value !== null;

const getScalarSlope = (value: SpumSlopeValue | undefined, axis?: keyof SpumVector3): number => {
  if (value === undefined) {
    return 0;
  }
  if (isVector3(value)) {
    return axis ? value[axis] : 0;
  }
  if (value === 'Infinity') {
    return Infinity;
  }
  if (value === '-Infinity') {
    return -Infinity;
  }
  return value;
};

const hermite = (
  from: number,
  to: number,
  outSlope: number,
  inSlope: number,
  ratio: number,
  duration: number,
): number => {
  const ratio2 = ratio * ratio;
  const ratio3 = ratio2 * ratio;
  const h00 = 2 * ratio3 - 3 * ratio2 + 1;
  const h10 = ratio3 - 2 * ratio2 + ratio;
  const h01 = -2 * ratio3 + 3 * ratio2;
  const h11 = ratio3 - ratio2;

  return h00 * from + h10 * duration * outSlope + h01 * to + h11 * duration * inSlope;
};

const shouldUseStep = (from: SpumKeyframe, to: SpumKeyframe): boolean =>
  !Number.isFinite(getScalarSlope(from.outSlope)) ||
  !Number.isFinite(getScalarSlope(to.inSlope)) ||
  from.tangentMode === 103 ||
  to.tangentMode === 103;

const interpolateScalar = (
  from: SpumKeyframe,
  to: SpumKeyframe,
  ratio: number,
  axis?: keyof SpumVector3,
): number => {
  const fromValue = isVector3(from.value) ? from.value[axis ?? 'x'] : from.value;
  const toValue = isVector3(to.value) ? to.value[axis ?? 'x'] : to.value;
  const outSlope = getScalarSlope(from.outSlope, axis);
  const inSlope = getScalarSlope(to.inSlope, axis);

  if (!Number.isFinite(outSlope) || !Number.isFinite(inSlope)) {
    return fromValue;
  }

  return hermite(fromValue, toValue, outSlope, inSlope, ratio, to.time - from.time);
};

const interpolateValue = (
  from: SpumKeyframe,
  to: SpumKeyframe,
  sampleTimeSeconds: number,
): SpumCurveValue => {
  if (sampleTimeSeconds >= to.time) {
    return to.value;
  }
  if (shouldUseStep(from, to)) {
    return from.value;
  }

  const ratio = (sampleTimeSeconds - from.time) / (to.time - from.time);
  if (isVector3(from.value) || isVector3(to.value)) {
    return {
      x: interpolateScalar(from, to, ratio, 'x'),
      y: interpolateScalar(from, to, ratio, 'y'),
      z: interpolateScalar(from, to, ratio, 'z'),
    };
  }

  return interpolateScalar(from, to, ratio);
};

export const evaluateSpumCurveAtTime = (
  curve: SpumCurve,
  sampleTimeSeconds: number,
): SpumCurveValue => {
  const keyframes = curve.keyframes;
  if (keyframes.length === 0) {
    throw new Error(`Cannot evaluate SPUM curve without keyframes: ${curve.path}`);
  }
  const firstKeyframe = keyframes[0];
  const lastKeyframe = keyframes[keyframes.length - 1];
  if (!firstKeyframe || !lastKeyframe) {
    throw new Error(`Cannot evaluate SPUM curve without keyframes: ${curve.path}`);
  }

  if (sampleTimeSeconds <= firstKeyframe.time) {
    return firstKeyframe.value;
  }

  for (let index = 0; index < keyframes.length - 1; index += 1) {
    const current = keyframes[index];
    const next = keyframes[index + 1];
    if (!current || !next) {
      continue;
    }
    if (sampleTimeSeconds <= next.time) {
      return interpolateValue(current, next, sampleTimeSeconds);
    }
  }

  return lastKeyframe.value;
};

const getNodePose = (
  nodes: Record<string, EvaluatedSpumNodePose>,
  path: string,
): EvaluatedSpumNodePose => {
  nodes[path] ??= { properties: {} };
  return nodes[path];
};

const assignVectorCurve = (
  nodes: Record<string, EvaluatedSpumNodePose>,
  curve: SpumCurve,
  sampleTimeSeconds: number,
  property: 'localEulerAngles' | 'localPosition' | 'localScale',
): void => {
  const value = evaluateSpumCurveAtTime(curve, sampleTimeSeconds);
  if (!isVector3(value)) {
    throw new Error(`Expected vector SPUM curve for ${property}: ${curve.path}`);
  }

  getNodePose(nodes, curve.path)[property] = value;
};

export const evaluateSpumAnimationClip = (
  clip: SpumAnimationClip,
  normalizedTime: number,
): EvaluatedSpumAnimationPose => {
  const sampleTimeSeconds = clamp(normalizedTime, 0, 1) * clip.durationSeconds;
  const nodes: Record<string, EvaluatedSpumNodePose> = {};

  for (const curve of clip.curves.euler) {
    assignVectorCurve(nodes, curve, sampleTimeSeconds, 'localEulerAngles');
  }
  for (const curve of clip.curves.position) {
    assignVectorCurve(nodes, curve, sampleTimeSeconds, 'localPosition');
  }
  for (const curve of clip.curves.scale) {
    assignVectorCurve(nodes, curve, sampleTimeSeconds, 'localScale');
  }
  for (const curve of clip.curves.float) {
    if (!curve.attribute) {
      continue;
    }

    const value = evaluateSpumCurveAtTime(curve, sampleTimeSeconds);
    if (typeof value !== 'number') {
      throw new Error(`Expected numeric SPUM property curve: ${curve.path}.${curve.attribute}`);
    }

    getNodePose(nodes, curve.path).properties[curve.attribute] = value;
  }

  return {
    sampleTimeSeconds,
    nodes,
  };
};
