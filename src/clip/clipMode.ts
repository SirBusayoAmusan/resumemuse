/**
 * Clip Mode (Section 8.1): a clean 9:16 auto-playing shuffle for faceless
 * content. The hook (first ~2s) and the end card are drawn ONTO a composite
 * canvas (WebGL frame + 2D overlays) so the MediaRecorder export carries the
 * same overlays the owner sees. Owner tooling (record / replay / hook / clip id)
 * lives outside the recorded frame. Falls back to screen-recording where
 * MediaRecorder is unsupported (iOS Safari).
 */
import { Tweener } from '../animation/tween';
import { frameCups } from '../render/camera';
import { CUP, CupsView } from '../render/cups';
import { Mascot } from '../render/mascot';
import { createStage, type Stage } from '../render/scene';
import { generateRound, type ShuffleRound } from '../game/shuffle';
import { buildShuffleUrl } from '../share/link';
import { track } from '../analytics/track';
import { CONFIG } from '../config';
import { HOOKS, hookById, type Hook } from './hooks';
import { CanvasRecorder, downloadBlob, isRecordingSupported } from './recorder';

const CLIP_W = 720;
const CLIP_H = 1280;
const HOOK_SECONDS = 2.2;
const END_HOLD_SECONDS = 2.4;

export interface ClipOptions {
  seed: string;
  round: number;
  hookId: string | null;
  clipId: string;
}

export class ClipController {
  private readonly stage: Stage;
  private readonly cups: CupsView;
  private readonly mascot: Mascot;
  private readonly tween = new Tweener();
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly recorder = new CanvasRecorder();
  private readonly unsub: Array<() => void> = [];

  private readonly seed: string;
  private round: number;
  private hook: Hook;
  private clipId: string;
  private shuffle: ShuffleRound;

  private clipStartMs = 0;
  private running = false;
  private ended = false;
  private disposed = false;

  // Owner controls.
  private recordBtn!: HTMLButtonElement;
  private statusEl!: HTMLElement;

  constructor(container: HTMLElement, options: ClipOptions) {
    this.seed = options.seed;
    this.round = options.round;
    this.hook = hookById(options.hookId);
    this.clipId = options.clipId;
    this.shuffle = generateRound(this.seed, this.round);

    const root = document.createElement('div');
    root.className = 'clip-root';
    const frame = document.createElement('div');
    frame.className = 'clip-stage';
    root.appendChild(frame);
    container.appendChild(root);

    // WebGL stage at fixed 9:16, hidden; we show the composite canvas instead.
    this.stage = createStage(frame, {
      fixedSize: { width: CLIP_W, height: CLIP_H },
      preserveDrawingBuffer: true,
    });
    this.stage.renderer.domElement.style.display = 'none';

    this.canvas = document.createElement('canvas');
    this.canvas.width = CLIP_W;
    this.canvas.height = CLIP_H;
    this.canvas.className = 'clip-canvas';
    frame.appendChild(this.canvas);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable for clip composite');
    this.ctx = ctx;

    const full = (): boolean => false;
    this.cups = new CupsView(this.stage.scene, { reducedMotion: full, cupColor: () => 0xc65d3b });
    this.mascot = new Mascot(this.stage.scene, { reducedMotion: full });

    this.unsub.push(
      this.stage.onFrame((dt) => {
        this.tween.update(dt);
        this.mascot.update(dt);
        this.composite();
      }),
    );

    this.buildControls(root);
    this.reframe();
  }

  start(): void {
    // Show a first pass so the owner sees the clip immediately.
    void this.play(false);
  }

  private reframe(): void {
    frameCups(this.stage.camera, this.stage.viewport(), {
      cupCount: Math.max(this.cups.count, 3),
      spacing: CUP.spacing,
      cupWidth: CUP.radiusBottom * 2,
      cupHeight: CUP.height,
    });
  }

