import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MP4_QUALITY_PRESETS,
  buildMp4RenderPlan,
  formatBytes,
  getTourProgressForFrame,
  mapWebCodecToMuxerCodec,
} from './mp4Export';

test('buildMp4RenderPlan guarantees even dimensions and accurate frame counts', () => {
  const plan = buildMp4RenderPlan({
    width: 1281,
    height: 719,
    fps: 30,
    flightSeconds: 14,
    holdSeconds: 1.2,
  });

  assert.equal(plan.width, 1280);
  assert.equal(plan.height, 718);
  assert.equal(plan.flightFrames, 420);
  assert.equal(plan.holdFrames, 36);
  assert.equal(plan.totalFrames, 456);
  assert.equal(plan.frameDurationUs, 33333);
  assert.equal(plan.durationSec, 15.2);
});

test('getTourProgressForFrame spans 0 to 1 over flight frames and holds at 1', () => {
  const plan = buildMp4RenderPlan({
    width: MP4_QUALITY_PRESETS['720p'].width,
    height: MP4_QUALITY_PRESETS['720p'].height,
    fps: 30,
    flightSeconds: 14,
    holdSeconds: 1,
  });

  assert.equal(getTourProgressForFrame(0, plan), 0);
  assert.ok(getTourProgressForFrame(210, plan) > 0.49 && getTourProgressForFrame(210, plan) < 0.52);
  assert.equal(getTourProgressForFrame(plan.flightFrames - 1, plan), 1);
  assert.equal(getTourProgressForFrame(plan.totalFrames - 1, plan), 1);
});

test('mapWebCodecToMuxerCodec maps H.264, VP9, and AV1 strings accurately', () => {
  assert.equal(mapWebCodecToMuxerCodec('avc1.4d002a'), 'avc');
  assert.equal(mapWebCodecToMuxerCodec('vp09.00.10.08'), 'vp9');
  assert.equal(mapWebCodecToMuxerCodec('av01.0.04M.08'), 'av1');
});

test('formatBytes formats KB and MB cleanly', () => {
  assert.equal(formatBytes(0), '0 KB');
  assert.equal(formatBytes(48_000), '47 KB');
  assert.equal(formatBytes(3_145_728), '3.0 MB');
});
