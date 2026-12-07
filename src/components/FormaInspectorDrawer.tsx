import { Box, Download, FileCode2, X } from 'lucide-react';
import { FORMA_MODEL_SPEC, getLandmarkById } from '../data/hotelLandmarks';
import type { LandmarkId } from '../utils/sceneMath';

interface FormaInspectorDrawerProps {
  open: boolean;
  activeLandmarkId: LandmarkId;
  onClose: () => void;
}

export function FormaInspectorDrawer({
  open,
  activeLandmarkId,
  onClose,
}: FormaInspectorDrawerProps) {
  if (!open) return null;

  const landmark = getLandmarkById(activeLandmarkId);

  return (
    <aside
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-stone-800 bg-stone-950 text-stone-100 shadow-2xl"
      aria-label="Forma CAD and Reference Inspector"
      data-testid="forma-inspector-drawer"
    >
      <div className="flex items-center justify-between border-b border-stone-800 px-4 py-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-amber-400">
            Forma Parametric Spec
          </p>
          <h2 className="text-base font-semibold text-white">
            {landmark.title}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Forma CAD drawer"
          className="border border-stone-800 bg-stone-900 p-1.5 text-stone-300 hover:border-stone-600 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {/* Selected Landmark Photo Comparison */}
        <section>
          <div className="flex items-baseline justify-between text-xs text-stone-400">
            <span className="font-medium uppercase tracking-wider text-stone-300">
              Real Site Reference
            </span>
            <span className="font-mono-tabular">
              {landmark.geoPosition.lat.toFixed(5)}, {landmark.geoPosition.lng.toFixed(5)}
            </span>
          </div>
          <div className="mt-2 overflow-hidden border border-stone-800 bg-stone-900">
            <img
              src={landmark.referenceImage}
              alt={landmark.referenceCaption}
              className="h-48 w-full object-cover"
              referrerPolicy="no-referrer"
            />
            <p className="border-t border-stone-800 px-3 py-2 text-xs text-stone-300">
              {landmark.referenceCaption}
            </p>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-stone-300">
            {landmark.architecturalNote}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-400">
            <span>
              Group: <strong className="font-mono-tabular text-stone-200">{landmark.formaGroup}</strong>
            </span>
            <span>
              Height: <strong className="font-mono-tabular text-stone-200">{landmark.elevationSummary}</strong>
            </span>
          </div>
        </section>

        {/* Forma Orthographic CAD Blueprint */}
        <section className="border-t border-stone-800 pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium uppercase tracking-wider text-stone-300">
              Forma 3-View Orthographic Blueprint
            </span>
            <span className="font-mono-tabular text-stone-400">
              {FORMA_MODEL_SPEC.orientationDeg}° NNW-SSE
            </span>
          </div>
          <div className="mt-2 border border-stone-700 bg-stone-100 p-2">
            <img
              src={FORMA_MODEL_SPEC.blueprintSvgPath}
              alt="Forma orthographic blueprint of Protea Hotel Kimberley"
              className="h-44 w-full object-contain"
            />
          </div>
        </section>

        {/* Compiled Forma CAD Metrics & Source Downloads */}
        <section className="border-t border-stone-800 pt-4">
          <h3 className="text-xs font-medium uppercase tracking-wider text-stone-300">
            Watertight Solid Statistics
          </h3>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div className="border border-stone-800 bg-stone-900/70 px-3 py-2">
              <dt className="text-stone-400">Watertight Meshes</dt>
              <dd className="mt-0.5 font-mono-tabular text-sm font-semibold text-white">
                {FORMA_MODEL_SPEC.watertightMeshes}
              </dd>
            </div>
            <div className="border border-stone-800 bg-stone-900/70 px-3 py-2">
              <dt className="text-stone-400">Scene Groups</dt>
              <dd className="mt-0.5 font-mono-tabular text-sm font-semibold text-white">
                {FORMA_MODEL_SPEC.namedGroups}
              </dd>
            </div>
            <div className="border border-stone-800 bg-stone-900/70 px-3 py-2">
              <dt className="text-stone-400">Instanced Parts</dt>
              <dd className="mt-0.5 font-mono-tabular text-sm font-semibold text-white">
                {FORMA_MODEL_SPEC.instancedParts}
              </dd>
            </div>
            <div className="border border-stone-800 bg-stone-900/70 px-3 py-2">
              <dt className="text-stone-400">PBR Materials</dt>
              <dd className="mt-0.5 font-mono-tabular text-sm font-semibold text-white">
                {FORMA_MODEL_SPEC.materialsCount}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-col gap-2">
            <a
              href={FORMA_MODEL_SPEC.sourcePath}
              download="protea_hotel_kimberley.forma"
              className="flex items-center justify-between border border-stone-700 bg-stone-900 px-3 py-2 text-xs font-medium text-stone-100 hover:border-amber-500 hover:text-amber-300"
            >
              <span className="flex items-center gap-2">
                <FileCode2 className="h-4 w-4 text-amber-400" />
                <span>Download Forma Parametric Source (.forma)</span>
              </span>
              <Download className="h-3.5 w-3.5" />
            </a>
            <a
              href={FORMA_MODEL_SPEC.glbPath}
              download="protea_hotel_kimberley.glb"
              className="flex items-center justify-between border border-stone-700 bg-stone-900 px-3 py-2 text-xs font-medium text-stone-100 hover:border-amber-500 hover:text-amber-300"
            >
              <span className="flex items-center gap-2">
                <Box className="h-4 w-4 text-amber-400" />
                <span>Download Compiled glTF 2.0 Scene (.glb)</span>
              </span>
              <Download className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>
      </div>
    </aside>
  );
}
