export interface LatLngPoint {
  lat: number;
  lng: number;
}

export type Vec3Tuple = [number, number, number];

export type LightingPresetId = 'golden_hour' | 'midday' | 'twilight';

export type LandmarkId =
  | 'overview'
  | 'porte_cochere'
  | 'courtyard_windmill'
  | 'north_garden'
  | 'shaded_walkway'
  | 'big_hole'
  | 'carports';

export interface LightingRigConfig {
  id: LightingPresetId;
  label: string;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunColor: string;
  sunIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  fogColor: string;
  fogDensity: number;
  exposure: number;
  envIntensity: number;
  warmGlassEmissive: number;
  courtyardLampIntensity: number;
}

export const HOTEL_CENTER: LatLngPoint = {
  lat: -28.7401897,
  lng: 24.7551541,
};

/** Calibrated WGS84 coordinate of the central white lobby tower (Forma origin 0,0) */
export const HOTEL_GEO_ANCHOR: LatLngPoint = {
  lat: -28.74022,
  lng: 24.75546,
};

export const HOTEL_ROTATION_DEG = 16;

export const LIGHTING_RIGS: Record<LightingPresetId, LightingRigConfig> = {
  golden_hour: {
    id: 'golden_hour',
    label: 'Golden Hour',
    sunElevationDeg: 18,
    sunAzimuthDeg: 245,
    sunColor: '#ffcf96',
    sunIntensity: 2.35,
    hemiSkyColor: '#9ec4eb',
    hemiGroundColor: '#5c4b39',
    hemiIntensity: 0.72,
    fogColor: '#e2cfb8',
    fogDensity: 0.0019,
    exposure: 1.06,
    envIntensity: 0.55,
    warmGlassEmissive: 1.65,
    courtyardLampIntensity: 1.4,
  },
  midday: {
    id: 'midday',
    label: 'Midday',
    sunElevationDeg: 58,
    sunAzimuthDeg: 35,
    sunColor: '#fff5e4',
    sunIntensity: 2.55,
    hemiSkyColor: '#b9dbfa',
    hemiGroundColor: '#6d5e4c',
    hemiIntensity: 0.85,
    fogColor: '#cfe2f2',
    fogDensity: 0.0014,
    exposure: 1.02,
    envIntensity: 0.65,
    warmGlassEmissive: 0.85,
    courtyardLampIntensity: 0.25,
  },
  twilight: {
    id: 'twilight',
    label: 'Twilight',
    sunElevationDeg: 3,
    sunAzimuthDeg: 262,
    sunColor: '#ffa86b',
    sunIntensity: 0.78,
    hemiSkyColor: '#4c6d9c',
    hemiGroundColor: '#252630',
    hemiIntensity: 0.58,
    fogColor: '#3e4d69',
    fogDensity: 0.0024,
    exposure: 1.12,
    envIntensity: 0.34,
    warmGlassEmissive: 3.1,
    courtyardLampIntensity: 3.4,
  },
};

export function formaToGltfPoint(
  formaX: number,
  formaY: number,
  formaZ: number
): Vec3Tuple {
  return [formaX, formaZ, -formaY];
}

export function gltfToFormaPoint(
  gltfX: number,
  gltfY: number,
  gltfZ: number
): Vec3Tuple {
  return [gltfX, -gltfZ, gltfY];
}

/**
 * Converts Forma world meters (X = East, Y = North) centered on the Protea Hotel site
 * into WGS84 latitude/longitude coordinates.
 */
export function localFormaMetersToLatLng(
  formaX: number,
  formaY: number,
  origin: LatLngPoint = HOTEL_GEO_ANCHOR
): LatLngPoint {
  const metersPerDegLat = 111_320;
  const latRad = (origin.lat * Math.PI) / 180;
  const metersPerDegLng = Math.max(1e-6, metersPerDegLat * Math.cos(latRad));

  return {
    lat: Number((origin.lat + formaY / metersPerDegLat).toFixed(7)),
    lng: Number((origin.lng + formaX / metersPerDegLng).toFixed(7)),
  };
}

/**
 * Computes the unit axle axis in glTF Y-up space for the Karoo windmill rotor
 * given its Forma Z-yaw angle in degrees (which tilts the wheel around vertical Y).
 */
export function computeWindmillAxleDirection(formaYawDeg: number): Vec3Tuple {
  const rad = (formaYawDeg * Math.PI) / 180;
  const x = -Math.sin(rad);
  const z = -Math.cos(rad);
  const len = Math.hypot(x, z) || 1;
  return [x / len, 0, z / len];
}

export function dampValue(
  current: number,
  target: number,
  lambda: number,
  dtSeconds: number
): number {
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
    return current;
  }
  const clampedDt = Math.min(dtSeconds, 0.1);
  const alpha = 1 - Math.exp(-lambda * clampedDt);
  return current + (target - current) * alpha;
}

export function dampTuple3(
  current: Vec3Tuple,
  target: Vec3Tuple,
  lambda: number,
  dtSeconds: number
): Vec3Tuple {
  return [
    dampValue(current[0], target[0], lambda, dtSeconds),
    dampValue(current[1], target[1], lambda, dtSeconds),
    dampValue(current[2], target[2], lambda, dtSeconds),
  ];
}

