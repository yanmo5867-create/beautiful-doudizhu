/**
 * 最美的遇见斗地主 - AI 策略模块
 * 叫地主评估、自由出牌、跟牌决策、炸弹判断
 */

// Node.js 环境下导入引擎
if (typeof require !== 'undefined' && typeof window === 'undefined') {
  const engine = require('./engine.js');
  var countRanks = engine.countRanks;
  var analyzeCombo = engine.analyzeCombo;
  var canBeat = engine.canBeat;
  var getAllValidCombos = engine.getAllValidCombos;
  var getBeatingCombos = engine.getBeatingCombos;
  var COMBO_TYPE = engine.COMBO_TYPE;
  var RANK_LABELS = engine.RANK_LABELS;
}

// ========== 手牌强度评估（叫地主用） ==========
function evaluateHandStrength(hand) {
  let score = 0;
  const counts = countRanks(hand);
  const ranks = [...counts.keys()].sort((a, b) => a - b);
  
  // 王炸
  const hasSmallJoker = hand.some(c => c.rank === 16);
  const hasBigJoker = hand.some(c => c.rank === 17);
  if (hasSmallJoker && hasBigJoker) score += 10;
  else if (hasBigJoker) score += 6;
  else if (hasSmallJoker) score += 4;
  
  // 2 的数量（大牌）
  const twos = counts.get(15) || 0;
  score += twos * 3;
  
  // A 的数量
  const aces = counts.get(14) || 0;
  score += aces * 2.5;
  
  // K 的数量
  const kings = counts.get(13) || 0;
  score += kings * 1.5;
  
  // 炸弹
  for (const [r, c] of counts) {
    if (c === 4) score += 8;
  }
  
  // 三条
  for (const [r, c] of counts) {
    if (c === 3 && r < 15) score += 2;
  }
  
  // 对子数量（有对子说明牌型整齐）
  let pairCount = 0;
  for (const [r, c] of counts) {
    if (c === 2) pairCount++;
  }
  score += pairCount * 0.5;
  
  // 顺子潜力（连续牌多加分）
  let consecutive = 1;
  let maxConsecutive = 1;
  for (let i = 1; i < ranks.length; i++) {
    if (ranks[i] === ranks[i - 1] + 1 && ranks[i] <= 14) {
      consecutive++;
      maxConsecutive = Math.max(maxConsecutive, consecutive);
    } else {
      consecutive = 1;
    }
  }
  if (maxConsecutive >= 5) score += 3;
  else if (maxConsecutive >= 4) score += 1.5;
  else if (maxConsecutive >= 3) score += 0.8;
  
  return score;
}

// ========== AI 叫地主决策 ==========
function aiDecideBid(hand, difficulty, currentHighestBid) {
  const strength = evaluateHandStrength(hand);
  
  // 根据难度调整叫分阈值
  let thresholds;
  switch (difficulty) {
    case 'easy':    thresholds = { bid1: 8,  bid2: 14, bid3: 20 }; break;
    case 'normal':  thresholds = { bid1: 6,  bid2: 11, bid3: 17 }; break;
    case 'hard':   thresholds = { bid1: 4,  bid2: 9,  bid3: 14 }; break;
    case 'expert':  thresholds = { bid1: 3,  bid2: 7,  bid3: 12 }; break;
    default:        thresholds = { bid1: 6,  bid2: 11, bid3: 17 };
  }
  
  let decision = 0;
  if (strength >= thresholds.bid3) decision = 3;
  else if (strength >= thresholds.bid2) decision = 2;
  else if (strength >= thresholds.bid1) decision = 1;
  else decision = 0;
  
  // 不能超过当前最高分
  if (decision <= currentHighestBid) decision = 0;
  
  return decision;
}

// ========== 构建 AI 上下文 ==========
function buildAIContext(game, playerIndex, isLandlord) {
  return {
    playerIndex,
    isLandlord,
    landlordIndex: game.landlordIndex,
    role: isLandlord ? 'landlord' : 'farmer',
    handCount: game.hands[playerIndex].length,
    opponentCounts: game.hands.map((h, i) => i !== playerIndex ? h.length : 0),
    lastCombo: game.lastCombo,
    lastPlayerIndex: game.lastPlayerIndex,
    bombCount: game.bombCount,
    multiplier: game.multiplier,
    passCount: game.passCount
  };
}

