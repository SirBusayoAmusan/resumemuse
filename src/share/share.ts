/**
 * Sharing (Section 8.3): prefer the Web Share API (with the card image where
 * the platform accepts files), then fall back to copying the link, then to
 * downloading the image. Every path is best-effort and never throws.
 */
import { canvasToBlob } from '../ui/shareCard';

export type ShareResult = 'shared' | 'copied' | 'downloaded' | 'cancelled' | 'error';
export type ShareMethod = 'web_share' | 'copy' | 'download';

export interface ShareRunInput {
  url: string;
  title: string;
  text: string;
  canvas?: HTMLCanvasElement;
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

/** Copy text to the clipboard with a legacy fallback. */
export async function copyLink(url: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function downloadCanvas(canvas: HTMLCanvasElement, filename: string): boolean {
  try {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}

/** Share a run; returns which path succeeded (for later analytics). */
export async function shareRun(input: ShareRunInput): Promise<{ result: ShareResult; method: ShareMethod }> {
  const canWebShare = typeof navigator.share === 'function';

  // 1) Web Share with the image file, when supported.
  if (input.canvas && canWebShare && typeof navigator.canShare === 'function') {
    const blob = await canvasToBlob(input.canvas);
    if (blob) {
      const file = new File([blob], 'cup-shuffle.png', { type: 'image/png' });
      const data: ShareData = { title: input.title, text: input.text, url: input.url, files: [file] };
      if (navigator.canShare(data)) {
        try {
          await navigator.share(data);
          return { result: 'shared', method: 'web_share' };
        } catch (err) {
          if (isAbortError(err)) return { result: 'cancelled', method: 'web_share' };
          // fall through
        }
      }
    }
  }

  // 2) Web Share text + link.
  if (canWebShare) {
    try {
      await navigator.share({ title: input.title, text: input.text, url: input.url });
      return { result: 'shared', method: 'web_share' };
    } catch (err) {
      if (isAbortError(err)) return { result: 'cancelled', method: 'web_share' };
      // fall through
    }
  }

  // 3) Copy the link.
  if (await copyLink(input.url)) {
    return { result: 'copied', method: 'copy' };
  }

  // 4) Download the image.
  if (input.canvas && downloadCanvas(input.canvas, 'cup-shuffle.png')) {
    return { result: 'downloaded', method: 'download' };
  }

  return { result: 'error', method: 'copy' };
}
