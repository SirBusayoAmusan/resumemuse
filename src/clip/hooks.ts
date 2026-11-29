/**
 * Clip hook lines (Section 8). Editable list — add/reorder freely and keep what
 * performs. Each has a stable id so a clip's hook can be reproduced from its URL
 * (`?hook=<id>`). Keep them short enough to read in the first 2 seconds.
 */

export interface Hook {
  id: string;
  text: string;
}

export const HOOKS: Hook[] = [
  { id: 'h1', text: "Only 1 in 10 can follow this. Where's the ball?" },
  { id: 'h2', text: "Watch the cups. Don't blink." },
  { id: 'h3', text: 'This round is unfair.' },
  { id: 'h4', text: 'Can you beat this streak?' },
  { id: 'h5', text: 'Comment where the ball is. Answer at the end.' },
];

export function hookById(id: string | null | undefined): Hook {
  const found = id ? HOOKS.find((h) => h.id === id) : undefined;
  return found ?? (HOOKS[0] as Hook);
}
