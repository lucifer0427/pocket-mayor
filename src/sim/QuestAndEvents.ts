import type { CityGrid } from './CityGrid';
import type { CityEvent, CityStats, QuestProgress, StickerId, StickerMeta } from './types';

export const STICKER_LIST: StickerMeta[] = [
  {
    id: 'first_builder',
    emoji: '🧱',
    title: '小小建築師',
    description: '讓小鎮住滿 30 位快樂市民',
  },
  {
    id: 'bridge_master',
    emoji: '🌉',
    title: '造橋大師',
    description: '在河流上蓋出第一座橋樑',
  },
  {
    id: 'green_hero',
    emoji: '☀️',
    title: '綠能小尖兵',
    description: '建造太陽能電廠，守護乾淨天空',
  },
  {
    id: 'park_lover',
    emoji: '🌳',
    title: '公園設計師',
    description: '在城鎮裡打造至少 3 座小公園',
  },
  {
    id: 'care_mayor',
    emoji: '🏥',
    title: '愛心好市長',
    description: '同時擁有小診所、學校與消防警局',
  },
  {
    id: 'skyscraper',
    emoji: '🏙️',
    title: '摩天大樓夢',
    description: '培育出第一棟 Lv.3 頂級大樓',
  },
  {
    id: 'ferris_night',
    emoji: '🎡',
    title: '遊樂園明星',
    description: '建造夢幻地標「七彩摩天輪」',
  },
  {
    id: 'happy_town',
    emoji: '🥰',
    title: '幸福滿分王',
    description: '人口超過 80 人且開心度達 85% 以上',
  },
];

interface QuestDefinition {
  id: string;
  emoji: string;
  title: string;
  description: string;
  reward: number;
  target: number;
  measure: (grid: CityGrid, stats: CityStats) => number;
}

export const QUEST_DEFINITIONS: QuestDefinition[] = [
  {
    id: 'q_pop_40',
    emoji: '🏠',
    title: '歡迎新鄰居',
    description: '鋪設道路並規劃住宅區，讓人口達到 40 人',
    reward: 200,
    target: 40,
    measure: (_g, s) => s.population,
  },
  {
    id: 'q_park_2',
    emoji: '🌳',
    title: '綠意小鎮',
    description: '建造 2 座小公園，讓大家有地方玩耍',
    reward: 200,
    target: 2,
    measure: (g) => g.tiles.filter((t) => t.zone === 'park').length,
  },
  {
    id: 'q_bridge_1',
    emoji: '🌉',
    title: '跨越河流',
    description: '用「道路/橋」工具在河面上架設 1 座橋樑',
    reward: 260,
    target: 1,
    measure: (g) => g.tiles.filter((t) => t.zone === 'road' && t.terrain === 'water').length,
  },
  {
    id: 'q_services',
    emoji: '🏫',
    title: '貼心公共服務',
    description: '建造診所、快樂學校或消防警局共 2 座',
    reward: 350,
    target: 2,
    measure: (g) =>
      g.tiles.filter(
        (t) => t.zone === 'clinic' || t.zone === 'school' || t.zone === 'safety_station',
      ).length,
  },
  {
    id: 'q_lv3',
    emoji: '🏙️',
    title: '第一棟大高樓',
    description: '讓服務與水電都充足，升級出 1 棟 Lv.3 大樓',
    reward: 400,
    target: 1,
    measure: (g) => g.tiles.filter((t) => t.level >= 3).length,
  },
  {
    id: 'q_ferris',
    emoji: '🎡',
    title: '夢想摩天輪',
    description: '建造地標「摩天輪」，打造最歡樂的黏土樂園！',
    reward: 600,
    target: 1,
    measure: (g) => g.tiles.filter((t) => t.zone === 'ferris_wheel').length,
  },
];