  private async play(record: boolean): Promise<void> {
    if (this.running || this.disposed) return;
    this.running = true;
    this.ended = false;
    this.shuffle = generateRound(this.seed, this.round);
    this.cups.resetToRound(this.shuffle.cups);
    this.reframe();
    this.mascot.setState('watching');
    this.clipStartMs = performance.now();

    let recording = false;
    if (record) {
      recording = this.recorder.start(this.canvas, 30);
      this.setStatus(recording ? 'Recording…' : 'Recording not supported — screen-record instead.');
    }

    // Intro: reveal the ball, then cover it.
    this.cups.showBallAtSlot(this.shuffle.ballStart);
    await this.cups.liftSlot(this.shuffle.ballStart, this.tween);
    await this.tween.wait(0.6);
    await this.cups.dropSlot(this.shuffle.ballStart, this.tween);
    this.cups.hideBall();
    await this.tween.wait(0.25);

    // Shuffle.
    for (const step of this.shuffle.steps) {
      if (this.disposed) break;
      const anims: Array<Promise<void>> = [this.cups.swap(step.move, step.durationSec, this.tween)];
      if (step.fakeOut) {
        anims.push(this.cups.fakeOutSlot(step.fakeOut.position, this.tween, step.durationSec));
      }
      await Promise.all(anims);
    }

    // Answer: reveal the ball (clips always show the answer, Section 8).
    this.cups.showBallAtSlot(this.shuffle.ballFinal);
    await this.cups.liftSlot(this.shuffle.ballFinal, this.tween);
    this.mascot.setState('cheering');
    this.ended = true;
    await this.tween.wait(END_HOLD_SECONDS);

    if (recording) {
      const blob = await this.recorder.stop();
      if (blob) {
        downloadBlob(blob, `${this.clipId}-${this.seed}-r${String(this.round)}.${this.recorder.extension}`);
        this.setStatus('Clip downloaded ✓');
        track('clip_export', { seed: this.seed, success: true, method: 'mediarecorder' });
      } else {
        this.setStatus('Recording failed — try again or screen-record.');
        track('clip_export', { seed: this.seed, success: false, method: 'mediarecorder' });
      }
    }

    this.running = false;
  }

  // --- Compositing: WebGL frame + 2D overlays onto the recorded canvas ---

  private composite(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CLIP_W, CLIP_H);
    ctx.drawImage(this.stage.renderer.domElement, 0, 0, CLIP_W, CLIP_H);
    ctx.textAlign = 'center';

    // Brand watermark.
    ctx.font = '600 30px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(239,233,255,0.85)';
    ctx.fillText(CONFIG.title, CLIP_W / 2, 56);

