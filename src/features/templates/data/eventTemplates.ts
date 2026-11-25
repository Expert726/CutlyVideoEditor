// Annual events calendar → built-in templates (generated in builtIn.ts from this table).
// Gregorian events have fixed or rule-based dates; Islamic events use the Hijri calendar
// (tabular / civil calculation, about ±1 day from local moon sighting, so the UI marks them "≈").
// Tone decides the look, palette and music: solemn and Islamic days never get party effects or music.

export type EventCategory = 'islamic' | 'pakistan' | 'days' | 'celebrations';
export type EventTone =
  | 'festive' | 'fun' | 'love' | 'proud' | 'empower' | 'awareness' | 'nature' | 'calm' | 'solemn' | 'spiritual' | 'spooky' | 'sale';

export type When =
  | { md: [number, number] }                                   // fixed month / day
  | { nth: [number, number, number]; offset?: number }        // month, weekday (0 = Sun), n-th (+ days)
  | { last: [number, number] }                                  // month, weekday: last one in the month
  | { lastDay: number }                                         // last day of the month
  | { weekly: number }                                          // every week on this weekday
  | { hijri: [number, number] }                                 // Hijri month / day
  | { hijriDay: number };                                       // this day of every Hijri month

export interface CalendarEvent {
  id: string;
  category: EventCategory;
  tone: EventTone;
  when: When;
  title: string;
  caption: string;
  end: string;
  /** Urdu title / caption / end (Islamic + Pakistan events). */
  urdu?: [string, string, string];
  /** Override for the date line on the template. */
  sub?: string;
  /** Extra templates with other looks for the big days. */
  variants?: number;
}

const ev = (id: string, category: EventCategory, tone: EventTone, when: When, title: string, caption: string, end: string, extra: Partial<CalendarEvent> = {}): CalendarEvent =>
  ({ id, category, tone, when, title, caption, end, ...extra });
const md = (m: number, d: number): When => ({ md: [m, d] });
const hj = (m: number, d: number): When => ({ hijri: [m, d] });
const D = 'days';
const C = 'celebrations';
const P = 'pakistan';
const I = 'islamic';

