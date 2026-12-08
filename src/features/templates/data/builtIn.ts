import type { ClipAnimation, ClipBackground, ClipFx, ClipTransition, ClipEffectId, ClipAdjust, FontId, Project, TextAnimation, TextItem, TextStyle } from '@core/project/types';
import type { TemplateEntry } from '@core/templates/types';
import { SCENE_TEMPLATES, isSceneTemplate, sceneCard, sceneTemplate, sceneTemplatePreview } from './sceneTemplates';
import { EVENTS, isApproximate, nextDate, whenLabel, type CalendarEvent, type EventCategory, type EventTone } from './eventTemplates';

// Built-in templates (bundled, work offline): 7 categories × 10 = 70.
// Each template = one of 10 LOOKS (typography + text motion + clip motion + grade) applied to a
// category COPY (words, palette, sample art). Users add any number of photos / videos: the clip
// patterns repeat and every template is exactly 15 s (see fillBuiltInTemplate).

type Kind = 'photo' | 'video' | 'any';

/* ------------------------------------------------------------------ category copy + palettes */

interface Copy { name: string; title: string; sub: string; caption: string; end: string; urdu?: boolean }
interface Category { id: string; accent: string; ink: string; samples: number[]; copies: Copy[] }

const CATEGORIES: Category[] = [
  {
    id: 'eid', accent: '#F6C453', ink: '#2A1A05', samples: [1, 6, 10],
    copies: [
      { name: 'Eid Mubarak · عید', title: 'عید مبارک', sub: 'EID MUBARAK', caption: 'خوشیوں بھرا دن', end: 'عید مبارک', urdu: true },
      { name: 'Golden Eid', title: 'Eid Mubarak', sub: 'BLESSINGS & JOY', caption: 'Together this Eid', end: 'Eid Mubarak' },
      { name: 'Chand Raat · چاند رات', title: 'چاند رات', sub: 'CHAND RAAT', caption: 'مہندی، چوڑیاں، خوشیاں', end: 'عید مبارک', urdu: true },
      { name: 'Eid with family', title: 'Family Eid', sub: 'EID UL FITR', caption: 'Hearts full, tables fuller', end: 'Eid Mubarak' },
      { name: 'Eid ul Adha · عید الاضحیٰ', title: 'عید الاضحیٰ', sub: 'EID UL ADHA', caption: 'قربانی اور محبت', end: 'عید مبارک', urdu: true },
      { name: 'Eid outfit', title: 'Eid Look', sub: 'OUTFIT OF THE DAY', caption: 'Dressed for Eid', end: 'Eid Mubarak' },
      { name: 'Eidi time · عیدی', title: 'عیدی', sub: 'EIDI TIME', caption: 'بچوں کی عید', end: 'عید مبارک', urdu: true },
      { name: 'Eid moments', title: 'Eid Moments', sub: 'SMILES & SWEETS', caption: 'Little moments of Eid', end: 'Eid Mubarak' },
      { name: 'Eid prayers · دعا', title: 'دعاؤں کی عید', sub: 'PEACE & PRAYERS', caption: 'اللہ قبول فرمائے', end: 'عید مبارک', urdu: true },
      { name: 'Eid vlog', title: 'My Eid', sub: 'A DAY TO REMEMBER', caption: 'From morning to night', end: 'See you next Eid' },
    ],
  },
  {
    id: 'wedding', accent: '#F2C4CE', ink: '#3A1E2A', samples: [2, 11, 6],
    copies: [
      { name: 'Shaadi · شادی', title: 'شادی مبارک', sub: 'JUST MARRIED', caption: 'ہمیشہ ساتھ', end: 'شادی مبارک', urdu: true },
      { name: 'Forever begins', title: 'Forever Begins', sub: 'THE WEDDING', caption: 'Two hearts, one story', end: 'Happily ever after' },
      { name: 'Mehndi · مہندی', title: 'مہندی کی رات', sub: 'MEHNDI NIGHT', caption: 'رنگ، رسم اور رونق', end: 'مبارک ہو', urdu: true },
      { name: 'Save the date', title: 'Save the Date', sub: 'WE ARE GETTING MARRIED', caption: 'Join us in love', end: 'With love' },
      { name: 'Baraat · بارات', title: 'بارات', sub: 'BARAAT', caption: 'ڈھول، خوشیاں اور دعائیں', end: 'شادی مبارک', urdu: true },
      { name: 'Walima', title: 'Walima', sub: 'CELEBRATION', caption: 'Blessed beginnings', end: 'Thank you for coming' },
      { name: 'Nikkah · نکاح', title: 'نکاح مبارک', sub: 'NIKKAH', caption: 'قبول ہے', end: 'نکاح مبارک', urdu: true },
      { name: 'Wedding highlights', title: 'Our Big Day', sub: 'HIGHLIGHTS', caption: 'Every moment counted', end: 'Forever & always' },
      { name: 'Bride & groom', title: 'Mr & Mrs', sub: 'NEWLYWEDS', caption: 'Hand in hand', end: 'Just married' },
      { name: 'Wedding film', title: 'A Love Story', sub: 'WEDDING FILM', caption: 'Written in the stars', end: 'The beginning' },
    ],
  },
  {
    id: 'birthday', accent: '#FF9F68', ink: '#2B0F1C', samples: [8, 4, 1],
    copies: [
      { name: 'Make a wish', title: 'Make a Wish', sub: 'HAPPY BIRTHDAY', caption: 'Another year of you', end: 'Happy Birthday' },
      { name: 'Salgirah · سالگرہ', title: 'سالگرہ مبارک', sub: 'HAPPY BIRTHDAY', caption: 'ڈھیروں دعائیں', end: 'سالگرہ مبارک', urdu: true },
      { name: 'Party time', title: 'Party Time', sub: "LET'S CELEBRATE", caption: 'Cake, music, friends', end: 'Best night ever' },
      { name: 'Sweet sixteen', title: 'Sweet 16', sub: 'BIRTHDAY GIRL', caption: 'Shine bright', end: 'Happy Birthday' },
      { name: 'Birthday boy', title: 'Level Up', sub: 'BIRTHDAY BOY', caption: 'New year unlocked', end: 'Happy Birthday' },
      { name: 'Surprise', title: 'Surprise!', sub: 'BIRTHDAY SURPRISE', caption: 'We planned it all', end: 'Love you lots' },
      { name: 'Cake & candles', title: 'Cake & Candles', sub: 'BIRTHDAY MOOD', caption: 'Blow them all out', end: 'Make it count' },
      { name: 'Birthday recap', title: 'My Birthday', sub: 'RECAP', caption: 'Best day of the year', end: 'Thank you all' },
      { name: 'First birthday', title: 'One Year Old', sub: 'FIRST BIRTHDAY', caption: 'Our little star', end: 'Happy 1st Birthday' },
      { name: 'Birthday wishes', title: 'Cheers to You', sub: 'BIRTHDAY WISHES', caption: 'Here is to more', end: 'Happy Birthday' },
    ],
  },
  {
    id: 'travel', accent: '#7EC8FF', ink: '#0B1E33', samples: [5, 3, 12],
    copies: [
      { name: 'Somewhere new', title: 'Somewhere New', sub: 'TRAVEL DIARY', caption: 'Collect moments', end: 'Until next time' },
      { name: 'Safar · سفر', title: 'سفر خوبصورت ہے', sub: 'THE JOURNEY', caption: 'راستے، یادیں، خواب', end: 'پھر ملیں گے', urdu: true },
      { name: 'Road trip', title: 'Road Trip', sub: 'ON THE ROAD', caption: 'Windows down', end: 'Miles of memories' },
      { name: 'Northern areas', title: 'Into the Mountains', sub: 'HUNZA · SKARDU', caption: 'Air this fresh', end: 'Mountains are calling' },
      { name: 'Beach days', title: 'Beach Days', sub: 'SALT & SUN', caption: 'Waves all day', end: 'Back soon' },
      { name: 'City walk', title: 'City Lights', sub: 'CITY GUIDE', caption: 'Streets & stories', end: 'Explore more' },
      { name: 'Weekend escape', title: 'Weekend Escape', sub: '48 HOURS', caption: 'Pack light', end: 'Worth it' },
      { name: 'Travel vlog', title: 'Day One', sub: 'TRAVEL VLOG', caption: 'Here we go', end: 'Subscribe for more' },
      { name: 'Wanderlust', title: 'Wanderlust', sub: 'EXPLORE', caption: 'Not all who wander', end: 'Keep exploring' },
      { name: 'Ghoomna · گھومنا', title: 'چلو گھومنے', sub: "LET'S GO", caption: 'نئی جگہیں، نئے لوگ', end: 'یادیں', urdu: true },
    ],
  },
  {
    id: 'love', accent: '#FF8FAB', ink: '#33101C', samples: [2, 11, 4],
    copies: [
      { name: 'You & me', title: 'You & Me', sub: 'OUR STORY', caption: 'Every day with you', end: 'Forever yours' },
      { name: 'Mohabbat · محبت', title: 'محبت', sub: 'LOVE', caption: 'تم ہی تو ہو', end: 'ہمیشہ', urdu: true },
      { name: 'Anniversary', title: 'Happy Anniversary', sub: 'YEARS TOGETHER', caption: 'Still choosing you', end: 'Here is to forever' },
      { name: 'Date night', title: 'Date Night', sub: 'JUST US', caption: 'Candles & laughs', end: 'My favourite person' },
      { name: 'Love letter', title: 'Dear You', sub: 'A LOVE LETTER', caption: 'Words I never said', end: 'Love always' },
      { name: 'Couple goals', title: 'Couple Goals', sub: 'TOGETHER', caption: 'Partners in everything', end: 'Us' },
      { name: 'Hamsafar · ہمسفر', title: 'ہمسفر', sub: 'MY PARTNER', caption: 'ساتھ چلیں', end: 'ہمیشہ ساتھ', urdu: true },
      { name: 'How we met', title: 'How We Met', sub: 'OUR BEGINNING', caption: 'It started with hello', end: 'The rest is history' },
      { name: 'Valentine', title: 'Be Mine', sub: 'VALENTINE', caption: 'Heart full of you', end: 'Love you' },
      { name: 'Little moments', title: 'Little Moments', sub: 'WITH YOU', caption: 'The small things', end: 'Mean everything' },
    ],
  },
  {
    id: 'trending', accent: '#C3A6FF', ink: '#1A1033', samples: [9, 5, 8],
    copies: [
      { name: 'Photo dump', title: 'Photo Dump', sub: 'THIS WEEK', caption: 'No context needed', end: 'More soon' },
      { name: 'Yaadein · یادیں', title: 'خوبصورت یادیں', sub: 'BEAUTIFUL MEMORIES', caption: 'وقت گزر جاتا ہے', end: 'یادیں رہ جاتی ہیں', urdu: true },
      { name: 'Glow up', title: 'Glow Up', sub: 'BEFORE · AFTER', caption: 'Trust the process', end: 'New me' },
      { name: 'Day in my life', title: 'A Day in My Life', sub: 'VLOG', caption: 'Morning to night', end: 'Follow for more' },
      { name: 'Dosti · دوستی', title: 'دوستی کے لمحے', sub: 'FRIENDS FOREVER', caption: 'یاری ہے ایمان', end: 'دوستی زندہ باد', urdu: true },
      { name: 'Outfit check', title: 'Fit Check', sub: 'OOTD', caption: 'Rate it 1–10', end: 'Style is yours' },
      { name: 'Monthly recap', title: 'Monthly Recap', sub: 'BEST OF THE MONTH', caption: 'All the highlights', end: 'Next month loading' },
      { name: 'Aesthetic', title: 'Soft Life', sub: 'AESTHETIC', caption: 'Slow and pretty', end: 'Stay soft' },
      { name: 'Behind the scenes', title: 'Behind the Scenes', sub: 'BTS', caption: 'How it was made', end: 'Thanks for watching' },
      { name: 'Then vs now', title: 'Then vs Now', sub: 'TIME FLIES', caption: 'Look how far', end: 'Still going' },
    ],
  },
  {
    id: 'other', accent: '#7FD8BE', ink: '#06211A', samples: [3, 7, 12],
    copies: [
      { name: 'Simple moments', title: 'Little Moments', sub: 'YOUR STORY', caption: 'Big memories', end: 'The end' },
      { name: 'Graduation', title: 'Graduated!', sub: 'CLASS OF 2026', caption: 'We did it', end: 'Congratulations' },
      { name: 'New home', title: 'Home Sweet Home', sub: 'NEW CHAPTER', caption: 'Keys in hand', end: 'Welcome home' },
      { name: 'Ramzan · رمضان', title: 'رمضان مبارک', sub: 'RAMADAN KAREEM', caption: 'سحری اور افطار', end: 'رمضان کریم', urdu: true },
      { name: 'Baby', title: 'Hello World', sub: 'BABY ANNOUNCEMENT', caption: 'Our little miracle', end: 'Welcome baby' },
      { name: 'Foodie', title: 'Food Diaries', sub: 'TASTE TEST', caption: 'Worth every bite', end: 'Bon appétit' },
      { name: 'Fitness', title: 'No Excuses', sub: 'WORKOUT', caption: 'One more rep', end: 'Stay strong' },
      { name: 'Business promo', title: 'Grand Opening', sub: 'NOW OPEN', caption: 'Visit us today', end: 'See you soon' },
      { name: 'Jashn · جشن', title: 'جشن', sub: 'CELEBRATION', caption: 'خوشی کا دن', end: 'مبارک ہو', urdu: true },
      { name: 'Thank you', title: 'Thank You', sub: 'WITH GRATITUDE', caption: 'For everything', end: 'Thank you' },
    ],
  },
];

