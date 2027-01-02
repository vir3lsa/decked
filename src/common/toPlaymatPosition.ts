// Converts a point in the viewport to the coordinates of the Playmat that contains `element`. Those are unscaled, and
// stay the same when the page is scrolled or the window resized. The Playmat's scale and origin are read from the DOM,
// so that they always match what's on screen.
export const toPlaymatPosition = (element: Element | null, { x, y }: Position): Position => {
  const playmat = element?.closest<HTMLElement>("[data-scale]");

  if (!playmat) {
    // Outside of a Playmat nothing is scaled, so use page coordinates.
    return { x: x + window.scrollX, y: y + window.scrollY };
  }

  const origin = playmat.getBoundingClientRect();
  const scale = Number(playmat.dataset.scale);

  return { x: (x - origin.left) / scale, y: (y - origin.top) / scale };
};
