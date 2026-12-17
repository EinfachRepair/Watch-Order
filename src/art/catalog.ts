/**
 * Motif catalog. Every motif is an original, procedurally generated artwork (no third‑party assets),
 * so all images are fully owned by the publisher and can be sold commercially.
 * Each motif id maps to a generator in ./generators; a seed produces endless variations.
 */
export type CategoryId =
  | 'landscape'
  | 'nature'
  | 'sky'
  | 'animals'
  | 'cities'
  | 'fantasy'
  | 'space'
  | 'ocean'
  | 'art';

export interface CategoryDef {
  id: CategoryId;
  icon: string;
  name: { de: string; en: string };
}

export const CATEGORIES: CategoryDef[] = [
  { id: 'landscape', icon: '⛰️', name: { de: 'Landschaften', en: 'Landscapes' } },
  { id: 'nature', icon: '🌿', name: { de: 'Natur', en: 'Nature' } },
  { id: 'sky', icon: '🌅', name: { de: 'Himmel', en: 'Sky' } },
  { id: 'animals', icon: '🦋', name: { de: 'Tiere', en: 'Animals' } },
  { id: 'cities', icon: '🏙️', name: { de: 'Städte', en: 'Cities' } },
  { id: 'fantasy', icon: '🏰', name: { de: 'Fantasy', en: 'Fantasy' } },
  { id: 'space', icon: '🪐', name: { de: 'Weltraum', en: 'Space' } },
  { id: 'ocean', icon: '🌊', name: { de: 'Meer', en: 'Ocean' } },
  { id: 'art', icon: '🎨', name: { de: 'Kunst', en: 'Art' } },
];

export interface MotifDef {
  id: string;
  category: CategoryId;
  name: { de: string; en: string };
  /**
   * Date (YYYY-MM-DD) a motif added after the first release joins the game. Saves store piece
   * positions, not the picture, and leaderboards compare times per level – so content updates
   * must never change an existing puzzle:
   * - campaign levels only use the original motifs (those without `since`), forever;
   * - daily challenges include a new motif from its `since` date on, never for past dates.
   * New motifs are available right away in free play and random picks.
   * tests/content-stability.test.ts pins this.
   */
  since?: string;
}