export const EVENTS: CalendarEvent[] = [
  // ---------------- January
  ev('new-year', C, 'festive', md(1, 1), 'Happy New Year', 'New year, new memories', 'Cheers to new beginnings', { variants: 3 }),
  ev('braille', D, 'awareness', md(1, 4), 'World Braille Day', 'Reading by touch, living with dignity', '#WorldBrailleDay'),
  ev('epiphany', C, 'calm', md(1, 6), 'Epiphany', 'A light for the world', 'Blessed Epiphany'),
  ev('hindi', D, 'awareness', md(1, 10), 'World Hindi Day', 'Celebrating language and culture', '#WorldHindiDay'),
  ev('lohri', C, 'festive', md(1, 13), 'Happy Lohri', 'Bonfires, songs and harvest joy', 'Lohri di lakh lakh vadhaiyan'),
  ev('logic', D, 'awareness', md(1, 14), 'World Logic Day', 'Think clearly, live wisely', '#WorldLogicDay'),
  ev('education', D, 'awareness', md(1, 24), 'Day of Education', 'Learning changes everything', '#EducationDay'),
  ev('customs', D, 'awareness', md(1, 25), 'International Customs Day', 'Borders that connect us', '#CustomsDay'),
  ev('clean-energy', D, 'nature', md(1, 26), 'Clean Energy Day', 'Power the future, cleanly', '#CleanEnergyDay'),
  ev('holocaust', D, 'solemn', md(1, 27), 'Holocaust Remembrance Day', 'We remember', 'Never again'),
  ev('data-privacy', D, 'awareness', md(1, 28), 'Data Privacy Day', 'Your data, your rights', '#DataPrivacyDay'),
  ev('ntd', D, 'awareness', md(1, 30), 'World NTD Day', 'Beat neglected tropical diseases', '#BeatNTDs'),
  // ---------------- February
  ev('wetlands', D, 'nature', md(2, 2), 'World Wetlands Day', 'Protect the places water lives', '#WorldWetlandsDay'),
  ev('cancer', D, 'awareness', md(2, 4), 'World Cancer Day', 'Together we are stronger', '#WorldCancerDay'),
  ev('kashmir', P, 'solemn', md(2, 5), 'Kashmir Solidarity Day', 'Standing with Kashmir', 'We stand together', { urdu: ['یومِ یکجہتی کشمیر', 'ہم کشمیر کے ساتھ ہیں', 'ہم ساتھ ہیں'] }),
  ev('fgm', D, 'solemn', md(2, 6), 'Zero Tolerance for FGM', 'Protect every girl', '#EndFGM'),
  ev('pulses', D, 'nature', md(2, 10), 'World Pulses Day', 'Small seeds, big nutrition', '#WorldPulsesDay'),
  ev('women-science', D, 'empower', md(2, 11), 'Women & Girls in Science', 'The future needs her ideas', '#WomenInScience'),
  ev('radio', D, 'awareness', md(2, 13), 'World Radio Day', 'Voices that connect the world', '#WorldRadioDay'),
  ev('valentines', C, 'love', md(2, 14), "Happy Valentine's Day", 'You are my favourite story', 'Be mine', { variants: 3 }),
  ev('social-justice', D, 'awareness', md(2, 20), 'Day of Social Justice', 'Fair chances for everyone', '#SocialJustice'),
  ev('mother-language', D, 'calm', md(2, 21), 'Mother Language Day', 'Every language is a world', '#MotherLanguageDay'),
  ev('thinking', D, 'awareness', md(2, 22), 'World Thinking Day', 'Guides and scouts, thinking together', '#WorldThinkingDay'),
  ev('rare-disease', D, 'awareness', { lastDay: 2 }, 'Rare Disease Day', 'Rare is many. Rare is strong.', '#RareDiseaseDay'),
  // ---------------- March
  ev('zero-discrimination', D, 'awareness', md(3, 1), 'Zero Discrimination Day', 'Everyone counts', '#ZeroDiscrimination'),
  ev('wildlife', D, 'nature', md(3, 3), 'World Wildlife Day', 'Wild lives matter', '#WorldWildlifeDay'),
  ev('womens-day', D, 'empower', md(3, 8), "International Women's Day", 'Strong women, strong world', "Happy Women's Day", { variants: 2 }),
  ev('math', D, 'awareness', md(3, 14), 'Day of Mathematics', 'The world runs on numbers', '#MathsDay'),
  ev('consumer', D, 'awareness', md(3, 15), 'Consumer Rights Day', 'Know your rights', '#ConsumerRights'),
  ev('happiness', D, 'fun', md(3, 20), 'Day of Happiness', 'Choose joy today', 'Stay happy'),
  ev('forests', D, 'nature', md(3, 21), 'International Day of Forests', 'Forests are life', '#ForestDay'),
  ev('down-syndrome', D, 'awareness', md(3, 21), 'World Down Syndrome Day', 'Celebrate every ability', '#WDSD'),
  ev('poetry', D, 'calm', md(3, 21), 'World Poetry Day', 'Words that touch the soul', '#WorldPoetryDay'),
  ev('water', D, 'nature', md(3, 22), 'World Water Day', 'Every drop counts', '#WorldWaterDay'),
  ev('pakistan-day', P, 'proud', md(3, 23), 'Pakistan Day', '23 March 1940 · the Resolution', 'Pakistan Zindabad', { urdu: ['یومِ پاکستان', 'قراردادِ پاکستان کا دن', 'پاکستان زندہ باد'], variants: 2 }),
  ev('tb', D, 'awareness', md(3, 24), 'World Tuberculosis Day', 'Yes, we can end TB', '#EndTB'),
  ev('theatre', D, 'fun', md(3, 27), 'World Theatre Day', "All the world's a stage", '#WorldTheatreDay'),
  ev('earth-hour', D, 'nature', { last: [3, 6] }, 'Earth Hour', 'Switch off for one hour', '#EarthHour', { sub: 'LAST SATURDAY OF MARCH' }),
  // ---------------- April
  ev('april-fools', C, 'fun', md(4, 1), "April Fools' Day", 'Gotcha!', 'Just kidding!'),
  ev('autism', D, 'awareness', md(4, 2), 'World Autism Awareness Day', 'Understand. Accept. Include.', '#AutismAwareness'),
  ev('mine', D, 'awareness', md(4, 4), 'Mine Awareness Day', 'A safe step for everyone', '#MineAwareness'),
  ev('health', D, 'awareness', md(4, 7), 'World Health Day', 'Health for all', '#WorldHealthDay'),
  ev('space', D, 'fun', md(4, 12), 'Human Space Flight Day', 'Look up and dream', '#SpaceDay'),
  ev('art', D, 'calm', md(4, 15), 'World Art Day', 'Create something beautiful', '#WorldArtDay'),
  ev('heritage', D, 'calm', md(4, 18), 'World Heritage Day', 'Stories in every stone', '#WorldHeritageDay'),
  ev('creativity', D, 'fun', md(4, 21), 'Creativity & Innovation Day', 'Make something new', '#CreativityDay'),
  ev('earth', D, 'nature', md(4, 22), 'Earth Day', 'There is no planet B', 'Happy Earth Day'),
  ev('book', D, 'calm', md(4, 23), 'World Book Day', 'One more chapter', '#WorldBookDay'),
  ev('malaria', D, 'awareness', md(4, 25), 'World Malaria Day', 'Zero malaria starts with me', '#WorldMalariaDay'),
  ev('ip', D, 'awareness', md(4, 26), 'Intellectual Property Day', 'Protect great ideas', '#IPDay'),
  ev('safety-work', D, 'awareness', md(4, 28), 'Safety & Health at Work', 'Everyone home safe', '#SafeDay'),
  ev('dance', D, 'fun', md(4, 29), 'International Dance Day', 'Just dance', '#DanceDay'),
  // ---------------- May
  ev('labour', P, 'awareness', md(5, 1), 'Labour Day', 'Salute to every worker', 'Dignity of labour', { urdu: ['یومِ مزدور', 'محنت کشوں کو سلام', 'محنت میں عظمت ہے'] }),
  ev('press', D, 'awareness', md(5, 3), 'World Press Freedom Day', 'Truth needs a free voice', '#PressFreedom'),
  ev('portuguese', D, 'awareness', md(5, 5), 'Portuguese Language Day', 'Olá, mundo', '#PortugueseLanguageDay'),
  ev('red-cross', D, 'awareness', md(5, 8), 'World Red Cross Day', 'Humanity in action', '#RedCrossDay'),
  ev('mothers-day', C, 'love', { nth: [5, 0, 2] }, "Happy Mother's Day", 'My first home, my forever hero', 'Love you, Mom', { sub: 'SECOND SUNDAY OF MAY', variants: 3 }),
  ev('nurses', D, 'awareness', md(5, 12), 'International Nurses Day', 'Heroes in scrubs', 'Thank you, nurses'),
  ev('families', D, 'love', md(5, 15), 'International Day of Families', 'Home is where our story begins', '#FamilyDay'),
  ev('telecom', D, 'awareness', md(5, 17), 'World Telecommunication Day', 'Connecting every corner', '#WTISD'),
  ev('museum', D, 'calm', md(5, 18), 'International Museum Day', 'History, up close', '#MuseumDay'),
  ev('bee', D, 'nature', md(5, 20), 'World Bee Day', 'Save the bees', '#WorldBeeDay'),
  ev('cultural-diversity', D, 'awareness', md(5, 21), 'Day for Cultural Diversity', 'Many cultures, one world', '#CulturalDiversity'),
  ev('biodiversity', D, 'nature', md(5, 22), 'Biological Diversity Day', 'All life is connected', '#BiodiversityDay'),
  ev('takbeer', P, 'proud', md(5, 28), 'Youm-e-Takbeer', '28 May 1998', 'Pakistan Zindabad', { urdu: ['یومِ تکبیر', '28 مئی 1998', 'پاکستان زندہ باد'] }),
  ev('no-tobacco', D, 'awareness', md(5, 31), 'World No Tobacco Day', 'Choose health, not tobacco', '#NoTobacco'),
  // ---------------- June
  ev('parents', C, 'love', md(6, 1), 'Global Day of Parents', 'Thank you for everything', '#ParentsDay'),
  ev('bicycle', D, 'fun', md(6, 3), 'World Bicycle Day', 'Life is better on two wheels', '#BicycleDay'),
  ev('environment', D, 'nature', md(6, 5), 'World Environment Day', 'Only one Earth', '#WorldEnvironmentDay'),
  ev('oceans', D, 'nature', md(6, 8), 'World Oceans Day', 'Protect the blue', '#WorldOceansDay'),
  ev('child-labour', D, 'awareness', md(6, 12), 'Day Against Child Labour', 'Children belong in school', '#EndChildLabour'),
  ev('blood', D, 'awareness', md(6, 14), 'World Blood Donor Day', 'Give blood, give life', '#GiveBlood'),
  ev('elder-abuse', D, 'awareness', md(6, 15), 'Elder Abuse Awareness Day', 'Respect our elders', '#WEAAD'),
  ev('remittances', D, 'awareness', md(6, 16), 'Day of Family Remittances', 'Sent with love, from far away', '#FamilyRemittances'),
  ev('refugee', D, 'awareness', md(6, 20), 'World Refugee Day', 'Everyone deserves safety', '#WithRefugees'),
  ev('yoga', D, 'calm', md(6, 21), 'International Yoga Day', 'Breathe in, breathe out', '#YogaDay'),
  ev('fathers-day', C, 'love', { nth: [6, 0, 3] }, "Happy Father's Day", 'My hero, my guide', 'Love you, Dad', { sub: 'THIRD SUNDAY OF JUNE', variants: 2 }),
  ev('drug-abuse', D, 'awareness', md(6, 26), 'Day Against Drug Abuse', 'Choose life', '#SayNoToDrugs'),
  ev('tropics', D, 'nature', md(6, 29), 'Day of the Tropics', 'Rich, green, alive', '#TropicsDay'),
  ev('asteroid', D, 'fun', md(6, 30), 'Asteroid Day', 'Keep looking up', '#AsteroidDay'),
  // ---------------- July
  ev('joke', C, 'fun', md(7, 1), 'International Joke Day', 'Laugh out loud', '#JokeDay'),
  ev('chocolate', C, 'fun', md(7, 7), 'World Chocolate Day', 'Life is sweet', '#ChocolateDay'),
  ev('population', D, 'awareness', md(7, 11), 'World Population Day', '8 billion stories', '#WorldPopulationDay'),
  ev('youth-skills', D, 'empower', md(7, 15), 'World Youth Skills Day', 'Skills build futures', '#YouthSkills'),
  ev('mandela', D, 'awareness', md(7, 18), 'Nelson Mandela Day', 'Take action, inspire change', '#MandelaDay'),
  ev('chess', D, 'fun', md(7, 20), 'International Chess Day', 'Your move', '#ChessDay'),
  ev('hepatitis', D, 'awareness', md(7, 28), 'World Hepatitis Day', 'Test, treat, prevent', '#WorldHepatitisDay'),
  ev('tiger', D, 'nature', md(7, 29), 'International Tiger Day', 'Roar for the wild', '#TigerDay'),
  ev('friendship', C, 'love', md(7, 30), 'Happy Friendship Day', 'Friends are the family we choose', 'Best friends forever', { variants: 2 }),
  ev('trafficking', D, 'solemn', md(7, 30), 'Day Against Human Trafficking', 'Freedom is a human right', '#EndHumanTrafficking'),
  // ---------------- August
  ev('indigenous', D, 'awareness', md(8, 9), "World's Indigenous Peoples Day", 'Honour every culture', '#IndigenousDay'),
  ev('youth', D, 'empower', md(8, 12), 'International Youth Day', 'Young, bold, unstoppable', '#YouthDay'),
  ev('independence', P, 'festive', md(8, 14), 'Independence Day', 'Happy Independence Day', 'Pakistan Zindabad', { urdu: ['جشنِ آزادی مبارک', 'سبز ہلالی پرچم کی شان', 'پاکستان زندہ باد'], variants: 4 }),
  ev('assumption', C, 'calm', md(8, 15), 'Assumption of Mary', 'A blessed feast day', 'Peace and blessings'),
  ev('humanitarian', D, 'awareness', md(8, 19), 'World Humanitarian Day', 'Humanity first', '#WorldHumanitarianDay'),
  ev('mosquito', D, 'awareness', md(8, 20), 'World Mosquito Day', 'Small bite, big danger', '#MosquitoDay'),
  ev('slave-trade', D, 'solemn', md(8, 23), 'Remembrance of the Slave Trade', 'We remember, we learn', '#RememberSlavery'),
  ev('dog', C, 'fun', md(8, 26), 'International Dog Day', "Who's a good boy?", '#DogDay'),
  ev('nuclear-tests', D, 'awareness', md(8, 29), 'Day Against Nuclear Tests', 'For a safer world', '#NuclearTestsDay'),
  ev('disappearances', D, 'solemn', md(8, 30), 'Victims of Enforced Disappearances', 'Every person matters', '#Disappeared'),
  // ---------------- September
  ev('charity', D, 'calm', md(9, 5), 'International Day of Charity', 'Give a little, change a lot', '#CharityDay'),
  ev('defence', P, 'proud', md(9, 6), 'Defence Day', 'Salute to our heroes', 'Pakistan Zindabad', { urdu: ['یومِ دفاع', 'شہداء کو سلام', 'پاکستان زندہ باد'], variants: 2 }),
  ev('paf', P, 'proud', md(9, 7), 'Pakistan Air Force Day', 'Salute to our eagles', 'Pakistan Zindabad', { urdu: ['یومِ فضائیہ', 'شاہینوں کو سلام', 'پاکستان زندہ باد'] }),
  ev('navy', P, 'proud', md(9, 8), 'Pakistan Navy Day', 'Guardians of the seas', 'Pakistan Zindabad', { urdu: ['یومِ بحریہ', 'سمندروں کے محافظ', 'پاکستان زندہ باد'] }),
  ev('literacy', D, 'awareness', md(9, 8), 'International Literacy Day', 'Read. Learn. Grow.', '#LiteracyDay'),
  ev('suicide-prevention', D, 'solemn', md(9, 10), 'Suicide Prevention Day', 'You are not alone. Reach out.', '#WSPD'),
  ev('quaid-anniversary', P, 'solemn', md(9, 11), "Quaid-e-Azam's Death Anniversary", 'Faith · Unity · Discipline', 'Tribute to the Quaid', { urdu: ['یومِ وفاتِ قائدِ اعظم', 'ایمان، اتحاد، تنظیم', 'قائد کو خراجِ عقیدت'] }),
  ev('democracy', D, 'awareness', md(9, 15), 'International Day of Democracy', 'Every voice counts', '#DemocracyDay'),
  ev('ozone', D, 'nature', md(9, 16), 'World Ozone Day', 'Protect our shield', '#OzoneDay'),
  ev('peace', D, 'calm', md(9, 21), 'International Day of Peace', 'Peace begins with us', '#PeaceDay'),
  ev('sign-languages', D, 'awareness', md(9, 23), 'Day of Sign Languages', 'Every hand has a voice', '#SignLanguagesDay'),
  ev('env-health', D, 'nature', md(9, 26), 'Environmental Health Day', 'Healthy planet, healthy people', '#EnvironmentalHealth'),
  ev('tourism', D, 'fun', md(9, 27), 'World Tourism Day', 'Go see the world', '#WorldTourismDay'),
  ev('rabies', D, 'awareness', md(9, 28), 'World Rabies Day', 'Vaccinate to eliminate', '#WorldRabiesDay'),
  ev('heart', D, 'awareness', md(9, 29), 'World Heart Day', 'Use heart for every heart', '#WorldHeartDay'),
  ev('translation', D, 'calm', md(9, 30), 'International Translation Day', 'Bridges between languages', '#TranslationDay'),
  // ---------------- October
  ev('older-persons', D, 'love', md(10, 1), 'Day of Older Persons', 'Wisdom, love and stories', '#OlderPersonsDay'),
  ev('non-violence', D, 'calm', md(10, 2), 'Day of Non-Violence', 'Choose peace', '#NonViolenceDay'),
  ev('animal', D, 'nature', md(10, 4), 'World Animal Day', 'Kindness to every creature', '#WorldAnimalDay'),
  ev('teachers', C, 'calm', md(10, 5), "World Teachers' Day", 'Thank you for lighting the way', "Happy Teachers' Day", { variants: 2 }),
  ev('post', D, 'calm', md(10, 9), 'World Post Day', 'Sent with care', '#WorldPostDay'),
  ev('mental-health', D, 'awareness', md(10, 10), 'World Mental Health Day', "It's okay not to be okay", '#WorldMentalHealthDay'),
  ev('girl-child', D, 'empower', md(10, 11), 'International Day of the Girl', 'Her dreams have no limits', '#DayOfTheGirl'),
  ev('drr', D, 'awareness', md(10, 13), 'Disaster Risk Reduction Day', 'Prepared today, safe tomorrow', '#DRRDay'),
  ev('handwashing', D, 'awareness', md(10, 15), 'Global Handwashing Day', 'Clean hands save lives', '#HandwashingDay'),
  ev('food', D, 'nature', md(10, 16), 'World Food Day', 'Food for all', '#WorldFoodDay'),
  ev('poverty', D, 'awareness', md(10, 17), 'Day to End Poverty', 'No one left behind', '#EndPoverty'),
  ev('statistics', D, 'awareness', md(10, 20), 'World Statistics Day', 'Better data, better lives', '#StatisticsDay'),
  ev('un', D, 'awareness', md(10, 24), 'United Nations Day', 'Together for peace', '#UNDay'),
  ev('halloween', C, 'spooky', md(10, 31), 'Happy Halloween', 'Trick or treat?', 'Stay spooky', { variants: 2 }),
  // ---------------- November
  ev('vegan', D, 'nature', md(11, 1), 'World Vegan Day', 'Plants on the plate', '#WorldVeganDay'),
  ev('tsunami', D, 'awareness', md(11, 5), 'Tsunami Awareness Day', 'Know the signs, save lives', '#TsunamiDay'),
  ev('iqbal', P, 'calm', md(11, 9), 'Iqbal Day', 'Poet of the East', 'Tribute to Allama Iqbal', { urdu: ['یومِ اقبال', 'خودی کو کر بلند اتنا', 'شاعرِ مشرق کو سلام'], variants: 2 }),
  ev('science-peace', D, 'awareness', md(11, 10), 'World Science Day', 'Science for a better world', '#ScienceDay'),
  ev('diabetes', D, 'awareness', md(11, 14), 'World Diabetes Day', 'Know your numbers', '#WorldDiabetesDay'),
  ev('tolerance', D, 'calm', md(11, 16), 'International Day for Tolerance', 'Respect makes us stronger', '#ToleranceDay'),
  ev('mens-day', D, 'empower', md(11, 19), "International Men's Day", 'Strong, kind, real', "Happy Men's Day"),
  ev('childrens-day', C, 'fun', md(11, 20), "World Children's Day", 'Every child, every right', '#WorldChildrensDay'),
  ev('tv', D, 'fun', md(11, 21), 'World Television Day', 'Stay tuned', '#WorldTelevisionDay'),
  ev('violence-women', D, 'solemn', md(11, 25), 'End Violence Against Women', 'Safe at home, safe everywhere', '#OrangeTheWorld'),
  ev('thanksgiving', C, 'festive', { nth: [11, 4, 4] }, 'Happy Thanksgiving', 'Grateful for every moment', 'Give thanks', { sub: 'FOURTH THURSDAY OF NOVEMBER' }),
  ev('black-friday', C, 'sale', { nth: [11, 4, 4], offset: 1 }, 'Black Friday', 'Biggest sale of the year', 'Shop now', { sub: 'BLACK FRIDAY SALE', variants: 2 }),
  // ---------------- December
  ev('aids', D, 'solemn', md(12, 1), 'World AIDS Day', 'Know your status. End stigma.', '#WorldAIDSDay'),
  ev('abolition', D, 'solemn', md(12, 2), 'Abolition of Slavery Day', 'Freedom for all', '#EndSlavery'),
  ev('disabilities', D, 'awareness', md(12, 3), 'Persons with Disabilities Day', 'Ability over disability', '#IDPD'),
  ev('soil', D, 'nature', md(12, 5), 'World Soil Day', 'Life starts in the soil', '#WorldSoilDay'),
  ev('aviation', D, 'fun', md(12, 7), 'Civil Aviation Day', 'Fly the world', '#AviationDay'),
  ev('anti-corruption', D, 'awareness', md(12, 9), 'Anti-Corruption Day', 'Say no to corruption', '#AntiCorruptionDay'),
  ev('human-rights', D, 'awareness', md(12, 10), 'Human Rights Day', 'Equal rights, everywhere', '#HumanRightsDay'),
  ev('mountain', D, 'nature', md(12, 11), 'International Mountain Day', 'The mountains are calling', '#MountainDay'),
  ev('migrants', D, 'awareness', md(12, 18), 'International Migrants Day', 'Every journey matters', '#MigrantsDay'),
  ev('solidarity', D, 'calm', md(12, 20), 'Human Solidarity Day', 'Stronger together', '#SolidarityDay'),
  ev('christmas-eve', C, 'festive', md(12, 24), 'Christmas Eve', 'The magic begins tonight', 'Merry Christmas'),
  ev('quaid-day', P, 'proud', md(12, 25), 'Quaid-e-Azam Day', 'Happy birthday, Quaid', "The Quaid's Pakistan", { urdu: ['یومِ قائد', 'بابائے قوم کو سلام', 'قائد کا پاکستان'], variants: 2 }),
  ev('christmas', C, 'festive', md(12, 25), 'Merry Christmas', 'Joy, love and peace', 'Happy holidays', { variants: 2 }),
  ev('boxing', C, 'sale', md(12, 26), 'Boxing Day', "Deals you'll love", 'Shop the sale'),
  ev('nye', C, 'festive', md(12, 31), "New Year's Eve", 'Counting down to midnight', 'See you next year'),

  // ---------------- Islamic (Hijri)
  ev('miraj', I, 'spiritual', hj(7, 27), 'Shab-e-Miraj', 'The blessed night journey', 'Shab-e-Miraj Mubarak', { urdu: ['شبِ معراج', 'بابرکت رات', 'شبِ معراج مبارک'] }),
  ev('barat', I, 'spiritual', hj(8, 15), 'Shab-e-Barat', 'The night of forgiveness', 'Remember us in your prayers', { urdu: ['شبِ برات', 'مغفرت کی رات', 'دعاؤں میں یاد رکھیں'], variants: 2 }),
  ev('ramadan', I, 'spiritual', hj(9, 1), 'Ramadan Kareem', 'The month of mercy', 'Ramadan Mubarak', { urdu: ['رمضان مبارک', 'رحمتوں کا مہینہ', 'رمضان کریم'], variants: 3 }),
  ev('badr', I, 'spiritual', hj(9, 17), 'Battle of Badr', 'Yawm al-Furqan', '17 Ramadan', { urdu: ['غزوۂ بدر', 'یوم الفرقان', '17 رمضان المبارک'] }),
  ev('last-ten', I, 'spiritual', hj(9, 21), 'The Last Ten Nights', 'Seek Laylat-ul-Qadr', 'Remember us in your prayers', { urdu: ['آخری عشرہ', 'لیلۃ القدر کی تلاش', 'دعاؤں میں یاد رکھیں'], sub: 'ODD NIGHTS · 21 23 25 27 29' }),
  ev('qadr', I, 'spiritual', hj(9, 27), 'Shab-e-Qadr', 'Better than a thousand months', 'Shab-e-Qadr Mubarak', { urdu: ['شبِ قدر', 'ہزار مہینوں سے بہتر رات', 'شبِ قدر مبارک'], variants: 2 }),
  ev('eid-fitr', I, 'festive', hj(10, 1), 'Eid ul Fitr', 'A day of joy', 'Eid Mubarak', { urdu: ['عید الفطر مبارک', 'خوشیوں کا دن', 'عید مبارک'], variants: 3 }),
  ev('shawwal-fasts', I, 'spiritual', hj(10, 2), 'Six Fasts of Shawwal', 'Like fasting the whole year', 'May Allah accept', { urdu: ['شوال کے چھ روزے', 'پورے سال کے روزوں کا ثواب', 'اللہ قبول فرمائے'], sub: 'FROM 2 SHAWWAL' }),
  ev('dhul-hijjah', I, 'spiritual', hj(12, 1), 'First Ten Days of Dhul Hijjah', 'The best days of the year', 'Increase your worship', { urdu: ['ذوالحجہ کے دس دن', 'سال کے بہترین دن', 'عبادت میں اضافہ کریں'] }),
  ev('tarwiyah', I, 'spiritual', hj(12, 8), 'Yawm al-Tarwiyah', 'The journey of Hajj begins', 'Labbaik Allahumma Labbaik', { urdu: ['یوم الترویہ', 'حج کا آغاز', 'لبیک اللہم لبیک'] }),
  ev('arafah', I, 'spiritual', hj(12, 9), 'Day of Arafah', 'The day of prayers', 'Labbaik Allahumma Labbaik', { urdu: ['یومِ عرفہ', 'دعاؤں کا دن', 'لبیک اللہم لبیک'] }),
  ev('eid-adha', I, 'festive', hj(12, 10), 'Eid ul Adha', 'Sacrifice, love and sharing', 'Eid Mubarak', { urdu: ['عید الاضحیٰ مبارک', 'قربانی، محبت، ایثار', 'عید مبارک'], variants: 3 }),
  ev('tashreeq', I, 'spiritual', hj(12, 11), 'Days of Tashreeq', 'Days of remembrance and thanks', 'Allahu Akbar', { urdu: ['ایامِ تشریق', 'ذکر اور شکر کے دن', 'اللہ اکبر'], sub: '11–13 DHUL HIJJAH' }),
  ev('islamic-new-year', I, 'spiritual', hj(1, 1), 'Islamic New Year', 'A new Hijri year begins', 'Happy New Hijri Year', { urdu: ['نیا اسلامی سال مبارک', 'ہجری سال کا آغاز', 'اللہ خیر فرمائے'], variants: 2 }),
  ev('muharram-9', I, 'solemn', hj(1, 9), '9th Muharram', 'Tasu’a', 'Remember us in your prayers', { urdu: ['9 محرم الحرام', 'یومِ تاسوعا', 'دعاؤں میں یاد رکھیں'] }),
  ev('ashura', I, 'solemn', hj(1, 10), 'Ashura', 'Remembering sacrifice and patience', 'Salute to the martyrs of Karbala', { urdu: ['یومِ عاشور', 'قربانی اور صبر کی یاد', 'شہدائے کربلا کو سلام'] }),
  ev('milad', I, 'spiritual', hj(3, 12), 'Eid Milad-un-Nabi', 'Mercy to the worlds', 'Peace and blessings upon him', { urdu: ['عید میلاد النبی مبارک', 'رحمت للعالمین', 'صلی اللہ علیہ وسلم'], variants: 2 }),
  ev('white-days', I, 'spiritual', { hijriDay: 13 }, 'Ayyam al-Beed', 'Fasting the white days', 'May Allah accept', { urdu: ['ایامِ بیض', '13، 14، 15 تاریخ کے روزے', 'اللہ قبول فرمائے'], sub: '13–15 OF EVERY HIJRI MONTH' }),
  ev('jumuah', I, 'spiritual', { weekly: 5 }, "Jumu'ah Mubarak", 'Send blessings upon the Prophet', "Jumu'ah Mubarak", { urdu: ['جمعہ مبارک', 'درود شریف کی کثرت کریں', 'جمعہ مبارک'], sub: 'EVERY FRIDAY', variants: 3 }),
];

