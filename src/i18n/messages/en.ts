// English. Same structure as zh-CN.ts (the type rejects unknown or misspelt keys).
// A key that is missing here falls back to Simplified Chinese, and the development build warns once per key.
// Terminology follows the glossary in docs/PHASE_7_2_3_IMPLEMENTATION.md (coins ≠ chips).
import type { PartialMessages } from '../types';
import type { ZhMessages } from './zh-CN';
import { enOf } from '../pairs';
import { homePairs } from './home';
import { gamePairs } from './game';
import { tablePairs } from './table';
import { bacPairs, bjPairs, housePairs } from './house';
import { slotPairs } from './slot';
import { statusPairs } from './status';
import { serverPairs } from './server';
import { onlinePairs } from './online';
import { prefsPairs } from './prefs';
import { collectionPairs } from './collection';
import { accountPairs } from './account';
import { lookPairs } from './look';
import { rulesPairs } from './rules';

export const en: PartialMessages<ZhMessages> = {
  meta: {
    title: 'Animal Poker Club · Virtual Card Games',
    description:
      'Step into a 3D forest poker club and play Texas Hold’em, Blackjack, Baccarat and slot machines with animals full of personality. Play against AI or with friends in online rooms. Virtual chips only, free to play.',
  },
  brand: {
    name: 'Animal Poker Club',
    tagline: 'Every card has a story.',
  },
  common: {
    play: 'Play Now',
    home: 'Home',
    settings: 'Settings',
    collection: 'My Collection',
    rules: 'Game Rules',
    creator: 'Animal Creator',
    cancel: 'Cancel',
    retry: 'Retry',
    backToHome: '🏠 Back to Home',
    openMenu: 'Open menu',
    backToTop: 'Back to top',
    opening: 'Loading…',
    enteringTable: 'Joining the table…',
    errorDetail: 'Error details: {message}',
    version: 'Version {version}',
    back: 'Back',
  },
  nav: {
    label: 'Home navigation',
    top: 'Home',
    table: 'Tables',
    animals: 'Animals',
    game: 'Gameplay',
    online: 'Online',
    ai: 'AI',
  },
  language: {
    title: 'Language / 语言',
    switchLabel: 'Language / 切换语言',
    hint: 'Changes apply right away and are saved in this browser. The English version is still in progress, so some content is shown in Chinese for now.',
  },
  loading: {
    progress: 'Loading progress',
    step: {
      core: 'Opening the club',
      gl: 'Setting up the tables',
      scene: 'The animals are taking their seats',
      shaders: 'Turning on the lights',
      frames: 'Heading to the table',
      ready: 'Welcome to the club',
      degraded: '3D graphics are unavailable right now. Entering in simplified mode',
      skipping: 'Entering the club',
    },
    christmas: {
      core: 'Opening the club doors',
      gl: 'Setting up the Christmas tables',
      scene: 'Waking the animals and dressing them for Christmas',
      shaders: 'Lighting up the Christmas tree',
      frames: 'Snow is falling outside. Taking your seat',
      ready: 'Welcome to the Christmas Club',
    },
    stalled:
      'The table isn’t ready yet: the 3D graphics stopped responding (the graphics card may be busy or its driver may have a problem). You can try again, or enter the club now and the 3D view will appear later.',
    stalledTitle: 'The table isn’t ready yet',
    stalledBody: 'The 3D graphics stopped responding.',
    stalledHint: 'Try again, or enter the club now.',
    skip: 'Enter the club now',
    notice: 'Virtual game for entertainment only. No real-money gambling.',
    noticeLine: 'Virtual game · Entertainment only · No real-money gambling',
    founder: 'Founder',
    tester: 'Game Tester',
  },
  conn: {
    lost: '⚠️ Connection lost. Reconnecting… (your seat is kept)',
    restarting: '⚠️ The server is restarting. Reconnecting…',
    lockNote: 'Reconnecting… You can act again once connected',
  },
  hub: {
    title: 'Poker Lobby',
    outfit: 'Outfit',
    entering: 'Joining the table…',
    seating: 'Taking your seat…',
    cta: {
      texas: 'Play · Texas Hold’em',
      blackjack: 'Play · Blackjack',
      baccarat: 'Play · Baccarat',
      slot: 'Enter the Slot Lounge',
    },
  },
  settings: {
    title: '⚙️ Settings',
    resetData: '🗑️ Reset local guest data',
    resetTitle: 'Reset all local data?',
    resetBody: 'Your level, XP, achievements, stats and saved characters will be erased. This can’t be undone.',
    resetConfirm: 'Reset',
    resetDone: 'All data has been reset',
    disclaimer:
      'Animal Poker Club is a virtual entertainment game. It uses only virtual coins and chips: there are no top-ups, withdrawals, real-money exchanges or real-money games, and virtual coins can’t be transferred between players.',
    storageCloud: 'Your progress is saved on our server, and your settings sync to your other devices automatically.',
    storageGuestLogin: 'Guest data is saved only in this browser on this device. Sign in to save it to the cloud.',
    storageGuest: 'Your progress is saved only in this browser on this device. You can export a backup above. Online rooms exist only while the server is running.',
    founder: 'Founder: ',
  },
  error: {
    sceneTitle: '😿 The 3D scene can’t be displayed',
    sceneNetwork: 'The 3D graphics didn’t finish downloading, possibly because of an unstable connection. The rest of the page still works. Tap “Retry” once you’re back online.',
    sceneWebgl: 'Your browser may not support WebGL, or there may be a graphics driver problem. The rest of the page still works. You can also set Graphics to “Low” in Settings and try again.',
    pageTitle: '😿 Something went wrong on this page',
    pageBody: 'Don’t worry: your level, coins, animals and save data are safe. Go back to Home to keep playing.',
    appTitle: '😿 Something went wrong',
    appBody: 'Your level, coins, animals and save data are safe. Go back to Home to keep playing.',
  },
  dialogue: {
    unavailable: 'English lines for this character are coming soon.',
  },
  terms: {
    coins: 'virtual coins',
    coinsShort: 'coins',
    chips: 'chips',
    virtualChips: 'virtual chips',
  },
  time: {
    justNow: 'just now',
    minutes: { one: '{n} minute ago', other: '{n} minutes ago' },
    hours: { one: '{n} hour ago', other: '{n} hours ago' },
    days: { one: '{n} day ago', other: '{n} days ago' },
  },
  home: enOf(homePairs),
  game: enOf(gamePairs),
  table: enOf(tablePairs),
  house: enOf(housePairs),
  bj: enOf(bjPairs),
  bac: enOf(bacPairs),
  slot: enOf(slotPairs),
  status: enOf(statusPairs),
  server: enOf(serverPairs),
  online: enOf(onlinePairs),
  prefs: enOf(prefsPairs),
  collection: enOf(collectionPairs),
  account: enOf(accountPairs),
  look: enOf(lookPairs),
  rules: enOf(rulesPairs),
};
