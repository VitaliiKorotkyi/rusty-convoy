const down = new Set<string>();
const hits = new Set<string>();
const touches = new Map<number, HTMLButtonElement>();

addEventListener('keydown', (e) => {
  if (!down.has(e.code)) hits.add(e.code);
  down.add(e.code);
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => down.delete(e.code));

export const input = {
  held: (...codes: string[]) => codes.some((code) =>
    down.has(code) || [...touches.values()].some((button) => button.dataset.hold === code)),
  /** true once per key press or tap */
  hit: (code: string) => hits.delete(code),
  wheel: 0,
  dragX: 0,
};

for (const button of document.querySelectorAll<HTMLButtonElement>('#touch-controls [data-hold]')) {
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    touches.set(event.pointerId, button);
    button.dataset.pressed = '';
  });
  const release = (event: PointerEvent) => {
    touches.delete(event.pointerId);
    if (![...touches.values()].includes(button)) delete button.dataset.pressed;
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}

for (const button of document.querySelectorAll<HTMLButtonElement>('#touch-controls [data-action]')) {
  button.addEventListener('click', () => hits.add(button.dataset.action!));
}

let orbitPointer: number | undefined;
let lastX = 0;
addEventListener('wheel', (e) => { input.wheel += Math.sign(e.deltaY); }, { passive: true });
addEventListener('pointerdown', (event) => {
  if (!(event.target instanceof HTMLCanvasElement) || event.target.id === 'map' || orbitPointer !== undefined) return;
  orbitPointer = event.pointerId;
  lastX = event.clientX;
  event.target.setPointerCapture(event.pointerId);
});
addEventListener('pointermove', (event) => {
  if (orbitPointer !== event.pointerId) return;
  input.dragX += event.clientX - lastX;
  lastX = event.clientX;
});
const stopOrbit = (event: PointerEvent) => {
  if (orbitPointer === event.pointerId) orbitPointer = undefined;
};
addEventListener('pointerup', stopOrbit);
addEventListener('pointercancel', stopOrbit);
addEventListener('lostpointercapture', stopOrbit);

function resetInput() {
  down.clear();
  hits.clear();
  for (const button of touches.values()) delete button.dataset.pressed;
  touches.clear();
  orbitPointer = undefined;
}
addEventListener('blur', resetInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetInput();
});
