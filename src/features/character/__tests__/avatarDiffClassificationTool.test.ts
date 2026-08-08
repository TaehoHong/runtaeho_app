const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  syncAvatarDiffClassifications,
} = require('../../../../tools/sync-avatar-diff-classifications.cjs');

describe('avatar diff classification sync tool', () => {
  it('creates a classification scaffold with unclassified real diffs in the review queue', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-diff-classifications-'));
    const reportPath = path.join(tmpDir, 'report.json');
    const classificationPath = path.join(tmpDir, 'diff-classifications.json');
    fs.writeFileSync(
      reportPath,
      JSON.stringify({
        summary: {
          total: 2,
          failed: 2,
          issues: {
            'unclassified-diff': 1,
            'missing-unity': 1,
          },
        },
        cases: [
          {
            id: 'default:MOVE:t0.50',
            normalizedRelativePath: 'default/MOVE/t0.50.png',
            status: 'failed',
            issues: ['diff-threshold-exceeded', 'unclassified-diff'],
            paritySignals: ['wrong-draw-order'],
            diffRatio: 0.2,
          },
          {
            id: 'default:IDLE:t0.00',
            normalizedRelativePath: 'default/IDLE/t0.00.png',
            status: 'failed',
            issues: ['missing-unity'],
          },
        ],
      })
    );

    const result = syncAvatarDiffClassifications({
      reportPath,
      classificationPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(result.summary).toMatchObject({
      existingClassifications: 0,
      pendingReview: 1,
      nonDiffBlockers: 1,
    });
    expect(JSON.parse(fs.readFileSync(classificationPath, 'utf8'))).toMatchObject({
      schemaVersion: 1,
      generatedAt: '2026-07-02T00:00:00.000Z',
      status: 'pending-review',
      classifications: {},
      reviewQueue: [
        {
          id: 'default:MOVE:t0.50',
          relativePath: 'default/MOVE/t0.50.png',
          issues: ['diff-threshold-exceeded', 'unclassified-diff'],
          paritySignals: ['wrong-draw-order'],
          diffRatio: 0.2,
        },
      ],
      nonDiffBlockers: [
        {
          id: 'default:IDLE:t0.00',
          issues: ['missing-unity'],
        },
      ],
    });
  });

  it('preserves existing reviewed classifications while refreshing the queue', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-diff-classifications-'));
    const reportPath = path.join(tmpDir, 'report.json');
    const classificationPath = path.join(tmpDir, 'diff-classifications.json');
    fs.writeFileSync(
      reportPath,
      JSON.stringify({
        summary: { total: 1, failed: 0, issues: {} },
        cases: [
          {
            id: 'default:IDLE:t0.00',
            normalizedRelativePath: 'default/IDLE/t0.00.png',
            status: 'passed',
            issues: [],
          },
        ],
      })
    );
    fs.writeFileSync(
      classificationPath,
      JSON.stringify({
        schemaVersion: 1,
        classifications: {
          'default:ATTACK:t0.25': {
            classification: 'follow-up parity issue',
            category: 'draw order',
            note: 'Existing manual review.',
          },
        },
      })
    );

    const result = syncAvatarDiffClassifications({
      reportPath,
      classificationPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(result.status).toBe('ready');
    expect(result.classifications).toMatchObject({
      'default:ATTACK:t0.25': {
        classification: 'follow-up parity issue',
        category: 'draw order',
      },
    });
    expect(result.reviewQueue).toEqual([]);
  });
});
