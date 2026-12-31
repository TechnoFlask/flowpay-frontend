import { drawThread, placeOnThread } from './thread';

const stops = [
  { x: 800, y: 100, tilt: 0 },
  { x: 200, y: 500, tilt: -4 },
  { x: 600, y: 900, tilt: 4 },
];

describe('placeOnThread', () => {
  it('passes through every stop', () => {
    for (const stop of stops) {
      expect(placeOnThread(stops, stop.y)).toEqual(stop);
    }
  });

  it('stays beside a stop for a while, and crosses over halfway to the next', () => {
    expect(placeOnThread(stops, 180).x).toBe(800);
    expect(placeOnThread(stops, 300)).toEqual({ x: 500, y: 300, tilt: -2 });
    expect(placeOnThread(stops, 420).x).toBe(200);
  });

  it('never leaves the thread at either end', () => {
    expect(placeOnThread(stops, 0)).toEqual(stops[0]);
    expect(placeOnThread(stops, 5000)).toEqual(stops[2]);
  });

  it('is drawn from the first stop to the last', () => {
    expect(drawThread(stops)).toMatch(/^M800\.0 100\.0L.*L600\.0 900\.0$/);
  });
});