/* ------------------------------------------------------------------ looks */

interface Look {
  id: string;
  /** Latin title font / Urdu title font. */
  titleFont: FontId;
  urduFont: FontId;
  titleSize: number;
  urduSize: number;
  /** Title colour: 'white' | 'accent' | 'ink-on-accent' (title in a box of the accent colour). */
  titleColor: 'white' | 'accent' | 'boxed';
  titleSpacing?: number;
  titleUpper?: boolean;
  stroke?: number;
  glow?: boolean;
  subFont: FontId;
  subSize: number;
  subSpacing: number;
  /** Title / subtitle / caption vertical positions (-1 bottom … 1 top). */
  y: { title: number; sub: number; caption: number; end: number };
  /** Caption style: 'box' = dark pill under the text, 'plain' = shadow only, 'none' = no caption. */
  caption: 'box' | 'plain' | 'none';
  titleIn: TextAnimation['in'];
  titleLoop?: TextAnimation['loop'];
  subIn: TextAnimation['in'];
  captionIn: TextAnimation['in'];
  endIn: TextAnimation['in'];
  endLoop?: TextAnimation['loop'];
  /** Clip motion pattern (repeats over the user's media) + slot lengths. */
  clips: ClipAnimation[];
  lengths: number[];
  effect?: ClipEffectId;
  effectStrength?: number;
  adjust?: ClipAdjust;
  background?: ClipBackground;
  premium?: boolean;
  /** Generated beat (80 / 96 / 120); slot lengths are whole bars so cuts land on the downbeat. */
  bpm?: 80 | 96 | 120;
  /** Transition INTO each slot (repeats like clips; ignored on the very first clip). */
  transitions?: (ClipTransition | undefined)[];
  /** Look effect on every clip. */
  fx?: ClipFx;
}

