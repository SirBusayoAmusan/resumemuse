/**
 * Game controller: the glue between the deterministic engine (Phase 1) and the
 * 3D stage, cups, HUD and input. Each round is choreographed as an awaited
 * sequence — intro reveal, shuffle, guess, reveal — then the loop advances or
 * ends with an instant retry.
 */
import { Vector2 } from 'three';
import { Tweener } from '../animation/tween';
import { createControls, type Controls } from '../input/controls';
import { createHud, type Hud } from '../ui/hud';
import { createGameOverOverlay, type GameOverOverlay } from '../ui/gameover';
import { createKeepGoingOverlay, type KeepGoingOverlay } from '../ui/keepgoing';
import { createSettings, type SettingsUI } from '../ui/settings';
import { frameCups } from '../render/camera';
import { CUP, CupsView } from '../render/cups';
import { Mascot } from '../render/mascot';
import { createStage, type Stage } from '../render/scene';
import { createSynth, type Synth } from '../audio/synth';
import { createHaptics, HAPTIC, type Haptics } from '../haptics';
import { PreferencesStore } from '../settings/preferences';
import { buildShuffleUrl } from '../share/link';
import { copyLink, shareRun } from '../share/share';
import { CONFIG } from '../config';
import {
  guess,
  keepGoing,
  loadBestStreak,
  nextRound,
  retry,
  saveBestStreak,
  startGame,
  type GameState,
} from './state';

export interface ControllerOptions {
  mode?: 'seed' | 'endless' | 'daily';
  seed?: string;
  startRound?: number;
}

export class GameController {
  private readonly stage: Stage;
  private readonly cups: CupsView;
  private readonly mascot: Mascot;
  private readonly hud: Hud;
  private readonly gameover: GameOverOverlay;
  private readonly keepGoingOverlay: KeepGoingOverlay;
  private readonly settings: SettingsUI;
  private readonly controls: Controls;
  private readonly prefs = new PreferencesStore();
  private readonly synth: Synth;
  private readonly haptics: Haptics;
  private readonly tween = new Tweener();
  private readonly unsub: Array<() => void> = [];
  private readonly ndc = new Vector2();

  private state: GameState;
  private resolveSelect: ((slot: number) => void) | null = null;
  private disposed = false;

  constructor(
    container: HTMLElement,
    private readonly options: ControllerOptions = {},
  ) {
    this.stage = createStage(container);
    const reducedMotion = (): boolean => this.prefs.get().reducedMotion;
    this.cups = new CupsView(this.stage.scene, { reducedMotion });
    this.mascot = new Mascot(this.stage.scene, { reducedMotion });
    this.hud = createHud(container);
    this.gameover = createGameOverOverlay(container, {
      onShare: (info, canvas) =>
        shareRun({
          url: info.url,
          title: info.title,
          text: `${info.title}: I reached a streak of ${String(info.streak)}. Can you beat this exact shuffle?`,
          canvas,
        }),
      onCopy: (info) => copyLink(info.url),
    });
    this.keepGoingOverlay = createKeepGoingOverlay(container, {
      onCopy: () => copyLink(this.shuffleUrl(this.state.startRound)),
    });
    this.settings = createSettings(container, this.prefs);
    this.synth = createSynth(this.prefs);
    this.haptics = createHaptics(this.prefs);

    this.controls = createControls({
      target: this.stage.renderer.domElement,
      resolvePointerSlot: (x, y) => this.pointerToSlot(x, y),
      cupCount: () => this.cups.count,
    });
    this.controls.onSelect((slot) => {
      const resolve = this.resolveSelect;
      this.resolveSelect = null;
      if (resolve) {
        this.haptics.buzz(HAPTIC.select);
        resolve(slot);
      }
    });
    this.controls.onHover((slot) => {
      this.cups.setHovered(slot === null ? null : this.cups.cupIdAtSlot(slot));
    });

    this.unsub.push(
      this.stage.onFrame((dt) => {
        this.tween.update(dt);
        this.mascot.update(dt);
      }),
    );
    this.unsub.push(this.stage.onResize(() => this.reframe()));

    this.state = startGame({
      mode: this.options.mode ?? 'endless',
      ...(this.options.seed !== undefined ? { seed: this.options.seed } : {}),
      ...(this.options.startRound !== undefined ? { startRound: this.options.startRound } : {}),
      bestStreak: loadBestStreak(),
    });
  }

  start(): void {
    void this.run();
  }

  private async run(): Promise<void> {
    this.hud.update(this.state);
    for (;;) {
      await this.playUntilGameOver();
      if (this.disposed) return;
      this.mascot.setState('encouraging');
      const round = this.state.round;
      await this.gameover.show({
        title: CONFIG.title,
        streak: this.state.streak,
        bestStreak: this.state.bestStreak,
        round,
        seed: this.state.seed,
        url: this.shuffleUrl(round),
        nearMiss: this.state.lastGuess?.nearMiss ?? false,
      });
      if (this.disposed) return;
      this.state = retry(this.state);
      saveBestStreak(this.state.bestStreak);
      this.hud.update(this.state);
    }
  }

