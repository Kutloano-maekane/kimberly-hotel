import { ChevronDown, ChevronUp, Compass, Fan, Film, Moon, Play, Square, Sun, Sunrise } from 'lucide-react';
import { HOTEL_LANDMARKS } from '../data/hotelLandmarks';
import {
  LIGHTING_RIGS,
  type LandmarkId,
  type LightingPresetId,
} from '../utils/sceneMath';

interface ControlDockProps {
  activeLandmarkId: LandmarkId;
  lightingPreset: LightingPresetId;
  spinWindmill: boolean;
  droneTourActive: boolean;
  mp4Rendering: boolean;
  collapsed: boolean;
  onSelectLandmark: (id: LandmarkId) => void;
  onSelectLighting: (id: LightingPresetId) => void;
  onToggleWindmill: () => void;
  onToggleDroneTour: () => void;
  onRenderMp4: () => void;
  onToggleCollapsed: () => void;
}

const LIGHTING_ORDER: LightingPresetId[] = ['golden_hour', 'midday', 'twilight'];

export function ControlDock({
  activeLandmarkId,
  lightingPreset,
  spinWindmill,
  droneTourActive,
  mp4Rendering,
  collapsed,
  onSelectLandmark,
  onSelectLighting,
  onToggleWindmill,
  onToggleDroneTour,
  onRenderMp4,
  onToggleCollapsed,
}: ControlDockProps) {
  if (collapsed) {
    return (
      <div className="pointer-events-auto flex justify-center border-t border-stone-800 bg-stone-950 px-4 py-1.5">
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded="false"
          className="flex items-center gap-1.5 text-xs font-medium text-stone-300 hover:text-white whitespace-nowrap shrink-0"
        >
          <ChevronUp className="h-3.5 w-3.5" />
          <span>Show Controls</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-auto border-t border-stone-800 bg-stone-950 px-4 py-2.5"
      data-testid="control-dock"
    >
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
        {/* Camera Landmarks */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Camera Presets">
          <span className="mr-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-stone-400">
            <Compass className="h-3.5 w-3.5 text-amber-500" />
            <span>Viewpoints</span>
          </span>
          {HOTEL_LANDMARKS.map((landmark) => {
            const active = !droneTourActive && landmark.id === activeLandmarkId;
            return (
              <button
                key={landmark.id}
                type="button"
                onClick={() => onSelectLandmark(landmark.id)}
                aria-pressed={active}
                className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'border-amber-500 bg-amber-600 text-white'
                    : 'border-stone-800 bg-stone-900 text-stone-300 hover:border-stone-600 hover:text-white'
                }`}
              >
                {landmark.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Lighting, Drone Tour, Windmill & Collapse Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleDroneTour}
            disabled={mp4Rendering}
            aria-pressed={droneTourActive}
            className={`flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 ${
              droneTourActive
                ? 'border-amber-400 bg-amber-600 text-white'
                : 'border-amber-700/70 bg-amber-950/50 text-amber-200 hover:border-amber-500 hover:text-white'
            }`}
          >
            {droneTourActive ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
            <span>{droneTourActive ? 'Stop Tour' : 'Drone Tour'}</span>
          </button>

          <button
            type="button"
            onClick={onRenderMp4}
            aria-pressed={mp4Rendering}
            className={`flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              mp4Rendering
                ? 'border-amber-400 bg-amber-600 text-white'
                : 'border-stone-700 bg-stone-900 text-stone-200 hover:border-amber-500 hover:text-white'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            <span>{mp4Rendering ? 'Rendering MP4...' : 'Render MP4'}</span>
          </button>

          <div className="flex items-center border border-stone-800 bg-stone-900" role="group" aria-label="Lighting">
            {LIGHTING_ORDER.map((presetId) => {
              const rig = LIGHTING_RIGS[presetId];
              const active = presetId === lightingPreset;
              const Icon =
                presetId === 'golden_hour'
                  ? Sunrise
                  : presetId === 'midday'
                    ? Sun
                    : Moon;
              return (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => onSelectLighting(presetId)}
                  aria-pressed={active}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-stone-100 text-stone-950'
                      : 'text-stone-300 hover:bg-stone-800 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{rig.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleWindmill}
            aria-pressed={spinWindmill}
            className={`flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              spinWindmill
                ? 'border-emerald-700 bg-emerald-950/70 text-emerald-200'
                : 'border-stone-800 bg-stone-900 text-stone-300 hover:border-stone-600'
            }`}
          >
            <Fan className={`h-3.5 w-3.5 ${spinWindmill ? 'animate-spin' : ''}`} />
            <span>{spinWindmill ? 'Windmill On' : 'Windmill Paused'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-expanded="true"
            className="flex items-center gap-1 border border-stone-800 bg-stone-900 px-2.5 py-1.5 text-xs font-medium text-stone-300 hover:border-stone-600 hover:text-white whitespace-nowrap shrink-0"
          >
            <ChevronDown className="h-3.5 w-3.5" />
            <span>Hide Controls</span>
          </button>
        </div>
      </div>
    </div>
  );
}
