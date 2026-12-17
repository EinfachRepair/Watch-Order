import './ui/styles.css';
import { app } from './ui/app';
import { menuScreen } from './ui/screens/menu';
import { levelsScreen } from './ui/screens/levels';
import { puzzleScreen } from './ui/screens/puzzle';
import { challengesScreen, duelScreen, freeScreen, mpScreen } from './ui/screens/modes';
import { levelConfig } from './core/config';
import { AudioEngine } from './audio/audio';
import { saveImageFile, haptic, platformName } from './platform/platform';
import { galleryScreen, achievementsScreen, leaderboardsScreen, tablesScreen, settingsScreen } from './ui/screens/meta';

app.init(document.getElementById('app')!);
app.register('menu', () => menuScreen());
app.register('levels', (r) => levelsScreen(r.name === 'levels' ? r.chapter : undefined));
app.register('puzzle', (r) => {
  if (r.name !== 'puzzle') throw new Error('bad route');
  return puzzleScreen(r.config);
});
app.register('challenges', (r) => challengesScreen(r.name === 'challenges' ? r.tab : undefined));
app.register('duel', () => duelScreen());
app.register('free', () => freeScreen());
app.register('mp', () => mpScreen());
app.register('gallery', () => galleryScreen());
app.register('achievements', () => achievementsScreen());
app.register('leaderboards', () => leaderboardsScreen());
app.register('tables', () => tablesScreen());
app.register('settings', () => settingsScreen());
app.go({ name: 'menu' });

// expose a tiny hook for automated end-to-end tests
(window as unknown as { __puzzlara: unknown }).__puzzlara = { app, levelConfig, platform: { saveImageFile, haptic, platformName }, AudioEngine };

// CI builds for the Android emulator / iOS simulator (VITE_SELFTEST=1) test themselves after boot
if (import.meta.env.VITE_SELFTEST === '1') {
  console.info('[puzzlara] boot ok ' + platformName());
  setTimeout(() => void import('./selftest').then((m) => m.runSelftest()), 1500);
}
