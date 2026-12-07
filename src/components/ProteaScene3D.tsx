import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { FORMA_MODEL_SPEC, getLandmarkById } from '../data/hotelLandmarks';
import {
  MP4_QUALITY_PRESETS,
  type Mp4QualityPreset,
  buildMp4RenderPlan,
  getTourProgressForFrame,
  selectMediaRecorderMp4MimeType,
  selectSupportedVideoEncoderConfig,
} from '../utils/mp4Export';
import {
  DRONE_TOUR_DURATION_SEC,
  LIGHTING_RIGS,
  type LandmarkId,
  type LightingPresetId,
  classifyFormaNodeGroup,
  computeWindmillAxleDirection,
  dampValue,
  evaluateDroneTour,
} from '../utils/sceneMath';

export interface Mp4RenderProgress {
  frame: number;
  totalFrames: number;
  phaseLabel: string;
}

export interface Mp4RenderResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  width: number;
  height: number;
  durationSec: number;
  frameCount: number;
  codecLabel: string;
}

export interface ProteaSceneHandle {
  renderDroneTourMp4: (
    quality: Mp4QualityPreset,
    onProgress: (info: Mp4RenderProgress) => void,
    signal: AbortSignal
  ) => Promise<Mp4RenderResult>;
}

interface ProteaScene3DProps {
  activeLandmarkId: LandmarkId;
  lightingPreset: LightingPresetId;
  spinWindmill: boolean;
  droneTourActive: boolean;
  cameraRequestKey: number;
  sceneHandleRef?: MutableRefObject<ProteaSceneHandle | null>;
  onReadyChange?: (ready: boolean) => void;
  onSelectLandmark: (id: LandmarkId) => void;
  onDroneTourEnd: () => void;
}

function createMicroReliefTexture(contrast: number, scaleStreakX = 1): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(size, size);
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const streak = scaleStreakX > 1 ? Math.sin((x / size) * Math.PI * 16) * 18 : 0;
        const v = Math.max(0, Math.min(255, Math.round(128 + (nextRand() - 0.5) * contrast + streak)));
        imgData.data[idx] = v;
        imgData.data[idx + 1] = v;
        imgData.data[idx + 2] = v;
        imgData.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