// ========== AI 自由出牌（领出） ==========
function aiLead(hand, difficulty, ctx) {
  const counts = countRanks(hand);
  const ranks = [...counts.keys()].sort((a, b) => a - b);
  
  // 只剩1-2张，直接出能出的最大牌
  if (hand.length <= 2) {
    // 王炸
    const sj = hand.find(c => c.rank === 16);
    const bj = hand.find(c => c.rank === 17);
    if (sj && bj) return [sj, bj];
    // 炸弹
    for (const [r, c] of counts) {
      if (c === 4) return hand.filter(c => c.rank === r);
    }
    // 单张从大到小
    return [hand[hand.length - 1]];
  }
  
  // 地主策略：快速减少手数，出组合牌
  // 农民策略：如果队友在场且手数多，也出组合牌
  const isLandlord = ctx.isLandlord;
  
  // 优先出三带、飞机等组合牌减少手数
  // 1. 找三带一（优先带最小的单牌）
  for (let i = ranks.length - 1; i >= 0; i--) {
    const r = ranks[i];
    if (counts.get(r) === 3 && r < 15) {
      const tripleCards = hand.filter(c => c.rank === r).slice(0, 3);
      // 找最小单牌带出
      const singleRank = ranks.find(r2 => r2 !== r && counts.get(r2) === 1);
      if (singleRank !== undefined) {
        const singleCard = hand.find(c => c.rank === singleRank);
        return [...tripleCards, singleCard];
      }
      // 如果没有单张，拆一个对子
      const pairRank = ranks.find(r2 => r2 !== r && counts.get(r2) === 2);
      if (pairRank !== undefined) {
        const pairCard = hand.find(c => c.rank === pairRank);
        return [...tripleCards, pairCard];
      }
    }
  }
  
  // 2. 找对子出（从大往小）
  for (let i = ranks.length - 1; i >= 0; i--) {
    const r = ranks[i];
    if (counts.get(r) === 2 && r < 15) {
      // 如果是小对子且手牌多，优先出小的对子
      if (r >= 10 || hand.length <= 8) {
        return hand.filter(c => c.rank === r).slice(0, 2);
      }
    }
  }
  
  // 3. 出顺子（5张，从大往小）
  for (let len = 5; len <= 8; len++) {
    for (let end = 14; end >= 3 + len - 1; end--) {
      let valid = true;
      const straightCards = [];
      for (let i = 0; i < len; i++) {
        const r = end - len + 1 + i;
        if (!counts.has(r) || counts.get(r) < 1) { valid = false; break; }
        const card = hand.find(c => c.rank === r);
        if (card) straightCards.push(card);
      }
      if (valid && straightCards.length === len) {
        // 确保拆顺子不会破坏更重要的牌型
        return straightCards;
      }
    }
  }
  
  // 4. 出连对
  for (let len = 3; len <= 4; len++) {
    for (let end = 14; end >= 3 + len - 1; end--) {
      let valid = true;
      const pairStraightCards = [];
      for (let i = 0; i < len; i++) {
        const r = end - len + 1 + i;
        if (!counts.has(r) || counts.get(r) < 2) { valid = false; break; }
        const cards = hand.filter(c => c.rank === r).slice(0, 2);
        pairStraightCards.push(...cards);
      }
      if (valid && pairStraightCards.length === len * 2) {
        return pairStraightCards;
      }
    }
  }
  
  // 5. 出单张（从最小开始，留大牌压人）
  const singleRanks = ranks.filter(r => counts.get(r) === 1);
  if (singleRanks.length > 0) {
    const minSingle = singleRanks[0];
    // 不出3以下的极小牌（留着可能没用），出最小的
    const card = hand.find(c => c.rank === minSingle);
    return [card];
  }
  
  // 6. 拆对子出单张（出对子中较小的）
  const pairRanks = ranks.filter(r => counts.get(r) === 2).sort((a, b) => a - b);
  if (pairRanks.length > 0 && pairRanks[0] < 10) {
    const card = hand.find(c => c.rank === pairRanks[0]);
    return [card];
  }
  
  // 7. 兜底：出最小的牌
  return [hand[0]];
}