export const MOTIFS: MotifDef[] = [
  { id: 'mountain-lake', category: 'landscape', name: { de: 'Bergsee', en: 'Mountain Lake' } },
  { id: 'rolling-hills', category: 'landscape', name: { de: 'Sanfte Hügel', en: 'Rolling Hills' } },
  { id: 'desert-dunes', category: 'landscape', name: { de: 'Wüstendünen', en: 'Desert Dunes' } },
  { id: 'canyon', category: 'landscape', name: { de: 'Canyon', en: 'Canyon' } },
  { id: 'winter-valley', category: 'landscape', name: { de: 'Wintertal', en: 'Winter Valley' } },
  { id: 'fjord', category: 'landscape', name: { de: 'Fjord', en: 'Fjord' } },
  { id: 'rice-terraces', category: 'landscape', name: { de: 'Reisterrassen', en: 'Rice Terraces' } },

  { id: 'forest-rays', category: 'nature', name: { de: 'Lichtwald', en: 'Forest Light' } },
  { id: 'flower-meadow', category: 'nature', name: { de: 'Blumenwiese', en: 'Flower Meadow' } },
  { id: 'autumn-lane', category: 'nature', name: { de: 'Herbstallee', en: 'Autumn Lane' } },
  { id: 'cherry-blossom', category: 'nature', name: { de: 'Kirschblüte', en: 'Cherry Blossom' } },
  { id: 'lavender-field', category: 'nature', name: { de: 'Lavendelfeld', en: 'Lavender Field' } },
  { id: 'waterfall', category: 'nature', name: { de: 'Wasserfall', en: 'Waterfall' } },
  { id: 'sunflowers', category: 'nature', name: { de: 'Sonnenblumen', en: 'Sunflowers' } },
  { id: 'tulip-fields', category: 'nature', name: { de: 'Tulpenfelder', en: 'Tulip Fields' }, since: '2027-01-01' },

  { id: 'sunset-clouds', category: 'sky', name: { de: 'Abendwolken', en: 'Sunset Clouds' } },
  { id: 'aurora', category: 'sky', name: { de: 'Polarlicht', en: 'Aurora' } },
  { id: 'milky-way', category: 'sky', name: { de: 'Milchstraße', en: 'Milky Way' } },
  { id: 'cloud-sea', category: 'sky', name: { de: 'Wolkenmeer', en: 'Sea of Clouds' } },
  { id: 'thunderstorm', category: 'sky', name: { de: 'Gewitter', en: 'Thunderstorm' } },
  { id: 'hot-air-balloons', category: 'sky', name: { de: 'Heißluftballons', en: 'Hot Air Balloons' } },
  { id: 'rainbow', category: 'sky', name: { de: 'Regenbogen', en: 'Rainbow' }, since: '2027-01-01' },

  { id: 'koi-pond', category: 'animals', name: { de: 'Koi-Teich', en: 'Koi Pond' } },
  { id: 'butterflies', category: 'animals', name: { de: 'Schmetterlinge', en: 'Butterflies' } },
  { id: 'jellyfish', category: 'animals', name: { de: 'Quallen', en: 'Jellyfish' } },
  { id: 'bird-flock', category: 'animals', name: { de: 'Vogelschwarm', en: 'Bird Flock' } },
  { id: 'whale-depths', category: 'animals', name: { de: 'Wal in der Tiefe', en: 'Whale Depths' } },
  { id: 'tropical-fish', category: 'animals', name: { de: 'Tropenfische', en: 'Tropical Fish' } },
  { id: 'flamingos', category: 'animals', name: { de: 'Flamingos', en: 'Flamingos' } },
  { id: 'peacock-feathers', category: 'animals', name: { de: 'Pfauenfedern', en: 'Peacock Feathers' } },
  { id: 'savanna', category: 'animals', name: { de: 'Savanne', en: 'Savanna' }, since: '2027-01-01' },

  { id: 'night-skyline', category: 'cities', name: { de: 'Skyline bei Nacht', en: 'Night Skyline' } },
  { id: 'neon-city', category: 'cities', name: { de: 'Neonstadt', en: 'Neon City' } },
  { id: 'harbor-town', category: 'cities', name: { de: 'Hafenstädtchen', en: 'Harbor Town' } },
  { id: 'sunset-skyline', category: 'cities', name: { de: 'Stadt im Abendrot', en: 'Sunset City' } },
  { id: 'old-town', category: 'cities', name: { de: 'Altstadtdächer', en: 'Old Town Rooftops' } },
  { id: 'lantern-festival', category: 'cities', name: { de: 'Laternenfest', en: 'Lantern Festival' } },
  { id: 'canal-town', category: 'cities', name: { de: 'Grachten zur blauen Stunde', en: 'Canals at Blue Hour' }, since: '2027-01-01' },

  { id: 'floating-islands', category: 'fantasy', name: { de: 'Schwebende Inseln', en: 'Floating Islands' } },
  { id: 'moon-castle', category: 'fantasy', name: { de: 'Mondschloss', en: 'Moon Castle' } },
  { id: 'crystal-cave', category: 'fantasy', name: { de: 'Kristallhöhle', en: 'Crystal Cave' } },
  { id: 'glow-forest', category: 'fantasy', name: { de: 'Leuchtwald', en: 'Glowing Forest' } },
  { id: 'mushroom-forest', category: 'fantasy', name: { de: 'Pilzwald', en: 'Mushroom Forest' } },
  { id: 'airships', category: 'fantasy', name: { de: 'Luftschiffe', en: 'Airships' } },
  { id: 'world-tree', category: 'fantasy', name: { de: 'Weltenbaum', en: 'World Tree' }, since: '2027-01-01' },
  { id: 'tulip-bloom', category: 'nature', name: { de: 'Tulpenblüte', en: 'Tulip Bloom' }, since: '2027-01-01' },
  { id: 'autumn-lake', category: 'landscape', name: { de: 'Herbstsee', en: 'Autumn Lake' }, since: '2027-01-01' },
  { id: 'christmas-village', category: 'cities', name: { de: 'Weihnachtsdorf', en: 'Christmas Village' }, since: '2027-01-01' },

  { id: 'nebula', category: 'space', name: { de: 'Nebel', en: 'Nebula' } },
  { id: 'ringed-planet', category: 'space', name: { de: 'Ringplanet', en: 'Ringed Planet' } },
  { id: 'galaxy', category: 'space', name: { de: 'Spiralgalaxie', en: 'Spiral Galaxy' } },
  { id: 'planet-sunrise', category: 'space', name: { de: 'Planetenaufgang', en: 'Planet Rise' } },
  { id: 'black-hole', category: 'space', name: { de: 'Schwarzes Loch', en: 'Black Hole' } },
  { id: 'alien-world', category: 'space', name: { de: 'Fremde Welt', en: 'Alien World' } },

  { id: 'coral-reef', category: 'ocean', name: { de: 'Korallenriff', en: 'Coral Reef' } },
  { id: 'lighthouse', category: 'ocean', name: { de: 'Leuchtturm', en: 'Lighthouse' } },
  { id: 'tropical-beach', category: 'ocean', name: { de: 'Traumstrand', en: 'Tropical Beach' } },
  { id: 'ocean-waves', category: 'ocean', name: { de: 'Wellen', en: 'Ocean Waves' } },
  { id: 'sailboats', category: 'ocean', name: { de: 'Segelregatta', en: 'Sailing Regatta' } },
  { id: 'iceberg', category: 'ocean', name: { de: 'Eisberg', en: 'Iceberg' }, since: '2027-01-01' },

  { id: 'mandala', category: 'art', name: { de: 'Mandala', en: 'Mandala' } },
  { id: 'stained-glass', category: 'art', name: { de: 'Buntglas', en: 'Stained Glass' } },
  { id: 'low-poly', category: 'art', name: { de: 'Low Poly', en: 'Low Poly' } },
  { id: 'marble-swirl', category: 'art', name: { de: 'Marmorierung', en: 'Marbling' } },
  { id: 'bauhaus', category: 'art', name: { de: 'Formenspiel', en: 'Bauhaus Shapes' } },
  { id: 'truchet-tiles', category: 'art', name: { de: 'Fliesenmuster', en: 'Tile Pattern' } },
];

export const MOTIF_BY_ID: Record<string, MotifDef> = Object.fromEntries(MOTIFS.map((m) => [m.id, m]));

/** The original motifs of a category: the fixed pool of the campaign (see MotifDef.since). */
export function motifsOf(cat: CategoryId): MotifDef[] {
  return MOTIFS.filter((m) => m.category === cat && !m.since);
}

/** All motifs available for a challenge on a date (YYYY-MM-DD). */
export function motifsOn(date: string): MotifDef[] {
  return MOTIFS.filter((m) => !m.since || m.since <= date);
}

/** Standard image aspect of campaign artwork (3:2 works well on 16:9 PCs and phones alike). */
export const ART_ASPECT = 3 / 2;
