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
}

export const MOTIFS: MotifDef[] = [
  { id: 'mountain-lake', category: 'landscape', name: { de: 'Bergsee', en: 'Mountain Lake' } },
  { id: 'rolling-hills', category: 'landscape', name: { de: 'Sanfte Hügel', en: 'Rolling Hills' } },
  { id: 'desert-dunes', category: 'landscape', name: { de: 'Wüstendünen', en: 'Desert Dunes' } },
  { id: 'canyon', category: 'landscape', name: { de: 'Canyon', en: 'Canyon' } },
  { id: 'winter-valley', category: 'landscape', name: { de: 'Wintertal', en: 'Winter Valley' } },

  { id: 'forest-rays', category: 'nature', name: { de: 'Lichtwald', en: 'Forest Light' } },
  { id: 'flower-meadow', category: 'nature', name: { de: 'Blumenwiese', en: 'Flower Meadow' } },
  { id: 'autumn-lane', category: 'nature', name: { de: 'Herbstallee', en: 'Autumn Lane' } },
  { id: 'cherry-blossom', category: 'nature', name: { de: 'Kirschblüte', en: 'Cherry Blossom' } },

  { id: 'sunset-clouds', category: 'sky', name: { de: 'Abendwolken', en: 'Sunset Clouds' } },
  { id: 'aurora', category: 'sky', name: { de: 'Polarlicht', en: 'Aurora' } },
  { id: 'milky-way', category: 'sky', name: { de: 'Milchstraße', en: 'Milky Way' } },
  { id: 'cloud-sea', category: 'sky', name: { de: 'Wolkenmeer', en: 'Sea of Clouds' } },

  { id: 'koi-pond', category: 'animals', name: { de: 'Koi-Teich', en: 'Koi Pond' } },
  { id: 'butterflies', category: 'animals', name: { de: 'Schmetterlinge', en: 'Butterflies' } },
  { id: 'jellyfish', category: 'animals', name: { de: 'Quallen', en: 'Jellyfish' } },
  { id: 'bird-flock', category: 'animals', name: { de: 'Vogelschwarm', en: 'Bird Flock' } },
  { id: 'whale-depths', category: 'animals', name: { de: 'Wal in der Tiefe', en: 'Whale Depths' } },
  { id: 'tropical-fish', category: 'animals', name: { de: 'Tropenfische', en: 'Tropical Fish' } },

  { id: 'night-skyline', category: 'cities', name: { de: 'Skyline bei Nacht', en: 'Night Skyline' } },
  { id: 'neon-city', category: 'cities', name: { de: 'Neonstadt', en: 'Neon City' } },
  { id: 'harbor-town', category: 'cities', name: { de: 'Hafenstädtchen', en: 'Harbor Town' } },
  { id: 'sunset-skyline', category: 'cities', name: { de: 'Stadt im Abendrot', en: 'Sunset City' } },

  { id: 'floating-islands', category: 'fantasy', name: { de: 'Schwebende Inseln', en: 'Floating Islands' } },
  { id: 'moon-castle', category: 'fantasy', name: { de: 'Mondschloss', en: 'Moon Castle' } },
  { id: 'crystal-cave', category: 'fantasy', name: { de: 'Kristallhöhle', en: 'Crystal Cave' } },
  { id: 'glow-forest', category: 'fantasy', name: { de: 'Leuchtwald', en: 'Glowing Forest' } },

  { id: 'nebula', category: 'space', name: { de: 'Nebel', en: 'Nebula' } },
  { id: 'ringed-planet', category: 'space', name: { de: 'Ringplanet', en: 'Ringed Planet' } },
  { id: 'galaxy', category: 'space', name: { de: 'Spiralgalaxie', en: 'Spiral Galaxy' } },
  { id: 'planet-sunrise', category: 'space', name: { de: 'Planetenaufgang', en: 'Planet Rise' } },

  { id: 'coral-reef', category: 'ocean', name: { de: 'Korallenriff', en: 'Coral Reef' } },
  { id: 'lighthouse', category: 'ocean', name: { de: 'Leuchtturm', en: 'Lighthouse' } },
  { id: 'tropical-beach', category: 'ocean', name: { de: 'Traumstrand', en: 'Tropical Beach' } },
  { id: 'ocean-waves', category: 'ocean', name: { de: 'Wellen', en: 'Ocean Waves' } },

  { id: 'mandala', category: 'art', name: { de: 'Mandala', en: 'Mandala' } },
  { id: 'stained-glass', category: 'art', name: { de: 'Buntglas', en: 'Stained Glass' } },
  { id: 'low-poly', category: 'art', name: { de: 'Low Poly', en: 'Low Poly' } },
  { id: 'marble-swirl', category: 'art', name: { de: 'Marmorierung', en: 'Marbling' } },
  { id: 'bauhaus', category: 'art', name: { de: 'Formenspiel', en: 'Bauhaus Shapes' } },
];

export const MOTIF_BY_ID: Record<string, MotifDef> = Object.fromEntries(MOTIFS.map((m) => [m.id, m]));

export function motifsOf(cat: CategoryId): MotifDef[] {
  return MOTIFS.filter((m) => m.category === cat);
}

/** Standard image aspect of campaign artwork (3:2 works well on 16:9 PCs and phones alike). */
export const ART_ASPECT = 3 / 2;
