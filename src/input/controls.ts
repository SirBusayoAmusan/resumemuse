/**
 * One input abstraction over touch, mouse and keyboard (Section 4 / 3.5).
 * It emits a chosen SLOT; the controller decides what that means. Selection is
 * gated by `setEnabled` (only while awaiting a guess); hover is always live so
 * keyboard focus and mouse hover share one highlight.
 */

export interface Controls {
  onSelect(cb: (slot: number) => void): void;
  onHover(cb: (slot: number | null) => void): void;
  setEnabled(enabled: boolean): void;
  dispose(): void;
}

export interface ControlsConfig {
  /** Canvas (or overlay) that receives pointer events. */
  target: HTMLElement;
  /** Map client coords to a slot, or null if the pointer is off the cups. */
  resolvePointerSlot: (clientX: number, clientY: number) => number | null;
  /** Current number of cups (for keyboard clamping). */
  cupCount: () => number;
}

export function createControls(cfg: ControlsConfig): Controls {
  let enabled = false;
  let focusSlot = 0;
  let selectCb: ((slot: number) => void) | null = null;
  let hoverCb: ((slot: number | null) => void) | null = null;

  const clamp = (slot: number): number => {
    const n = cfg.cupCount();
    if (n <= 0) return 0;
    return Math.max(0, Math.min(n - 1, slot));
  };

  const emitHover = (slot: number | null): void => hoverCb?.(slot);
  const emitSelect = (slot: number): void => {
    if (enabled) selectCb?.(slot);
  };

  const onPointerDown = (e: PointerEvent): void => {
    const slot = cfg.resolvePointerSlot(e.clientX, e.clientY);
    if (slot !== null) {
      focusSlot = slot;
      emitSelect(slot);
    }
  };

  const onPointerMove = (e: PointerEvent): void => {
    const slot = cfg.resolvePointerSlot(e.clientX, e.clientY);
    if (slot !== null) focusSlot = slot;
    emitHover(slot);
  };

  const onPointerLeave = (): void => emitHover(null);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (idx < cfg.cupCount()) {
        focusSlot = idx;
        emitHover(idx);
        emitSelect(idx);
      }
      return;
    }
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        e.preventDefault();
        focusSlot = clamp(focusSlot - 1);
        emitHover(focusSlot);
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        e.preventDefault();
        focusSlot = clamp(focusSlot + 1);
        emitHover(focusSlot);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        emitSelect(clamp(focusSlot));
        break;
      default:
        break;
    }
  };

  cfg.target.addEventListener('pointerdown', onPointerDown);
  cfg.target.addEventListener('pointermove', onPointerMove);
  cfg.target.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('keydown', onKeyDown);

  return {
    onSelect(cb) {
      selectCb = cb;
    },
    onHover(cb) {
      hoverCb = cb;
    },
    setEnabled(value) {
      enabled = value;
    },
    dispose() {
      cfg.target.removeEventListener('pointerdown', onPointerDown);
      cfg.target.removeEventListener('pointermove', onPointerMove);
      cfg.target.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}