    const elapsed = this.running ? (performance.now() - this.clipStartMs) / 1000 : 0;
    if (this.running && !this.ended && elapsed < HOOK_SECONDS) {
      this.drawHook(ctx);
    }
    if (this.ended) {
      this.drawEndCard(ctx);
    }
  }

  private drawHook(ctx: CanvasRenderingContext2D): void {
    const lines = wrapText(ctx, this.hook.text, CLIP_W - 120, '800 52px system-ui, sans-serif');
    const lineH = 64;
    const boxH = lines.length * lineH + 48;
    const boxY = 150;
    roundRect(ctx, 50, boxY, CLIP_W - 100, boxH, 24);
    ctx.fillStyle = 'rgba(20,10,40,0.72)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 52px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, CLIP_W / 2, boxY + 60 + i * lineH);
    });
  }

  private drawEndCard(ctx: CanvasRenderingContext2D): void {
    // Dim the lower third and show the CTA + clean link.
    const grad = ctx.createLinearGradient(0, CLIP_H * 0.55, 0, CLIP_H);
    grad.addColorStop(0, 'rgba(10,6,24,0)');
    grad.addColorStop(1, 'rgba(10,6,24,0.92)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, CLIP_H * 0.55, CLIP_W, CLIP_H * 0.45);

    // CTA pill.
    const pillW = 560;
    const pillH = 96;
    const pillX = (CLIP_W - pillW) / 2;
    const pillY = CLIP_H - 300;
    roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.fillStyle = '#241147';
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText('Play this exact shuffle', CLIP_W / 2, pillY + 62);

    ctx.fillStyle = '#efe9ff';
    ctx.font = '600 36px system-ui, sans-serif';
    ctx.fillText(this.displayLink(), CLIP_W / 2, pillY + 160);
  }

  /** Players must land on the PLAYABLE game (site root), not the /clip page. */
  private playBase(): string {
    return `${window.location.origin}/`;
  }

  private displayLink(): string {
    // Clean, human-typeable link shown in the video (no utm noise).
    return buildShuffleUrl(this.seed, this.round, { base: this.playBase() }).replace(/^https?:\/\//, '');
  }

  private trackingLink(): string {
    // Full attribution link for captions/bio.
    return buildShuffleUrl(this.seed, this.round, { base: this.playBase(), clipId: this.clipId });
  }

  // --- Owner controls (never recorded) ---

  private buildControls(root: HTMLElement): void {
    const bar = document.createElement('div');
    bar.className = 'clip-controls';

    const supported = isRecordingSupported(this.canvas);

    const hookOptions = HOOKS.map(
      (h) => `<option value="${h.id}" ${h.id === this.hook.id ? 'selected' : ''}>${h.text}</option>`,
    ).join('');

    bar.innerHTML = `
      <div class="clip-row">
        <button class="btn-primary clip-record" type="button"></button>
        <button class="btn-ghost clip-replay" type="button">Replay</button>
      </div>
      <div class="clip-row">
        <label class="clip-field">Hook
          <select class="clip-hook">${hookOptions}</select>
        </label>
        <label class="clip-field">Clip ID
          <input class="clip-id" type="text" value="${this.clipId}" size="6" />
        </label>
      </div>
      <div class="clip-row clip-links">
        <button class="btn-ghost clip-copy" type="button">Copy tracking link</button>
        <span class="clip-status" role="status" aria-live="polite"></span>
      </div>
      <p class="clip-note"></p>
    `;
    root.appendChild(bar);

    this.recordBtn = bar.querySelector<HTMLButtonElement>('.clip-record') as HTMLButtonElement;
    this.statusEl = bar.querySelector<HTMLElement>('.clip-status') as HTMLElement;
    const replayBtn = bar.querySelector<HTMLButtonElement>('.clip-replay');
    const hookSel = bar.querySelector<HTMLSelectElement>('.clip-hook');
    const idInput = bar.querySelector<HTMLInputElement>('.clip-id');
    const copyBtn = bar.querySelector<HTMLButtonElement>('.clip-copy');
    const note = bar.querySelector<HTMLElement>('.clip-note');

    this.recordBtn.textContent = supported ? '● Record clip' : 'Recording unsupported';
    this.recordBtn.disabled = !supported;
    if (note) {
      note.textContent = supported
        ? `Records a ~${String(Math.round(this.estDurationS()))}s ${this.recorder.extension.toUpperCase()} (9:16). For TikTok/Reels, re-encode if needed.`
        : 'In-browser recording is not supported here (e.g. iOS Safari). Open this page full-screen and screen-record, then trim the hook/answer.';
    }

    this.recordBtn.addEventListener('click', () => void this.play(true));
    replayBtn?.addEventListener('click', () => void this.play(false));
    hookSel?.addEventListener('change', () => {
      this.hook = hookById(hookSel.value);
      void this.play(false);
    });
    idInput?.addEventListener('change', () => {
      this.clipId = idInput.value.trim() || 'c001';
    });
    copyBtn?.addEventListener('click', () => {
      void navigator.clipboard?.writeText(this.trackingLink()).then(
        () => this.setStatus('Tracking link copied ✓'),
        () => this.setStatus('Copy failed'),
      );
    });
  }

  private estDurationS(): number {
    const shuffle = this.shuffle.steps.reduce((s, step) => s + step.durationSec, 0);
    return 1.1 + shuffle + END_HOLD_SECONDS;
  }

  private setStatus(text: string): void {
    if (this.statusEl) this.statusEl.textContent = text;
  }

  dispose(): void {
    this.disposed = true;
    this.tween.cancelAll();
    for (const off of this.unsub) off();
    this.mascot.dispose();
    this.cups.dispose();
    this.stage.dispose();
  }
}

// --- 2D canvas text helpers ---

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string,
): string[] {
  ctx.font = font;
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}