const t = (id: NonNullable<TextAnimation['in']>['id'], durationMs = 600) => ({ id, durationMs });
const io = (inId: NonNullable<ClipAnimation['in']>['id'], outId: NonNullable<ClipAnimation['out']>['id'], inMs = 450, outMs = 350): ClipAnimation => ({ in: { id: inId, durationMs: inMs }, out: { id: outId, durationMs: outMs } });
const combo = (id: NonNullable<ClipAnimation['combo']>['id']): ClipAnimation => ({ combo: { id } });
/** Keyframed push / pan over the clip (scale from → to, pan as a fraction of the frame), optional flash frames at the cut. */
const move = (scale: [number, number], panX: [number, number] = [0, 0], panY: [number, number] = [0, 0], flashMs = 0): ClipAnimation => ({
  motion: { scale, panX, panY, ease: 'inOut' },
  ...(flashMs ? { flash: { durationMs: flashMs } } : {}),
});
/** Add a white flash (≈ frames × 33 ms at 30 fps) to a transition. */
const flash = (a: ClipAnimation, frames = 5): ClipAnimation => ({ ...a, flash: { durationMs: Math.round(frames * 1000 / 30) } });
const F5 = 167; // 5 frames at 30 fps
const BLUR_BG: ClipBackground = { type: 'blur', blur: 4 };
const tr = (id: ClipTransition['id'], durationMs: number, extra: Partial<ClipTransition> = {}): ClipTransition => ({ id, durationMs, ...extra });
const BAR = { 80: 3000, 96: 2500, 120: 2000 } as const;
const bars = (bpm: 80 | 96 | 120, n: number) => Array.from({ length: n }, () => BAR[bpm]);

