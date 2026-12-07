import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  InfoWindow,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, Phone, Star } from 'lucide-react';
import { HOTEL_LANDMARKS, getLandmarkById } from '../data/hotelLandmarks';
import { HOTEL_CENTER, HOTEL_GEO_ANCHOR, type LandmarkId } from '../utils/sceneMath';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';

interface LivePlaceDetails {
  displayName?: string;
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  nationalPhoneNumber?: string;
  googleMapsURI?: string;
  weekdayDescriptions?: string[];
}

interface KimberleyGoogleMapProps {
  activeLandmarkId: LandmarkId;
  onSelectLandmark: (id: LandmarkId) => void;
}

interface MapInnerProps {
  activeLandmarkId: LandmarkId;
  onSelectLandmark: (id: LandmarkId) => void;
  mapTypeId: 'hybrid' | 'satellite' | 'roadmap';
  onPlaceData: (data: LivePlaceDetails | null) => void;
}

function LandmarkPin({
  landmark,
  isActive,
  onSelect,
}: {
  landmark: (typeof HOTEL_LANDMARKS)[number];
  isActive: boolean;
  onSelect: (id: LandmarkId) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const handleClick = useCallback(() => {
    onSelect(landmark.id);
  }, [landmark.id, onSelect]);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={landmark.geoPosition}
        title={landmark.title}
        onClick={handleClick}
        zIndex={isActive ? 20 : 5}
      >
        <Pin
          background={isActive ? '#c2512f' : '#292524'}
          borderColor={isActive ? '#fff7ed' : '#a8a29e'}
          glyphColor={isActive ? '#ffffff' : '#fde68a'}
          scale={isActive ? 1.15 : 0.88}
        />
      </AdvancedMarker>
      {isActive && marker && landmark.id !== 'overview' && (
        <InfoWindow anchor={marker} maxWidth={220} headerDisabled>
          <div className="px-1 py-0.5 text-stone-900">
            <p className="text-xs font-semibold">{landmark.title}</p>
            <p className="mt-0.5 text-[11px] text-stone-600">
              {landmark.elevationSummary}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function MapSynchronizer({
  activeLandmarkId,
  onSelectLandmark,
  mapTypeId,
  onPlaceData,
}: MapInnerProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const onPlaceDataRef = useRef(onPlaceData);
  onPlaceDataRef.current = onPlaceData;

  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);

  // Pan map smoothly when user selects a 3D landmark
  useEffect(() => {
    if (!map) return;
    const targetLandmark = getLandmarkById(activeLandmarkId);
    map.panTo(targetLandmark.geoPosition);
    map.setZoom(activeLandmarkId === 'overview' ? 18 : 19);
  }, [map, activeLandmarkId]);

  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapTypeId);
  }, [map, mapTypeId]);

  // Fetch live Place details once via Places API (New) using request-key deduplication
  useEffect(() => {
    if (!placesLib) return;
    const requestKey = `protea-kimberley:${HOTEL_CENTER.lat},${HOTEL_CENTER.lng}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    if (!inFlightRef.current) {
      inFlightRef.current = (async () => {
        try {
          const { places } = await placesLib.Place.searchByText({
            textQuery: 'Protea Hotel by Marriott Kimberley',
            fields: [
              'displayName',
              'formattedAddress',
              'rating',
              'userRatingCount',
              'nationalPhoneNumber',
              'googleMapsURI',
              'regularOpeningHours',
            ],
            locationBias: {
              center: HOTEL_CENTER,
              radius: 300,
            },
            maxResultCount: 1,
          });
          lastFetchedKeyRef.current = requestKey;
          if (cancelled) return;
          const hotel = places?.[0];
          if (hotel) {
            onPlaceDataRef.current({
              displayName: hotel.displayName ?? undefined,
              formattedAddress: hotel.formattedAddress ?? undefined,
              rating: typeof hotel.rating === 'number' ? hotel.rating : undefined,
              userRatingCount:
                typeof hotel.userRatingCount === 'number'
                  ? hotel.userRatingCount
                  : undefined,
              nationalPhoneNumber: hotel.nationalPhoneNumber ?? undefined,
              googleMapsURI: hotel.googleMapsURI ?? undefined,
              weekdayDescriptions:
                hotel.regularOpeningHours?.weekdayDescriptions ?? undefined,
            });
          }
        } catch (err: unknown) {
          lastFetchedKeyRef.current = requestKey;
          const msg = err instanceof Error ? err.message : String(err);
          if (
            msg.includes('429') ||
            msg.includes('RESOURCE_EXHAUSTED') ||
            msg.includes('QuotaExceeded') ||
            msg.includes('OVER_QUERY_LIMIT')
          ) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
        } finally {
          inFlightRef.current = null;
        }
      })();
    }

    return () => {
      cancelled = true;
    };
  }, [placesLib]);

  return (
    <>
      {HOTEL_LANDMARKS.map((landmark) => (
        <LandmarkPin
          key={landmark.id}
          landmark={landmark}
          isActive={landmark.id === activeLandmarkId}
          onSelect={onSelectLandmark}
        />
      ))}
    </>
  );
}

export function KimberleyGoogleMap({
  activeLandmarkId,
  onSelectLandmark,
}: KimberleyGoogleMapProps) {
  const [mapTypeId, setMapTypeId] = useState<'hybrid' | 'satellite' | 'roadmap'>('hybrid');
  const [placeDetails, setPlaceDetails] = useState<LivePlaceDetails | null>(null);

  if (!MAPS_API_KEY) {
    return (
      <div
        className="flex h-full w-full flex-col items-center justify-center bg-stone-900 p-6 text-center text-stone-300"
        data-testid="kimberley-google-map"
      >
        <MapPin className="h-8 w-8 text-amber-400" />
        <p className="mt-2 text-sm font-semibold text-white">
          Google Maps API key unavailable
        </p>
        <p className="mt-1 max-w-sm text-xs text-stone-400">
          Enable Google Maps Platform to synchronize the satellite map of Protea Hotel Kimberley (-28.7402, 24.7552).
        </p>
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-stone-900"
      data-testid="kimberley-google-map"
      data-map-type={mapTypeId}
    >
      <APIProvider apiKey={MAPS_API_KEY} language="en" region="ZA">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={HOTEL_GEO_ANCHOR}
          defaultZoom={18}
          mapTypeId={mapTypeId}
          gestureHandling="greedy"
          disableDefaultUI
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          <MapSynchronizer
            activeLandmarkId={activeLandmarkId}
            onSelectLandmark={onSelectLandmark}
            mapTypeId={mapTypeId}
            onPlaceData={setPlaceDetails}
          />
        </GoogleMap>
      </APIProvider>

      {/* Compact Map Layer Switcher */}
      <div className="absolute top-3 right-3 z-10 flex items-center border border-stone-700 bg-stone-950/90 text-xs">
        {(['hybrid', 'satellite', 'roadmap'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setMapTypeId(mode)}
            className={`px-2.5 py-1.5 font-medium capitalize whitespace-nowrap transition-colors ${
              mapTypeId === mode
                ? 'bg-amber-600 text-white'
                : 'text-stone-300 hover:bg-stone-800 hover:text-white'
            }`}
          >
            {mode}
          </button>
        ))}
      </div>

      {/* Live Google Places (New) Hotel Card - positioned cleanly above Google logo */}
      {placeDetails && (
        <div className="absolute bottom-8 left-3 z-10 max-w-xs border border-stone-700/80 bg-stone-950/92 px-3 py-2.5 text-stone-100">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-white">
                {placeDetails.displayName}
              </p>
              {typeof placeDetails.rating === 'number' && (
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-amber-300">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  <span className="font-mono-tabular font-semibold">
                    {placeDetails.rating.toFixed(1)}
                  </span>
                  {typeof placeDetails.userRatingCount === 'number' && (
                    <span className="text-stone-400">
                      ({placeDetails.userRatingCount.toLocaleString()} reviews)
                    </span>
                  )}
                </div>
              )}
            </div>
            {placeDetails.googleMapsURI && (
              <a
                href={placeDetails.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 p-1 text-stone-300 hover:text-amber-300"
                aria-label="Open on Google Maps"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          {placeDetails.formattedAddress && (
            <p className="mt-1 text-[11px] leading-snug text-stone-300">
              {placeDetails.formattedAddress}
            </p>
          )}
          {placeDetails.nationalPhoneNumber && (
            <p className="mt-1 flex items-center gap-1 text-[11px] font-mono-tabular text-stone-400">
              <Phone className="h-3 w-3" />
              <span>{placeDetails.nationalPhoneNumber}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
