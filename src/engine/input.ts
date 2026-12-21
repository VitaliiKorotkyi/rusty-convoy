const down = new Set<string>();
const hits = new Set<string>();

addEventListener('keydown', (e) => {
  if (!down.has(e.code)) hits.add(e.code);
  down.add(e.code);
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => down.delete(e.code));
addEventListener('blur', () => down.clear());

export const input = {
  held: (...codes: string[]) => codes.some((c) => down.has(c)),
  /** true once per key press */
  hit: (code: string) => hits.delete(code),
  wheel: 0,
  dragX: 0,
};

let dragging = false;
addEventListener('wheel', (e) => { input.wheel += Math.sign(e.deltaY); }, { passive: true });
addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).tagName === 'CANVAS') dragging = true; });
addEventListener('pointerup', () => (dragging = false));
addEventListener('pointermove', (e) => { if (dragging) input.dragX += e.movementX; });
