import { DRONE_TOUR_DURATION_SEC } from './sceneMath';

export type Mp4QualityPreset = '720p' | '1080p';

export interface Mp4QualityConfig {
  id: Mp4QualityPreset;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
}

export const MP4_QUALITY_PRESETS: Record<Mp4QualityPreset, Mp4QualityConfig> = {
  '720p': {
    id: '720p',
    label: '720p HD (1280×720 · 30 fps)',
    shortLabel: '720p HD',
    width: 1280,
    height: 720,
    fps: 30,
    bitrate: 5_000_000,
  },
  '1080p': {
    id: '1080p',
    label: '1080p Full HD (1920×1080 · 30 fps)',
    shortLabel: '1080p FHD',
    width: 1920,
    height: 1080,
    fps: 30,
    bitrate: 9_000_000,
  },
};

export interface Mp4RenderPlan {
  width: number;
  height: number;
  fps: number;
  flightFrames: number;
  holdFrames: number;
  totalFrames: number;
  frameDurationUs: number;
  durationSec: number;
}

export type MuxerCodec = 'avc' | 'vp9' | 'av1';

export interface SupportedEncoderChoice {
  webCodec: string;
  muxerCodec: MuxerCodec;
  config: VideoEncoderConfig;
}

export function buildMp4RenderPlan(options: {
  width: number;
  height: number;
  fps?: number;
  flightSeconds?: number;
  holdSeconds?: number;
}): Mp4RenderPlan {
  const width = Math.max(2, Math.floor(options.width / 2) * 2);
  const height = Math.max(2, Math.floor(options.height / 2) * 2);
  const fps = Math.max(1, Math.round(options.fps ?? 30));
  const flightSeconds = Math.max(1, options.flightSeconds ?? DRONE_TOUR_DURATION_SEC);
  const holdSeconds = Math.max(0, options.holdSeconds ?? 1.2);

  const flightFrames = Math.max(2, Math.round(flightSeconds * fps));
  const holdFrames = Math.round(holdSeconds * fps);
  const totalFrames = flightFrames + holdFrames;
  const frameDurationUs = Math.round(1_000_000 / fps);

  return {
    width,
    height,
    fps,
    flightFrames,
    holdFrames,
    totalFrames,
    frameDurationUs,
    durationSec: Number((totalFrames / fps).toFixed(1)),
  };
}

export function getTourProgressForFrame(
  frameIndex: number,
  plan: Mp4RenderPlan
): number {
  if (frameIndex <= 0) return 0;
  if (frameIndex >= plan.flightFrames - 1) return 1;
  return Math.max(0, Math.min(1, frameIndex / (plan.flightFrames - 1)));
}

export function mapWebCodecToMuxerCodec(webCodec: string): MuxerCodec {
  if (webCodec.startsWith('vp09')) return 'vp9';
  if (webCodec.startsWith('av01')) return 'av1';
  return 'avc';
}

const ENCODER_CODEC_CANDIDATES = [
  'avc1.4d002a',
  'avc1.640028',
  'avc1.42001f',
  'avc1.42E01E',
  'vp09.00.10.08',
  'av01.0.04M.08',
];

export async function selectSupportedVideoEncoderConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<SupportedEncoderChoice | null> {
  if (typeof VideoEncoder === 'undefined') {
    return null;
  }

  for (const webCodec of ENCODEC_CODEC_CANDIDATES) {
    const config: VideoEncoderConfig = {
      codec: webCodec,
      width,
      height,
      bitrate,
      framerate: fps,
      ...(webCodec.startsWith('avc1') ? { avc: { format: 'avc' as const } } : {}),
    };
    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported) {
        return {
          webCodec,
          muxerCodec: mapWebCodecToMuxerCodec(webCodec),
          config: support.config ?? config,
        };
      }
    } catch {
      // Try next codec candidate
    }
  }
  return null;
}

export function selectMediaRecorderMp4MimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1.4d002a',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
