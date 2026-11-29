/**
 * Tiny tween utility (Section 4 — own tween, no physics engine).
 *
 * Tweens are driven by the render loop via `update(dt)` and resolve a Promise
 * on completion, so round choreography can be written as `await`ed sequences.
 * `cancelAll()` settles outstanding promises so awaiting code never hangs when
 * a run is reset mid-animation.
 */

export type Easing = (t: number) => number;

export const linear: Easing = (t) => t;

export const easeInOutCubic: Easing = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export const easeOutCubic: Easing = (t) => 1 - Math.pow(1 - t, 3);

/** Ease-in-out with a tiny overshoot near the end (Section 3.5 swap feel). */
export const easeInOutBack: Easing = (t) => {
  const c1 = 1.20158; // modest overshoot
  const c2 = c1 * 1.525;
  return t < 0.5
    ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
    : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
};

export interface TweenOptions {
  /** Seconds. */
  duration: number;
  ease?: Easing;
  /** Called every frame with eased progress in [0, 1]. */
  onUpdate?: (eased: number) => void;
  onComplete?: () => void;
}

interface ActiveTween {
  elapsed: number;
  duration: number;
  ease: Easing;
  onUpdate: ((eased: number) => void) | undefined;
  onComplete: (() => void) | undefined;
  resolve: () => void;
}

export class Tweener {
  private active = new Set<ActiveTween>();

  /** Add a tween; the returned Promise resolves when it completes or is cancelled. */
  add(options: TweenOptions): Promise<void> {
    return new Promise<void>((resolve) => {
      const duration = Math.max(0, options.duration);
      if (duration === 0) {
        options.onUpdate?.(1);
        options.onComplete?.();
        resolve();
        return;
      }
      this.active.add({
        elapsed: 0,
        duration,
        ease: options.ease ?? linear,
        onUpdate: options.onUpdate,
        onComplete: options.onComplete,
        resolve,
      });
    });
  }

  /** Convenience: a pure delay that still respects the render clock. */
  wait(seconds: number): Promise<void> {
    return this.add({ duration: seconds });
  }

  update(dt: number): void {
    if (this.active.size === 0) return;
    // Snapshot so completion callbacks can safely schedule new tweens.
    for (const tween of [...this.active]) {
      tween.elapsed += dt;
      const t = Math.min(1, tween.elapsed / tween.duration);
      tween.onUpdate?.(tween.ease(t));
      if (t >= 1) {
        this.active.delete(tween);
        tween.onComplete?.();
        tween.resolve();
      }
    }
  }

  /** Settle every active tween immediately (used when a run resets). */
  cancelAll(): void {
    const pending = [...this.active];
    this.active.clear();
    for (const tween of pending) {
      tween.resolve();
    }
  }
}
