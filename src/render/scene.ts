/**
 * Phase 0 scene: a blank, responsive three.js stage.
 *
 * Responsibilities kept here are deliberately minimal — just enough to prove
 * the renderer resizes correctly in portrait and landscape and respects the
 * device pixel ratio. Cups, ball, mascot and camera framing arrive in later
 * phases (Section 9, Phase 2+).
 */
import {
  Clock,
  Color,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';

export interface Stage {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly renderer: WebGLRenderer;
  /** Call to tear down listeners and the animation loop (e.g. HMR / tests). */
  dispose(): void;
}

/** Orientation helper — later phases adapt camera framing on this. */
export function currentOrientation(
  width: number,
  height: number,
): 'portrait' | 'landscape' {
  return height >= width ? 'portrait' : 'landscape';
}

/**
 * Create the stage and mount its canvas into `container`.
 * Starts a render loop immediately; `dispose()` stops it.
 */
export function createStage(container: HTMLElement): Stage {
  const renderer = new WebGLRenderer({ antialias: true, alpha: false });
  // Cap DPR so high-density phones don't tank the frame budget (Section 4).
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new Scene();
  scene.background = new Color(0x1b1033); // calm deep-violet "table" backdrop

  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 2.2, 5);
  camera.lookAt(0, 0, 0);

  container.appendChild(renderer.domElement);

  const resize = (): void => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);

  const clock = new Clock();
  let frame = 0;

  const tick = (): void => {
    frame = requestAnimationFrame(tick);
    // Keep the clock advancing so later animation code can rely on delta time.
    clock.getDelta();
    renderer.render(scene, camera);
  };
  tick();

  return {
    scene,
    camera,
    renderer,
    dispose(): void {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