const LOOKS: Look[] = [
  { // 1 Editorial: serif title wiping in, tracked subtitle, slow Ken Burns, film grade.
    id: 'editorial', titleFont: 'PlayfairDisplay', urduFont: 'Amiri-Regular', titleSize: 92, urduSize: 86, titleColor: 'white',
    subFont: 'Inter', subSize: 26, subSpacing: 0.42, y: { title: -0.42, sub: -0.58, caption: -0.7, end: 0 }, caption: 'plain',
    titleIn: t('wipe', 900), subIn: t('slideUp', 600), captionIn: t('fade', 500), endIn: t('wipe', 900),
    clips: [move([1, 1.18], [-0.03, 0.03], [0, 0], F5), move([1.16, 1.04], [0.03, -0.02]), io('fade', 'fade', 500, 400), move([1.04, 1.2], [0, 0], [-0.02, 0.02], F5)], lengths: bars(96, 4), bpm: 96, transitions: [undefined, tr('lightLeak', 600), tr('slice', 600), tr('filmBurn', 700, { seed: 4 })],
    effect: 'film', effectStrength: 0.6, adjust: { vignette: 0.3, contrast: 0.08 }, background: BLUR_BG,
  },
  { // 2 Bold pop: condensed caps in an accent box, popping and pulsing; punchy zoom cuts.
    id: 'bold', titleFont: 'Anton-Regular', urduFont: 'Lalezar-Regular', titleSize: 118, urduSize: 104, titleColor: 'boxed', titleUpper: true, titleSpacing: 0.04,
    subFont: 'Montserrat', subSize: 30, subSpacing: 0.22, y: { title: 0.08, sub: -0.1, caption: -0.62, end: 0 }, caption: 'box',
    titleIn: t('pop', 650), titleLoop: { id: 'pulse' }, subIn: t('slideUp', 500), captionIn: t('pop', 500), endIn: t('pop', 650), endLoop: { id: 'pulse' },
    clips: [flash(io('zoomIn', 'zoomOut', 350, 300), 4), io('slideLeft', 'slideLeft', 350, 300), flash(io('zoomOut', 'zoomIn', 350, 300), 4), io('slideUp', 'slideUp', 350, 300)], lengths: bars(120, 4), bpm: 120, transitions: [undefined, tr('glitch', 400), tr('whip', 300, { direction: 'left' }), tr('zoomBlur', 350)], fx: { id: 'beatPulse', intensity: 0.5, bpm: 120 },
    effect: 'vivid', effectStrength: 0.7, adjust: { contrast: 0.12 }, background: BLUR_BG,
  },
  { // 3 Script: handwriting typed on, floating; soft fades and warm grade.
    id: 'script', titleFont: 'GreatVibes-Regular', urduFont: 'NotoNastaliqUrdu', titleSize: 120, urduSize: 84, titleColor: 'accent', glow: true,
    subFont: 'Inter', subSize: 24, subSpacing: 0.5, y: { title: 0.05, sub: -0.12, caption: -0.68, end: 0.02 }, caption: 'plain',
    titleIn: t('typewriter', 1400), titleLoop: { id: 'float' }, subIn: t('fade', 700), captionIn: t('typewriter', 1000), endIn: t('typewriter', 1400), endLoop: { id: 'float' },
    clips: [io('fade', 'fade', 600, 500), combo('kenBurns'), io('blur', 'fade', 600, 400), combo('drift')], lengths: bars(80, 4), bpm: 80, transitions: [undefined, tr('lightLeak', 800), tr('filmBurn', 800, { seed: 8 }), tr('lightLeak', 800)],
    effect: 'warm', effectStrength: 0.55, adjust: { highlights: -0.1, vignette: 0.2 }, background: BLUR_BG,
  },
  { // 4 Cinematic: wide tracked caps zooming out of the frame, moody grade, slow drift. (Premium)
    id: 'cinematic', titleFont: 'BebasNeue-Regular', urduFont: 'Amiri-Regular', titleSize: 124, urduSize: 90, titleColor: 'white', titleSpacing: 0.16, titleUpper: true,
    subFont: 'Inter', subSize: 22, subSpacing: 0.6, y: { title: 0.02, sub: -0.12, caption: -0.74, end: 0 }, caption: 'plain',
    titleIn: t('zoomOut', 1000), subIn: t('fade', 800), captionIn: t('fade', 600), endIn: t('zoomOut', 1000),
    clips: [move([1.12, 1.12], [0.04, -0.04], [0, 0], F5), move([1, 1.15], [0, 0], [0.02, -0.02]), io('fade', 'fade', 700, 500), move([1.2, 1.06], [-0.03, 0.03], [0, 0], F5)], lengths: bars(80, 4), bpm: 80, transitions: [undefined, tr('filmBurn', 800, { seed: 2 }), tr('lightLeak', 700), tr('flash', 300)],
    effect: 'moody', effectStrength: 0.8, adjust: { vignette: 0.55, contrast: 0.15, saturation: -0.1 }, background: BLUR_BG, premium: true,
  },
  { // 5 Neon: glowing title dropping in and breathing; slide transitions, cool vivid grade.
    id: 'neon', titleFont: 'Righteous-Regular', urduFont: 'Lalezar-Regular', titleSize: 98, urduSize: 96, titleColor: 'accent', glow: true,
    subFont: 'Poppins-Bold', subSize: 26, subSpacing: 0.25, y: { title: 0.2, sub: 0.06, caption: -0.62, end: 0 }, caption: 'box',
    titleIn: t('drop', 1000), titleLoop: { id: 'breathe' }, subIn: t('slideDown', 600), captionIn: t('slideRight', 500), endIn: t('drop', 1000), endLoop: { id: 'breathe' },
    clips: [io('slideLeft', 'slideLeft', 400, 300), io('slideRight', 'slideRight', 400, 300), io('zoomIn', 'fade', 400, 300), combo('pulse')], lengths: bars(120, 4), bpm: 120, transitions: [undefined, tr('glitch', 450), tr('spin', 450), tr('whip', 300, { direction: 'up' })], fx: { id: 'rgbSplit', intensity: 0.4 },
    effect: 'cool', effectStrength: 0.6, adjust: { saturation: 0.2, contrast: 0.1 }, background: BLUR_BG,
  },
  { // 6 Minimal: small tracked type at the bottom, gentle fades, natural grade, long Ken Burns.
    id: 'minimal', titleFont: 'Montserrat', urduFont: 'NotoNastaliqUrdu', titleSize: 60, urduSize: 64, titleColor: 'white', titleSpacing: 0.28, titleUpper: true,
    subFont: 'Inter', subSize: 22, subSpacing: 0.55, y: { title: -0.66, sub: -0.76, caption: 0.7, end: 0 }, caption: 'none',
    titleIn: t('fade', 900), subIn: t('fade', 900), captionIn: t('fade', 700), endIn: t('fade', 900),
    clips: [combo('kenBurns'), combo('kenBurns'), combo('drift')], lengths: bars(80, 3), bpm: 80,
    effect: 'natural', effectStrength: 0.8, adjust: { vignette: 0.15 }, background: BLUR_BG,
  },
  { // 7 Retro: chunky script with an outline rotating in and wobbling; faded film look.
    id: 'retro', titleFont: 'Lobster-Regular', urduFont: 'Lalezar-Regular', titleSize: 108, urduSize: 98, titleColor: 'accent', stroke: 7,
    subFont: 'Righteous-Regular', subSize: 30, subSpacing: 0.18, y: { title: 0.32, sub: 0.18, caption: -0.6, end: 0.05 }, caption: 'box',
    titleIn: t('rotateIn', 800), titleLoop: { id: 'wobble' }, subIn: t('pop', 500), captionIn: t('slideLeft', 500), endIn: t('rotateIn', 800), endLoop: { id: 'wobble' },
    clips: [io('rotate', 'fade', 500, 300), combo('pendulum'), io('zoomIn', 'zoomOut', 400, 300), combo('wobble')], lengths: bars(96, 4), bpm: 96, transitions: [undefined, tr('glitch', 500), tr('whip', 350, { direction: 'right' }), tr('filmBurn', 700, { seed: 6 })], fx: { id: 'vhs', intensity: 0.6 },
    effect: 'fade', effectStrength: 0.7, adjust: { warmth: 0.25, vignette: 0.25 }, background: BLUR_BG,
  },
  { // 8 Magazine: display serif at the top, tracked issue line, slide-down/up, film grade. (Premium)
    id: 'magazine', titleFont: 'AbrilFatface-Regular', urduFont: 'Amiri-Regular', titleSize: 104, urduSize: 92, titleColor: 'white',
    subFont: 'Inter', subSize: 24, subSpacing: 0.48, y: { title: 0.66, sub: 0.53, caption: -0.68, end: 0 }, caption: 'plain',
    titleIn: t('slideDown', 800), subIn: t('slideUp', 700), captionIn: t('wipe', 700), endIn: t('slideDown', 800),
    clips: [combo('drift'), io('slideUp', 'slideUp', 450, 350), combo('kenBurns'), io('slideLeft', 'slideLeft', 450, 350)], lengths: bars(96, 4), bpm: 96, transitions: [undefined, tr('slice', 600), tr('whip', 350, { direction: 'left' }), tr('slice', 600)],
    effect: 'film', effectStrength: 0.75, adjust: { contrast: 0.1, shadows: 0.1, vignette: 0.3 }, background: BLUR_BG, premium: true,
  },
  { // 9 Story: social caption style — typewriter text in dark pills, quick cuts.
    id: 'story', titleFont: 'Sora', urduFont: 'NotoNastaliqUrdu', titleSize: 64, urduSize: 66, titleColor: 'boxed',
    subFont: 'Sora', subSize: 28, subSpacing: 0.12, y: { title: -0.5, sub: -0.62, caption: -0.5, end: -0.5 }, caption: 'box',
    titleIn: t('typewriter', 900), subIn: t('fade', 500), captionIn: t('typewriter', 900), endIn: t('typewriter', 900),
    clips: [move([1, 1.18], [-0.03, 0.03], [0, 0], F5), move([1.18, 1.02], [0.03, -0.03], [0, 0], F5), move([1.04, 1.16], [0, 0], [-0.03, 0.03], F5)], lengths: bars(96, 3), bpm: 96, transitions: [undefined, tr('whip', 300, { direction: 'left' }), tr('whip', 300, { direction: 'right' })],
    effect: 'natural', effectStrength: 0.6, adjust: { contrast: 0.06 }, background: BLUR_BG,
  },
  { // 10 Celebration: bold title with white outline popping + pulsing, shake/zoom cuts, golden grade.
    id: 'celebration', titleFont: 'Poppins-Bold', urduFont: 'Lalezar-Regular', titleSize: 104, urduSize: 100, titleColor: 'accent', stroke: 6, glow: true,
    subFont: 'Pacifico-Regular', subSize: 38, subSpacing: 0.02, y: { title: 0.12, sub: -0.04, caption: -0.62, end: 0.04 }, caption: 'box',
    titleIn: t('pop', 700), titleLoop: { id: 'pulse' }, subIn: t('drop', 900), captionIn: t('pop', 500), endIn: t('drop', 1000), endLoop: { id: 'pulse' },
    clips: [flash(io('zoomIn', 'zoomOut', 300, 300)), combo('shake'), flash(io('rotate', 'fade', 400, 300)), { ...move([1, 1.12]), in: { id: 'slideUp', durationMs: 300 } }], lengths: bars(120, 4), bpm: 120, transitions: [undefined, tr('shatter', 700, { shards: 48, gravity: 0.7, spin: 140, spread: 1.1, seed: 3 }), tr('spin', 450), tr('flash', 250, { color: '#FFE08A' })], fx: { id: 'beatPulse', intensity: 0.45, bpm: 120 },
    effect: 'golden', effectStrength: 0.65, adjust: { saturation: 0.15, contrast: 0.1 }, background: BLUR_BG,
  },
];

