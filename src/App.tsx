import { useCallback, useEffect, useRef, useState } from 'react';
import { Columns2, Cuboid, Layers, Map as MapIcon } from 'lucide-react';
import { ControlDock } from './components/ControlDock';
import { FormaInspectorDrawer } from './components/FormaInspectorDrawer';
import { KimberleyGoogleMap } from './components/KimberleyGoogleMap';
import { Mp4ExportCard, type Mp4ExportStatus } from './components/Mp4ExportCard';
import {
  ProteaScene3D,
  type Mp4RenderProgress,
  type Mp4RenderResult,
  type ProteaSceneHandle,
} from './components/ProteaScene3D';
import type { Mp4QualityPreset } from './utils/mp4Export';
import type { LandmarkId, LightingPresetId } from './utils/sceneMath';

type WorkspaceLayout = 'split' | '3d' | 'map';

export default function App() {
  const [layout, setLayout] = useState<WorkspaceLayout>('split');
  const [activeLandmarkId, setActiveLandmarkId] = useState<LandmarkId>('overview');
  const [cameraRequestKey, setCameraRequestKey] = useState(0);
  const [lightingPreset, setLightingPreset] =
    useState<LightingPresetId>('golden_hour');
  const [spinWindmill, setSpinWindmill] = useState(true);
  const [droneTourActive, setDroneTourActive] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const sceneHandleRef = useRef<ProteaSceneHandle | null>(null);
  const mp4AbortRef = useRef<AbortController | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [pendingMp4Quality, setPendingMp4Quality] = useState<Mp4QualityPreset | null>(null);
  const [mp4Status, setMp4Status] = useState<Mp4ExportStatus>('idle');
  const [mp4Quality, setMp4Quality] = useState<Mp4QualityPreset>('720p');
  const [mp4Progress, setMp4Progress] = useState<Mp4RenderProgress | null>(null);
  const [mp4Result, setMp4Result] = useState<
    (Mp4RenderResult & { objectUrl: string; filename: string }) | null
  >(null);
  const [mp4Error, setMp4Error] = useState<string | null>(null);

  // Listen to global Case A Google Maps quota-exceeded event
  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Keyboard shortcut: 'H' toggles bottom ControlDock
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (
        ev.target instanceof HTMLInputElement ||
        ev.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (ev.key === 'h' || ev.key === 'H') {
        setControlsCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectLandmark = useCallback((id: LandmarkId) => {
    setDroneTourActive(false);
    setActiveLandmarkId(id);
    setCameraRequestKey((k) => k + 1);
  }, []);

  const handleToggleDroneTour = useCallback(() => {
    setDroneTourActive((prev) => {
      if (!prev && layout === 'map') {
        setLayout('split');
      }
      return !prev;
    });
  }, [layout]);

  const handleDroneTourEnd = useCallback(() => {
    setDroneTourActive(false);
    setActiveLandmarkId('porte_cochere');
  }, []);

  const triggerDownload = useCallback((url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const startMp4Render = useCallback(
    async (quality: Mp4QualityPreset) => {
      if (mp4Status === 'rendering') return;
      if (layout === 'map' || !sceneHandleRef.current || !sceneReady) {
        if (layout === 'map') {
          setLayout('split');
        }
        setPendingMp4Quality(quality);
        setMp4Quality(quality);
        setMp4Status('rendering');
        setMp4Progress(null);
        setMp4Error(null);
        return;
      }

      setPendingMp4Quality(null);
      setDroneTourActive(false);
      setMp4Quality(quality);
      setMp4Status('rendering');
      setMp4Progress({ frame: 0, totalFrames: 456, phaseLabel: 'Preparing MP4 encoder...' });
      setMp4Error(null);

      const abortController = new AbortController();
      mp4AbortRef.current = abortController;

      try {
        const res = await sceneHandleRef.current.renderDroneTourMp4(
          quality,
          (info) => setMp4Progress(info),
          abortController.signal
        );
        const objectUrl = URL.createObjectURL(res.blob);
        const filename = `protea-hotel-kimberley-drone-tour.${res.extension}`;
        setMp4Result((prev) => {
          if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
          return { ...res, objectUrl, filename };
        });
        setMp4Status('ready');
        setActiveLandmarkId('porte_cochere');
        triggerDownload(objectUrl, filename);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setMp4Status('idle');
        } else {
          setMp4Error(
            err instanceof Error ? err.message : 'Unable to render MP4 video.'
          );
          setMp4Status('error');
        }
      } finally {
        mp4AbortRef.current = null;
      }
    },
    [layout, mp4Status, sceneReady, triggerDownload]
  );

  // Resume queued MP4 render once 3D viewport mounts & finishes loading
  useEffect(() => {
    if (pendingMp4Quality && sceneReady && sceneHandleRef.current) {
      const q = pendingMp4Quality;
      setPendingMp4Quality(null);
      void startMp4Render(q);
    }
  }, [pendingMp4Quality, sceneReady, startMp4Render]);

  // Abort active render on unmount
  useEffect(() => {
    return () => {
      mp4AbortRef.current?.abort();
    };
  }, []);

  // Revoke previous blob URL when replaced or unmounted
  useEffect(() => {
    const url = mp4Result?.objectUrl;
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [mp4Result?.objectUrl]);

  const handleCancelMp4 = useCallback(() => {
    setPendingMp4Quality(null);
    mp4AbortRef.current?.abort();
    setMp4Status('idle');
  }, []);

  const handleCloseMp4 = useCallback(() => {
    setMp4Status('idle');
    setMp4Result((prev) => {
      if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
      return null;
    });
  }, []);

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden bg-stone-950 text-stone-100"
      data-state={layout}
      data-landmark={activeLandmarkId}
    >
      {/* Case A Demo Key Quota Exceeded Banner */}
      {quotaExceeded && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* 3-Zone Top Bar */}
      <header className="z-30 flex shrink-0 items-center justify-between gap-4 border-b border-stone-800 bg-stone-950 px-4 py-2.5">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-baseline gap-3 min-w-0">
          <h1 className="truncate font-display text-base font-bold tracking-tight text-white">
            Protea Kimberley Twin
          </h1>
          <span className="hidden sm:inline font-mono-tabular text-xs text-stone-400 whitespace-nowrap">
            -28.7402° S · 24.7552° E · Forma 3D
          </span>
        </div>

        {/* Zone 2: Concise View Mode Switcher */}
        <nav
          className="flex items-center border border-stone-800 bg-stone-900"
          aria-label="Viewport Layout"
        >
          <button
            type="button"
            onClick={() => setLayout('split')}
            aria-pressed={layout === 'split'}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              layout === 'split'
                ? 'bg-stone-100 text-stone-950'
                : 'text-stone-300 hover:bg-stone-800 hover:text-white'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Split View</span>
          </button>
          <button
            type="button"
            onClick={() => setLayout('3d')}
            aria-pressed={layout === '3d'}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              layout === '3d'
                ? 'bg-stone-100 text-stone-950'
                : 'text-stone-300 hover:bg-stone-800 hover:text-white'
            }`}
          >
            <Cuboid className="h-3.5 w-3.5" />
            <span>3D Twin</span>
          </button>
          <button
            type="button"
            onClick={() => setLayout('map')}
            aria-pressed={layout === 'map'}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              layout === 'map'
                ? 'bg-stone-100 text-stone-950'
                : 'text-stone-300 hover:bg-stone-800 hover:text-white'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>Satellite Map</span>
          </button>
        </nav>

        {/* Zone 3: Single Primary Action CTA */}
        <button
          type="button"
          onClick={() => setInspectorOpen((prev) => !prev)}
          aria-expanded={inspectorOpen}
          className="flex items-center gap-1.5 bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 whitespace-nowrap shrink-0 transition-colors"
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Forma CAD</span>
        </button>
      </header>

      {/* Main Split / Single Workspace */}
      <main className="relative flex flex-1 min-h-0 overflow-hidden">
        {layout !== 'map' && (
          <section
            aria-label="3D Architectural Model Viewport"
            className={`relative h-full min-w-0 ${
              layout === 'split'
                ? 'w-full md:w-[58%] border-r border-stone-800'
                : 'w-full'
            }`}
          >
            <ProteaScene3D
              activeLandmarkId={activeLandmarkId}
              lightingPreset={lightingPreset}
              spinWindmill={spinWindmill}
              droneTourActive={droneTourActive}
              cameraRequestKey={cameraRequestKey}
              sceneHandleRef={sceneHandleRef}
              onReadyChange={setSceneReady}
              onSelectLandmark={handleSelectLandmark}
              onDroneTourEnd={handleDroneTourEnd}
            />
            <Mp4ExportCard
              status={mp4Status}
              quality={mp4Quality}
              progress={mp4Progress}
              result={mp4Result}
              errorMessage={mp4Error}
              onCancel={handleCancelMp4}
              onDownload={() => {
                if (mp4Result) {
                  triggerDownload(mp4Result.objectUrl, mp4Result.filename);
                }
              }}
              onRenderQuality={(q) => void startMp4Render(q)}
              onClose={handleCloseMp4}
            />
          </section>
        )}

        {layout !== '3d' && (
          <section
            aria-label="Google Maps Platform Satellite View"
            className={`relative h-full min-w-0 ${
              layout === 'split'
                ? 'hidden md:block md:w-[42%]'
                : 'w-full'
            }`}
          >
            <KimberleyGoogleMap
              activeLandmarkId={activeLandmarkId}
              onSelectLandmark={handleSelectLandmark}
            />
          </section>
        )}
      </main>

      {/* Collapsible Bottom Control Dock */}
      <ControlDock
        activeLandmarkId={activeLandmarkId}
        lightingPreset={lightingPreset}
        spinWindmill={spinWindmill}
        droneTourActive={droneTourActive}
        mp4Rendering={mp4Status === 'rendering'}
        collapsed={controlsCollapsed}
        onSelectLandmark={handleSelectLandmark}
        onSelectLighting={setLightingPreset}
        onToggleWindmill={() => setSpinWindmill((prev) => !prev)}
        onToggleDroneTour={handleToggleDroneTour}
        onRenderMp4={() => void startMp4Render(mp4Quality)}
        onToggleCollapsed={() => setControlsCollapsed((prev) => !prev)}
      />

      {/* Forma CAD Blueprint & Real Photo Inspector Drawer */}
      <FormaInspectorDrawer
        open={inspectorOpen}
        activeLandmarkId={activeLandmarkId}
        onClose={() => setInspectorOpen(false)}
      />
    </div>
  );
}
