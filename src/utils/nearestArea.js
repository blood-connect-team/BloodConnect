export function nearestArea(latitude, longitude, areas) {
  let closest = null;
  let distance = Infinity;
  for (const area of areas) {
    const d = (area.lat - latitude) ** 2 + ((area.lng - longitude) * Math.cos(latitude * Math.PI / 180)) ** 2;
    if (d < distance) { distance = d; closest = area; }
  }
  return distance < 0.025 ** 2 ? closest : null;
}
