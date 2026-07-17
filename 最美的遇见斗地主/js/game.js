/**
 * 最美的遇见斗地主 - 游戏状态机
 * 管理发牌、叫地主/抢地主、出牌/过牌、回合流转、结算
 */

// Node.js 环境下导入引擎
if (typeof require !== 'undefined' && typeof window === 'undefined') {
  const engine = require('./engine.js');
  var buildDeck = engine.buildDeck;
  var shuffleDeck = engine.shuffleDeck;
  var dealCards = engine.dealCards;
  var sortHand = engine.sortHand;
  var analyzeCombo = engine.analyzeCombo;
  var canBeat = engine.canBeat;
  var getAllValidCombos = engine.getAllValidCombos;
  var getBeatingCombos = engine.getBeatingCombos;
  var countRanks = engine.countRanks;
  var COMBO_TYPE = engine.COMBO_TYPE;
}

class DouDiZhuGame extends EventTarget {
  constructor() {
    super();
    this.reset();
  }
  
  reset() {
    this.deck = buildDeck();
    this.hands = [[], [], []];
    this.bottomCards = [];
    this.landlordIndex = -1;
    this.currentPlayer = 0;
    this.lastPlayerIndex = -1;
    this.lastCombo = null;
    this.lastCards = [];
    this.phase = 'bidding'; // bidding | playing | ended
    this.bidScores = [0, 0, 0];
    this.highestBid = 0;
    this.highestBidder = -1;
    this.bidRound = 0;
    this.bombCount = 0;
    this.passCount = 0;
    this.multiplier = 1;
    this.gameLog = [];
    this.score = 0; // 当前局倍率
  }
  
  // ========== 发牌 ==========
  startNewGame() {
    this.reset();
    const dealt = dealCards(this.deck);
    this.hands[0] = sortHand(dealt.hands[0]);
    this.hands[1] = sortHand(dealt.hands[1]);
    this.hands[2] = sortHand(dealt.hands[2]);
    this.bottomCards = sortHand(dealt.bottomCards);
    this.currentPlayer = Math.floor(Math.random() * 3); // 随机先手叫地主
    
    this._emit('gameStart', {
      hands: this.hands.map(h => h.slice()),
      bottomCards: this.bottomCards.slice(),
      firstBidder: this.currentPlayer
    });
    
    this._emit('bidTurn', { playerIndex: this.currentPlayer, minBid: 1 });
    return this.currentPlayer;
  }
  
  // ========== 叫地主/抢地主 ==========
  placeBid(playerIndex, score) {
    if (this.phase !== 'bidding') return false;
    if (playerIndex !== this.currentPlayer) return false;
    if (score < 0 || score > 3) return false;
    if (score > 0 && score <= this.highestBid) return false;
    
    this.bidScores[playerIndex] = score;
    this._emit('bidPlaced', { playerIndex, score });
    
    if (score === 3) {
      // 直接叫到顶，确定地主
      this._confirmLandlord(playerIndex, 3);
      return true;
    }
    
    if (score > this.highestBid) {
      this.highestBid = score;
      this.highestBidder = playerIndex;
    }
    
    // 轮到下一位
    this.bidRound++;
    const nextPlayer = (playerIndex + 1) % 3;
    
    // 检查是否所有人都叫完了
    if (this.bidRound >= 3) {
      // 没人叫地主，重新发牌
      if (this.highestBidder === -1) {
        this._emit('bidRestart', {});
        setTimeout(() => this.startNewGame(), 1500);
        return true;
      }
      this._confirmLandlord(this.highestBidder, this.highestBid);
      return true;
    }
    
    this.currentPlayer = nextPlayer;
    this._emit('bidTurn', { playerIndex: nextPlayer, minBid: this.highestBid + 1 });
    return true;
  }
  
  _confirmLandlord(index, bidScore) {
    this.landlordIndex = index;
    this.phase = 'playing';
    this.multiplier = bidScore; // 初始倍率=叫分
    this.score = bidScore;
    
    // 地主拿底牌
    this.hands[index] = sortHand([...this.hands[index], ...this.bottomCards]);
    
    this._emit('landlordDecided', {
      landlordIndex: index,
      bidScore: bidScore,
      bottomCards: this.bottomCards.slice(),
      hands: this.hands.map(h => h.slice())
    });
    
    // 地主先出
    this.currentPlayer = index;
    this.lastPlayerIndex = -1;
    this.lastCombo = null;
    this.lastCards = [];
    
    this._emit('playTurn', { playerIndex: index, isFreeLead: true });
  }
  
