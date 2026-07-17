/**
 * 最美的遇见斗地主 - 核心引擎
 * 牌组构建、洗牌、牌型识别、大小比较
 */

// ========== 牌的定义 ==========
const SUITS = ['♠', '♥', '♣', '♦'];
const SUIT_NAMES = { '♠': 'spade', '♥': 'heart', '♣': 'club', '♦': 'diamond' };
const SUIT_COLORS = { '♠': 'black', '♣': 'black', '♥': 'red', '♦': 'red' };
const RANK_LABELS = {
  3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
  10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2',
  16: '小王', 17: '大王'
};

// 牌型常量
const COMBO_TYPE = {
  SINGLE: 'single',         // 单张
  PAIR: 'pair',             // 对子
  TRIPLE: 'triple',         // 三张
  TRIPLE_WITH_SINGLE: 'triple_single',   // 三带一
  TRIPLE_WITH_PAIR: 'triple_pair',       // 三带二
  STRAIGHT: 'straight',     // 顺子（5+ 连续单张）
  PAIR_STRAIGHT: 'pair_straight',        // 连对（3+ 连续对子）
  TRIPLE_STRAIGHT: 'triple_straight',    // 飞机（2+ 连续三张）
  PLANE_WITH_SINGLES: 'plane_singles',   // 飞机带单翼
  PLANE_WITH_PAIRS: 'plane_pairs',       // 飞机带对翼
  FOUR_WITH_TWO: 'four_two',             // 四带二（单）
  FOUR_WITH_TWO_PAIRS: 'four_two_pairs', // 四带二（对）
  BOMB: 'bomb',             // 炸弹（四张相同）
  ROCKET: 'rocket'           // 王炸
};

// ========== 牌组构建 ==========
function buildDeck() {
  const deck = [];
  let id = 0;
  // 普通牌 3~2 (rank 3~15), 四种花色
  for (let rank = 3; rank <= 15; rank++) {
    for (const suit of SUITS) {
      deck.push({
        id: id++,
        rank: rank,
        suit: suit,
        label: RANK_LABELS[rank],
        color: SUIT_COLORS[suit],
        isJoker: false
      });
    }
  }
  // 小王 rank=16
  deck.push({ id: id++, rank: 16, suit: 'joker_s', label: '小王', color: 'black', isJoker: true });
  // 大王 rank=17
  deck.push({ id: id++, rank: 17, suit: 'joker_b', label: '大王', color: 'red', isJoker: true });
  return deck;
}

// ========== 洗牌（Fisher-Yates） ==========
function shuffleDeck(deck) {
  const arr = deck.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ========== 发牌 ==========
function dealCards(deck) {
  const shuffled = shuffleDeck(deck);
  return {
    hands: [
      shuffled.slice(0, 17),   // 玩家0（玩家）
      shuffled.slice(17, 34),  // 玩家1（AI左）
      shuffled.slice(34, 51)   // 玩家2（AI右）
    ],
    bottomCards: shuffled.slice(51, 54) // 底牌
  };
}

// ========== 排序手牌 ==========
function sortHand(cards) {
  const suitOrder = { '♠': 0, '♥': 1, '♣': 2, '♦': 3, 'joker_s': 4, 'joker_b': 5 };
  return cards.slice().sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return suitOrder[a.suit] - suitOrder[b.suit];
  });
}

// ========== 统计点数 ==========
function countRanks(cards) {
  const counts = new Map();
  for (const card of cards) {
    counts.set(card.rank, (counts.get(card.rank) || 0) + 1);
  }
  return counts;
}