/** In / out fades around a slow move (sombre days). */
const soft = (a: ClipAnimation): ClipAnimation => ({ ...a, in: { id: 'fade', durationMs: 700 }, out: { id: 'fade', durationMs: 700 } });

/** Looks only used by event templates (kept out of LOOKS so the category rotation above doesn't change). */
const EXTRA_LOOKS: Look[] = [
  { // Tribute: black & white, slow fades, no flashes, no music. For remembrance / awareness of hard topics.
    id: 'solemn', titleFont: 'PlayfairDisplay', urduFont: 'NotoNastaliqUrdu', titleSize: 80, urduSize: 78, titleColor: 'white',
    subFont: 'Inter', subSize: 22, subSpacing: 0.5, y: { title: 0.02, sub: -0.14, caption: -0.62, end: 0 }, caption: 'plain',
    titleIn: t('fade', 1400), subIn: t('fade', 1400), captionIn: t('fade', 1200), endIn: t('fade', 1400),
    clips: [soft(move([1, 1.08])), soft(move([1.08, 1])), soft(move([1, 1.06], [0, 0], [-0.01, 0.01]))], lengths: [4000, 4000, 4000],
    effect: 'bw', effectStrength: 0.8, adjust: { vignette: 0.45, contrast: 0.05 }, background: BLUR_BG,
  },
  { // Noor: gold glowing Arabic / Urdu type, slow pushes, warm light leaks. No music (users can add a nasheed).
    id: 'spiritual', titleFont: 'Amiri-Regular', urduFont: 'NotoNastaliqUrdu', titleSize: 96, urduSize: 90, titleColor: 'accent', glow: true,
    subFont: 'Inter', subSize: 22, subSpacing: 0.5, y: { title: 0.1, sub: -0.06, caption: -0.6, end: 0.04 }, caption: 'plain',
    titleIn: t('fade', 1400), titleLoop: { id: 'breathe' }, subIn: t('fade', 1000), captionIn: t('typewriter', 1600), endIn: t('fade', 1400), endLoop: { id: 'breathe' },
    clips: [move([1, 1.12]), move([1.12, 1.02], [0.02, -0.02]), move([1.02, 1.14], [0, 0], [-0.02, 0.02])], lengths: [4000, 4000, 4000],
    transitions: [undefined, tr('lightLeak', 1200, { color: '#FFD27A' }), tr('lightLeak', 1200, { color: '#FFE9A8' })],
    effect: 'golden', effectStrength: 0.45, adjust: { vignette: 0.4 }, background: BLUR_BG,
  },
  { // Spooky: glowing block caps dropping in and shaking, glitch + film burn cuts, VHS.
    id: 'spooky', titleFont: 'Bungee-Regular', urduFont: 'Lalezar-Regular', titleSize: 100, urduSize: 100, titleColor: 'accent', glow: true, titleUpper: true,
    subFont: 'Righteous-Regular', subSize: 28, subSpacing: 0.2, y: { title: 0.12, sub: -0.04, caption: -0.6, end: 0.04 }, caption: 'box',
    titleIn: t('drop', 900), titleLoop: { id: 'shake' }, subIn: t('fade', 600), captionIn: t('typewriter', 900), endIn: t('zoomOut', 800), endLoop: { id: 'wobble' },
    clips: [move([1, 1.3]), combo('shake'), move([1.3, 1.05], [0.04, -0.04]), combo('wobble')], lengths: bars(96, 4), bpm: 96,
    transitions: [undefined, tr('glitch', 500), tr('filmBurn', 700, { seed: 13 }), tr('flash', 250, { color: '#FF7A1A' })], fx: { id: 'vhs', intensity: 0.6 },
    effect: 'moody', effectStrength: 0.7, adjust: { contrast: 0.2, vignette: 0.6, saturation: -0.1 }, background: BLUR_BG,
  },
  { // Sale: huge boxed caps, flash + whip cuts, beat pulse.
    id: 'sale', titleFont: 'Anton-Regular', urduFont: 'Lalezar-Regular', titleSize: 132, urduSize: 110, titleColor: 'boxed', titleUpper: true, titleSpacing: 0.04,
    subFont: 'Montserrat', subSize: 30, subSpacing: 0.3, y: { title: 0.1, sub: -0.08, caption: -0.6, end: 0 }, caption: 'box',
    titleIn: t('pop', 500), titleLoop: { id: 'pulse' }, subIn: t('slideUp', 400), captionIn: t('pop', 400), endIn: t('pop', 500), endLoop: { id: 'pulse' },
    clips: [flash(io('zoomIn', 'zoomOut', 300, 250), 3), move([1, 1.2]), flash(io('slideLeft', 'slideLeft', 300, 250), 3), combo('pulse')], lengths: bars(120, 4), bpm: 120,
    transitions: [undefined, tr('whip', 300, { direction: 'left' }), tr('flash', 250), tr('zoomBlur', 350)], fx: { id: 'beatPulse', intensity: 0.6, bpm: 120 },
    effect: 'vivid', effectStrength: 0.6, adjust: { contrast: 0.15 }, background: BLUR_BG,
  },
];
const lookById = (id: string) => [...LOOKS, ...EXTRA_LOOKS].find((l) => l.id === id)!;
const LOOK_NAMES: Record<string, string> = {
  editorial: 'Editorial', bold: 'Bold', script: 'Script', cinematic: 'Cinematic', neon: 'Neon', minimal: 'Minimal', retro: 'Retro',
  magazine: 'Magazine', story: 'Story', celebration: 'Celebration', solemn: 'Tribute', spiritual: 'Noor', spooky: 'Spooky', sale: 'Sale',
};

