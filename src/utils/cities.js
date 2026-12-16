/** Only accept IDs from the current database-backed supported list, including on profile edits. */
export function isSupportedCity(cityId, cities) {
  return cities.some((city) => String(city.id) === String(cityId));
}