// ========== AI 跟牌决策 ==========
function aiFollow(hand, targetCombo, difficulty, ctx) {
  if (!targetCombo) return aiLead(hand, difficulty, ctx);
  
  const beats = getBeatingCombos(hand, targetCombo);
  if (beats.length === 0) return null; // 要不起
  
  const counts = countRanks(hand);
  const isLandlord = ctx.isLandlord;
  
  // 判断是否需要全力压制
  // 如果对手只剩1-2张牌，必须压
  const opponentLeft = ctx.opponentCounts.filter(c => c > 0);
  const minOpponentCards = Math.min(...opponentLeft);
  const mustBeat = minOpponentCards <= 2;
  
  // 炸弹使用策略
  const bombs = beats.filter(b => {
    const a = analyzeCombo(b);
    return a && a.type === COMBO_TYPE.BOMB;
  });
  const rocket = beats.filter(b => {
    const a = analyzeCombo(b);
    return a && a.type === COMBO_TYPE.ROCKET;
  });
  
  // 非炸弹的普通压牌
  const normalBeats = beats.filter(b => {
    const a = analyzeCombo(b);
    return a && a.type !== COMBO_TYPE.BOMB && a.type !== COMBO_TYPE.ROCKET;
  });
  
  // 如果必须压且普通牌压不了，用炸弹
  if (mustBeat && normalBeats.length === 0) {
    if (rocket.length > 0) return rocket[0];
    if (bombs.length > 0) {
      // 选最小的炸弹
      return bombs.sort((a, b) => a[0].rank - b[0].rank)[0];
    }
    return null;
  }
  
  // 正常情况：选刚好能压的最小牌
  if (normalBeats.length > 0) {
    // 按牌力从小到大选（刚好压过就行）
    normalBeats.sort((a, b) => {
      const aa = analyzeCombo(a);
      const bb = analyzeCombo(b);
      return aa.mainRank - bb.mainRank;
    });
    
    // 地主策略：如果牌权重要，全力压
    if (isLandlord && targetCombo.mainRank >= 14) {
      return normalBeats[0];
    }
    
    // 农民策略：如果是队友出的大牌，让过
    // （简化：如果上家是另一个农民且出了大牌，大概率让过）
    if (!isLandlord && ctx.lastPlayerIndex !== -1) {
      const teammateIndex = (ctx.playerIndex + 1) % 3;
      if (ctx.lastPlayerIndex === teammateIndex && targetCombo.mainRank >= 13) {
        return null; // 让队友继续
      }
    }
    
    return normalBeats[0];
  }
  
  // 普通牌压不了，考虑是否用炸弹
  // 困难以上难度且倍率不高时用炸弹
  if (bombs.length > 0 && ctx.multiplier <= 4 && difficulty !== 'easy') {
    return bombs.sort((a, b) => a[0].rank - b[0].rank)[0];
  }
  if (rocket.length > 0 && ctx.multiplier <= 2) {
    return rocket[0];
  }
  
  return null; // 要不起，过牌
}

// ========== AI 决策入口（综合） ==========
function aiThink(game, playerIndex, difficulty) {
  const hand = game.hands[playerIndex];
  const isLandlord = (playerIndex === game.landlordIndex);
  const ctx = buildAIContext(game, playerIndex, isLandlord);
  
  // 自由出牌
  if (game.lastPlayerIndex === -1 || game.lastPlayerIndex === playerIndex) {
    const cards = aiLead(hand, difficulty, ctx);
    return { action: 'play', cards };
  }
  
  // 跟牌
  const cards = aiFollow(hand, game.lastCombo, difficulty, ctx);
  if (cards && cards.length > 0) {
    return { action: 'play', cards };
  }
  return { action: 'pass' };
}

// ========== 导出 ==========
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    aiDecideBid, aiLead, aiFollow, aiThink,
    evaluateHandStrength, buildAIContext
  };
}