/* ------------------------------------------------------------------ build */

interface Design {
  id: string;
  name: string;
  category: string;
  title: string;
  sub: string;
  kind: Kind;
  urdu: boolean;
  look: Look;
  cat: Category;
  copy: Copy;
  /** Sample art shown in T1 / T2 before the user adds media. */
  cover: string;
  titleFont: FontId;
  /** Event templates: the calendar entry (Upcoming chip, date badge). */
  event?: CalendarEvent;
  /** Islamic / sombre / awareness days ship without music. */
  noMusic?: boolean;
}

const sample = (n: number) => `asset:///template-samples/sample-${String(n).padStart(2, '0')}.jpg`;

const designs: Design[] = CATEGORIES.flatMap((cat) =>
  cat.copies.map((copy, i) => {
    // Rotate looks per category so neighbouring categories don't line up identically.
    const look = LOOKS[(i + CATEGORIES.indexOf(cat) * 3) % LOOKS.length];
    const urdu = !!copy.urdu;
    return {
      id: `cutly-${cat.id}-${i + 1}`,
      name: copy.name,
      category: cat.id,
      title: copy.title,
      sub: copy.sub,
      kind: (i % 5 === 4 ? 'video' : i % 5 === 2 ? 'photo' : 'any') as Kind,
      urdu,
      look,
      cat,
      copy,
      cover: sample(cat.samples[i % cat.samples.length]),
      titleFont: urdu ? look.urduFont : look.titleFont,
    };
  }),
);

