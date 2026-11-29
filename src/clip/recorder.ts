/**
 * In-browser recorder (Section 8.2): capture a canvas with MediaRecorder and
 * hand back a video Blob. Everything is feature-detected so the Clip page can
 * fall back to screen-recording where this is unsupported (notably iOS Safari).
 */

const MIME_CANDIDATES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4',
];

export function pickMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const type of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // isTypeSupported can throw on some engines — keep trying.
    }
  }
  return null;
}

export function isRecordingSupported(canvas: HTMLCanvasElement): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof canvas.captureStream === 'function' &&
    pickMimeType() !== null
  );
}

export class CanvasRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private mime = 'video/webm';

  /** Begin recording; returns false if unsupported. */
  start(canvas: HTMLCanvasElement, fps = 30): boolean {
    const mime = pickMimeType();
    if (!mime || typeof canvas.captureStream !== 'function') return false;
    try {
      const stream = canvas.captureStream(fps);
      this.mime = mime;
      this.chunks = [];
      this.recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
      this.recorder.ondataavailable = (e): void => {
        if (e.data.size > 0) this.chunks.push(e.data);
      };
      this.recorder.start();
      return true;
    } catch {
      this.recorder = null;
      return false;
    }
  }

  stop(): Promise<Blob | null> {
    return new Promise((resolve) => {
      const rec = this.recorder;
      if (!rec) {
        resolve(null);
        return;
      }
      rec.onstop = (): void => {
        const blob = this.chunks.length > 0 ? new Blob(this.chunks, { type: this.mime }) : null;
        this.recorder = null;
        resolve(blob);
      };
      try {
        rec.stop();
      } catch {
        this.recorder = null;
        resolve(null);
      }
    });
  }

  get extension(): string {
    return this.mime.includes('mp4') ? 'mp4' : 'webm';
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
