// Projection de la carte du monde (static/world.json) : Equal Earth (Šavrič, Patterson, Jenny, 2018),
// méridien central 0°, ramenée à une largeur de 1000. Les mêmes fonctions servent à fabriquer les tracés et,
// côté page, à placer les bourses et la ligne jour/nuit.
const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2, RAD = Math.PI / 180;
const brut = (lon, lat) => {
  const t = Math.asin(M * Math.sin(lat * RAD)), t2 = t * t, t6 = t2 * t2 * t2;
  return [lon * RAD * Math.cos(t) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))];
};
export const LAT_MAX = 84, LAT_MIN = -56.5; // l'Antarctique est retiré
export const W = 1000;
const K = W / 2 / brut(180, 0)[0], TOP = brut(0, LAT_MAX)[1] * K;
export const H = Math.ceil(TOP - brut(0, LAT_MIN)[1] * K);
// longitude, latitude (degrés) → [x, y] dans le repère du viewBox « 0 0 W H » ; y peut sortir du cadre près des pôles
export function project(lon, lat) {
  const [x, y] = brut(lon, lat);
  return [W / 2 + x * K, TOP - y * K];
}