/* ------------------------------------------------------------------ events */

/** Tone → looks (variants rotate through them), palette, music. */
const TONES: Record<EventTone, { looks: string[]; accent: string; ink: string; samples: number[]; music: boolean }> = {
  festive: { looks: ['celebration', 'bold', 'neon'], accent: '#FFC93C', ink: '#2B0F1C', samples: [8, 1, 10], music: true },
  fun: { looks: ['bold', 'retro', 'story'], accent: '#FF9F68', ink: '#2B0F1C', samples: [4, 8, 10], music: true },
  love: { looks: ['script', 'magazine', 'editorial'], accent: '#FF8FAB', ink: '#33101C', samples: [2, 11, 4], music: true },
  proud: { looks: ['cinematic', 'editorial', 'celebration'], accent: '#E8D5B0', ink: '#1A1206', samples: [7, 12, 3], music: true },
  empower: { looks: ['cinematic', 'bold', 'magazine'], accent: '#C3A6FF', ink: '#1A1033', samples: [9, 2, 11], music: true },
  awareness: { looks: ['editorial', 'minimal', 'magazine', 'story'], accent: '#7EC8FF', ink: '#0B1E33', samples: [5, 3, 12], music: false },
  nature: { looks: ['minimal', 'editorial', 'story'], accent: '#9BE88A', ink: '#0B2108', samples: [7, 3, 5], music: true },
  calm: { looks: ['editorial', 'script', 'minimal'], accent: '#F2DDB7', ink: '#2B1406', samples: [6, 11, 3], music: true },
  solemn: { looks: ['solemn', 'minimal'], accent: '#E6E6E6', ink: '#111111', samples: [9, 12, 5], music: false },
  spiritual: { looks: ['spiritual', 'script', 'minimal'], accent: '#F6C453', ink: '#2A1A05', samples: [9, 1, 12], music: false },
  spooky: { looks: ['spooky', 'neon'], accent: '#FF7A1A', ink: '#1A0A00', samples: [8, 4, 9], music: true },
  sale: { looks: ['sale', 'bold'], accent: '#FF2E4D', ink: '#FFFFFF', samples: [8, 4, 12], music: true },
};
/** National colours for Pakistan days, gold night for Islamic days (not for sombre ones). */
const PALETTE_BY_CATEGORY: Partial<Record<EventCategory, { accent: string; ink: string; samples: number[] }>> = {
  pakistan: { accent: '#7CFFB2', ink: '#01411C', samples: [7, 3, 12] },
  islamic: { accent: '#F6C453', ink: '#2A1A05', samples: [9, 1, 6] },
};

const eventDesigns: Design[] = EVENTS.flatMap((e, index) => {
  const tone = TONES[e.tone];
  const palette = (e.tone !== 'solemn' && PALETTE_BY_CATEGORY[e.category]) || tone;
  const cat: Category = { id: e.category, accent: palette.accent, ink: palette.ink, samples: palette.samples, copies: [] };
  const [uTitle, uCaption, uEnd] = e.urdu ?? [];
  const copy: Copy = {
    name: e.title, title: uTitle ?? e.title, sub: whenLabel(e), caption: uCaption ?? e.caption, end: uEnd ?? e.end, urdu: !!e.urdu,
  };
  return Array.from({ length: e.variants ?? 1 }, (_, k) => {
    // Signature tones always open with their own look; the others rotate so neighbouring days differ.
    const signature = e.tone === 'solemn' || e.tone === 'spiritual' || e.tone === 'spooky' || e.tone === 'sale';
    const look = lookById(tone.looks[((signature ? 0 : index) + k) % tone.looks.length]);
    const name = k === 0 ? (uTitle ? `${e.title} · ${uTitle}` : e.title) : `${e.title} · ${LOOK_NAMES[look.id] ?? look.id}`;
    return {
      id: `event-${e.id}${k ? `-${k + 1}` : ''}`, name, category: e.category, title: copy.title, sub: copy.sub, kind: 'any' as Kind,
      urdu: !!e.urdu, look, cat, copy: { ...copy, name }, cover: sample(cat.samples[k % cat.samples.length]),
      titleFont: e.urdu ? look.urduFont : look.titleFont, event: e, noMusic: !tone.music,
    };
  });
});
designs.push(...eventDesigns);

/** Next date of an event template (Upcoming chip / card badge). */
export function builtInEventDate(id: string): { date: Date; approx: boolean } | undefined {
  const e = builtInDesign(id)?.event;
  return e && { date: nextDate(e), approx: isApproximate(e) };
}

/** Every built-in template is exactly 15 s: the look's slot lengths repeat (last one cut to fit). */
const TEMPLATE_MS = 15000;
const templateLength = (_d: Design) => TEMPLATE_MS;
function slotLengths(look: Look): number[] {
  const out: number[] = [];
  let at = 0;
  for (let i = 0; at < TEMPLATE_MS; i++) {
    const len = Math.min(look.lengths[i % look.lengths.length], TEMPLATE_MS - at);
    if (len < 500 && out.length) { out[out.length - 1] += len; break; }
    out.push(len);
    at += len;
  }
  return out;
}

