/**
 * Artwork registry. renderMotif() paints a motif at any resolution (thumbnail … 8K).
 */
import { Rng, mixSeed } from '../core/rng';
import { type AnyCanvas, makeCanvas, ctx2d, type Ctx } from './kit';
import * as L from './gen-landscape';
import * as S from './gen-sky';
import * as N from './gen-nature';
import * as A from './gen-animals';
import * as C from './gen-cities';
import * as F from './gen-fantasy-space';
import * as O from './gen-ocean-art';
import * as X from './gen-extra';
import * as REF from './gen-ref';
import * as M from './gen-more';
import * as R from './gen-reef';

export type Generator = (c: Ctx, W: number, H: number, rng: Rng) => void;

export const GENERATORS: Record<string, Generator> = {
  'mountain-lake': REF.alpineLake,
  'rolling-hills': L.rollingHills,
  'desert-dunes': L.desertDunes,
  canyon: L.canyon,
  'winter-valley': L.winterValley,
  'forest-rays': N.forestRays,
  'flower-meadow': N.flowerMeadow,
  'autumn-lane': N.autumnLane,
  'cherry-blossom': REF.cherryBlossom,
  'sunset-clouds': S.sunsetClouds,
  aurora: S.aurora,
  'milky-way': S.milkyWay,
  'cloud-sea': S.cloudSea,
  'koi-pond': A.koiPond,
  butterflies: A.butterflies,
  jellyfish: A.jellyfish,
  'bird-flock': A.birdFlock,
  'whale-depths': A.whaleDepths,
  'tropical-fish': R.tropicalFish,
  'night-skyline': REF.nightSkyline,
  'neon-city': C.neonCity,
  'harbor-town': C.harborTown,
  'sunset-skyline': C.sunsetSkyline,
  'floating-islands': F.floatingIslands,
  'moon-castle': F.moonCastle,
  'crystal-cave': F.crystalCave,
  'glow-forest': F.glowForest,
  nebula: F.nebula,
  'ringed-planet': F.ringedPlanet,
  galaxy: F.galaxy,
  'planet-sunrise': F.planetSunrise,
  'coral-reef': O.coralReef,
  lighthouse: O.lighthouse,
  'tropical-beach': O.tropicalBeach,
  'ocean-waves': O.oceanWaves,
  mandala: O.mandala,
  'stained-glass': O.stainedGlass,
  'low-poly': O.lowPoly,
  'marble-swirl': O.marbleSwirl,
  bauhaus: O.bauhaus,
  fjord: X.fjord,
  'rice-terraces': X.riceTerraces,
  'lavender-field': REF.lavenderField,
  'tulip-bloom': REF.tulipBloom,
  'autumn-lake': REF.autumnLake,
  'christmas-village': REF.christmasVillage,
  waterfall: X.waterfall,
  sunflowers: X.sunflowers,
  thunderstorm: X.thunderstorm,
  'hot-air-balloons': X.hotAirBalloons,
  flamingos: X.flamingos,
  'peacock-feathers': X.peacockFeathers,
  'old-town': X.oldTownRooftops,
  'lantern-festival': X.lanternFestival,
  'mushroom-forest': X.mushroomForest,
  airships: X.airships,
  'black-hole': X.blackHole,
  'alien-world': X.alienWorld,
  sailboats: X.sailboats,
  'truchet-tiles': X.truchetTiles,
  savanna: M.savanna,
  'tulip-fields': M.tulipFields,
  iceberg: M.iceberg,
  'canal-town': M.canalTown,
  rainbow: M.rainbow,
  'world-tree': M.worldTree,
};

export function hasGenerator(id: string): boolean {
  return !!GENERATORS[id];
}

/** Paints motif `id` with the given seed into a new canvas of W×H pixels. */
export function renderMotif(id: string, seed: number, W: number, H: number): AnyCanvas {
  const canvas = makeCanvas(W, H);
  const c = ctx2d(canvas);
  const gen = GENERATORS[id] ?? GENERATORS['mountain-lake'];
  c.imageSmoothingEnabled = true;
  gen(c, W, H, new Rng(mixSeed(seed, id)));
  return canvas;
}
