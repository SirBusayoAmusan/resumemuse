/**
 * Responsive camera framing (Section 4): position the camera so the whole row
 * of cups is visible with comfortable tap targets in both portrait and
 * landscape. Pure maths over the perspective frustum — no per-frame cost.
 */
import type { PerspectiveCamera } from 'three';
import type { Orientation, Viewport } from './scene';

export interface FrameInput {
  cupCount: number;
  spacing: number;
  cupWidth: number;
  cupHeight: number;
}

/**
 * Compute and apply camera position so a centred row of `cupCount` cups fits
 * with margin. Portrait screens (narrow aspect) automatically pull back.
 */
export function frameCups(camera: PerspectiveCamera, view: Viewport, input: FrameInput): void {
  const { cupCount, spacing, cupWidth, cupHeight } = input;

  // World extent the camera must contain.
  const rowWidth = (cupCount - 1) * spacing + cupWidth;
  // Allow headroom for cups lifting on reveal, plus the table depth.
  const contentHeight = cupHeight * 2.4;
  const contentDepth = spacing * 1.6;

  const margin = 1.22;
  const vFov = (camera.fov * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * view.aspect);

  // Distance needed to fit width and height/depth; take the larger.
  const distForWidth = (rowWidth * margin) / 2 / Math.tan(hFov / 2);
  const distForHeight = ((contentHeight + contentDepth) * margin) / 2 / Math.tan(vFov / 2);
  const distance = Math.max(distForWidth, distForHeight);

  // A gentle top-down tilt; a touch steeper in portrait so cups spread out.
  const tilt = view.orientation === 'portrait' ? 0.58 : 0.46;

  camera.position.set(0, distance * tilt, distance);
  camera.lookAt(0, cupHeight * 0.35, 0);
  camera.updateProjectionMatrix();
}

export function framingTilt(orientation: Orientation): number {
  return orientation === 'portrait' ? 0.58 : 0.46;
}
