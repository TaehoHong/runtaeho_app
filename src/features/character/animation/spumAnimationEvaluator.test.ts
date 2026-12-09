import {
  evaluateSpumAnimationClip,
  evaluateSpumCurveAtTime,
  type SpumAnimationClip,
  type SpumCurve,
} from './spumAnimationEvaluator';

const positionCurve: SpumCurve = {
  path: 'Root/Body',
  keyframes: [
    {
      time: 0,
      value: { x: 0, y: 0, z: 0 },
      outSlope: { x: 2, y: 1, z: 0 },
    },
    {
      time: 1,
      value: { x: 1, y: 1, z: 0 },
      inSlope: { x: 0, y: 1, z: 0 },
    },
  ],
};

describe('spumAnimationEvaluator', () => {
  it('evaluates vector curves with Character-style Hermite tangents', () => {
    expect(evaluateSpumCurveAtTime(positionCurve, 0.5)).toEqual({
      x: 0.75,
      y: 0.5,
      z: 0,
    });
  });

  it('clamps normalized time and maps transform curves by path', () => {
    const clip: SpumAnimationClip = {
      name: 'MOVE',
      durationSeconds: 1,
      curves: {
        euler: [],
        position: [positionCurve],
        scale: [
          {
            path: 'Root/Body',
            keyframes: [
              { time: 0, value: { x: 1, y: 1, z: 1 } },
              { time: 1, value: { x: 2, y: 2, z: 1 } },
            ],
          },
        ],
        float: [],
        objectReference: [],
      },
    };

    expect(evaluateSpumAnimationClip(clip, 2)).toEqual({
      sampleTimeSeconds: 1,
      nodes: {
        'Root/Body': {
          localPosition: { x: 1, y: 1, z: 0 },
          localScale: { x: 2, y: 2, z: 1 },
          properties: {},
        },
      },
    });
  });

  it('keeps Infinity-slope float curves stepped until the next keyframe', () => {
    const activeCurve: SpumCurve = {
      path: 'Root/Eye',
      attribute: 'm_IsActive',
      keyframes: [
        {
          time: 0,
          value: 0,
          outSlope: Infinity,
          tangentMode: 103,
        },
        {
          time: 1,
          value: 1,
          inSlope: Infinity,
          tangentMode: 103,
        },
      ],
    };

    expect(evaluateSpumCurveAtTime(activeCurve, 0.999)).toBe(0);
    expect(evaluateSpumCurveAtTime(activeCurve, 1)).toBe(1);
  });

  it('treats JSON-serialized Infinity slope strings as stepped tangents', () => {
    const activeCurve: SpumCurve = {
      path: 'Root/Eye',
      attribute: 'm_IsActive',
      keyframes: [
        {
          time: 0,
          value: 0,
          outSlope: 'Infinity',
        },
        {
          time: 1,
          value: 1,
          inSlope: 'Infinity',
        },
      ],
    };

    expect(evaluateSpumCurveAtTime(activeCurve, 0.5)).toBe(0);
  });
});
