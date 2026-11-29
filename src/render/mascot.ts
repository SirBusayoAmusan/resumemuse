/**
 * The mascot (Section 3.6): an original low-poly red-panda dealer, built from
 * procedural geometry only. Five states — idle, watching, cheering, oops,
 * encouraging — expressed through simple pose changes. Never a negative taunt
 * (Section 1): "oops" is a sympathetic droop, not a frown.
 *
 * To re-skin as a different animal later, change the geometry/colours here only.
 */
import {
  Color,
  ConeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Scene,
} from 'three';

export type MascotState = 'idle' | 'watching' | 'cheering' | 'oops' | 'encouraging';

interface Pose {
  bobAmp: number;
  lean: number;
  headPitch: number;
  pawRaise: number;
  bounce: number;
}

const POSES: Record<MascotState, Pose> = {
  idle: { bobAmp: 0.03, lean: 0, headPitch: 0, pawRaise: 0, bounce: 0 },
  watching: { bobAmp: 0.015, lean: 0.12, headPitch: 0.2, pawRaise: 0, bounce: 0 },
  cheering: { bobAmp: 0.05, lean: 0, headPitch: -0.14, pawRaise: 1, bounce: 1 },
  oops: { bobAmp: 0.01, lean: 0.05, headPitch: 0.36, pawRaise: 0.15, bounce: 0 },
  encouraging: { bobAmp: 0.03, lean: 0.04, headPitch: -0.04, pawRaise: 0.45, bounce: 0.3 },
};

const BASE_Y = 1.35;

export class Mascot {
  readonly group = new Group();
  private readonly head = new Group();
  private readonly eyeL: Mesh;
  private readonly eyeR: Mesh;
  private readonly pawL: Mesh;
  private readonly pawR: Mesh;
  private readonly disposables: Array<{ dispose(): void }> = [];

  private state: MascotState = 'idle';
  private pose: Pose = { ...POSES.idle };
  private time = 0;
  private blinkTimer = 2 + Math.random() * 2;
  private blink = 0;

  constructor(
    private readonly scene: Scene,
    private readonly opts: { reducedMotion: () => boolean },
  ) {
    const rust = this.mat(0xb5651d, 0.6);
    const cream = this.mat(0xf4e4cf, 0.7);
    const dark = this.mat(0x2e1a10, 0.5);
    const black = this.mat(0x141414, 0.3);
    const white = this.mat(0xffffff, 0.6);

    // Body.
    const body = new Mesh(this.geo(new SphereGeometry(0.55, 24, 20)), rust);
    body.scale.set(1, 0.95, 0.9);
    body.position.y = 0.1;
    this.group.add(body);

    // Head group (so it can tilt/nod independently).
    const skull = new Mesh(this.geo(new SphereGeometry(0.46, 24, 20)), rust);
    this.head.add(skull);

    const face = new Mesh(this.geo(new SphereGeometry(0.38, 20, 16)), cream);
    face.scale.set(1, 0.9, 0.55);
    face.position.set(0, -0.02, 0.26);
    this.head.add(face);

    // Ears: rust cone + dark inner, tilted outward.
    for (const side of [-1, 1]) {
      const ear = new Mesh(this.geo(new ConeGeometry(0.17, 0.3, 16)), rust);
      ear.position.set(0.3 * side, 0.4, 0);
      ear.rotation.z = -0.5 * side;
      const inner = new Mesh(this.geo(new ConeGeometry(0.1, 0.2, 14)), dark);
      inner.position.set(0, -0.02, 0.03);
      ear.add(inner);
      this.head.add(ear);
    }

    // Eyes with white patches (red-panda mask), + nose.
    const mkEye = (x: number): Mesh => {
      const patch = new Mesh(this.geo(new SphereGeometry(0.11, 14, 12)), white);
      patch.scale.set(1, 1.2, 0.4);
      patch.position.set(x, 0.05, 0.3);
      this.head.add(patch);
      const eye = new Mesh(this.geo(new SphereGeometry(0.06, 14, 12)), black);
      eye.position.set(x, 0.05, 0.37);
      this.head.add(eye);
      return eye;
    };
    this.eyeL = mkEye(-0.17);
    this.eyeR = mkEye(0.17);

    const nose = new Mesh(this.geo(new SphereGeometry(0.05, 12, 10)), black);
    nose.position.set(0, -0.12, 0.41);
    this.head.add(nose);

    this.head.position.y = 0.85;
    this.group.add(this.head);

    // Paws (raise when cheering).
    const mkPaw = (x: number): Mesh => {
      const paw = new Mesh(this.geo(new SphereGeometry(0.16, 14, 12)), dark);
      paw.position.set(x, -0.1, 0.42);
      this.group.add(paw);
      return paw;
    };
    this.pawL = mkPaw(-0.4);
    this.pawR = mkPaw(0.4);

    this.group.position.set(0, BASE_Y, -2.3);
    this.scene.add(this.group);
  }

  private mat(color: number, roughness: number): MeshStandardMaterial {
    const m = new MeshStandardMaterial({ color: new Color(color), roughness, metalness: 0.02 });
    this.disposables.push(m);
    return m;
  }

  private geo<T extends { dispose(): void }>(geometry: T): T {
    this.disposables.push(geometry);
    return geometry;
  }

  setState(state: MascotState): void {
    this.state = state;
  }

  update(dt: number): void {
    this.time += dt;
    const target = POSES[this.state];
    const k = Math.min(1, dt * 6);
    this.pose.bobAmp += (target.bobAmp - this.pose.bobAmp) * k;
    this.pose.lean += (target.lean - this.pose.lean) * k;
    this.pose.headPitch += (target.headPitch - this.pose.headPitch) * k;
    this.pose.pawRaise += (target.pawRaise - this.pose.pawRaise) * k;
    this.pose.bounce += (target.bounce - this.pose.bounce) * k;

    const rm = this.opts.reducedMotion() ? 0.3 : 1;
    const t = this.time;

    const bob = Math.sin(t * 2) * this.pose.bobAmp * rm;
    const bounce = this.pose.bounce * Math.abs(Math.sin(t * 7)) * 0.14 * rm;
    this.group.position.y = BASE_Y + bob + bounce;
    this.group.rotation.x = this.pose.lean * 0.6;

    this.head.rotation.x = this.pose.headPitch + Math.sin(t * 1.3) * 0.03 * rm;
    this.head.rotation.z = Math.sin(t * 1.1) * 0.04 * rm;

    const pawY = -0.1 + this.pose.pawRaise * 0.55;
    this.pawL.position.y = pawY;
    this.pawR.position.y = pawY;

    // Blink.
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blink = 1;
      this.blinkTimer = 2.5 + Math.random() * 2.5;
    }
    if (this.blink > 0) this.blink = Math.max(0, this.blink - dt * 8);
    const eyeScaleY = 1 - this.blink * 0.85;
    this.eyeL.scale.y = eyeScaleY;
    this.eyeR.scale.y = eyeScaleY;
  }

  dispose(): void {
    this.scene.remove(this.group);
    for (const d of this.disposables) d.dispose();
  }
}