// ========== 牌型识别 ==========
function analyzeCombo(cards) {
  if (!cards || cards.length === 0) return null;
  
  const n = cards.length;
  const counts = countRanks(cards);
  const rankList = [...counts.keys()].sort((a, b) => a - b);
  const countList = [...counts.values()].sort((a, b) => b - a);
  
  // 王炸
  if (n === 2 && cards.some(c => c.rank === 16) && cards.some(c => c.rank === 17)) {
    return { type: COMBO_TYPE.ROCKET, mainRank: 17, length: 2, cards: cards.slice() };
  }
  
  // 炸弹
  if (n === 4 && countList[0] === 4) {
    return { type: COMBO_TYPE.BOMB, mainRank: rankList[0], length: 4, cards: cards.slice() };
  }
  
  // 单张
  if (n === 1) {
    return { type: COMBO_TYPE.SINGLE, mainRank: cards[0].rank, length: 1, cards: cards.slice() };
  }
  
  // 对子
  if (n === 2 && countList[0] === 2) {
    return { type: COMBO_TYPE.PAIR, mainRank: rankList[0], length: 2, cards: cards.slice() };
  }
  
  // 三张
  if (n === 3 && countList[0] === 3) {
    return { type: COMBO_TYPE.TRIPLE, mainRank: rankList[0], length: 3, cards: cards.slice() };
  }
  
  // 三带一
  if (n === 4 && countList[0] === 3 && countList[1] === 1) {
    const tripleRank = rankList.find(r => counts.get(r) === 3);
    return { type: COMBO_TYPE.TRIPLE_WITH_SINGLE, mainRank: tripleRank, length: 4, cards: cards.slice() };
  }
  
  // 三带二
  if (n === 5 && countList[0] === 3 && countList[1] === 2) {
    const tripleRank = rankList.find(r => counts.get(r) === 3);
    return { type: COMBO_TYPE.TRIPLE_WITH_PAIR, mainRank: tripleRank, length: 5, cards: cards.slice() };
  }
  
  // 顺子（5+ 连续单张，不含2和王）
  if (n >= 5 && countList.every(c => c === 1)) {
    let isStraight = true;
    for (let i = 1; i < rankList.length; i++) {
      if (rankList[i] !== rankList[i - 1] + 1) { isStraight = false; break; }
    }
    // 顺子不能包含2(15)和王(16,17)
    if (isStraight && rankList[0] >= 3 && rankList[rankList.length - 1] <= 14) {
      return { type: COMBO_TYPE.STRAIGHT, mainRank: rankList[rankList.length - 1], length: n, cards: cards.slice() };
    }
  }
  
  // 连对（3+ 连续对子，不含2和王）
  if (n >= 6 && n % 2 === 0 && countList.every(c => c === 2)) {
    let isPairStraight = true;
    for (let i = 1; i < rankList.length; i++) {
      if (rankList[i] !== rankList[i - 1] + 1) { isPairStraight = false; break; }
    }
    if (isPairStraight && rankList[0] >= 3 && rankList[rankList.length - 1] <= 14) {
      return { type: COMBO_TYPE.PAIR_STRAIGHT, mainRank: rankList[rankList.length - 1], length: n / 2, cards: cards.slice() };
    }
  }
  
  // 飞机（2+ 连续三张，不含2和王）
  if (n >= 6 && n % 3 === 0 && countList.every(c => c === 3)) {
    let isTripleStraight = true;
    for (let i = 1; i < rankList.length; i++) {
      if (rankList[i] !== rankList[i - 1] + 1) { isTripleStraight = false; break; }
    }
    if (isTripleStraight && rankList[0] >= 3 && rankList[rankList.length - 1] <= 14) {
      return { type: COMBO_TYPE.TRIPLE_STRAIGHT, mainRank: rankList[rankList.length - 1], length: n / 3, cards: cards.slice() };
    }
  }
  
  // 飞机带单翼
  if (n >= 8 && n % 4 === 0) {
    const tripleRanks = rankList.filter(r => counts.get(r) === 3);
    const singleRanks = rankList.filter(r => counts.get(r) === 1);
    if (tripleRanks.length === singleRanks.length && tripleRanks.length >= 2) {
      let consecutive = true;
      for (let i = 1; i < tripleRanks.length; i++) {
        if (tripleRanks[i] !== tripleRanks[i - 1] + 1) { consecutive = false; break; }
      }
      if (consecutive && tripleRanks[0] >= 3 && tripleRanks[tripleRanks.length - 1] <= 14) {
        return { type: COMBO_TYPE.PLANE_WITH_SINGLES, mainRank: tripleRanks[tripleRanks.length - 1], length: tripleRanks.length, cards: cards.slice() };
      }
    }
  }
  
  // 飞机带对翼
  if (n >= 10 && n % 5 === 0) {
    const tripleRanks = rankList.filter(r => counts.get(r) === 3);
    const pairRanks = rankList.filter(r => counts.get(r) === 2);
    if (tripleRanks.length === pairRanks.length && tripleRanks.length >= 2) {
      let consecutive = true;
      for (let i = 1; i < tripleRanks.length; i++) {
        if (tripleRanks[i] !== tripleRanks[i - 1] + 1) { consecutive = false; break; }
      }
      if (consecutive && tripleRanks[0] >= 3 && tripleRanks[tripleRanks.length - 1] <= 14) {
        return { type: COMBO_TYPE.PLANE_WITH_PAIRS, mainRank: tripleRanks[tripleRanks.length - 1], length: tripleRanks.length, cards: cards.slice() };
      }
    }
  }
  
  // 四带二（单）
  if (n === 6 && countList[0] === 4 && countList.length === 3) {
    const fourRank = rankList.find(r => counts.get(r) === 4);
    return { type: COMBO_TYPE.FOUR_WITH_TWO, mainRank: fourRank, length: 6, cards: cards.slice() };
  }
  
  // 四带二（对）
  if (n === 8 && countList[0] === 4 && countList[1] === 2 && countList[2] === 2) {
    const fourRank = rankList.find(r => counts.get(r) === 4);
    return { type: COMBO_TYPE.FOUR_WITH_TWO_PAIRS, mainRank: fourRank, length: 8, cards: cards.slice() };
  }
  
  return null; // 非法牌型
}

