import {
  HOTEL_GEO_ANCHOR,
  type LandmarkId,
  type LatLngPoint,
  type Vec3Tuple,
  localFormaMetersToLatLng,
} from '../utils/sceneMath';

export interface HotelLandmark {
  id: LandmarkId;
  shortLabel: string;
  title: string;
  architecturalNote: string;
  formaGroup: string;
  cameraPosition: Vec3Tuple;
  cameraTarget: Vec3Tuple;
  geoPosition: LatLngPoint;
  referenceImage: string;
  referenceCaption: string;
  elevationSummary: string;
}

export interface FormaModelSpec {
  sourcePath: string;
  glbPath: string;
  blueprintSvgPath: string;
  orientationDeg: number;
  watertightMeshes: number;
  namedGroups: number;
  instancedParts: number;
  materialsCount: number;
}

export const FORMA_MODEL_SPEC: FormaModelSpec = {
  sourcePath: '/models/protea_hotel_kimberley.forma',
  glbPath: '/models/protea_hotel_kimberley.glb',
  blueprintSvgPath: '/models/protea_hotel_kimberley.svg',
  orientationDeg: 16,
  watertightMeshes: 41,
  namedGroups: 9,
  instancedParts: 57,
  materialsCount: 39,
};

export const HOTEL_LANDMARKS: HotelLandmark[] = [
  {
    id: 'overview',
    shortLabel: 'Aerial Complex',
    title: 'Full Estate & Big Hole Rim',
    architecturalNote:
      'Dual two-story Kimberley red-brick wings oriented 16 degrees NNW-SSE with galvanized corrugated roofs, rooftop solar PV arrays, central white stucco lobby tower, and stepped crater rim to the east.',
    formaGroup: 'site + main_wing + east_wing',
    cameraPosition: [-54, 66, 70],
    cameraTarget: [8, 2, 0],
    geoPosition: HOTEL_GEO_ANCHOR,
    referenceImage: '/assets/aistudio/01_Above_Clouds_BigHole_5289194e.jpg',
    referenceCaption: 'Aerial drone view of hotel roofs and Big Hole crater',
    elevationSummary: '0.0 m to 11.8 m ridge height',
  },
  {
    id: 'porte_cochere',
    shortLabel: 'Porte-Cochere',
    title: 'Porte-Cochere & Lobby Tower',
    architecturalNote:
      'Four red-brick piers carrying open-lattice white steel truss columns, lattice fascia chords, pyramidal corrugated roof, and arched warm glass vestibule flanked by dual wall lanterns.',
    formaGroup: 'lobby_tower',
    cameraPosition: [-32.0, 3.0, 8.4],
    cameraTarget: [-10.0, 3.1, 1.5],
    geoPosition: localFormaMetersToLatLng(-13.7, -2.8),
    referenceImage: '/assets/aistudio/Keyframe_Entrance_PorteCochere_d0d6d439.jpg',
    referenceCaption: 'Ground-level porte-cochere arrival truss and arched vestibule',
    elevationSummary: '8.35 m canopy / 11.8 m tower parapet',
  },
  {
    id: 'courtyard_windmill',
    shortLabel: 'Pool & Windmill',
    title: 'Courtyard Plunge Pool & Karoo Windmill',
    architecturalNote:
      'Raised cylindrical cream-plaster concrete plunge pool with stainless steel ladder beside a four-legged galvanized Karoo windpomp with an 18-blade rotor, tail vane, and orange safety lifebuoy.',
    formaGroup: 'courtyard + windmill',
    cameraPosition: [30.54, 4.8, -25.92],
    cameraTarget: [8.15, 4.8, -24.18],
    geoPosition: localFormaMetersToLatLng(15.84, 22.75),
    referenceImage: '/assets/aistudio/Keyframe_Pool_Windmill_Courtyard_6d39d4ca.jpg',
    referenceCaption: 'Courtyard lawn with circular plunge pool and Karoo windmill',
    elevationSummary: '1.68 m pool coping / 11.9 m rotor hub',
  },
  {
    id: 'north_garden',
    shortLabel: 'North Garden',
    title: 'North Conference Wing & Conservatory',
    architecturalNote:
      'Light-grey corrugated cladding annex bisected by a vertical Kimberley brick core strip, glazed terrace conservatory, three white patio umbrellas, terraced boxwood shrubs, and white picket perimeter.',
    formaGroup: 'north_wing + landscaping',
    cameraPosition: [40.91, 4.8, -24.21],
    cameraTarget: [14.53, 4.0, -36.41],
    geoPosition: localFormaMetersToLatLng(25.78, 40.68),
    referenceImage: '/assets/aistudio/image_f83806c3.png',
    referenceCaption: 'North-east garden wing brick core, grey cladding, and boxwood terrace',
    elevationSummary: '9.95 m gable peak',
  },
  {
    id: 'shaded_walkway',
    shortLabel: 'Shaded Walkway',
    title: 'Shaded Walkway & East Wing',
    architecturalNote:
      'Ground-level open-column shaded walkway with pitched corrugated roof and brick footpath stepping east from the lobby tower, running SSE parallel between the wings, and turning east into the East Wing.',
    formaGroup: 'shaded_walkway + east_wing',
    cameraPosition: [21.25, 5.8, 25.12],
    cameraTarget: [12.64, 2.2, 0.54],
    geoPosition: localFormaMetersToLatLng(13.86, -4.09),
    referenceImage: '/assets/aistudio/image_c2008776.png',
    referenceCaption: 'Google Maps satellite view showing ground-level shaded walkway path between wings',
    elevationSummary: '0.0 m to 3.65 m ground canopy',
  },
  {
    id: 'big_hole',
    shortLabel: 'Big Hole Rim',
    title: 'Kimberley Big Hole Crater Rim',
    architecturalNote:
      'Terraced upper and lower kimberlite rock strata carved immediately east of the hotel grounds, dropping 13.4 m below grade to the emerald-teal flooded diamond mine pit.',
    formaGroup: 'site',
    cameraPosition: [98.0, 34.0, -32.0],
    cameraTarget: [46.0, -2.0, 2.0],
    geoPosition: localFormaMetersToLatLng(76.0, 0.0),
    referenceImage: '/assets/aistudio/01_Above_Clouds_BigHole_5289194e.jpg',
    referenceCaption: 'Flooded Kimberley Big Hole crater directly east of East Wing',
    elevationSummary: '-13.4 m mine water level',
  },
  {
    id: 'carports',
    shortLabel: 'W Circular Rd',
    title: 'W Circular Rd Approach & 5 Carport Bays',
    architecturalNote:
      'Asphalt roadway along the western boundary, north security guardhouse, paved parking apron with dual center stall stripes, and five steel-post shade-cloth carport bays.',
    formaGroup: 'site',
    cameraPosition: [-66.0, 15.0, -14.0],
    cameraTarget: [-26.0, 3.0, -4.0],
    geoPosition: localFormaMetersToLatLng(-42.5, 8.0),
    referenceImage: '/assets/aistudio/image_595cea32.png',
    referenceCaption: 'W Circular Rd frontage, north gatehouse, and shaded parking bays',
    elevationSummary: '2.69 m carport clearance',
  },
];

export function getLandmarkById(id: LandmarkId): HotelLandmark {
  return HOTEL_LANDMARKS.find((item) => item.id === id) ?? HOTEL_LANDMARKS[0];
}
