import { Download, Film, RefreshCw, X } from 'lucide-react';
import {
  MP4_QUALITY_PRESETS,
  type Mp4QualityPreset,
  formatBytes,
} from '../utils/mp4Export';
import type { Mp4RenderProgress, Mp4RenderResult } from './ProteaScene3D';

export type Mp4ExportStatus = 'idle' | 'rendering' | 'ready' | 'error';

interface Mp4ExportCardProps {
  status: Mp4ExportStatus;
  quality: Mp4QualityPreset;
  progress: Mp4RenderProgress | null;
  result: (Mp4RenderResult & { objectUrl: string; filename: string }) | null;
  errorMessage: string | null;
  onCancel: () => void;
  onDownload: () => void;
  onRenderQuality: (quality: Mp4QualityPreset) => void;
  onClose: () => void;
}

export function Mp4ExportCard({
  status,
  quality,
  progress,
  result,
  errorMessage,
  onCancel,
  onDownload,
  onRenderQuality,
  onClose,
}: Mp4ExportCardProps) {
  if (status === 'idle') return null;

  const preset = MP4_QUALITY_PRESETS[quality];
  const pct =
    progress && progress.totalFrames > 0
      ? Math.min(100, Math.round((progress.frame / progress.totalFrames) * 100))
      : 0;
  const altQuality: Mp4QualityPreset = quality === '720p' ? '1080p' : '720p';

  return (
    <div
      data-testid="mp4-export-card"
      data-mp4-status={status}
      className="pointer-events-auto absolute bottom-3 right-3 z-30 w-80 sm:w-96 border border-stone-700 bg-stone-950/95 text-stone-100 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-stone-800 px-3 py-2">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 text-amber-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-stone-200">
            {status === 'rendering'
              ? 'Rendering Tour Video'
              : status === 'ready'
                ? `${result?.codecLabel ?? 'MP4'} Ready`
                : 'MP4 Export Issue'}
          </span>
        </div>
        <button
          type="button"
          onClick={status === 'rendering' ? onCancel : onClose}
          aria-label={status === 'rendering' ? 'Cancel MP4 Render' : 'Close MP4 Preview'}
          className="p-1 text-stone-400 hover:text-white transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {status === 'rendering' && (
        <div className="space-y-2.5 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-stone-300">{preset.label}</span>
            <span className="font-mono-tabular font-semibold text-amber-400">
              {pct}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden bg-stone-800">
            <div
              className="h-full bg-amber-500 transition-[width] duration-75"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-stone-400">
            <span className="truncate pr-2">
              {progress?.phaseLabel ?? 'Preparing WebCodecs encoder...'}
            </span>
            <span className="font-mono-tabular shrink-0">
              {progress ? `${progress.frame}/${progress.totalFrames}` : '0/456'}
            </span>
          </div>
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="border border-stone-700 bg-stone-900 px-2.5 py-1 text-xs font-medium text-stone-200 hover:border-stone-500 hover:text-white whitespace-nowrap shrink-0"
            >
              Cancel Render
            </button>
          </div>
        </div>
      )}

      {status === 'ready' && result && (
        <div>
          <video
            src={result.objectUrl}
            controls
            playsInline
            loop
            muted
            className="aspect-video w-full bg-black border-b border-stone-800"
          />
          <div className="space-y-2.5 p-3">
            <div className="flex items-center justify-between font-mono-tabular text-[11px] text-stone-400">
              <span>
                {result.width}×{result.height} · {result.durationSec}s · {result.frameCount} frames
              </span>
              <span className="text-stone-200">{formatBytes(result.blob.size)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onDownload}
                className="flex flex-1 items-center justify-center gap-1.5 bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 whitespace-nowrap shrink-0 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download .{result.extension}</span>
              </button>
              <button
                type="button"
                onClick={() => onRenderQuality(altQuality)}
                className="flex items-center gap-1.5 border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs font-medium text-stone-200 hover:border-stone-500 hover:text-white whitespace-nowrap shrink-0 transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{MP4_QUALITY_PRESETS[altQuality].shortLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="space-y-2.5 p-3">
          <p className="text-xs text-red-300">
            {errorMessage ?? 'Unable to export MP4 in this browser.'}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onRenderQuality(quality)}
              className="bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-500 whitespace-nowrap shrink-0"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={onClose}
              className="border border-stone-700 bg-stone-900 px-3 py-1 text-xs font-medium text-stone-200 hover:text-white whitespace-nowrap shrink-0"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