  private async playUntilGameOver(): Promise<void> {
    for (;;) {
      const correct = await this.playRound();
      if (this.disposed || !correct) return;

      // Seed Challenge: after solving the challenge round, offer "Keep going"
      // into Endless on the same seed (Section 3.2).
      if (this.state.mode === 'seed' && this.state.round === this.state.startRound) {
        this.mascot.setState('encouraging');
        await this.keepGoingOverlay.show({ streak: this.state.streak, round: this.state.round });
        if (this.disposed) return;
        this.state = keepGoing(this.state);
      } else {
        this.state = nextRound(this.state);
      }
      this.hud.update(this.state);
      await this.tween.wait(0.15);
    }
  }

  private shuffleUrl(round: number): string {
    return buildShuffleUrl(this.state.seed, round);
  }

  private async playRound(): Promise<boolean> {
    const round = this.state.current;
    this.cups.resetToRound(round.cups);
    this.reframe();
    this.hud.update(this.state);
    this.hud.setPrompt('Watch the cups…');
    this.controls.setEnabled(false);
    this.mascot.setState('watching');

    // Intro: show the ball, then cover it.
    this.cups.showBallAtSlot(round.ballStart);
    await this.cups.liftSlot(round.ballStart, this.tween);
    await this.tween.wait(0.6);
    await this.cups.dropSlot(round.ballStart, this.tween);
    this.synth.thock();
    this.cups.hideBall();
    await this.tween.wait(0.2);
    if (this.disposed) return false;

    // Shuffle (fake-outs run concurrently with their step).
    for (const step of round.steps) {
      if (this.disposed) return false;
      this.synth.swap();
      const anims: Array<Promise<void>> = [
        this.cups.swap(step.move, step.durationSec, this.tween),
      ];
      if (step.fakeOut) {
        anims.push(this.cups.fakeOutSlot(step.fakeOut.position, this.tween, step.durationSec));
      }
      await Promise.all(anims);
      this.synth.thock();
    }
    if (this.disposed) return false;

    // Await the player's guess.
    this.hud.setPrompt('Where’s the ball? Tap a cup.');
    this.controls.setEnabled(true);
    const slot = await this.awaitSelection();
    this.controls.setEnabled(false);
    if (this.disposed) return false;

    // Apply + reveal.
    this.state = guess(this.state, slot);
    saveBestStreak(this.state.bestStreak);
    const correct = this.state.lastGuess?.correct ?? false;
    const ballSlot = this.state.current.ballFinal;

    if (correct) {
      this.mascot.setState('cheering');
      this.synth.correct(this.state.streak);
      this.haptics.buzz(HAPTIC.correct);
    } else {
      this.mascot.setState('oops');
      this.synth.wrong();
      this.haptics.buzz(HAPTIC.wrong);
    }

    this.cups.showBallAtSlot(ballSlot);
    const lifts: Array<Promise<void>> = [this.cups.liftSlot(ballSlot, this.tween)];
    if (slot !== ballSlot) lifts.push(this.cups.liftSlot(slot, this.tween));
    await Promise.all(lifts);

    this.hud.update(this.state);
    this.hud.setPrompt(correct ? 'Got it!' : 'It was here.');
    await this.tween.wait(correct ? 0.5 : 0.8);

    const drops: Array<Promise<void>> = [this.cups.dropSlot(ballSlot, this.tween)];
    if (slot !== ballSlot) drops.push(this.cups.dropSlot(slot, this.tween));
    await Promise.all(drops);
    this.cups.hideBall();
    return correct;
  }

  private awaitSelection(): Promise<number> {
    return new Promise<number>((resolve) => {
      this.resolveSelect = resolve;
    });
  }

  private reframe(): void {
    const v = this.stage.viewport();
    frameCups(this.stage.camera, v, {
      cupCount: Math.max(this.cups.count, 3),
      spacing: CUP.spacing,
      cupWidth: CUP.radiusBottom * 2,
      cupHeight: CUP.height,
    });
  }

  private pointerToSlot(clientX: number, clientY: number): number | null {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    return this.cups.hitTestSlot(this.ndc, this.stage.camera);
  }

  dispose(): void {
    this.disposed = true;
    this.tween.cancelAll();
    for (const off of this.unsub) off();
    this.controls.dispose();
    this.hud.dispose();
    this.gameover.dispose();
    this.keepGoingOverlay.dispose();
    this.settings.dispose();
    this.synth.dispose();
    this.mascot.dispose();
    this.cups.dispose();
    this.stage.dispose();
  }
}
