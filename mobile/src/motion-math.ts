// Gesture velocity is in points/second. Project with a per-millisecond deceleration.
export function projectedDistance(velocity: number) {
  'worklet';
  return (velocity / 1000) * .998 / (1 - .998);
}

export function shouldDismissSheet(drag: number, velocity: number, height: number) {
  'worklet';
  return height > 0 && drag > 0 && drag + projectedDistance(velocity) > height * .4;
}

export function resistedDrag(y: number, height: number) {
  'worklet';
  if (y >= 0) return y;
  const span = Math.max(1, height);
  return y * span * .55 / (span + .55 * Math.abs(y));
}

export function productSection(scroll: number, header: number, detail: number, reviews: number) {
  'worklet';
  const top = scroll + header + 15;
  return reviews > 0 && top >= reviews ? 2 : detail > 0 && top >= detail ? 1 : 0;
}
