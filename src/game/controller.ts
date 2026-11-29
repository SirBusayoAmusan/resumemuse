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
import { createConsent, type Consent } from '../ui/consent';
import { createCountdown, createGuessTimer, type Countdown, type GuessTimer } from '../ui/roundCues';
import { decisionSecondsForRound, levelForRound } from './difficulty';
import type { AdFreeUI } from '../monetization/adfreeUI';
import { frameCups } from '../render/camera';
import { CUP, CupsView } from '../render/cups';
import { Mascot } from '../render/mascot';
import { createStage, type Stage } from '../render/scene';
import { createSynth, type Synth } from '../audio/synth';
import { createHaptics, HAPTIC, type Haptics } from '../haptics';
import { PreferencesStore, hexToNumber } from '../settings/preferences';
import { buildShuffleUrl } from '../share/link';
import { copyLink, shareRun } from '../share/share';
import { analytics, track } from '../analytics/track';
import { createAdProvider } from '../ads/createAdProvider';
import { AdPolicy } from '../ads/adPolicy';
import type { AdProvider, BreakReason, BreakResult, RewardResult, RewardType } from '../ads/AdProvider';
import { CONFIG } from '../config';
import {
  guess,
  keepGoing,
  loadBestStreak,
  nextRound,
  retry,
  reviveToNextRound,
  saveBestStreak,
  startGame,
  type GameState,
} from './state';
import type { ShuffleRound } from './shuffle';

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
  private readonly consent: Consent;
  private readonly controls: Controls;
  private readonly prefs = new PreferencesStore();
  private readonly synth: Synth;
  private readonly haptics: Haptics;
  private readonly adProvider: AdProvider;
  private readonly adPolicy = new AdPolicy();
  private readonly replayBtn: HTMLButtonElement;
  private readonly tween = new Tweener();
  private readonly unsub: Array<() => void> = [];
  private readonly ndc = new Vector2();

  private state: GameState;
  private resolveSelect: ((slot: number) => void) | null = null;
  private disposed = false;
  private runStartMs = 0;
  private runRounds = 0;
  private decisionStartMs = 0;
  private activeRound: ShuffleRound | null = null;
  private replayUsedThisRound = false;
  private adFreeUI: AdFreeUI | null = null;
  private readonly countdown: Countdown;
  private readonly guessTimer: GuessTimer;
  private prevLevel = 0;

  constructor(
    container: HTMLElement,
    private readonly options: ControllerOptions = {},
  ) {
    this.stage = createStage(container);
    const reducedMotion = (): boolean => this.prefs.get().reducedMotion;
    this.cups = new CupsView(this.stage.scene, {
      reducedMotion,
      cupColor: () => hexToNumber(this.prefs.get().cupColor),
    });
    // Recolour cups live when the player changes the colour.
    this.unsub.push(this.prefs.subscribe((p) => this.cups.setCupColor(hexToNumber(p.cupColor))));
    this.mascot = new Mascot(this.stage.scene, { reducedMotion });
    this.hud = createHud(container);
    this.gameover = createGameOverOverlay(container, {
      onShare: async (info, canvas) => {
        const outcome = await shareRun({
          url: info.url,
          title: info.title,
          text: `${info.title}: I reached a streak of ${String(info.streak)}. Can you beat this exact shuffle?`,
          canvas,
        });
        track('share_click', { method: outcome.method, streak: info.streak });
        return outcome;
      },
      onCopy: async (info) => {
        const ok = await copyLink(info.url);
        track('share_click', { method: 'copy', streak: info.streak });
        return ok;
      },
      onSecondChance: () => this.runRewarded('second_chance'),
      onRemoveAds: (info) => {
        track('adfree_cta_click', { round: info.round });
        this.adFreeUI?.open();
      },
    });
    this.keepGoingOverlay = createKeepGoingOverlay(container, {
      onCopy: async () => {
        const ok = await copyLink(this.shuffleUrl(this.state.startRound));
        track('share_click', { method: 'copy', streak: this.state.streak });
        return ok;
      },
    });
    this.settings = createSettings(container, this.prefs);
    this.synth = createSynth(this.prefs);
    this.unsub.push(this.prefs.subscribe((p) => this.synth.setMusic(p.music)));
    this.haptics = createHaptics(this.prefs);
    this.countdown = createCountdown(container);
    this.guessTimer = createGuessTimer(container, { onTick: () => this.synth.tick() });

    // Ads: provider chosen by build target (portal SDK vs fake Noop).
    this.adProvider = createAdProvider(container);
    void this.adProvider
      .init()
      .then(() => this.adProvider.loadingStop?.())
      .catch(() => undefined);
    if (CONFIG.target === 'crazygames') {
      // The portal manages its own privacy/consent; our analytics stays local.
      analytics.setConsentRequired(false);
    }
    this.consent = createConsent(container);

    // Ad-free unlock UI — WEB BUILD ONLY. The compile-time `__BUILD_TARGET__`
    // guard means the portal bundle never includes any purchase code.
    if (__BUILD_TARGET__ === 'web') {
      void import('../monetization/adfreeUI').then((m) => {
        if (!this.disposed) this.adFreeUI = m.createAdFreeUI(container, { onPurchased: () => undefined });
      });
    }

    // Opt-in slow-motion replay (rewarded). Placed low so it is hard to tap by
    // accident near the cups (Section 6.3).
    this.replayBtn = document.createElement('button');
    this.replayBtn.className = 'btn-reward reward-btn hidden';
    this.replayBtn.type = 'button';
    this.replayBtn.textContent = '🐢 Slow-mo replay (watch ad)';
    this.replayBtn.addEventListener('click', () => void this.onSlowMoReplay());
    container.appendChild(this.replayBtn);

    this.controls = createControls({
      target: this.stage.renderer.domElement,
      resolvePointerSlot: (x, y) => this.pointerToSlot(x, y),
      cupCount: () => this.cups.count,
    });
    this.controls.onSelect((slot) => {
      const resolve = this.resolveSelect;
      this.resolveSelect = null;
      if (resolve) {
        this.guessTimer.stop();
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
        this.guessTimer.update(dt);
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
      track('tap_play', { mode: this.state.mode, seed: this.state.seed });
      this.runStartMs = performance.now();
      this.runRounds = 0;

      // One run, which may be extended by a rewarded "second chance".
      let revived = true;
      while (revived) {
        await this.playUntilGameOver();
        if (this.disposed) return;
        this.adProvider.gameplayStop?.();

        // Game-over break (policy- and consent-gated; never the first 2 rounds).
        await this.maybeShowBreak('game_over', this.state.round);
        if (this.disposed) return;

        const round = this.state.round;
        const offerSecondChance = this.canShowAds();
        if (offerSecondChance) {
          track('rewarded_offered', { reward: 'second_chance', round });
        }
        const offerAdFree = __BUILD_TARGET__ === 'web' && !this.adProvider.isAdFree();
        if (offerAdFree) {
          track('adfree_cta_view', { round });
        }
        this.mascot.setState('encouraging');
        const shownAt = performance.now();
        const result = await this.gameover.show({
          title: CONFIG.title,
          streak: this.state.streak,
          bestStreak: this.state.bestStreak,
          round,
          seed: this.state.seed,
          url: this.shuffleUrl(round),
          nearMiss: this.state.lastGuess?.nearMiss ?? false,
          offerSecondChance,
          offerAdFree,
        });
        if (this.disposed) return;

        if (result === 'revive') {
          this.state = reviveToNextRound(this.state);
          this.hud.update(this.state);
          revived = true;
          continue;
        }

        // True end of the run.
        track('run_end', {
          best_streak: this.state.bestStreak,
          rounds: this.runRounds,
          duration_s: Math.round((performance.now() - this.runStartMs) / 1000),
          mode: this.state.mode,
        });
        track('retry_tap', { after_round: round, latency_ms: Math.round(performance.now() - shownAt) });
        revived = false;
      }

      this.state = retry(this.state);
      saveBestStreak(this.state.bestStreak);
      this.hud.update(this.state);
    }
  }

  private async playUntilGameOver(): Promise<void> {
    for (;;) {
      const correct = await this.playRound();
      if (this.disposed || !correct) return;

      // Between-rounds break (policy-gated: every N rounds, past the cooldown,
      // never in the first 2 rounds, never mid-shuffle — we are between rounds).
      await this.maybeShowBreak('between_rounds', this.state.round);
      if (this.disposed) return;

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

  private canShowAds(): boolean {
    return !this.adProvider.isAdFree() && this.consent.canShowAds();
  }

  /** Show a non-rewarded break if policy + consent allow; never throws. */
  private async maybeShowBreak(reason: BreakReason, round: number): Promise<void> {
    if (this.adProvider.isAdFree() || !this.consent.canShowAds()) return;
    if (!this.adPolicy.canShowBreak(reason, performance.now())) return;

    track('ad_break_requested', { reason, round, provider: this.adProvider.name });
    this.adProvider.gameplayStop?.();
    let result: BreakResult;
    try {
      result = await this.adProvider.showBreak(reason);
    } catch {
      result = 'error';
    }
    if (result === 'shown') {
      this.adPolicy.noteBreakShown(performance.now());
      track('ad_break_shown', { reason, provider: this.adProvider.name });
    } else if (result === 'error') {
      track('ad_break_error', { reason, provider: this.adProvider.name });
    }
  }

  /** Run a rewarded ad. Fail-open: the player is never cheated by our ad error. */
  private async runRewarded(reward: RewardType): Promise<boolean> {
    track('rewarded_accepted', { reward });
    let result: RewardResult;
    try {
      result = await this.adProvider.showRewarded(reward);
    } catch {
      result = 'error';
    }
    const granted = result === 'granted' || result === 'error';
    if (granted) track('rewarded_completed', { reward });
    return granted;
  }

  private offerSlowMoReplay(round: number): void {
    if (!this.canShowAds() || this.replayUsedThisRound) {
      this.hideReplayButton();
      return;
    }
    track('rewarded_offered', { reward: 'slow_motion_replay', round });
    this.replayBtn.classList.remove('hidden');
    this.replayBtn.disabled = false;
  }

  private hideReplayButton(): void {
    this.replayBtn.classList.add('hidden');
  }

  private async onSlowMoReplay(): Promise<void> {
    const round = this.activeRound;
    if (!round || this.replayUsedThisRound) return;
    this.replayUsedThisRound = true;
    this.hideReplayButton();
    const granted = await this.runRewarded('slow_motion_replay');
    if (granted && this.activeRound === round && !this.disposed) {
      await this.replayShuffle(round);
    }
  }

  /** Re-run the current shuffle in slow motion, then hand control back. */
  private async replayShuffle(round: ShuffleRound): Promise<void> {
    this.controls.setEnabled(false);
    this.guessTimer.stop(); // pause the decision clock during the replay
    this.hud.setPrompt('Slow-mo replay…');
    this.cups.resetToRound(round.cups);
    this.cups.showBallAtSlot(round.ballStart);
    await this.cups.liftSlot(round.ballStart, this.tween);
    await this.tween.wait(0.4);
    await this.cups.dropSlot(round.ballStart, this.tween);
    this.cups.hideBall();

    const slow = 2.2;
    for (const step of round.steps) {
      if (this.disposed || this.activeRound !== round) return;
      this.synth.swap();
      const anims: Array<Promise<void>> = [
        this.cups.swap(step.move, step.durationSec * slow, this.tween),
      ];
      if (step.fakeOut) {
        anims.push(this.cups.fakeOutSlot(step.fakeOut.position, this.tween, step.durationSec * slow));
      }
      await Promise.all(anims);
      this.synth.thock();
    }
    if (this.disposed || this.activeRound !== round) return;
    this.hud.setPrompt('Where’s the ball? Decide!');
    this.controls.setEnabled(true);
    this.decisionStartMs = performance.now();
    // Fresh decision time after the replay (they earned it).
    this.guessTimer.start(decisionSecondsForRound(round.round), () => this.timeoutGuess());
  }

  private async playRound(): Promise<boolean> {
    const round = this.state.current;
    this.runRounds++;
    this.cups.resetToRound(round.cups);
    this.reframe();
    this.hud.update(this.state);
    this.hud.setPrompt('Watch the cups…');
    this.controls.setEnabled(false);
    this.mascot.setState('watching');
    this.adProvider.gameplayStart?.();

    track('round_start', {
      round: round.round,
      cups: round.cups,
      swaps: round.steps.length,
      swap_sec: round.steps[0]?.durationSec ?? 0,
    });

    // "Level N" (on a new level) then "Ready? Set…" lead-in.
    await this.leadIn(round.round);
    if (this.disposed) return false;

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

    // Await the player's guess — against a shrinking decision timer.
    this.hud.setPrompt('Where’s the ball? Decide!');
    this.controls.setEnabled(true);
    this.decisionStartMs = performance.now();
    this.activeRound = round;
    this.replayUsedThisRound = false;
    this.offerSlowMoReplay(round.round);
    const slot = await this.awaitGuess(decisionSecondsForRound(round.round));
    this.guessTimer.stop();
    this.controls.setEnabled(false);
    this.hideReplayButton();
    this.activeRound = null;
    if (this.disposed) return false;
    const timedOut = slot < 0;

    // Apply + reveal.
    this.state = guess(this.state, slot);
    saveBestStreak(this.state.bestStreak);
    this.adPolicy.noteRoundCompleted();
    const correct = this.state.lastGuess?.correct ?? false;
    const ballSlot = this.state.current.ballFinal;

    track('round_end', {
      round: round.round,
      correct,
      decision_ms: Math.round(performance.now() - this.decisionStartMs),
      near_miss: this.state.lastGuess?.nearMiss ?? false,
    });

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
    if (slot >= 0 && slot !== ballSlot) lifts.push(this.cups.liftSlot(slot, this.tween));
    await Promise.all(lifts);

    this.hud.update(this.state);
    this.hud.setPrompt(correct ? 'Got it!' : timedOut ? "Time's up!" : 'It was here.');
    await this.tween.wait(correct ? 0.5 : 0.8);

    const drops: Array<Promise<void>> = [this.cups.dropSlot(ballSlot, this.tween)];
    if (slot >= 0 && slot !== ballSlot) drops.push(this.cups.dropSlot(slot, this.tween));
    await Promise.all(drops);
    this.cups.hideBall();
    return correct;
  }

  /** Await a pick, or resolve -1 if the decision timer expires. */
  private awaitGuess(seconds: number): Promise<number> {
    return new Promise<number>((resolve) => {
      this.resolveSelect = resolve;
      this.guessTimer.start(seconds, () => this.timeoutGuess());
    });
  }

  private timeoutGuess(): void {
    const resolve = this.resolveSelect;
    this.resolveSelect = null;
    resolve?.(-1);
  }

  private async leadIn(roundNum: number): Promise<void> {
    const level = levelForRound(roundNum);
    const steps: string[] = [];
    if (level !== this.prevLevel) steps.push(`Level ${String(level)}`);
    this.prevLevel = level;
    steps.push('Ready?', 'Set…');
    await this.countdown.run(steps, 430, (i) => {
      this.synth.countdown(i === steps.length - 1 ? 'go' : 'beat');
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
    this.consent.dispose();
    this.adFreeUI?.dispose();
    this.countdown.dispose();
    this.guessTimer.dispose();
    this.replayBtn.remove();
    this.synth.dispose();
    this.mascot.dispose();
    this.cups.dispose();
    this.stage.dispose();
  }
}