/* ------------------------------------------------------------------ dates */

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const HIJRI_MONTHS = ['MUHARRAM', 'SAFAR', "RABI' AL-AWWAL", "RABI' AL-THANI", 'JUMADA AL-ULA', 'JUMADA AL-THANIYA', 'RAJAB', "SHA'BAN", 'RAMADAN', 'SHAWWAL', "DHUL QA'DAH", 'DHUL HIJJAH'];

/** The date line on the template ("14 AUGUST", "27 RAJAB"). */
export function whenLabel(e: CalendarEvent): string {
  if (e.sub) return e.sub;
  const w = e.when;
  if ('md' in w) return `${w.md[1]} ${MONTHS[w.md[0] - 1]}`;
  if ('hijri' in w) return `${w.hijri[1]} ${HIJRI_MONTHS[w.hijri[0] - 1]}`;
  if ('lastDay' in w) return `LAST DAY OF ${MONTHS[w.lastDay - 1]}`;
  return '';
}

// Tabular Islamic calendar (civil epoch, 16 July 622). Same as fourmilab's calendar converter.
const ISLAMIC_EPOCH = 1948439.5;
const islamicToJd = (y: number, m: number, d: number) => d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + ISLAMIC_EPOCH - 1;
function jdToIslamic(jd: number): [number, number, number] {
  const j = Math.floor(jd) + 0.5;
  const y = Math.floor((30 * (j - ISLAMIC_EPOCH) + 10646) / 10631);
  const m = Math.min(12, Math.ceil((j - (29 + islamicToJd(y, 1, 1))) / 29.5) + 1);
  const d = j - islamicToJd(y, m, 1) + 1;
  return [y, m, d];
}
// Local calendar day <-> Julian day (noon-free: dates at local midnight, counted in whole days).
const dayToJd = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000 + 2440587.5;
const jdToDay = (jd: number) => {
  const u = new Date((jd - 2440587.5) * 86400000);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

function nthWeekday(year: number, month: number, weekday: number, n: number) {
  const first = new Date(year, month - 1, 1);
  return new Date(year, month - 1, 1 + ((weekday - first.getDay() + 7) % 7) + (n - 1) * 7);
}
function lastWeekday(year: number, month: number, weekday: number) {
  const last = new Date(year, month, 0);
  return new Date(year, month - 1, last.getDate() - ((last.getDay() - weekday + 7) % 7));
}

function inYear(w: When, year: number): Date | null {
  if ('md' in w) return new Date(year, w.md[0] - 1, w.md[1]);
  if ('nth' in w) { const d = nthWeekday(year, w.nth[0], w.nth[1], w.nth[2]); d.setDate(d.getDate() + (w.offset ?? 0)); return d; }
  if ('last' in w) return lastWeekday(year, w.last[0], w.last[1]);
  if ('lastDay' in w) return new Date(year, w.lastDay, 0);
  return null;
}

/** Next date the event happens (today counts). */
export function nextDate(e: CalendarEvent, from = new Date()): Date {
  const today = startOfDay(from);
  const w = e.when;
  if ('weekly' in w) { const d = new Date(today); d.setDate(d.getDate() + ((w.weekly - d.getDay() + 7) % 7)); return d; }
  const jd = dayToJd(today);
  if ('hijri' in w || 'hijriDay' in w) {
    const [hy, hm] = jdToIslamic(jd);
    // Try this Hijri month / year, then the next one.
    const candidates = 'hijri' in w
      ? [islamicToJd(hy, w.hijri[0], w.hijri[1]), islamicToJd(hy + 1, w.hijri[0], w.hijri[1])]
      : [islamicToJd(hy, hm, w.hijriDay), hm === 12 ? islamicToJd(hy + 1, 1, w.hijriDay) : islamicToJd(hy, hm + 1, w.hijriDay)];
    return jdToDay(candidates.find((c) => c >= jd) ?? candidates[candidates.length - 1]);
  }
  const thisYear = inYear(w, today.getFullYear())!;
  return thisYear >= today ? thisYear : inYear(w, today.getFullYear() + 1)!;
}

/** Hijri dates are estimates (moon sighting). */
export const isApproximate = (e: CalendarEvent) => 'hijri' in e.when || 'hijriDay' in e.when;
