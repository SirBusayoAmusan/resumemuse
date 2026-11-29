/**
 * Round cues: the "Level N" / "Ready… Set… Go!" lead-in banner and the decision
 * timer (a shrinking bar + seconds) that forces a pick after the shuffle.
 * DOM overlays; the timer is advanced by the render loop so it pauses cleanly
 * (e.g. during a slow-mo replay).
 */

export interface Countdown {
  /** Show each step briefly in turn; `onStep` fires as each appears. */
  run(steps: string[], stepMs: number, onStep: (index: number, text: string) => void): Promise<void>;
  dispose(): void;
}

export function createCountdown(container: HTMLElement): Countdown {
  const el = document.createElement('div');
  el.className = 'cue-banner hidden';
  container.appendChild(el);

  return {
    async run(steps, stepMs, onStep) {
      for (let i = 0; i < steps.length; i++) {
        const text = steps[i] ?? '';
        el.textContent = text;
        el.classList.remove('hidden', 'pop');
        void el.offsetWidth; // restart the pop animation
        el.classList.add('pop');
        onStep(i, text);
        await new Promise((r) => window.setTimeout(r, stepMs));
      }
      el.classList.add('hidden');
    },
    dispose() {
      el.remove();
    },
  };
}

export interface GuessTimer {
  start(seconds: number, onExpire: () => void): void;
  stop(): void;
  setPaused(paused: boolean): void;
  /** Advance by dt seconds (called from the render loop). */
  update(dt: number): void;
  dispose(): void;
}

export function createGuessTimer(
  container: HTMLElement,
  opts: { onTick: (secondsLeft: number) => void },
): GuessTimer {
  const root = document.createElement('div');
  root.className = 'guess-timer hidden';
  root.innerHTML = `<div class="guess-timer-bar"><div class="guess-timer-fill"></div></div><span class="guess-timer-num"></span>`;
  container.appendChild(root);
  const fill = root.querySelector<HTMLElement>('.guess-timer-fill');
  const num = root.querySelector<HTMLElement>('.guess-timer-num');

  let active = false;
  let paused = false;
  let remaining = 0;
  let total = 0;
  let lastWholeSecond = -1;
  let onExpire: (() => void) | null = null;

  const paint = (): void => {
    const frac = total > 0 ? Math.max(0, remaining / total) : 0;
    if (fill) {
      fill.style.width = `${String(frac * 100)}%`;
      fill.classList.toggle('low', remaining <= 3);
    }
    if (num) num.textContent = String(Math.max(0, Math.ceil(remaining)));
  };

  return {
    start(seconds, expire) {
      active = true;
      paused = false;
      remaining = seconds;
      total = seconds;
      lastWholeSecond = Math.ceil(seconds);
      onExpire = expire;
      root.classList.remove('hidden');
      paint();
    },
    stop() {
      active = false;
      onExpire = null;
      root.classList.add('hidden');
    },
    setPaused(p) {
      paused = p;
    },
    update(dt) {
      if (!active || paused) return;
      remaining -= dt;
      const whole = Math.ceil(remaining);
      if (whole !== lastWholeSecond && remaining > 0) {
        lastWholeSecond = whole;
        if (whole <= 3) opts.onTick(whole);
      }
      paint();
      if (remaining <= 0) {
        active = false;
        root.classList.add('hidden');
        const fire = onExpire;
        onExpire = null;
        fire?.();
      }
    },
    dispose() {
      root.remove();
    },
  };
}