const lookEntries: TemplateEntry[] = designs.map((d, order) => ({
  id: d.id, name: d.name, category: d.category, ratio: '9:16', durationMs: templateLength(d),
  slotCount: slotLengths(d.look).length, premium: !!d.look.premium, coverUrl: d.cover, previewUrl: '', packageUrl: `builtin://${d.id}`,
  sizeBytes: 0, version: 2, order: (d.event ? -500 : -1000) + order,
}));
/** Scene templates (choreographed, fixed slots) first, then the flexible look templates. */
export const BUILT_IN_TEMPLATES: TemplateEntry[] = [...SCENE_TEMPLATES, ...lookEntries];
export const isBuiltInTemplate = (id: string) => isSceneTemplate(id) || designs.some((d) => d.id === id);
/** Flexible = any number of photos / videos, always 15 s: every built-in template. */
export const isFlexibleTemplate = (id: string) => isBuiltInTemplate(id);
export const builtInDesign = (id: string) => designs.find((d) => d.id === id);
/** What the T1 card shows over the sample art. */
export function builtInCard(id: string): { title: string; sub: string; font: FontId; accent: string } | undefined {
  const scene = sceneCard(id);
  if (scene) return scene;
  const d = builtInDesign(id);
  return d && { title: d.title, sub: d.sub, font: d.titleFont, accent: d.cat.accent };
}

/** Text item helper: times are fractions of the template length (scaled again when filled). */
function text(id: string, value: string, y: number, size: number, color: string, style: TextStyle, startF: number, endF: number, total: number, anim: TextAnimation): TextItem {
  return { id, text: value, startMs: Math.round(startF * total), endMs: Math.round(endF * total), x: 0, y, sizePx: size, color, editable: true, style, animation: anim };
}

/** What the preview / feed plays before the user picks photos (frame templates: the finished sample picture). */
export const builtInPreview = (id: string): Project => (isSceneTemplate(id) ? sceneTemplatePreview(id) : builtInTemplate(id));

export function builtInTemplate(id: string): Project {
  if (isSceneTemplate(id)) return sceneTemplate(id);
  const d = builtInDesign(id);
  if (!d) throw new Error('Unknown built-in template');
  const { look, cat, copy, urdu } = d;
  const total = templateLength(d);
  const shadow = { color: '#000000', blurPx: look.glow ? 18 : 10, dx: 0, dy: look.glow ? 0 : 3 };
  const glow = look.glow ? { ...shadow, color: cat.accent } : shadow;

  // Title: Urdu text never gets letter spacing (it would break the joined letters) or caps.
  const titleValue = urdu || !look.titleUpper ? copy.title : copy.title.toUpperCase();
  const titleColor = look.titleColor === 'white' ? '#FFFFFF' : look.titleColor === 'accent' ? cat.accent : cat.ink;
  const titleStyle: TextStyle = {
    font: d.titleFont, align: 'center',
    letterSpacing: urdu ? undefined : look.titleSpacing,
    background: look.titleColor === 'boxed' ? { color: cat.accent, opacity: 0.95 } : null,
    stroke: look.stroke ? { color: '#FFFFFF', widthPx: look.stroke } : null,
    shadow: look.titleColor === 'boxed' ? null : glow,
  };
  const subStyle: TextStyle = { font: look.subFont, align: 'center', letterSpacing: look.subSpacing, shadow };
  const capStyle: TextStyle = {
    font: urdu ? 'NotoNastaliqUrdu' : look.subFont === 'Pacifico-Regular' ? 'Montserrat' : look.subFont, align: 'center',
    background: look.caption === 'box' ? { color: '#000000', opacity: 0.55 } : null, shadow: look.caption === 'box' ? null : shadow,
  };
  const endStyle: TextStyle = { ...titleStyle, font: urdu ? look.urduFont : look.titleFont };

  const texts: TextItem[] = [
    // Opening: title, then the subtitle a beat later.
    text('title', titleValue, look.y.title, urdu ? look.urduSize : look.titleSize, titleColor, titleStyle, 0, 0.42, total, { in: look.titleIn, out: t('fade', 400), loop: look.titleLoop }),
    text('subtitle', copy.sub, look.y.sub, look.subSize, '#FFFFFF', subStyle, 0.06, 0.42, total, { in: look.subIn, out: t('fade', 400) }),
    // Middle caption.
    ...(look.caption !== 'none'
      ? [text('caption', copy.caption, look.y.caption, urdu ? 54 : 44, '#FFFFFF', capStyle, 0.48, 0.78, total, { in: look.captionIn, out: t('fade', 300) })]
      : []),
    // End card.
    text('end', urdu || !look.titleUpper ? copy.end : copy.end.toUpperCase(), look.y.end, Math.round((urdu ? look.urduSize : look.titleSize) * 0.82), titleColor, endStyle, 0.82, 1, total, { in: look.endIn, loop: look.endLoop }),
  ];

  const video = slotLengths(look).map((len, i) => {
    return {
      id: `slot-${i + 1}`,
      kind: 'image' as const,
      uri: sample(cat.samples[i % cat.samples.length]),
      startMs: 0, endMs: len, sourceDurationMs: len, sourceAspectRatio: 9 / 16,
      slot: { index: i + 1, kind: d.kind, lengthMs: len },
      animation: look.clips[i % look.clips.length],
      transition: look.transitions?.[i % look.transitions.length],
      fx: look.fx,
      effect: look.effect, effectStrength: look.effectStrength, adjust: look.adjust, background: look.background,
    };
  });

  return {
    version: 2, id: d.id, name: d.name, ratio: '9:16', createdAt: 0, updatedAt: 0, export: { height: 1080, fps: 30 },
    template: {
      id: d.id, name: d.name, category: d.category, ratio: '9:16', durationMs: total, slotCount: video.length,
      premium: !!look.premium, version: 2, previewVideo: '', cover: d.cover, bpm: look.bpm,
    },
    tracks: {
      video, text: texts, stickers: [],
      audio: look.bpm && !d.noMusic
        ? [{ id: 'music', uri: `asset:///template-music/beat-${look.bpm}.m4a`, name: `Cutly Beat ${look.bpm}`, startMs: 0, volume: 1, fadeOutMs: 800 }]
        : [],
    },
  };
}
