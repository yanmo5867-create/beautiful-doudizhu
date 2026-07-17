/**
 * 最美的遇见斗地主 - 记牌器
 * 统计场上剩余未出现的牌，辅助玩家决策
 */

// Node.js 环境下导入引擎
if (typeof require !== 'undefined' && typeof window === 'undefined') {
  const engine = require('./engine.js');
  var RANK_LABELS = engine.RANK_LABELS;
}

class CardCounter {
  constructor() {
    this.reset();
  }
  
  reset() {
    // 记录每种牌还剩几张（初始4张，王各1张）
    this.remaining = new Map();
    for (let r = 3; r <= 15; r++) this.remaining.set(r, 4);
    this.remaining.set(16, 1); // 小王
    this.remaining.set(17, 1); // 大王
    
    // 记录已出过的牌
    this.playedCards = [];
    
    // 记录每个玩家出过的牌
    this.playerPlays = [[], [], []];
  }
  
  // 记录一次出牌
  recordPlay(playerIndex, cards) {
    for (const card of cards) {
      const r = card.rank;
      const current = this.remaining.get(r) || 0;
      this.remaining.set(r, Math.max(0, current - 1));
    }
    this.playedCards.push(...cards);
    this.playerPlays[playerIndex].push(...cards);
  }
  
  // 获取某张牌剩余数量
  getRemaining(rank) {
    return this.remaining.get(rank) || 0;
  }
  
  // 获取所有剩余牌总数
  getTotalRemaining() {
    let total = 0;
    for (const v of this.remaining.values()) total += v;
    return total;
  }
  
  // 获取还没出现的大牌（用于危险提示）
  getMissingBigCards() {
    const big = [];
    const labels = { 14: 'A', 15: '2', 16: '小王', 17: '大王' };
    for (const r of [17, 16, 15, 14, 13]) {
      const rem = this.remaining.get(r) || 0;
      if (rem > 0) big.push({ rank: r, label: labels[r] || r, count: rem });
    }
    return big;
  }
  
  // 判断某张牌是否"安全"（不会被人压）
  isSafe(rank) {
    return (this.remaining.get(rank) || 0) === 0;
  }
  
  // 获取还剩哪些炸弹可能
  getPossibleBombs() {
    const bombs = [];
    for (let r = 3; r <= 15; r++) {
      const rem = this.remaining.get(r) || 0;
      if (rem === 4) bombs.push({ rank: r, label: RANK_LABELS[r] || r });
    }
    return bombs;
  }
  
  // 生成记牌器UI数据
  getCounterData() {
    const data = [];
    // 从大到小排列
    for (let r = 17; r >= 3; r--) {
      const rem = this.remaining.get(r) || 0;
      if (rem > 0) {
        data.push({
          rank: r,
          label: RANK_LABELS[r] || r,
          remaining: rem,
          isJoker: r >= 16,
          isBig: r >= 14
        });
      }
    }
    return data;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CardCounter };
}
