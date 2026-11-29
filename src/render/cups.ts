/**
 * Procedural cups, ball and table (Section 4 — procedural geometry only, no
 * asset downloads) plus the swap / lift / fake-out animations driven by the
 * engine's output. Positions are tracked by SLOT so a tap maps cleanly back to
 * the slot the player chose.
 */
import {
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  SphereGeometry,
  Vector2,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import { easeInOutBack, easeInOutCubic, type Tweener } from '../animation/tween';
import type { SwapMove } from '../game/shuffle';

export const CUP = {
  height: 1.15,
  radiusBottom: 0.5,
  radiusTop: 0.32,
  spacing: 1.5,
  liftReveal: 1.5,
  liftFakeOut: 0.6,
  swapArcZ: 0.7,
  swapArcY: 0.35,
} as const;

export const BALL_RADIUS = 0.2;
const CUP_REST_Y = CUP.height / 2;
const BASE_EMISSIVE = 0x140a2b;
const HOVER_EMISSIVE = 0x4a3aa0;

export class CupsView {
  readonly group = new Group();
  private cups: Mesh[] = [];
  private materials: MeshStandardMaterial[] = [];
  /** cupSlot[cupId] = the slot that cup currently occupies. */
  private cupSlot: number[] = [];
  private cupCount = 0;
  private readonly ball: Mesh;
  private hovered: number | null = null;
  private readonly raycaster = new Raycaster();
  readonly reducedMotion: boolean;
  private readonly motionScale: number;

  constructor(private readonly scene: Scene) {
    this.reducedMotion =
      typeof matchMedia === 'function' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.motionScale = this.reducedMotion ? 0.14 : 1;

    const table = new Mesh(
      new CylinderGeometry(7.5, 7.5, 0.3, 64),
      new MeshStandardMaterial({ color: 0x2a1a4a, roughness: 0.85, metalness: 0.05 }),
    );
    table.position.y = -0.15;
    this.scene.add(table);

    this.ball = new Mesh(
      new SphereGeometry(BALL_RADIUS, 32, 24),
      new MeshStandardMaterial({
        color: 0xffb020,
        emissive: new Color(0x7a4b00),
        emissiveIntensity: 0.4,
        roughness: 0.35,
      }),
    );
    this.ball.visible = false;
    this.scene.add(this.ball);
    this.scene.add(this.group);
  }

  get count(): number {
    return this.cupCount;
  }

  private build(cupCount: number): void {
    for (const cup of this.cups) {
      this.group.remove(cup);
      cup.geometry.dispose();
    }
    for (const mat of this.materials) mat.dispose();
    this.cups = [];
    this.materials = [];
    this.cupSlot = [];

    const geometry = new CylinderGeometry(CUP.radiusTop, CUP.radiusBottom, CUP.height, 40);
    for (let i = 0; i < cupCount; i++) {
      const material = new MeshStandardMaterial({
        color: 0x6c5ce7,
        emissive: new Color(BASE_EMISSIVE),
        emissiveIntensity: 1,
        roughness: 0.45,
        metalness: 0.1,
      });
      const cup = new Mesh(geometry, material);
      cup.position.set(this.slotX(i, cupCount), CUP_REST_Y, 0);
      this.cups.push(cup);
      this.materials.push(material);
      this.cupSlot.push(i);
      this.group.add(cup);
    }
    this.cupCount = cupCount;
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

  /** A half-lift feint during a swap (Section 3.4 fake-out). */
  fakeOutSlot(slot: number, tween: Tweener, duration: number): Promise<void> {
    const cup = this.cupAt(this.indexAtSlot(slot));
    const peak = CUP.liftFakeOut * (this.reducedMotion ? 0.5 : 1);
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

  /** Animate a move, routing each cup through its own z-lane (never overlap). */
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
      const moves = order.map(([fromSlot, toSlot], i) => {
        const cupId = this.indexAtSlot(fromSlot);
        return { cupId, fromSlot, toSlot, lane: lanes[i] as number };
      });
      // Reassign slots before tweening so indexAtSlot stays consistent.
      for (const m of moves) this.cupSlot[m.cupId] = m.toSlot;
      return Promise.all(
        moves.map((m) => this.arc(m.cupId, m.fromSlot, m.toSlot, m.lane, duration, tween)),
      ).then(() => undefined);
    }

    const { a, b } = move;
    const cupA = this.indexAtSlot(a);
    const cupB = this.indexAtSlot(b);
    this.cupSlot[cupA] = b;
    this.cupSlot[cupB] = a;
    return Promise.all([
      this.arc(cupA, a, b, 1, duration, tween),
      this.arc(cupB, b, a, -1, duration, tween),
    ]).then(() => undefined);
  }

  private arc(
    cupId: number,
    fromSlot: number,
    toSlot: number,
    lane: number,
    duration: number,
    tween: Tweener,
  ): Promise<void> {
    const cup = this.cupAt(cupId);
    const fromX = this.slotX(fromSlot);
    const toX = this.slotX(toSlot);
    const laneZ = lane * CUP.swapArcZ * this.motionScale;
    const liftY = CUP.swapArcY * this.motionScale;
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
    for (const cup of this.cups) {
      this.group.remove(cup);
      cup.geometry.dispose();
    }
    for (const mat of this.materials) mat.dispose();
    this.scene.remove(this.group);
    this.scene.remove(this.ball);
    this.ball.geometry.dispose();
    (this.ball.material as MeshStandardMaterial).dispose();
  }
}