export const FUN_EVENTS: CityEvent[] = [
  {
    id: 'evt_circus',
    emoji: '🎪',
    title: '快樂馬戲團來囉！',
    description: '馬戲團想在小鎮廣場表演，小朋友們都超期待！你要贊助場地嗎？',
    choices: [
      {
        label: '贊助場地 (-$100，開心度 +14%)',
        cost: 100,
        fundsDelta: -100,
        approvalBonus: 14,
        resultToast: '🎪 馬戲團表演大成功！市民開心度上升！',
      },
      {
        label: '先存錢，下次再邀請 (+$40 攤位費)',
        cost: 0,
        fundsDelta: 40,
        approvalBonus: -2,
        resultToast: '💰 省下了經費，還收到一點點場地租借費。',
      },
    ],
  },
  {
    id: 'evt_sunny',
    emoji: '☀️',
    title: '超級大晴天！',
    description: '這週陽光好溫暖，小鎮舉辦了戶外野餐日與太陽能發電大賽！',
    choices: [
      {
        label: '發送免費冰淇淋 (-$60，開心度 +12%)',
        cost: 60,
        fundsDelta: -60,
        approvalBonus: 12,
        resultToast: '🍦 大家吃著冰淇淋好開心！',
      },
      {
        label: '把多餘的電賣給鄰鎮 (+$180)',
        cost: 0,
        fundsDelta: 180,
        approvalBonus: 2,
        resultToast: '⚡ 成功賣出潔淨電力，賺進 $180！',
      },
    ],
  },
  {
    id: 'evt_ducks',
    emoji: '🦆',
    title: '河邊來了小鴨家族！',
    description: '一群圓滾滾的黏土小鴨游進了小鎮河流，大家想幫牠們做可愛木牌！',
    choices: [
      {
        label: '建造賞鴨小棧道 (-$80，開心度 +10%)',
        cost: 80,
        fundsDelta: -80,
        approvalBonus: 10,
        resultToast: '🦆 小鴨成為小鎮大明星，大家超愛來河邊散步！',
      },
      {
        label: '請志工小朋友一起畫海報 (+$60 觀光收入)',
        cost: 0,
        fundsDelta: 60,
        approvalBonus: 5,
        resultToast: '🎨 小朋友畫的海報超可愛，吸引好多遊客！',
      },
    ],
  },
  {
    id: 'evt_science',
    emoji: '🔬',
    title: '小小科學展覽會',
    description: '學校的小朋友發明了環保小車車，想舉辦一場科學博覽會！',
    choices: [
      {
        label: '全額補助材料費 (-$120，開心度 +15%)',
        cost: 120,
        fundsDelta: -120,
        approvalBonus: 15,
        resultToast: '🏆 科學展圓滿成功，小鎮榮登兒童日報頭條！',
      },
      {
        label: '賣門票支持活動 (+$150)',
        cost: 0,
        fundsDelta: 150,
        approvalBonus: 3,
        resultToast: '🎟️ 門票全數賣光，市政金庫增加了 $150！',
      },
    ],
  },
  {
    id: 'evt_fireworks',
    emoji: '🎆',
    title: '星空煙火晚會',
    description: '今晚天氣超晴朗，市民們提議在河岸施放環保無煙煙火！',
    choices: [
      {
        label: '施放盛大煙火 (-$140，開心度 +18%)',
        cost: 140,
        fundsDelta: -140,
        approvalBonus: 18,
        resultToast: '🎆 滿天七彩煙火太美了，大家歡呼不停！',
      },
      {
        label: '改辦溫馨燭光音樂會 (+$50 募款)',
        cost: 0,
        fundsDelta: 50,
        approvalBonus: 6,
        resultToast: '🎶 溫馨的音樂會讓夜晚好療癒！',
      },
    ],
  },
];

export function evaluateQuests(
  grid: CityGrid,
  stats: CityStats,
  completedIds: Set<string>,
): QuestProgress[] {
  return QUEST_DEFINITIONS.map((q) => {
    const current = q.measure(grid, stats);
    const completed = completedIds.has(q.id);
    return {
      id: q.id,
      emoji: q.emoji,
      title: q.title,
      description: q.description,
      reward: q.reward,
      current: Math.min(q.target, current),
      target: q.target,
      completed,
    };
  });
}

export function evaluateStickers(grid: CityGrid, stats: CityStats): StickerId[] {
  const earned: StickerId[] = [];
  if (stats.population >= 30) earned.push('first_builder');
  if (grid.tiles.some((t) => t.zone === 'road' && t.terrain === 'water')) earned.push('bridge_master');
  if (grid.tiles.some((t) => t.zone === 'solar_plant')) earned.push('green_hero');
  if (grid.tiles.filter((t) => t.zone === 'park').length >= 3) earned.push('park_lover');
  if (
    grid.tiles.some((t) => t.zone === 'clinic') &&
    grid.tiles.some((t) => t.zone === 'school') &&
    grid.tiles.some((t) => t.zone === 'safety_station')
  ) {
    earned.push('care_mayor');
  }
  if (grid.tiles.some((t) => t.level >= 3)) earned.push('skyscraper');
  if (grid.tiles.some((t) => t.zone === 'ferris_wheel')) earned.push('ferris_night');
  if (stats.population >= 80 && stats.approval >= 85) earned.push('happy_town');
  return earned;
}
