export interface Stop {
  x: number;
  y: number;
  /** In degrees. */
  tilt: number;
}

/**
 * Where the thread that joins the stops is at a height. It hangs straight beside each stop, and crosses
 * over to the next one halfway, where the page is empty.
 */
export function placeOnThread(stops: Stop[], y: number): Stop {
  const next = stops.findIndex((stop) => stop.y > y);
  if (next <= 0) {
    return stops.at(next)!;
  }
  const [from, to] = [stops[next - 1], stops[next]];
  const way = (y - from.y) / (to.y - from.y);
  const crossed = Math.min(1, Math.max(0, (way - 0.25) / 0.5));
  const turn = crossed * crossed * (3 - 2 * crossed); // Starts and ends gently.
  return {
    x: from.x + (to.x - from.x) * turn,
    y,
    tilt: from.tilt + (to.tilt - from.tilt) * turn,
  };
}

/** The thread itself, as an SVG path. */
export function drawThread(stops: Stop[]): string {
  const [top, bottom] = [stops[0].y, stops.at(-1)!.y];
  const points = Array.from({ length: 121 }, (_, i) =>
    placeOnThread(stops, top + ((bottom - top) * i) / 120),
  );
  return 'M' + points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
}