  // ========== 出牌 ==========
  playCards(playerIndex, cardIds) {
    if (this.phase !== 'playing') return { success: false, reason: 'not_in_playing_phase' };
    if (playerIndex !== this.currentPlayer) return { success: false, reason: 'not_your_turn' };
    if (!cardIds || cardIds.length === 0) return { success: false, reason: 'empty_cards' };
    
    // 找到对应的牌对象
    const hand = this.hands[playerIndex];
    const cardsToPlay = cardIds.map(id => hand.find(c => c.id === id)).filter(Boolean);
    
    if (cardsToPlay.length !== cardIds.length) {
      return { success: false, reason: 'invalid_card_ids' };
    }
    
    // 分析牌型
    const combo = analyzeCombo(cardsToPlay);
    if (!combo) return { success: false, reason: 'invalid_combo' };
    
    // 检查是否合法（能否压过上家）
    const isFreeLead = (this.lastPlayerIndex === -1) || (this.lastPlayerIndex === playerIndex);
    if (!isFreeLead) {
      if (!canBeat(combo, this.lastCombo)) {
        return { success: false, reason: 'cannot_beat' };
      }
    }
    
    // 从手牌中移除
    for (const card of cardsToPlay) {
      const idx = this.hands[playerIndex].findIndex(c => c.id === card.id);
      if (idx >= 0) this.hands[playerIndex].splice(idx, 1);
    }
    
    // 更新状态
    this.lastPlayerIndex = playerIndex;
    this.lastCombo = combo;
    this.lastCards = cardsToPlay.slice();
    this.passCount = 0;
    
    // 炸弹/王炸加倍
    if (combo.type === COMBO_TYPE.BOMB) {
      this.bombCount++;
      this.multiplier *= 2;
      this.score *= 2;
      this._emit('bombPlayed', { playerIndex, combo });
    } else if (combo.type === COMBO_TYPE.ROCKET) {
      this.bombCount++;
      this.multiplier *= 2;
      this.score *= 2;
      this._emit('rocketPlayed', { playerIndex, combo });
    }
    
    this._emit('cardsPlayed', {
      playerIndex,
      cards: cardsToPlay.slice(),
      combo: combo,
      remainingCount: this.hands[playerIndex].length
    });
    
    // 检查是否出完
    if (this.hands[playerIndex].length === 0) {
      this._endGame(playerIndex);
      return { success: true, combo };
    }
    
    // 轮到下一位
    const nextPlayer = (playerIndex + 1) % 3;
    this.currentPlayer = nextPlayer;
    
    // 检查是否回到出牌方（其他人都要不起）
    const willBeFreeLead = (nextPlayer === this.lastPlayerIndex);
    
    setTimeout(() => {
      this._emit('playTurn', {
        playerIndex: nextPlayer,
        isFreeLead: willBeFreeLead
      });
      if (willBeFreeLead) {
        this.lastPlayerIndex = -1;
        this.lastCombo = null;
        this.lastCards = [];
      }
    }, 600);
    
    return { success: true, combo };
  }
  
  // ========== 过牌 ==========
  pass(playerIndex) {
    if (this.phase !== 'playing') return { success: false };
    if (playerIndex !== this.currentPlayer) return { success: false, reason: 'not_your_turn' };
    if (this.lastPlayerIndex === -1 || this.lastPlayerIndex === playerIndex) {
      return { success: false, reason: 'cannot_pass_on_free_lead' };
    }
    
    this.passCount++;
    this._emit('playerPassed', { playerIndex });
    
    const nextPlayer = (playerIndex + 1) % 3;
    this.currentPlayer = nextPlayer;
    
    const isFreeLead = (this.passCount >= 2) || (nextPlayer === this.lastPlayerIndex);
    
    setTimeout(() => {
      this._emit('playTurn', { playerIndex: nextPlayer, isFreeLead });
      if (isFreeLead) {
        this.lastPlayerIndex = -1;
        this.lastCombo = null;
        this.lastCards = [];
        this.passCount = 0;
      }
    }, 400);
    
    return { success: true };
  }
  
  // ========== 游戏结束 ==========
  _endGame(winnerIndex) {
    this.phase = 'ended';
    const isLandlordWin = (winnerIndex === this.landlordIndex);
    const baseScore = this.score;
    
    let landlordDelta, farmerDelta;
    if (isLandlordWin) {
      landlordDelta = baseScore * 2;
      farmerDelta = -baseScore;
    } else {
      landlordDelta = -baseScore * 2;
      farmerDelta = baseScore;
    }
    
    const settlements = [
      { playerIndex: 0, isLandlord: this.landlordIndex === 0, delta: this.landlordIndex === 0 ? landlordDelta : farmerDelta },
      { playerIndex: 1, isLandlord: this.landlordIndex === 1, delta: this.landlordIndex === 1 ? landlordDelta : farmerDelta },
      { playerIndex: 2, isLandlord: this.landlordIndex === 2, delta: this.landlordIndex === 2 ? landlordDelta : farmerDelta }
    ];
    
    this._emit('gameEnded', {
      winnerIndex,
      isLandlordWin,
      landlordIndex: this.landlordIndex,
      baseScore,
      multiplier: this.multiplier,
      bombCount: this.bombCount,
      settlements
    });
  }
  
  // ========== 事件工具 ==========
  _emit(eventName, detail) {
    this.dispatchEvent(new CustomEvent(eventName, { detail }));
  }
  
  on(eventName, handler) {
    this.addEventListener(eventName, handler);
  }
}

// ========== 导出 ==========
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DouDiZhuGame };
}