// ========== 大小比较 ==========
function canBeat(newCombo, oldCombo) {
  if (!newCombo) return false;
  
  // 王炸最大
  if (newCombo.type === COMBO_TYPE.ROCKET) return true;
  
  // 对方是王炸，不能压
  if (oldCombo && oldCombo.type === COMBO_TYPE.ROCKET) return false;
  
  // 炸弹可以压非炸弹非王炸
  if (newCombo.type === COMBO_TYPE.BOMB) {
    if (!oldCombo || oldCombo.type !== COMBO_TYPE.BOMB) return true;
    return newCombo.mainRank > oldCombo.mainRank;
  }
  
  // 对方是炸弹，非炸弹压不了
  if (oldCombo && oldCombo.type === COMBO_TYPE.BOMB) return false;
  
  // 同牌型比较
  if (!oldCombo) return true; // 自由出牌
  if (newCombo.type !== oldCombo.type) return false;
  if (newCombo.length !== oldCombo.length) return false;
  
  return newCombo.mainRank > oldCombo.mainRank;
}

// ========== 获取所有合法出牌（用于AI和提示） ==========
function getAllValidCombos(cards) {
  const results = [];
  const counts = countRanks(cards);
  const ranks = [...counts.keys()].sort((a, b) => a - b);
  
  // 单张
  for (const r of ranks) {
    const card = cards.find(c => c.rank === r);
    results.push([card]);
  }
  
  // 对子
  for (const r of ranks) {
    if (counts.get(r) >= 2) {
      const pairCards = cards.filter(c => c.rank === r).slice(0, 2);
      results.push(pairCards);
    }
  }
  
  // 三张
  for (const r of ranks) {
    if (counts.get(r) >= 3) {
      const tripleCards = cards.filter(c => c.rank === r).slice(0, 3);
      results.push(tripleCards);
    }
  }
  
  // 三带一
  for (const r of ranks) {
    if (counts.get(r) >= 3) {
      const tripleCards = cards.filter(c => c.rank === r).slice(0, 3);
      for (const r2 of ranks) {
        if (r2 !== r && counts.get(r2) >= 1) {
          const singleCard = cards.find(c => c.rank === r2);
          results.push([...tripleCards, singleCard]);
        }
      }
    }
  }
  
  // 三带二
  for (const r of ranks) {
    if (counts.get(r) >= 3) {
      const tripleCards = cards.filter(c => c.rank === r).slice(0, 3);
      for (const r2 of ranks) {
        if (r2 !== r && counts.get(r2) >= 2) {
          const pairCards = cards.filter(c => c.rank === r2).slice(0, 2);
          results.push([...tripleCards, ...pairCards]);
        }
      }
    }
  }
  
  // 顺子 (5-12张)
  for (let start = 3; start <= 10; start++) {
    for (let len = 5; len <= 12; len++) {
      let valid = true;
      const straightCards = [];
      for (let i = 0; i < len; i++) {
        const r = start + i;
        if (r > 14 || !counts.has(r)) { valid = false; break; }
        straightCards.push(cards.find(c => c.rank === r));
      }
      if (valid) results.push(straightCards);
    }
  }
  
  // 连对 (3-5个对子)
  for (let start = 3; start <= 12; start++) {
    for (let len = 3; len <= 5; len++) {
      let valid = true;
      const pairStraightCards = [];
      for (let i = 0; i < len; i++) {
        const r = start + i;
        if (r > 14 || counts.get(r) < 2) { valid = false; break; }
        pairStraightCards.push(...cards.filter(c => c.rank === r).slice(0, 2));
      }
      if (valid) results.push(pairStraightCards);
    }
  }
  
  // 飞机 (2-4组三张)
  for (let start = 3; start <= 13; start++) {
    for (let len = 2; len <= 4; len++) {
      let valid = true;
      const planeRanks = [];
      for (let i = 0; i < len; i++) {
        const r = start + i;
        if (r > 14 || counts.get(r) < 3) { valid = false; break; }
        planeRanks.push(r);
      }
      if (valid) {
        const planeCards = [];
        for (const r of planeRanks) {
          planeCards.push(...cards.filter(c => c.rank === r).slice(0, 3));
        }
        results.push(planeCards);
      }
    }
  }
  
  // 炸弹
  for (const r of ranks) {
    if (counts.get(r) === 4) {
      const bombCards = cards.filter(c => c.rank === r);
      results.push(bombCards);
    }
  }
  
  // 王炸
  const smallJoker = cards.find(c => c.rank === 16);
  const bigJoker = cards.find(c => c.rank === 17);
  if (smallJoker && bigJoker) {
    results.push([smallJoker, bigJoker]);
  }
  
  return results;
}

// ========== 获取能压过指定牌型的出牌 ==========
function getBeatingCombos(cards, targetCombo) {
  if (!targetCombo) return getAllValidCombos(cards);
  
  const all = getAllValidCombos(cards);
  return all.filter(combo => {
    const analyzed = analyzeCombo(combo);
    return canBeat(analyzed, targetCombo);
  });
}

// ========== 导出 ==========
const EngineModule = {
  buildDeck, shuffleDeck, dealCards, sortHand, analyzeCombo, canBeat,
  getAllValidCombos, getBeatingCombos, countRanks, COMBO_TYPE,
  RANK_LABELS, SUITS, SUIT_COLORS
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = EngineModule;
}

// 浏览器全局
if (typeof window !== 'undefined') {
  Object.assign(window, EngineModule);
}
