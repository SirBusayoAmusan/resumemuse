/**
 * Procedural cups, ball and table (procedural geometry only, no asset
 * downloads) plus the swap / lift / fake-out animations. The cup is a
 * lathe-turned shell (rounded dome + base lip) rather than a plain cone, with a
 * player-chosen warm colour. Swaps mix "over the top" and "around the side"
 * paths so the shuffle doesn't read as straight lanes. Positions are tracked by
 * SLOT so a tap maps cleanly back to the slot the player chose.
 */
import {
  Color,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  SphereGeometry,
  Vector2,
  type BufferGeometry,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import { easeInOutBack, easeInOutCubic, type Tweener } from '../animation/tween';
import type { SwapMove } from '../game/shuffle';

export const CUP = {
  height: 1.21,
  radiusBottom: 0.56,
  radiusTop: 0.34,
  spacing: 1.55,
  liftReveal: 1.5,
  liftFakeOut: 0.6,
  swapArcZ: 0.72,
  swapArcY: 0.38,
} as const;

export const BALL_RADIUS = 0.2;
const CUP_REST_Y = 0; // lathe origin is the base, which sits on the table
const BASE_EMISSIVE = 0x160d04;
const HOVER_EMISSIVE = 0x5a3a12;

/** Lathe profile (x = radius, y = height) — a shell-game cup, open at the base. */
function cupProfile(): Vector2[] {
  return [
    new Vector2(0.56, 0.0),
    new Vector2(0.56, 0.05),
    new Vector2(0.52, 0.09),
    new Vector2(0.49, 0.2),
    new Vector2(0.45, 0.55),
    new Vector2(0.4, 0.85),
    new Vector2(0.37, 1.0),
    new Vector2(0.34, 1.08),
    new Vector2(0.28, 1.14),
    new Vector2(0.17, 1.18),
    new Vector2(0.06, 1.2),
    new Vector2(0.0, 1.21),
  ];
}

export class CupsView {
  readonly group = new Group();
  private cups: Mesh[] = [];
  private materials: MeshStandardMaterial[] = [];
  private geometry: BufferGeometry | null = null;
  /** cupSlot[cupId] = the slot that cup currently occupies. */
  private cupSlot: number[] = [];
  private cupCount = 0;
  private readonly ball: Mesh;
  private hovered: number | null = null;
  private readonly raycaster = new Raycaster();

  constructor(
    private readonly scene: Scene,
    private readonly opts: { reducedMotion: () => boolean; cupColor: () => number },
  ) {
    const table = new Mesh(
      new CylinderGeometry(8, 8.4, 0.4, 72),
      new MeshStandardMaterial({ color: 0x5c3a22, roughness: 0.92, metalness: 0.04 }),
    );
    table.position.y = -0.2;
    this.scene.add(table);

    this.ball = new Mesh(
      new SphereGeometry(BALL_RADIUS, 32, 24),
      new MeshStandardMaterial({
        color: 0xffc23a,
        emissive: new Color(0x5a3c00),
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.2,
      }),
    );
    this.ball.visible = false;
    this.scene.add(this.ball);
    this.scene.add(this.group);
  }

  get count(): number {
    return this.cupCount;
  }

  private get motionScale(): number {
    return this.opts.reducedMotion() ? 0.14 : 1;
  }

  private build(cupCount: number): void {
    for (const cup of this.cups) this.group.remove(cup);
    for (const mat of this.materials) mat.dispose();
    this.geometry?.dispose();
    this.cups = [];
    this.materials = [];
    this.cupSlot = [];

    this.geometry = new LatheGeometry(cupProfile(), 48);
    const color = this.opts.cupColor();
    for (let i = 0; i < cupCount; i++) {
      const material = new MeshStandardMaterial({
        color,
        emissive: new Color(BASE_EMISSIVE),
        emissiveIntensity: 1,
        roughness: 0.38,
        metalness: 0.14,
      });
      const cup = new Mesh(this.geometry, material);
      cup.position.set(this.slotX(i, cupCount), CUP_REST_Y, 0);
      this.cups.push(cup);
      this.materials.push(material);
      this.cupSlot.push(i);
      this.group.add(cup);
    }
    this.cupCount = cupCount;
  }

  /** Recolour all cups live (player's colour choice). */
  setCupColor(color: number): void {
    for (const mat of this.materials) mat.color.set(color);
  }

  private slotX(slot: number, cupCount = this.cupCount): number {
    return (slot - (cupCount - 1) / 2) * CUP.spacing;
  }

  private cupAt(cupId: number): Mesh {
    const cup = this.cups[cupId];
    if (!cup) throw new Error(`no cup with id ${cupId}`);
    return cup;
  }

  private indexAtSlot(slot: number): number {
    const id = this.cupSlot.indexOf(slot);
    if (id === -1) throw new Error(`no cup at slot ${slot}`);
    return id;
  }

  /** Place cups in identity order for a new round; hide the ball; clear hover. */
  resetToRound(cupCount: number): void {
    if (cupCount !== this.cupCount) {
      this.build(cupCount);
    }
    for (let i = 0; i < this.cupCount; i++) {
      this.cupSlot[i] = i;
      this.cupAt(i).position.set(this.slotX(i), CUP_REST_Y, 0);
    }
    this.setHovered(null);
    this.hideBall();
  }

  showBallAtSlot(slot: number): void {
    this.ball.visible = true;
    this.ball.position.set(this.slotX(slot), BALL_RADIUS, 0);
  }

  hideBall(): void {
    this.ball.visible = false;
  }

  liftSlot(slot: number, tween: Tweener, height = CUP.liftReveal): Promise<void> {
    const cup = this.cupAt(this.indexAtSlot(slot));
    const from = cup.position.y;
    const to = CUP_REST_Y + height;
    return tween.add({
      duration: 0.28,
      ease: easeInOutCubic,
      onUpdate: (p) => {
        cup.position.y = from + (to - from) * p;
      },
    });
  }

  dropSlot(slot: number, tween: Tweener): Promise<void> {
    const cup = this.cupAt(this.indexAtSlot(slot));
    const from = cup.position.y;
    const to = CUP_REST_Y;
    return tween.add({
      duration: 0.24,
      ease: easeInOutCubic,
      onUpdate: (p) => {
        cup.position.y = from + (to - from) * p;
      },
    });
  }

  /** A half-lift feint during a swap (fake-out). */
  fakeOutSlot(slot: number, tween: Tweener, duration: number): Promise<void> {
    const cup = this.cupAt(this.indexAtSlot(slot));
    const peak = CUP.liftFakeOut * (this.opts.reducedMotion() ? 0.5 : 1);
    return tween.add({
      duration,
      ease: easeInOutCubic,
      onUpdate: (p) => {
        cup.position.y = CUP_REST_Y + Math.sin(Math.PI * p) * peak;
      },
      onComplete: () => {
        cup.position.y = CUP_REST_Y;
      },
    });
  }

  /**
   * Animate a move. Each cup takes a distinct path — some arc OVER the top
   * (high lift, centre lane), some swing AROUND the side (z lane, low lift) —
   * so paths read as varied, not straight, and never overlap. Deterministic
   * from the slot indices so recorded clips reproduce.
   */
  swap(move: SwapMove, duration: number, tween: Tweener): Promise<void> {
    if (move.kind === 'rotate') {
      const [p0, p1, p2] = move.positions;
      const order: Array<[number, number]> =
        move.direction === 'cw'
          ? [
              [p0, p1],
              [p1, p2],
              [p2, p0],
            ]
          : [
              [p0, p2],
              [p2, p1],
              [p1, p0],
            ];
      const lanes = [1, -1, 1.8];
      const moves = order.map(([fromSlot, toSlot], i) => ({
        cupId: this.indexAtSlot(fromSlot),
        fromSlot,
        toSlot,
        lane: lanes[i] as number,
      }));
      for (const m of moves) this.cupSlot[m.cupId] = m.toSlot;
      return Promise.all(
        moves.map((m, i) =>
          this.arc(m.cupId, m.fromSlot, m.toSlot, m.lane, i === 0 ? 'over' : 'around', duration, tween),
        ),
      ).then(() => undefined);
    }

    const { a, b } = move;
    const cupA = this.indexAtSlot(a);
    const cupB = this.indexAtSlot(b);
    this.cupSlot[cupA] = b;
    this.cupSlot[cupB] = a;
    // Alternate which cup goes over the top, deterministically.
    const aOver = (a + b) % 2 === 0;
    return Promise.all([
      this.arc(cupA, a, b, 1, aOver ? 'over' : 'around', duration, tween),
      this.arc(cupB, b, a, -1, aOver ? 'around' : 'over', duration, tween),
    ]).then(() => undefined);
  }

  private arc(
    cupId: number,
    fromSlot: number,
    toSlot: number,
    lane: number,
    style: 'over' | 'around',
    duration: number,
    tween: Tweener,
  ): Promise<void> {
    const cup = this.cupAt(cupId);
    const fromX = this.slotX(fromSlot);
    const toX = this.slotX(toSlot);
    const span = Math.abs(toSlot - fromSlot);
    const ms = this.motionScale;

    // "over" arcs high with little sideways lane; "around" swings out in z.
    const laneZ = (style === 'over' ? 0.18 : 1) * lane * CUP.swapArcZ * (0.8 + span * 0.12) * ms;
    const liftY = (style === 'over' ? 2.1 : 0.8) * CUP.swapArcY * ms;

    return tween.add({
      duration,
      ease: easeInOutBack,
      onUpdate: (p) => {
        const arc = Math.sin(Math.PI * p);
        cup.position.x = fromX + (toX - fromX) * p;
        cup.position.z = laneZ * arc;
        cup.position.y = CUP_REST_Y + liftY * arc;
      },
      onComplete: () => {
        cup.position.set(toX, CUP_REST_Y, 0);
      },
    });
  }

  setHovered(cupId: number | null): void {
    if (this.hovered === cupId) return;
    if (this.hovered !== null && this.cups[this.hovered]) {
      this.materials[this.hovered]?.emissive.set(BASE_EMISSIVE);
    }
    this.hovered = cupId;
    if (cupId !== null) {
      this.materials[cupId]?.emissive.set(HOVER_EMISSIVE);
    }
  }

  /** Raycast normalised device coords to a SLOT, or null if no cup was hit. */
  hitTestSlot(ndc: Vector2, camera: PerspectiveCamera): number | null {
    this.raycaster.setFromCamera(ndc, camera);
    const hits = this.raycaster.intersectObjects(this.cups, false);
    const first = hits[0];
    if (!first) return null;
    const cupId = this.cups.indexOf(first.object as Mesh);
    return cupId === -1 ? null : (this.cupSlot[cupId] ?? null);
  }

  /** The cup id currently occupying a slot (for hover highlight by slot). */
  cupIdAtSlot(slot: number): number | null {
    const id = this.cupSlot.indexOf(slot);
    return id === -1 ? null : id;
  }

  dispose(): void {
    for (const cup of this.cups) this.group.remove(cup);
    for (const mat of this.materials) mat.dispose();
    this.geometry?.dispose();
    this.scene.remove(this.group);
    this.scene.remove(this.ball);
    this.ball.geometry.dispose();
    (this.ball.material as MeshStandardMaterial).dispose();
  }
}
