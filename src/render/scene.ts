/**
 * The stage: renderer, scene, lights, camera and a single render loop that
 * fans out to registered per-frame callbacks (e.g. the tweener). Resize and
 * orientation changes notify subscribers so the camera can reframe.
 */
import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';

export type Orientation = 'portrait' | 'landscape';

export interface Viewport {
  width: number;
  height: number;
  aspect: number;
  orientation: Orientation;
}

export interface Stage {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly renderer: WebGLRenderer;
  viewport(): Viewport;
  /** Register a per-frame callback; returns an unsubscribe function. */
  onFrame(cb: (dt: number) => void): () => void;
  /** Register a resize/orientation callback; returns an unsubscribe function. */
  onResize(cb: (v: Viewport) => void): () => void;
  dispose(): void;
}

export function orientationOf(width: number, height: number): Orientation {
  return height >= width ? 'portrait' : 'landscape';
}

export interface StageOptions {
  /** Keep the drawing buffer so the WebGL canvas can be drawImage'd (clips). */
  preserveDrawingBuffer?: boolean;
  /** Render at a fixed pixel size (e.g. 720×1280 for a 9:16 clip). */
  fixedSize?: { width: number; height: number };
}

export function createStage(container: HTMLElement, options: StageOptions = {}): Stage {
  const renderer = new WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
  });
  renderer.setPixelRatio(options.fixedSize ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color(0x241309); // warm espresso backdrop

  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 4, 8);
  camera.lookAt(0, 0, 0);

  // Warm key light from above + soft amber fill for a cosy, readable stage.
  const ambient = new AmbientLight(0xffd9ad, 0.62);
  const key = new DirectionalLight(0xfff1dc, 1.65);
  key.position.set(3, 9, 6);
  const rim = new DirectionalLight(0xff9a52, 0.5);
  rim.position.set(-5, 4, -4);
  scene.add(ambient, key, rim);

  const frameCbs = new Set<(dt: number) => void>();
  const resizeCbs = new Set<(v: Viewport) => void>();

  const viewport = (): Viewport => {
    if (options.fixedSize) {
      const { width, height } = options.fixedSize;
      return { width, height, aspect: width / height, orientation: orientationOf(width, height) };
    }
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    return { width, height, aspect: width / height, orientation: orientationOf(width, height) };
  };

  const resize = (): void => {
    const v = viewport();
    renderer.setSize(v.width, v.height, false);
    camera.aspect = v.aspect;
    camera.updateProjectionMatrix();
    for (const cb of resizeCbs) cb(v);
  };

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);

  let last = performance.now();
  let raf = 0;
  const tick = (now: number): void => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); // clamp to avoid huge jumps
    last = now;
    for (const cb of frameCbs) cb(dt);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(tick);

  return {
    scene,
    camera,
    renderer,
    viewport,
    onFrame(cb) {
      frameCbs.add(cb);
      return () => frameCbs.delete(cb);
    },
    onResize(cb) {
      resizeCbs.add(cb);
      return () => resizeCbs.delete(cb);
    },
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      frameCbs.clear();
      resizeCbs.clear();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
