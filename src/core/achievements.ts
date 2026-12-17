import type { Profile, CompletionInfo } from './profile';
import { CATEGORIES } from '../art/catalog';
import { TABLE_IDS_PURCHASABLE } from './tableIds';
import { galleryEntries } from './gallery';

export interface AchievementDef {
  id: string;
  icon: string;
  coins: number;
  name: { de: string; en: string };
  desc: { de: string; en: string };
  /** Steam achievement API name */
  steam: string;
  check(p: Profile, info?: CompletionInfo): boolean;
}

const solvedLevels = (p: Profile) => Object.keys(p.levels).length;
const threeStars = (p: Profile) => Object.values(p.levels).filter((l) => l.stars >= 3).length;

function A(
  id: string,
  icon: string,
  coins: number,
  de: [string, string],
  en: [string, string],
  check: (p: Profile, info?: CompletionInfo) => boolean,
): AchievementDef {
  return { id, icon, coins, name: { de: de[0], en: en[0] }, desc: { de: de[1], en: en[1] }, steam: 'ACH_' + id.toUpperCase(), check };
}

export const ACHIEVEMENTS: AchievementDef[] = [
  A('first_puzzle', '🧩', 50, ['Erstes Puzzle', 'Löse dein erstes Puzzle.'], ['First Puzzle', 'Solve your first puzzle.'], (p) => p.stats.solved >= 1),
  A('levels_10', '🥉', 100, ['Auf dem Weg', 'Schließe 10 Level ab.'], ['On Your Way', 'Complete 10 levels.'], (p) => solvedLevels(p) >= 10),
  A('levels_50', '🥈', 250, ['Puzzle-Fan', 'Schließe 50 Level ab.'], ['Puzzle Fan', 'Complete 50 levels.'], (p) => solvedLevels(p) >= 50),
  A('levels_100', '🥇', 500, ['Hundert!', 'Schließe 100 Level ab.'], ['One Hundred!', 'Complete 100 levels.'], (p) => solvedLevels(p) >= 100),
  A('levels_250', '🏅', 1000, ['Ausdauernd', 'Schließe 250 Level ab.'], ['Persistent', 'Complete 250 levels.'], (p) => solvedLevels(p) >= 250),
  A('levels_500', '🎖️', 2000, ['Halbzeit', 'Schließe 500 Level ab.'], ['Halfway There', 'Complete 500 levels.'], (p) => solvedLevels(p) >= 500),
  A('levels_1000', '👑', 5000, ['Puzzle-Legende', 'Schließe alle 1000 Level ab.'], ['Puzzle Legend', 'Complete all 1000 levels.'], (p) => solvedLevels(p) >= 1000),
  A('pieces_100', '🔟', 100, ['Dreistellig', 'Löse ein Puzzle mit mindestens 100 Teilen.'], ['Triple Digits', 'Solve a puzzle with at least 100 pieces.'], (p) => p.stats.biggest >= 100),
  A('pieces_300', '🗻', 250, ['Großprojekt', 'Löse ein Puzzle mit mindestens 300 Teilen.'], ['Big Project', 'Solve a puzzle with at least 300 pieces.'], (p) => p.stats.biggest >= 300),
  A('pieces_500', '🏔️', 500, ['Mammut', 'Löse ein Puzzle mit mindestens 500 Teilen.'], ['Mammoth', 'Solve a puzzle with at least 500 pieces.'], (p) => p.stats.biggest >= 500),
  A('pieces_1000', '🌋', 1500, ['Tausendsassa', 'Löse ein Puzzle mit 1000 Teilen.'], ['Thousand Pieces', 'Solve a 1000-piece puzzle.'], (p) => p.stats.biggest >= 1000),
  A('stars_10', '⭐', 150, ['Sternensammler', 'Erreiche in 10 Leveln drei Sterne.'], ['Star Collector', 'Get three stars in 10 levels.'], (p) => threeStars(p) >= 10),
  A('stars_100', '🌟', 1000, ['Sternenhimmel', 'Erreiche in 100 Leveln drei Sterne.'], ['Starry Sky', 'Get three stars in 100 levels.'], (p) => threeStars(p) >= 100),
  A('total_10000', '🧱', 800, ['Zehntausend Teile', 'Lege insgesamt 10.000 Teile.'], ['Ten Thousand', 'Place 10,000 pieces in total.'], (p) => p.stats.pieces >= 10000),
  A('duel_easy', '🤖', 100, ['Maschine besiegt', 'Gewinne ein KI-Duell auf Einfach.'], ['Machine Beaten', 'Win an AI duel on Easy.'], (p) => p.duel.wins.easy >= 1),
  A('duel_normal', '🦾', 250, ['Ebenbürtig', 'Gewinne ein KI-Duell auf Normal.'], ['Equal Match', 'Win an AI duel on Normal.'], (p) => p.duel.wins.normal >= 1),
  A('duel_hard', '🧠', 750, ['Superhirn', 'Gewinne ein KI-Duell auf Schwer.'], ['Mastermind', 'Win an AI duel on Hard.'], (p) => p.duel.wins.hard >= 1),
  A('duel_10', '⚔️', 500, ['Duellant', 'Gewinne 10 KI-Duelle.'], ['Duelist', 'Win 10 AI duels.'], (p) => p.duel.wins.easy + p.duel.wins.normal + p.duel.wins.hard >= 10),
  A('daily_1', '📅', 100, ['Täglich grüßt', 'Löse eine tägliche Herausforderung.'], ['Daily Habit', 'Solve a daily challenge.'], (p) => Object.keys(p.daily).length >= 1),
  A('streak_7', '🔥', 500, ['Wochenserie', 'Halte eine 7-Tage-Serie.'], ['Week Streak', 'Keep a 7-day streak.'], (p) => p.streak >= 7),
  A('streak_30', '☄️', 2000, ['Monatsserie', 'Halte eine 30-Tage-Serie.'], ['Month Streak', 'Keep a 30-day streak.'], (p) => p.streak >= 30),
  A('weekend_all', '🏆', 500, ['Wochenend-Champion', 'Schließe alle drei Etappen eines Wochenend-Events ab.'], ['Weekend Champion', 'Complete all three stages of a weekend event.'], (p) => Object.values(p.weekend).some((s) => s.length >= 3)),
  A('custom_1', '📷', 100, ['Eigene Welt', 'Puzzle ein eigenes Bild.'], ['Your Own World', 'Solve a puzzle made from your own picture.'], (p) => p.stats.custom >= 1),
  A('mp_1', '🤝', 150, ['Gemeinsam', 'Spiele eine Mehrspieler-Partie.'], ['Together', 'Play a multiplayer game.'], (p) => p.stats.mp >= 1),
  A('export_1', '🖼️', 50, ['Kunstsammler', 'Exportiere ein Bild aus der Galerie.'], ['Art Collector', 'Export a picture from the gallery.'], (p) => p.stats.exports >= 1),
  A('gallery_25', '🏛️', 300, ['Museum', 'Sammle 25 Bilder in deiner Galerie.'], ['Museum', 'Collect 25 pictures in your gallery.'], () => galleryEntries().length >= 25),
  A('no_hint', '🎯', 300, ['Ohne Hilfe', 'Löse ein Puzzle mit 100+ Teilen ohne Tipp.'], ['No Help Needed', 'Solve a 100+ piece puzzle without hints.'], (p) => p.stats.noHintBig >= 1),
  A('speed', '⚡', 300, ['Blitzschnell', 'Löse ein Puzzle mit 50+ Teilen in unter 3 Minuten.'], ['Lightning Fast', 'Solve a 50+ piece puzzle in under 3 minutes.'], (p) => p.stats.fastest50 > 0 && p.stats.fastest50 < 180),
  A('relaxed_10', '🍵', 200, ['Tiefenentspannt', 'Löse 10 Puzzles im entspannten Modus.'], ['Deeply Relaxed', 'Solve 10 puzzles in relaxed mode.'], (p) => p.stats.relaxed >= 10),
  A('rotation', '🔄', 400, ['Dreh dich', 'Löse ein Level mit drehbaren Teilen.'], ['Spin Doctor', 'Solve a level with rotating pieces.'], (_p, i) => !!i?.rotation),
  A('night_owl', '🦉', 100, ['Nachteule', 'Löse ein Puzzle zwischen Mitternacht und 4 Uhr.'], ['Night Owl', 'Solve a puzzle between midnight and 4 am.'], (_p, i) => !!i && new Date().getHours() < 4),
  A('all_categories', '🌍', 600, ['Weltenbummler', 'Löse mindestens 3 Puzzles aus jeder Kategorie.'], ['Globetrotter', 'Solve at least 3 puzzles of every category.'], (p) => CATEGORIES.every((c) => (p.categories[c.id] ?? 0) >= 3)),
  A('tables_all', '🪑', 800, ['Möbelsammler', 'Besitze alle kaufbaren Puzzle-Tische.'], ['Furniture Collector', 'Own every purchasable table.'], (p) => TABLE_IDS_PURCHASABLE.every((t) => p.ownedTables.includes(t))),
  A('hours_10', '⏳', 500, ['Zeitlos', 'Puzzle insgesamt 10 Stunden.'], ['Timeless', 'Puzzle for 10 hours in total.'], (p) => p.stats.seconds >= 36000),
];
