import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeClassifications } from '../src/lib/demoVisionResults.js';
import { PART_LABELS } from '../src/lib/visionLabels.js';

test('local vision groups crop suggestions without inventing quantities', () => {
  const parts = summarizeClassifications([
    [{ label: 'ball bearing', score: 0.8 }],
    [{ label: 'ball bearing', score: 0.5 }],
    [{ label: 'hex nut fastener', score: 0.4 }, { label: 'hex bolt screw', score: 0.1 }],
    [{ label: 'empty workbench', score: 0.9 }],
    [{ label: 'hex bolt screw', score: 0.3 }, { label: 'hex nut fastener', score: 0.29 }],
  ], PART_LABELS);
  assert.deepEqual(parts.map(({ label_id, qty }) => [label_id, qty]), [['bearing', 1], ['nut', 1]]);
});
