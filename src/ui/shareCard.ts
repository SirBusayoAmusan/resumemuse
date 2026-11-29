/**
 * Canvas share card (Section 8.3). Drawn procedurally — no asset files — and
 * deliberately shows NO spoilers (no cups, no ball location): just the streak,
 * the mascot and a "play this exact shuffle" call to action.
 */

export interface ShareCardInput {
  title: string;
  streak: number;
  round: number;
}

const SIZE = 1080;

const COLORS = {
  bgTop: '#33206a',
  bgBottom: '#1b1033',
  text: '#efe9ff',
  accent: '#ffd166',
  rust: '#b5651d',
  cream: '#f4e4cf',
  dark: '#2e1a10',
  white: '#ffffff',
};

function roundedRect(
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

function drawMascotFace(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // Ears.
  for (const side of [-1, 1]) {
    ctx.fillStyle = COLORS.rust;
    ctx.beginPath();
    ctx.moveTo(cx + side * r * 0.55, cy - r * 0.55);
    ctx.lineTo(cx + side * r * 1.05, cy - r * 1.15);
    ctx.lineTo(cx + side * r * 1.02, cy - r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.dark;
    ctx.beginPath();
    ctx.moveTo(cx + side * r * 0.66, cy - r * 0.6);
    ctx.lineTo(cx + side * r * 0.92, cy - r * 0.98);
    ctx.lineTo(cx + side * r * 0.9, cy - r * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  // Head.
  ctx.fillStyle = COLORS.rust;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Face patch.
  ctx.fillStyle = COLORS.cream;
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.12, r * 0.62, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eye patches + eyes.
  for (const side of [-1, 1]) {
    const ex = cx + side * r * 0.3;
    const ey = cy - r * 0.02;
    ctx.fillStyle = COLORS.white;
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * 0.17, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.dark;
    ctx.beginPath();
    ctx.arc(ex, ey + r * 0.02, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose.
  ctx.fillStyle = COLORS.dark;
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.34, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

/** Render the share card to a fresh canvas (1080×1080). */
export function renderShareCard(input: ShareCardInput): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Background.
  const grad = ctx.createLinearGradient(0, 0, 0, SIZE);
  grad.addColorStop(0, COLORS.bgTop);
  grad.addColorStop(1, COLORS.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SIZE, SIZE);

  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;

  // Title.
  ctx.font = '700 64px system-ui, sans-serif';
  ctx.fillText(input.title, SIZE / 2, 150);

  // Mascot.
  drawMascotFace(ctx, SIZE / 2, 360, 150);

  // Streak.
  ctx.fillStyle = COLORS.accent;
  ctx.font = '800 240px system-ui, sans-serif';
  ctx.fillText(String(input.streak), SIZE / 2, 720);
  ctx.fillStyle = COLORS.text;
  ctx.font = '600 40px system-ui, sans-serif';
  ctx.fillText('STREAK', SIZE / 2, 770);

  // Call to action pill.
  const pillW = 760;
  const pillH = 110;
  const pillX = (SIZE - pillW) / 2;
  const pillY = 870;
  ctx.fillStyle = COLORS.accent;
  roundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.fillStyle = '#241147';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText('Play this exact shuffle', SIZE / 2, pillY + 70);

  ctx.fillStyle = COLORS.text;
  ctx.font = '500 34px system-ui, sans-serif';
  ctx.globalAlpha = 0.8;
  ctx.fillText(`Round ${String(input.round)} · can you beat it?`, SIZE / 2, 1030);
  ctx.globalAlpha = 1;

  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), type);
    } catch {
      resolve(null);
    }
  });
}
