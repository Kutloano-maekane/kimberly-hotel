import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOTEL_CENTER,
  classifyFormaNodeGroup,
  computeWindmillAxleDirection,
  dampTuple3,
  dampValue,
  evaluateDroneTour,
  formaToGltfPoint,
  gltfToFormaPoint,
  localFormaMetersToLatLng,
} from './sceneMath';

test('formaToGltfPoint and gltfToFormaPoint are exact inverses', () => {
  const gltf = formaToGltfPoint(25.78, 40.68, 9.88);
  assert.deepEqual(gltf, [25.78, 9.88, -40.68]);

  const roundTrip = gltfToFormaPoint(gltf[0], gltf[1], gltf[2]);
  assert.deepEqual(roundTrip, [25.78, 40.68, 9.88]);
});

test('localFormaMetersToLatLng offsets north and east around Kimberley hotel origin', () => {
  const same = localFormaMetersToLatLng(0, 0, HOTEL_CENTER);
  assert.equal(same.lat, Number(HOTEL_CENTER.lat.toFixed(7)));
  assert.equal(same.lng, Number(HOTEL_CENTER.lng.toFixed(7)));

  const eastNorth = localFormaMetersToLatLng(50, 50, HOTEL_CENTER);
  assert.ok(eastNorth.lat > HOTEL_CENTER.lat, 'positive formaY moves north (less negative lat)');
  assert.ok(eastNorth.lng > HOTEL_CENTER.lng, 'positive formaX moves east (more positive lng)');
});

test('computeWindmillAxleDirection produces unit vector tilted by Forma yaw', () => {
  const [x, y, z] = computeWindmillAxleDirection(-25);
  const magnitude = Math.hypot(x, y, z);
  assert.ok(Math.abs(magnitude - 1) < 1e-6);
  assert.equal(y, 0);
  assert.ok(x > 0.4 && x < 0.45);
  assert.ok(z < -0.89 && z > -0.92);
});

test('dampValue and dampTuple3 move monotonically without overshoot', () => {
  const stepped = dampValue(0, 10, 6, 0.016);
  assert.ok(stepped > 0 && stepped < 10);
  assert.equal(dampValue(4, 10, 6, 0), 4);

  const vec = dampTuple3([0, 10, -10], [10, 0, 10], 8, 0.05);
  assert.ok(vec[0] > 0 && vec[0] < 10);
  assert.ok(vec[1] < 10 && vec[1] > 0);
  assert.ok(vec[2] > -10 && vec[2] < 10);
});

test('classifyFormaNodeGroup maps glTF nodes and groups to landmarks', () => {
  assert.equal(classifyFormaNodeGroup('porte_cochere_truss', 'lobby_tower'), 'porte_cochere');
  assert.equal(classifyFormaNodeGroup('windmill_rotor', 'windmill'), 'courtyard_windmill');
  assert.equal(classifyFormaNodeGroup('pool_water', 'courtyard'), 'courtyard_windmill');
  assert.equal(classifyFormaNodeGroup('big_hole_water', 'site'), 'big_hole');
  assert.equal(classifyFormaNodeGroup('shaded_walkway_roof', 'shaded_walkway'), 'shaded_walkway');
  assert.equal(classifyFormaNodeGroup('north_wing_conservatory', 'north_wing'), 'north_garden');
  assert.equal(classifyFormaNodeGroup('carport_2', 'site'), 'carports');
  assert.equal(classifyFormaNodeGroup('site_terrain', 'site'), 'overview');
});

test('evaluateDroneTour sweeps from sky orbit around hotel down to front doors', () => {
  const start = evaluateDroneTour(0);
  const orbitMid = evaluateDroneTour(0.35);
  const entry = evaluateDroneTour(1);

  assert.ok(start.position[1] >= 80, 'starts high in the sky');
  assert.ok(orbitMid.position[1] >= 55 && orbitMid.position[2] < 0, 'orbits north over the hotel');
  assert.ok(entry.position[1] < 2.6 && entry.position[1] > 1.8, 'finishes at eye height inside front doors');
  assert.ok(entry.position[0] > -8 && entry.position[0] < -5.5, 'arrives inside open lobby front doors');
  assert.equal(evaluateDroneTour(-0.5).position[1], start.position[1]);
  assert.equal(evaluateDroneTour(1.5).position[1], entry.position[1]);
});