export function classifyFormaNodeGroup(
  nodeName: string,
  parentName?: string
): LandmarkId {
  const combined = `${parentName ?? ''} ${nodeName}`.toLowerCase();

  if (
    combined.includes('porte_cochere') ||
    combined.includes('lobby_tower') ||
    combined.includes('lobby_warm') ||
    combined.includes('lobby_east')
  ) {
    return 'porte_cochere';
  }
  if (
    combined.includes('windmill') ||
    combined.includes('pool_') ||
    combined.includes('courtyard') ||
    combined.includes('umbrella') ||
    combined.includes('covered_walkway')
  ) {
    return 'courtyard_windmill';
  }
  if (combined.includes('north_wing') || combined.includes('shrub') || combined.includes('fence')) {
    return 'north_garden';
  }
  if (
    combined.includes('shaded_walkway') ||
    combined.includes('east_wing') ||
    combined.includes('ew_win')
  ) {
    return 'shaded_walkway';
  }
  if (combined.includes('big_hole')) {
    return 'big_hole';
  }
  if (
    combined.includes('carport') ||
    combined.includes('parking') ||
    combined.includes('w_circular') ||
    combined.includes('guardhouse')
  ) {
    return 'carports';
  }
  return 'overview';
}

export interface DroneTourPose {
  position: Vec3Tuple;
  target: Vec3Tuple;
  phaseLabel: string;
}

export const DRONE_TOUR_DURATION_SEC = 14;

const DRONE_POS_POINTS: Vec3Tuple[] = [
  [48, 84, 68],        // 0: High sky over SE / Big Hole rim
  [76, 80, -14],       // 1: High sky east over Big Hole crater
  [40, 74, -74],       // 2: High sky north over North Conference Wing
  [-36, 66, -68],      // 3: High sky NW over W Circular Rd & Pool
  [-72, 46, -12],      // 4: High sky west over parking lot & carports
  [-52, 20, 22],       // 5: Descending SW toward arrival courtyard
  [-30.0, 4.2, 7.6],   // 6: Driveway axis aligned with Porte-Cochere
  [-19.0, 2.5, 4.4],   // 7: Entering under Porte-Cochere lattice fascia
  [-11.8, 2.1, 2.34],  // 8: Inside Porte-Cochere approaching open double doors
  [-7.25, 1.98, 1.04], // 9: Stepping through the open front doors into lobby foyer
];

const DRONE_TARGET_POINTS: Vec3Tuple[] = [
  [10, 2, 0],          // Looking at hotel & Big Hole
  [12, 2, -6],         // Panning across East Wing & Courtyard
  [8, 3, -10],         // Panning across North Wing & Pool/Windmill
  [2, 3, -4],          // Panning across Main Spine & Lobby Tower
  [-6, 3, 0],          // Panning across parking lot toward Porte-Cochere
  [-12, 3.0, 2],       // Locking onto central tower & Porte-Cochere
  [-10, 2.6, 1.5],     // Centered on Porte-Cochere truss
  [-7.4, 2.2, 1.08],   // Centered on arched open front doors
  [-5.6, 1.9, 0.56],   // Looking through open doors into warm foyer
  [-4.6, 1.55, 0.27],  // Framing lobby reception counter & warm glow
];

function catmullRomScalar(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleCatmullRomPath(points: Vec3Tuple[], progress01: number): Vec3Tuple {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress01) ? progress01 : 0));
  const segments = points.length - 1;
  const scaled = clamped * segments;
  const idx = Math.min(Math.floor(scaled), segments - 1);
  const localT = scaled - idx;

  const p0 = points[Math.max(0, idx - 1)];
  const p1 = points[idx];
  const p2 = points[Math.min(segments, idx + 1)];
  const p3 = points[Math.min(segments, idx + 2)];

  return [
    catmullRomScalar(p0[0], p1[0], p2[0], p3[0], localT),
    catmullRomScalar(p0[1], p1[1], p2[1], p3[1], localT),
    catmullRomScalar(p0[2], p1[2], p2[2], p3[2], localT),
  ];
}

export function evaluateDroneTour(progress01: number): DroneTourPose {
  const t = Math.max(0, Math.min(1, Number.isFinite(progress01) ? progress01 : 0));
  // Mostly linear progression with subtle smoothstep cushion so the sky orbit starts moving immediately
  const smooth = t * t * (3 - 2 * t);
  const eased = t * 0.78 + smooth * 0.22;

  const position = sampleCatmullRomPath(DRONE_POS_POINTS, eased);
  const target = sampleCatmullRomPath(DRONE_TARGET_POINTS, eased);

  let phaseLabel = 'High-Altitude Aerial Orbit';
  if (eased >= 0.78) {
    phaseLabel = 'Porte-Cochere Front Doors Entry';
  } else if (eased >= 0.52) {
    phaseLabel = 'Descending Approach to Entrance';
  }

  return { position, target, phaseLabel };
}