export function ProteaScene3D({
  activeLandmarkId,
  lightingPreset,
  spinWindmill,
  droneTourActive,
  cameraRequestKey,
  sceneHandleRef,
  onReadyChange,
  onSelectLandmark,
  onDroneTourEnd,
}: ProteaScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const tourPhaseElRef = useRef<HTMLSpanElement | null>(null);
  const onSelectRef = useRef(onSelectLandmark);
  onSelectRef.current = onSelectLandmark;

  const onReadyChangeRef = useRef(onReadyChange);
  onReadyChangeRef.current = onReadyChange;

  const onDroneTourEndRef = useRef(onDroneTourEnd);
  onDroneTourEndRef.current = onDroneTourEnd;

  const spinWindmillRef = useRef(spinWindmill);
  spinWindmillRef.current = spinWindmill;

  const droneTourRef = useRef({
    active: droneTourActive,
    elapsedSec: 0,
    lastTickMs: 0,
  });
  const exportingRef = useRef(false);
  const modelLoadedRef = useRef(false);

  const lightingRef = useRef<LightingPresetId>(lightingPreset);
  lightingRef.current = lightingPreset;

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [contextLost, setContextLost] = useState(false);

  const cameraGoalRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    position: new THREE.Vector3(...getLandmarkById(activeLandmarkId).cameraPosition),
    target: new THREE.Vector3(...getLandmarkById(activeLandmarkId).cameraTarget),
  });

  const applyLightingRef = useRef<((preset: LightingPresetId) => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  const lastCameraRequestKeyRef = useRef(cameraRequestKey);

  // Start or stop drone tour
  useEffect(() => {
    droneTourRef.current.active = droneTourActive;
    if (droneTourActive) {
      droneTourRef.current.elapsedSec = 0;
      droneTourRef.current.lastTickMs = 0;
      cameraGoalRef.current.active = false;
      requestRenderRef.current?.();
    }
  }, [droneTourActive]);

  // Trigger camera transition whenever preset selection or explicit request changes
  useEffect(() => {
    if (droneTourRef.current.active) return;
    if (cameraRequestKey === lastCameraRequestKeyRef.current && activeLandmarkId === 'porte_cochere') {
      return;
    }
    lastCameraRequestKeyRef.current = cameraRequestKey;
    const landmark = getLandmarkById(activeLandmarkId);
    cameraGoalRef.current.position.set(...landmark.cameraPosition);
    cameraGoalRef.current.target.set(...landmark.cameraTarget);
    cameraGoalRef.current.active = true;
    requestRenderRef.current?.();
  }, [activeLandmarkId, cameraRequestKey]);

  // Apply lighting rig whenever lighting preset changes
  useEffect(() => {
    applyLightingRef.current?.(lightingPreset);
    requestRenderRef.current?.();
  }, [lightingPreset]);

  // Initialize Three.js renderer, sky, lighting, and Forma GLB model once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let renderer: THREE.WebGLRenderer;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl =
        probeCanvas.getContext('webgl2') ?? probeCanvas.getContext('webgl');
      if (!probeGl) {
        setLoadState('error');
        return;
      }
      const debugExt = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rendererName = debugExt
        ? String(probeGl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL))
        : '';
      const isSoftwareGl =
        /swiftshader|software|llvmpipe|mesa offscreen|angle.*swiftshader/i.test(
          rendererName
        );

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        preserveDrawingBuffer: isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = LIGHTING_RIGS[lightingRef.current].exposure;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const width = Math.max(container.clientWidth, 1);
      const height = Math.max(container.clientHeight, 1);
      renderer.setSize(width, height, false);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();
      const initialRig = LIGHTING_RIGS[lightingRef.current];
      scene.fog = new THREE.FogExp2(initialRig.fogColor, initialRig.fogDensity);
      scene.background = new THREE.Color(initialRig.fogColor);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = initialRig.envIntensity;

      const sky = new Sky();
      sky.scale.setScalar(1200);
      scene.add(sky);

      // Seamless outer Karoo ground skirt bordering the Forma site slab (-68..98 X, -60..62 Z)
      const skirtMat = new THREE.MeshStandardMaterial({
        color: '#78694d',
        roughness: 0.94,
        metalness: 0.0,
      });
      const skirtGroup = new THREE.Group();
      skirtGroup.name = 'horizon_skirt';
      const westSkirt = new THREE.Mesh(new THREE.PlaneGeometry(700, 1400), skirtMat);
      westSkirt.rotation.x = -Math.PI / 2;
      westSkirt.position.set(-67.5 - 350, -0.06, 0);
      const eastSkirt = new THREE.Mesh(new THREE.PlaneGeometry(700, 1400), skirtMat);
      eastSkirt.rotation.x = -Math.PI / 2;
      eastSkirt.position.set(97.5 + 350, -0.45, 0);
      const northSkirt = new THREE.Mesh(new THREE.PlaneGeometry(166, 700), skirtMat);
      northSkirt.rotation.x = -Math.PI / 2;
      northSkirt.position.set(15, -0.06, -59.5 - 350);
      const southSkirt = new THREE.Mesh(new THREE.PlaneGeometry(166, 700), skirtMat);
      southSkirt.rotation.x = -Math.PI / 2;
      southSkirt.position.set(15, -0.06, 61.5 + 350);
      skirtGroup.add(westSkirt, eastSkirt, northSkirt, southSkirt);
      scene.add(skirtGroup);

      const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 900);
      const initialLandmark = getLandmarkById(activeLandmarkId);
      camera.position.set(...initialLandmark.cameraPosition);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...initialLandmark.cameraTarget);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.maxPolarAngle = Math.PI * 0.485;
      controls.minDistance = 0.5;
      controls.maxDistance = 220;
      controls.update();

      const hemiLight = new THREE.HemisphereLight(
        initialRig.hemiSkyColor,
        initialRig.hemiGroundColor,
        initialRig.hemiIntensity
      );
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(
        initialRig.sunColor,
        initialRig.sunIntensity
      );
      if (!isSoftwareGl) {
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.set(1024, 1024);
        sunLight.shadow.camera.near = 10;
        sunLight.shadow.camera.far = 260;
        sunLight.shadow.camera.left = -85;
        sunLight.shadow.camera.right = 85;
        sunLight.shadow.camera.top = 85;
        sunLight.shadow.camera.bottom = -85;
        sunLight.shadow.bias = -0.0005;
      }
      scene.add(sunLight);

      const lobbyLight = new THREE.PointLight('#ffb76b', initialRig.courtyardLampIntensity, 28, 1.8);
      lobbyLight.position.set(-10.0, 3.2, 1.5);
      scene.add(lobbyLight);

      const courtyardLamp = new THREE.PointLight('#ffc880', initialRig.courtyardLampIntensity * 0.8, 34, 1.8);
      courtyardLamp.position.set(10.5, 4.0, -22.0);
      scene.add(courtyardLamp);

      const sunVector = new THREE.Vector3();
      const warmGlassMaterials: THREE.MeshStandardMaterial[] = [];

      const applyLighting = (presetId: LightingPresetId) => {
        const rig = LIGHTING_RIGS[presetId];
        renderer.toneMappingExposure = rig.exposure;
        scene.environmentIntensity = rig.envIntensity;

        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.set(rig.fogColor);
          scene.fog.density = rig.fogDensity;
        }
        if (scene.background instanceof THREE.Color) {
          scene.background.set(rig.fogColor);
        }

        const phi = THREE.MathUtils.degToRad(90 - rig.sunElevationDeg);
        const theta = THREE.MathUtils.degToRad(rig.sunAzimuthDeg);
        sunVector.setFromSphericalCoords(1, phi, theta);

        const skyUniforms = sky.material.uniforms;
        skyUniforms.turbidity.value = presetId === 'twilight' ? 8.5 : 4.2;
        skyUniforms.rayleigh.value = presetId === 'twilight' ? 2.6 : 1.35;
        skyUniforms.mieCoefficient.value = presetId === 'golden_hour' ? 0.008 : 0.004;
        skyUniforms.mieDirectionalG.value = 0.82;
        skyUniforms.sunPosition.value.copy(sunVector);

        sunLight.position.copy(sunVector).multiplyScalar(140);
        sunLight.color.set(rig.sunColor);
        sunLight.intensity = rig.sunIntensity;

        hemiLight.color.set(rig.hemiSkyColor);
        hemiLight.groundColor.set(rig.hemiGroundColor);
        hemiLight.intensity = rig.hemiIntensity;

        lobbyLight.intensity = rig.courtyardLampIntensity;
        courtyardLamp.intensity = rig.courtyardLampIntensity * 0.8;

        for (const mat of warmGlassMaterials) {
          mat.emissiveIntensity = rig.warmGlassEmissive;
        }
      };

      applyLightingRef.current = applyLighting;
      applyLighting(lightingRef.current);

      const microBumpMasonry = createMicroReliefTexture(44, 1);
      const microBumpCorrugated = createMicroReliefTexture(24, 2);
      const createdTextures = [microBumpMasonry, microBumpCorrugated];

      let windmillRotor: THREE.Object3D | null = null;
      const rotorAxleVec = computeWindmillAxleDirection(-25);
      const rotorAxleAxis = new THREE.Vector3(
        rotorAxleVec[0],
        rotorAxleVec[1],
        rotorAxleVec[2]
      ).normalize();
      const clickableMeshes: THREE.Mesh[] = [];

      const gltfLoader = new GLTFLoader();
      gltfLoader.load(
        FORMA_MODEL_SPEC.glbPath,
        (gltf) => {
          if (disposed) return;
          const root = gltf.scene;
          const maxAniso = renderer.capabilities.getMaxAnisotropy();
          microBumpMasonry.anisotropy = Math.min(4, maxAniso);
          microBumpCorrugated.anisotropy = Math.min(4, maxAniso);

          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              const lowerName = obj.name.toLowerCase();
              if (!isSoftwareGl) {
                obj.castShadow = !lowerName.includes('terrain') && !lowerName.includes('water');
                obj.receiveShadow = true;
              }
              clickableMeshes.push(obj);

              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const mat of mats) {
                if (mat instanceof THREE.MeshStandardMaterial) {
                  const matName = mat.name.toLowerCase();
                  if (matName.includes('warm_lobby_glass')) {
                    mat.emissiveIntensity = LIGHTING_RIGS[lightingRef.current].warmGlassEmissive;
                    warmGlassMaterials.push(mat);
                  } else if (
                    matName.includes('brick') ||
                    matName.includes('rock') ||
                    matName.includes('earth')
                  ) {
                    mat.bumpMap = microBumpMasonry;
                    mat.bumpScale = 0.04;
                  } else if (matName.includes('galv_steel') || matName.includes('cladding')) {
                    mat.bumpMap = microBumpCorrugated;
                    mat.bumpScale = 0.025;
                  }
                }
              }

              if (lowerName === 'windmill_rotor') {
                obj.geometry.computeBoundingBox();
                const box = obj.geometry.boundingBox;
                if (box) {
                  const center = new THREE.Vector3();
                  box.getCenter(center);
                  obj.geometry.translate(-center.x, -center.y, -center.z);
                  obj.position.add(center);
                }
                windmillRotor = obj;
              }
            }
          });

          scene.add(root);
          if (!isSoftwareGl) {
            renderer.compile(scene, camera);
          }
          modelLoadedRef.current = true;
          setLoadState('ready');
          onReadyChangeRef.current?.(true);
          requestRender();
        },
        undefined,
        () => {
          if (!disposed) {
            setLoadState('error');
            onReadyChangeRef.current?.(false);
          }
        }
      );

      // Raycasting on clean clicks (ignore orbit drags)
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let pointerDownX = 0;
      let pointerDownY = 0;

      const onPointerDown = (ev: PointerEvent) => {
        pointerDownX = ev.clientX;
        pointerDownY = ev.clientY;
      };

      const onPointerUp = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY) > 6) {
          return;
        }
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(clickableMeshes, false);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          const landmarkId = classifyFormaNodeGroup(
            hitObj.name,
            hitObj.parent?.name
          );
          onSelectRef.current(landmarkId);
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onControlsStart = () => {
        cameraGoalRef.current.active = false;
        if (droneTourRef.current.active) {
          droneTourRef.current.active = false;
          onDroneTourEndRef.current();
        }
      };
      const onControlsChange = () => {
        requestRender();
      };
      controls.addEventListener('start', onControlsStart);
      controls.addEventListener('change', onControlsChange);

      // Frame scheduling: coalesced render + software-WebGL paced animation loop
      let rafId = 0;
      let timerId = 0;
      let lastTime = performance.now();
      let pendingRender = false;
      const gl = renderer.getContext();

      const afterDraw = (fn: () => void) => {
        if (!isSoftwareGl) {
          rafId = requestAnimationFrame(fn);
          return;
        }
        const sync = (gl as WebGL2RenderingContext).fenceSync?.(
          (gl as WebGL2RenderingContext).SYNC_GPU_COMMANDS_COMPLETE,
          0
        );
        gl.flush();
        const wait = () => {
          if (disposed) return;
          if (
            sync &&
            (gl as WebGL2RenderingContext).clientWaitSync(sync, 0, 0) ===
              (gl as WebGL2RenderingContext).TIMEOUT_EXPIRED
          ) {
            timerId = window.setTimeout(wait, 16);
          } else {
            if (sync) (gl as WebGL2RenderingContext).deleteSync(sync);
            timerId = window.setTimeout(fn, droneTourRef.current.active ? 25 : 80);
          }
        };
        timerId = window.setTimeout(wait, droneTourRef.current.active ? 25 : 80);
      };

      const renderStep = () => {
        pendingRender = false;
        if (disposed || exportingRef.current) return;

        const now = performance.now();
        const dt = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

        let needsAnotherFrame = false;

        if (windmillRotor && spinWindmillRef.current) {
          windmillRotor.rotateOnWorldAxis(rotorAxleAxis, dt * 1.15);
          needsAnotherFrame = true;
        }

        if (droneTourRef.current.active) {
          const tourDt = droneTourRef.current.lastTickMs
            ? Math.min((now - droneTourRef.current.lastTickMs) / 1000, 0.5)
            : 0;
          droneTourRef.current.lastTickMs = now;
          droneTourRef.current.elapsedSec += tourDt;
          const progress = Math.min(
            1,
            droneTourRef.current.elapsedSec / DRONE_TOUR_DURATION_SEC
          );
          const pose = evaluateDroneTour(progress);
          camera.position.set(...pose.position);
          controls.target.set(...pose.target);
          if (tourPhaseElRef.current) {
            tourPhaseElRef.current.textContent = pose.phaseLabel;
          }
          if (progress >= 1) {
            droneTourRef.current.active = false;
            onDroneTourEndRef.current();
          } else {
            needsAnotherFrame = true;
          }
        } else if (cameraGoalRef.current.active) {
          camera.position.x = dampValue(
            camera.position.x,
            cameraGoalRef.current.position.x,
            6.5,
            dt
          );
          camera.position.y = dampValue(
            camera.position.y,
            cameraGoalRef.current.position.y,
            6.5,
            dt
          );
          camera.position.z = dampValue(
            camera.position.z,
            cameraGoalRef.current.position.z,
            6.5,
            dt
          );

          controls.target.x = dampValue(
            controls.target.x,
            cameraGoalRef.current.target.x,
            7.5,
            dt
          );
          controls.target.y = dampValue(
            controls.target.y,
            cameraGoalRef.current.target.y,
            7.5,
            dt
          );
          controls.target.z = dampValue(
            controls.target.z,
            cameraGoalRef.current.target.z,
            7.5,
            dt
          );

          const distPos = camera.position.distanceTo(cameraGoalRef.current.position);
          const distTarget = controls.target.distanceTo(cameraGoalRef.current.target);
          if (distPos < 0.08 && distTarget < 0.08) {
            camera.position.copy(cameraGoalRef.current.position);
            controls.target.copy(cameraGoalRef.current.target);
            cameraGoalRef.current.active = false;
          } else {
            needsAnotherFrame = true;
          }
        }

        if (controls.enableDamping && controls.update()) {
          needsAnotherFrame = true;
        } else {
          controls.update();
        }

        renderer.render(scene, camera);

        if (needsAnotherFrame && !pendingRender) {
          pendingRender = true;
          afterDraw(renderStep);
        }
      };

      function requestRender() {
        if (disposed || pendingRender) return;
        pendingRender = true;
        rafId = requestAnimationFrame(renderStep);
      }

      requestRenderRef.current = requestRender;
      requestRender();

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry || disposed || exportingRef.current) return;
        const w = Math.max(Math.floor(entry.contentRect.width), 1);
        const h = Math.max(Math.floor(entry.contentRect.height), 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      });
      resizeObserver.observe(container);

      if (sceneHandleRef) {
        sceneHandleRef.current = {
          renderDroneTourMp4: async (quality, onProgress, signal) => {
            if (disposed) {
              throw new Error('3D viewport was closed.');
            }
            if (!modelLoadedRef.current) {
              throw new Error('3D Forma geometry is still loading.');
            }
            if (exportingRef.current) {
              throw new Error('An MP4 render is already running.');
            }

            const preset = MP4_QUALITY_PRESETS[quality];
            const plan = buildMp4RenderPlan({
              width: preset.width,
              height: preset.height,
              fps: preset.fps,
            });

            exportingRef.current = true;
            droneTourRef.current.active = false;
            cameraGoalRef.current.active = false;
            cancelAnimationFrame(rafId);
            clearTimeout(timerId);
            pendingRender = false;

            const prevPixelRatio = renderer.getPixelRatio();
            const prevDamping = controls.enableDamping;
            const prevWindmillQuat = windmillRotor ? windmillRotor.quaternion.clone() : null;
            const prevPos = camera.position.clone();
            const prevTarget = controls.target.clone();
            let completed = false;

            try {
              controls.enableDamping = false;
              renderer.setPixelRatio(1);
              renderer.setSize(plan.width, plan.height, false);
              camera.aspect = plan.width / plan.height;
              camera.updateProjectionMatrix();

              const encoderChoice = await selectSupportedVideoEncoderConfig(
                plan.width,
                plan.height,
                plan.fps,
                preset.bitrate
              );

              if (encoderChoice) {
                const target = new ArrayBufferTarget();
                const muxer = new Muxer({
                  target,
                  video: {
                    codec: encoderChoice.muxerCodec,
                    width: plan.width,
                    height: plan.height,
                    frameRate: plan.fps,
                  },
                  fastStart: 'in-memory',
                });

                let encodeError: Error | null = null;
                const encoder = new VideoEncoder({
                  output: (chunk, meta) => {
                    muxer.addVideoChunk(chunk, meta ?? undefined);
                  },
                  error: (err) => {
                    encodeError = err instanceof Error ? err : new Error(String(err));
                  },
                });
                encoder.configure(encoderChoice.config);

                try {
                  for (let frameIdx = 0; frameIdx < plan.totalFrames; frameIdx++) {
                    if (signal.aborted || disposed) {
                      throw new DOMException('Render cancelled', 'AbortError');
                    }
                    if (encodeError) {
                      throw encodeError;
                    }

                    const progress = getTourProgressForFrame(frameIdx, plan);
                    const pose = evaluateDroneTour(progress);
                    camera.position.set(...pose.position);
                    controls.target.set(...pose.target);
                    controls.update();

                    if (windmillRotor && prevWindmillQuat && spinWindmillRef.current) {
                      windmillRotor.quaternion.copy(prevWindmillQuat);
                      windmillRotor.rotateOnWorldAxis(
                        rotorAxleAxis,
                        (frameIdx / plan.fps) * 1.15
                      );
                    }
                    if (tourPhaseElRef.current) {
                      tourPhaseElRef.current.textContent = pose.phaseLabel;
                    }

                    renderer.render(scene, camera);

                    const frame = new VideoFrame(renderer.domElement, {
                      timestamp: frameIdx * plan.frameDurationUs,
                      duration: plan.frameDurationUs,
                    });
                    while (encoder.encodeQueueSize > 8) {
                      if (signal.aborted || disposed) {
                        frame.close();
                        throw new DOMException('Render cancelled', 'AbortError');
                      }
                      await new Promise((r) => window.setTimeout(r, 10));
                    }
                    encoder.encode(frame, {
                      keyFrame: frameIdx % (plan.fps * 2) === 0,
                    });
                    frame.close();

                    onProgress({
                      frame: frameIdx + 1,
                      totalFrames: plan.totalFrames,
                      phaseLabel: pose.phaseLabel,
                    });

                    await new Promise((r) => window.setTimeout(r, 0));
                  }

                  await encoder.flush();
                  muxer.finalize();
                  completed = true;

                  const blob = new Blob([target.buffer], { type: 'video/mp4' });
                  return {
                    blob,
                    mimeType: 'video/mp4',
                    extension: 'mp4',
                    width: plan.width,
                    height: plan.height,
                    durationSec: plan.durationSec,
                    frameCount: plan.totalFrames,
                    codecLabel: encoderChoice.webCodec.startsWith('avc')
                      ? 'H.264 MP4'
                      : encoderChoice.muxerCodec.toUpperCase() + ' MP4',
                  };
                } finally {
                  if (encoder.state !== 'closed') {
                    encoder.close();
                  }
                }
              }

              // Fallback via MediaRecorder when WebCodecs VideoEncoder is unavailable
              const mp4Mime = selectMediaRecorderMp4MimeType();
              const mimeType =
                mp4Mime ??
                (typeof MediaRecorder !== 'undefined' &&
                MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
                  ? 'video/webm;codecs=vp9'
                  : 'video/webm');
              const stream = renderer.domElement.captureStream(plan.fps);
              const chunks: BlobPart[] = [];
              const recorder = new MediaRecorder(stream, {
                mimeType,
                videoBitsPerSecond: preset.bitrate,
              });
              const stopPromise = new Promise<Blob>((resolve, reject) => {
                recorder.ondataavailable = (ev) => {
                  if (ev.data.size > 0) chunks.push(ev.data);
                };
                recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
                recorder.onerror = () => reject(new Error('MediaRecorder encoding failed.'));
              });

              recorder.start();
              const frameIntervalMs = Math.round(1000 / plan.fps);
              for (let frameIdx = 0; frameIdx < plan.totalFrames; frameIdx++) {
                if (signal.aborted || disposed) {
                  recorder.stop();
                  throw new DOMException('Render cancelled', 'AbortError');
                }
                const progress = getTourProgressForFrame(frameIdx, plan);
                const pose = evaluateDroneTour(progress);
                camera.position.set(...pose.position);
                controls.target.set(...pose.target);
                controls.update();
                if (windmillRotor && prevWindmillQuat && spinWindmillRef.current) {
                  windmillRotor.quaternion.copy(prevWindmillQuat);
                  windmillRotor.rotateOnWorldAxis(
                    rotorAxleAxis,
                    (frameIdx / plan.fps) * 1.15
                  );
                }
                renderer.render(scene, camera);
                onProgress({
                  frame: frameIdx + 1,
                  totalFrames: plan.totalFrames,
                  phaseLabel: pose.phaseLabel,
                });
                await new Promise((r) => window.setTimeout(r, frameIntervalMs));
              }
              recorder.stop();
              const blob = await stopPromise;
              completed = true;
              const isMp4 = mimeType.includes('mp4');
              return {
                blob,
                mimeType,
                extension: isMp4 ? 'mp4' : 'webm',
                width: plan.width,
                height: plan.height,
                durationSec: plan.durationSec,
                frameCount: plan.totalFrames,
                codecLabel: isMp4 ? 'MP4' : 'WebM',
              };
            } finally {
              exportingRef.current = false;
              controls.enableDamping = prevDamping;
              const restoreW = Math.max(container.clientWidth, 1);
              const restoreH = Math.max(container.clientHeight, 1);
              renderer.setPixelRatio(prevPixelRatio);
              renderer.setSize(restoreW, restoreH, false);
              camera.aspect = restoreW / restoreH;
              camera.updateProjectionMatrix();
              if (!completed) {
                camera.position.copy(prevPos);
                controls.target.copy(prevTarget);
              }
              controls.update();
              lastTime = performance.now();
              requestRender();
            }
          },
        };
      }

      return () => {
        disposed = true;
        modelLoadedRef.current = false;
        if (sceneHandleRef) {
          sceneHandleRef.current = null;
        }
        onReadyChangeRef.current?.(false);
        cancelAnimationFrame(rafId);
        clearTimeout(timerId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlsStart);
        controls.removeEventListener('change', onControlsChange);
        controls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              m?.dispose();
            }
          }
        });
        for (const tex of createdTextures) {
          tex.dispose();
        }
        envRT.dispose();
        pmrem.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    } catch {
      setLoadState('error');
    }
    // Mount WebGL canvas once per component lifecycle; dynamic props update via refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentLandmark = getLandmarkById(activeLandmarkId);

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-stone-900"
      data-testid="protea-3d-viewport"
      data-loaded={loadState}
      data-landmark={activeLandmarkId}
      data-lighting={lightingPreset}
    >
      <div ref={mountRef} className="h-full w-full" />

      <div className="pointer-events-none absolute top-3 left-3 z-10 max-w-md bg-stone-950/85 px-3 py-2 text-stone-100 border border-stone-700/70">
        <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-amber-400">
          <span>{droneTourActive ? 'Drone Flythrough' : 'Forma 3D Twin'}</span>
          <span className="text-stone-500">·</span>
          <span ref={tourPhaseElRef} className="font-mono-tabular text-stone-300">
            {droneTourActive ? 'High-Altitude Aerial Orbit' : currentLandmark.elevationSummary}
          </span>
        </div>
        <p className="mt-0.5 text-sm font-semibold text-white">
          {droneTourActive ? 'Protea Hotel Kimberley — Sky to Front Doors' : currentLandmark.title}
        </p>
        <p className="mt-0.5 text-xs text-stone-300">
          Drag to orbit · Scroll to zoom · Click any building wing or landmark
        </p>
      </div>

      {loadState === 'loading' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-stone-950/70">
          <div className="border border-stone-700 bg-stone-900 px-5 py-3 text-sm text-stone-200">
            Loading Protea Hotel Kimberley 3D Forma geometry...
          </div>
        </div>
      )}

      {(loadState === 'error' || contextLost) && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-stone-950/90 p-6 text-center">
          <img
            src={currentLandmark.referenceImage}
            alt={currentLandmark.title}
            className="h-44 w-72 object-cover border border-stone-700"
            referrerPolicy="no-referrer"
          />
          <p className="max-w-sm text-sm text-stone-200">
            {contextLost
              ? '3D WebGL rendering context paused. Switch tabs or resize window to restore.'
              : '3D WebGL preview is unavailable in this browser environment. Inspect the architectural reference and Forma blueprint instead.'}
          </p>
        </div>
      )}
    </div>
  );
}
