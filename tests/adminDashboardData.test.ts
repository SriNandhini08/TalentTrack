import assert from 'node:assert/strict';
import test from 'node:test';
import {
  careerRows,
  dimensionRows,
  workspaceDataModeFor,
} from '../src/admin/TalentTrackAdminDashboard';

test('career report mappings reject missing, non-numeric, and out-of-range match scores', () => {
  const mapped = careerRows([
    { rank: 1, careerTitle: 'Valid career', matchScore: 75 },
    { rank: 2, careerTitle: 'Zero is valid', matchScore: 0 },
    { rank: 3, careerTitle: 'Missing score', matchScore: null },
    { rank: 4, careerTitle: 'Empty score', matchScore: '' },
    { rank: 5, careerTitle: 'String score', matchScore: '60' },
    { rank: 1, careerTitle: 'Too high', matchScore: 100.01 },
    { rank: 1, careerTitle: 'Negative', matchScore: -0.01 },
  ]);

  assert.deepEqual(mapped.map(item => [item.careerTitle, item.matchScore]), [
    ['Valid career', 75],
    ['Zero is valid', 0],
  ]);
});

test('report dimension mappings preserve zero and omit null, non-numeric, and out-of-range scores', () => {
  const mapped = dimensionRows([
    { dimension: 'aptitude_logical', score: 0 },
    { dimension: 'aptitude_verbal', score: null },
    { dimension: 'aptitude_spatial', score: '' },
    { dimension: 'aptitude_numerical', score: '80' },
    { dimension: 'aptitude_mechanical', score: 100.01 },
  ]);

  assert.deepEqual(mapped.map(item => [item.dimension, item.score]), [
    ['aptitude logical', 0],
  ]);
});

test('dashboard data is not labeled live before a successful load or after a failure', () => {
  assert.equal(workspaceDataModeFor('loading'), 'loading');
  assert.equal(workspaceDataModeFor('error'), 'awaiting-integration');
  assert.equal(workspaceDataModeFor('normal'), 'live');
});
