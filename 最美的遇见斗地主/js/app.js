/**
 * 最美的遇见斗地主 - 主应用 / UI 层
 * 横屏适配、渲染、交互、AI驱动、计时器、记牌器、振动
 */

// ========== 全局状态 ==========
const state = {
  game: null,
  audio: audioManager,
  counter: null,
  difficulty: 'normal',
  difficultyConfig: {
    easy:   { label: '🌱 新手场',   minCoins: 0,    baseBet: 10,   aiLevel: 'easy' },
    normal: { label: '⭐ 普通场',   minCoins: 200,  baseBet: 50,   aiLevel: 'normal' },
    hard:   { label: '🔥 高手场',   minCoins: 500,  baseBet: 100,  aiLevel: 'hard' },
    expert: { label: '👑 大师场',   minCoins: 1000, baseBet: 200,  aiLevel: 'expert' },
    legend: { label: '💎 传奇场',   minCoins: 2000, baseBet: 500,  aiLevel: 'expert' }
  },
  coins: parseInt(localStorage.getItem('ddz_coins') || '1000', 10) || 1000,
  totalWins: parseInt(localStorage.getItem('ddz_wins') || '0', 10) || 0,
  totalGames: parseInt(localStorage.getItem('ddz_games') || '0', 10) || 0,
  selectedCards: new Set(),
  isProcessing: false,
  timers: { turn: null, ai: null },
  playerName: '我',
  aiNames: ['玩家A', '玩家B'],
  gameHistory: []
};

// ========== 初始化 ==========
document.addEventListener('DOMContentLoaded', () => {
  initUI();
  updateCoinDisplay();
  showScreen('menu-screen');
  
  // 初始化音频（需要用户手势）
  document.addEventListener('click', () => state.audio.resume(), { once: true });
  document.addEventListener('touchstart', () => state.audio.resume(), { once: true });
});

// ========== 屏幕切换 ==========
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  document.getElementById(id).classList.remove('hidden');
}

// ========== UI 初始化 ==========
function initUI() {
  // 难度选择
  const diffContainer = document.getElementById('difficulty-list');
  diffContainer.innerHTML = '';
  for (const [key, cfg] of Object.entries(state.difficultyConfig)) {
    const btn = document.createElement('div');
    btn.className = `diff-card ${key === state.difficulty ? 'active' : ''}`;
    btn.dataset.key = key;
    btn.innerHTML = `
      <div class="diff-name">${cfg.label}</div>
      <div class="diff-info">入场: ${cfg.minCoins} 币 | 底注: ${cfg.baseBet}</div>
    `;
    btn.onclick = () => {
      if (state.coins < cfg.minCoins) {
        showToast(`💰 需要至少 ${cfg.minCoins} 金币才能进入${cfg.label}`);
        return;
      }
      state.difficulty = key;
      document.querySelectorAll('.diff-card').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
    };
    diffContainer.appendChild(btn);
  }
  
  // 绑定按钮
  document.getElementById('btn-start').onclick = startGame;
  document.getElementById('btn-back-menu').onclick = backToMenu;
  document.getElementById('btn-restart').onclick = () => { state.audio.playSelectSound(); startGame(); };
  document.getElementById('btn-menu-from-result').onclick = backToMenu;
  document.getElementById('btn-hint').onclick = useHint;
  document.getElementById('btn-pass').onclick = () => { state.audio.playSelectSound(); doPass(); };
  document.getElementById('btn-play').onclick = () => { state.audio.playSelectSound(); doPlay(); };
  document.getElementById('btn-setting').onclick = toggleSettings;
  document.getElementById('btn-close-settings').onclick = toggleSettings;
  
  // 设置面板
  const volSlider = document.getElementById('volume-slider');
  volSlider.value = state.audio.volume * 100;
  volSlider.oninput = (e) => state.audio.setVolume(e.target.value / 100);
  
  document.getElementById('sound-toggle').onchange = (e) => state.audio.setEnabled(e.target.checked);
  document.getElementById('speech-toggle').onchange = (e) => state.audio.setSpeechEnabled(e.target.checked);
  document.getElementById('vibrate-toggle').onchange = (e) => {
    state.vibrateEnabled = e.target.checked;
    localStorage.setItem('ddz_vibrate', e.target.checked);
  };
  
  // 加载设置
  state.vibrateEnabled = localStorage.getItem('ddz_vibrate') !== 'false';
  document.getElementById('vibrate-toggle').checked = state.vibrateEnabled;
  
  // 滑动选牌
  initSwipeSelect();
  
  // 更新统计
  updateStats();
}

// ========== 开始游戏 ==========
function startGame() {
  state.audio.playSelectSound();
  const cfg = state.difficultyConfig[state.difficulty];
  
  if (state.coins < cfg.minCoins) {
    showToast(`💰 金币不足，需要 ${cfg.minCoins} 金币`);
    return;
  }
  
  // 扣底注
  state.coins -= cfg.baseBet;
  saveCoins();
  updateCoinDisplay();
  
  showScreen('game-screen');
  state.selectedCards.clear();
  
  // 创建游戏
  state.game = new DouDiZhuGame();
  state.counter = new CardCounter();
  
  // 绑定事件
  bindGameEvents();
  
  // 开始
  state.audio.playDealSound();
  const firstBidder = state.game.startNewGame();
  
  // 渲染
  renderAll();
  
  // 如果是AI先叫，延迟后AI叫
  if (firstBidder !== 0) {
    setTimeout(() => aiBid(firstBidder), 1500);
  }
}

// ========== 绑定游戏事件 ==========
function bindGameEvents() {
  const g = state.game;
  
  g.on('gameStart', (e) => {
    const d = e.detail;
    state.audio.playDealSound();
    // 发牌动画：逐张发出
    animateDeal(d.hands[0].length, () => {
      renderHands();
      renderBottomCards(true); // 背面朝上
    });
  });
  
  g.on('bidTurn', (e) => {
    const d = e.detail;
    if (d.playerIndex === 0) {
      showBidButtons(d.minBid);
    } else {
      hideBidButtons();
      setTimeout(() => aiBid(d.playerIndex), 1200 + Math.random() * 800);
    }
  });
  
  g.on('bidPlaced', (e) => {
    const d = e.detail;
    const name = d.playerIndex === 0 ? state.playerName : state.aiNames[d.playerIndex - 1];
    state.audio.playBidSound(d.score);
    state.audio.announceBid(name, d.score);
    showAnnouncement(`${name}: ${d.score === 0 ? '不叫' : '叫' + d.score + '分'}`);
    renderBidMarks();
  });
  
  g.on('bidRestart', () => {
    showToast('😅 没人叫地主，重新发牌！');
  });
  
  g.on('landlordDecided', (e) => {
    const d = e.detail;
    state.audio.playLandlordSound();
    const name = d.landlordIndex === 0 ? state.playerName : state.aiNames[d.landlordIndex - 1];
    state.audio.announceLandlord(name);
    showAnnouncement(`🎉 ${name} 是地主！底分 ${d.bidScore}`);
    
    // 底牌翻面
    renderBottomCards(false, d.bottomCards);
    
    // 重新渲染手牌（地主多了3张）
    setTimeout(() => {
      renderHands();
      renderLandlordMark();
    }, 800);
    
    // 如果是AI地主先出
    if (d.landlordIndex !== 0) {
      setTimeout(() => aiTakeTurn(d.landlordIndex), 1500);
    } else {
      startTurnTimer();
    }
  });
  
  g.on('playTurn', (e) => {
    const d = e.detail;
    if (d.playerIndex === 0) {
      // 玩家回合
      state.isProcessing = false;
      renderHands();
      updateTurnIndicator(0);
      if (d.isFreeLead) {
        showToast('🎯 自由出牌');
      }
      startTurnTimer();
    } else {
      // AI回合
      updateTurnIndicator(d.playerIndex);
      const aiName = state.aiNames[d.playerIndex - 1];
      showToast(`${aiName} 思考中...`);
      setTimeout(() => aiTakeTurn(d.playerIndex), 1000 + Math.random() * 1000);
    }
  });
  
  g.on('cardsPlayed', (e) => {
    const d = e.detail;
    state.counter.recordPlay(d.playerIndex, d.cards);
    
    const name = d.playerIndex === 0 ? state.playerName : state.aiNames[d.playerIndex - 1];
    state.audio.playCardSound();
    
    // 特效
    if (d.combo.type === COMBO_TYPE.BOMB) {
      triggerEffect('bomb');
      state.audio.playBombSound();
      vibrate([200, 100, 200, 100, 400]);
      state.audio.announceCombo(name, d.combo);
    } else if (d.combo.type === COMBO_TYPE.ROCKET) {
      triggerEffect('rocket');
      state.audio.playRocketSound();
      vibrate([300, 100, 300, 100, 300, 100, 500]);
      state.audio.announceCombo(name, d.combo);
    } else if (d.combo.type === COMBO_TYPE.STRAIGHT) {
      triggerEffect('straight');
      state.audio.playStraightSound();
      vibrate([100, 50, 100]);
    } else if (d.combo.type.includes('plane') || d.combo.type === COMBO_TYPE.TRIPLE_STRAIGHT) {
      triggerEffect('plane');
      state.audio.playPlaneSound();
      vibrate([150, 50, 150]);
    } else {
      state.audio.announceCombo(name, d.combo);
    }
    
    showAnnouncement(`${name}: ${getComboText(d.combo)}`);
    renderPlayedCards(d.playerIndex, d.cards);
    renderHands();
    renderCounter();
    updateGameInfo();
  });
  
  g.on('playerPassed', (e) => {
    const d = e.detail;
    const name = d.playerIndex === 0 ? state.playerName : state.aiNames[d.playerIndex - 1];
    state.audio.playPassSound();
    state.audio.announcePass(name);
    showAnnouncement(`${name}: 不要`);
    renderPass(d.playerIndex);
  });
  
  g.on('gameEnded', (e) => {
    const d = e.detail;
    handleGameEnd(d);
  });
}

// ========== AI 叫地主 ==========
function aiBid(playerIndex) {
  if (state.game.phase !== 'bidding') return;
  const hand = state.game.hands[playerIndex];
  const aiLevel = state.difficultyConfig[state.difficulty].aiLevel;
  const score = aiDecideBid(hand, aiLevel, state.game.highestBid);
  state.game.placeBid(playerIndex, score);
}

// ========== AI 出牌 ==========
function aiTakeTurn(playerIndex) {
  if (state.game.phase !== 'playing') return;
  if (state.game.currentPlayer !== playerIndex) return;
  
  const hand = state.game.hands[playerIndex];
  const aiLevel = state.difficultyConfig[state.difficulty].aiLevel;
  const decision = aiThink(state.game, playerIndex, aiLevel);
  
  if (decision.action === 'play' && decision.cards.length > 0) {
    const cardIds = decision.cards.map(c => c.id);
    state.game.playCards(playerIndex, cardIds);
  } else {
    state.game.pass(playerIndex);
  }
}

// ========== 玩家出牌 ==========
function doPlay() {
  if (state.isProcessing) return;
  if (state.game.currentPlayer !== 0) return;
  
  const selectedIds = [...state.selectedCards];
  if (selectedIds.length === 0) {
    showToast('⚠️ 请先选择要出的牌');
    return;
  }
  
  const result = state.game.playCards(0, selectedIds);
  if (!result.success) {
    showToast(`⚠️ ${getErrorMessage(result.reason)}`);
    return;
  }
  
  state.selectedCards.clear();
  state.isProcessing = true;
  clearTurnTimer();
  renderHands();
}

// ========== 玩家过牌 ==========
function doPass() {
  if (state.isProcessing) return;
  if (state.game.currentPlayer !== 0) return;
  
  const isFreeLead = (state.game.lastPlayerIndex === -1) || (state.game.lastPlayerIndex === 0);
  if (isFreeLead) {
    showToast('⚠️ 你是先手，必须出牌');
    return;
  }
  
  const result = state.game.pass(0);
  if (!result.success) {
    showToast(`⚠️ ${getErrorMessage(result.reason)}`);
    return;
  }
  
  state.selectedCards.clear();
  state.isProcessing = true;
  clearTurnTimer();
}

// ========== 提示 ==========
function useHint() {
  if (state.game.currentPlayer !== 0) return;
  
  const hand = state.game.hands[0];
  const lastCombo = state.game.lastCombo;
  let suggestions;
  
  if (!lastCombo) {
    // 自由出牌：建议出最小单张
    suggestions = [[hand[0]]];
  } else {
    suggestions = getBeatingCombos(hand, lastCombo);
    // 按牌力从小到大排序
    suggestions.sort((a, b) => {
      const aa = analyzeCombo(a);
      const bb = analyzeCombo(b);
      return (aa?.mainRank || 0) - (bb?.mainRank || 0);
    });
  }
  
  if (suggestions.length === 0) {
    showToast('💡 没有能压过的牌，建议过牌');
    return;
  }
  
  // 选中建议的牌
  state.selectedCards.clear();
  for (const card of suggestions[0]) {
    state.selectedCards.add(card.id);
  }
  renderHands();
  state.audio.playSelectSound();
}

// ========== 计时器 ==========
function startTurnTimer() {
  clearTurnTimer();
  let timeLeft = 15;
  updateTimerDisplay(timeLeft);
  
  state.timers.turn = setInterval(() => {
    timeLeft--;
    updateTimerDisplay(timeLeft);
    
    if (timeLeft <= 3) {
      state.audio.playWarningSound();
      vibrate([50, 50, 50]);
    } else if (timeLeft % 5 === 0) {
      state.audio.playTickSound();
    }
    
    if (timeLeft <= 0) {
      clearTurnTimer();
      // 超时自动出牌或跳过
      autoActForHuman();
    }
  }, 1000);
}

function clearTurnTimer() {
  if (state.timers.turn) {
    clearInterval(state.timers.turn);
    state.timers.turn = null;
  }
  updateTimerDisplay(0);
}

function updateTimerDisplay(seconds) {
  const el = document.getElementById('timer-display');
  if (!el) return;
  el.textContent = `⏱ ${seconds}s`;
  el.className = seconds <= 3 ? 'timer warning' : 'timer';
}

function autoActForHuman() {
  const game = state.game;
  const isFreeLead = (game.lastPlayerIndex === -1) || (game.lastPlayerIndex === 0);
  
  if (isFreeLead) {
    // 自由出牌：出最小单张
    const hand = game.hands[0];
    if (hand.length > 0) {
      const result = game.playCards(0, [hand[0].id]);
      if (!result.success) {
        // 兜底：尝试出任何合法牌
        const all = getAllValidCombos(hand);
        if (all.length > 0) {
          game.playCards(0, all[0].map(c => c.id));
        }
      }
    }
  } else {
    // 尝试跟牌
    const hand = game.hands[0];
    const beats = getBeatingCombos(hand, game.lastCombo);
    if (beats.length > 0) {
      // 出最小的能压的牌
      beats.sort((a, b) => {
        const aa = analyzeCombo(a);
        const bb = analyzeCombo(b);
        return (aa?.mainRank || 0) - (bb?.mainRank || 0);
      });
      game.playCards(0, beats[0].map(c => c.id));
    } else {
      game.pass(0);
    }
  }
  
  state.selectedCards.clear();
  state.isProcessing = true;
}

// ========== 渲染 ==========
function renderAll() {
  renderHands();
  renderBottomCards(true);
  renderCounter();
  updateGameInfo();
  renderBidMarks();
}

function renderHands() {
  // 玩家手牌（底部，从左到右从小到大，即左侧小右侧大）
  const myHand = state.game.hands[0] || [];
  const container = document.getElementById('my-hand');
  container.innerHTML = '';
  
  myHand.forEach((card, idx) => {
    const el = createCardElement(card, idx, true);
    if (state.selectedCards.has(card.id)) el.classList.add('selected');
    container.appendChild(el);
  });
  
  // AI 手牌（只显示背面数量）
  renderAIHand(1, 'left-hand');
  renderAIHand(2, 'right-hand');
  
  // 更新手牌数
  document.getElementById('left-count').textContent = (state.game.hands[1] || []).length;
  document.getElementById('right-count').textContent = (state.game.hands[2] || []).length;
}

function renderAIHand(playerIndex, containerId) {
  const hand = state.game.hands[playerIndex] || [];
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  
  // 横屏时AI手牌扇形展开
  const angleSpan = 40; // 总扇形角度
  const startAngle = -angleSpan / 2;
  const angleStep = hand.length > 1 ? angleSpan / (hand.length - 1) : 0;
  
  hand.forEach((card, idx) => {
    const el = document.createElement('div');
    el.className = 'card card-back ai-card';
    const angle = startAngle + idx * angleStep;
    const offsetY = Math.sin(Math.abs(angle) * Math.PI / 180) * 15;
    el.style.transform = `rotate(${angle}deg) translateY(${offsetY}px)`;
    el.style.zIndex = idx;
    container.appendChild(el);
  });
}

function createCardElement(card, index, interactive) {
  const el = document.createElement('div');
  el.className = `card rank-${card.rank} ${card.color}`;
  el.dataset.cardId = card.id;
  
  const isJoker = card.isJoker;
  const suitClass = isJoker ? '' : `suit-${SUIT_NAMES[card.suit]}`;
  
  el.innerHTML = `
    <div class="card-inner">
      <div class="card-corner top-left">
        <span class="card-rank">${card.label}</span>
        ${!isJoker ? `<span class="card-suit-small">${card.suit}</span>` : ''}
      </div>
      <div class="card-center">
        ${isJoker ? 
          (card.rank === 17 ? '<span class="joker-big">🃏</span>' : '<span class="joker-small">🂿</span>') 
          : `<span class="card-suit-big ${suitClass}">${getSuitSymbol(card.suit)}</span>`
        }
      </div>
      <div class="card-corner bottom-right">
        <span class="card-rank">${card.label}</span>
        ${!isJoker ? `<span class="card-suit-small">${card.suit}</span>` : ''}
      </div>
    </div>
  `;
  
  if (interactive) {
    el.onclick = (e) => toggleCardSelect(card.id, el);
    el.ontouchstart = (e) => {
      e.preventDefault();
      toggleCardSelect(card.id, el);
    };
  }
  
  return el;
}

function getSuitSymbol(suit) {
  const map = { '♠': '♠', '♥': '♥', '♣': '♣', '♦': '♦' };
  return map[suit] || suit;
}

function toggleCardSelect(cardId, el) {
  state.audio.playSelectSound();
  if (state.selectedCards.has(cardId)) {
    state.selectedCards.delete(cardId);
    el.classList.remove('selected');
  } else {
    state.selectedCards.add(cardId);
    el.classList.add('selected');
  }
  updatePlayButton();
}

function updatePlayButton() {
  const btn = document.getElementById('btn-play');
  btn.disabled = state.selectedCards.size === 0;
}

// ========== 滑动连选 ==========
function initSwipeSelect() {
  let isSelecting = false;
  let startX = 0;
  let selectMode = true; // true=选中, false=取消
  
  const container = document.getElementById('my-hand');
  if (!container) return;
  
  container.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    isSelecting = true;
    startX = e.touches[0].clientX;
    const cardEl = e.target.closest('.card');
    if (cardEl) {
      const id = parseInt(cardEl.dataset.cardId);
      selectMode = !state.selectedCards.has(id);
    }
  });
  
  container.addEventListener('touchmove', (e) => {
    if (!isSelecting) return;
    e.preventDefault();
    const touch = e.touches[0];
    const elements = document.elementsFromPoint(touch.clientX, touch.clientY);
    const cardEl = elements.find(el => el.classList.contains('card'));
    if (cardEl && cardEl.dataset.cardId) {
      const id = parseInt(cardEl.dataset.cardId);
      if (selectMode) {
        state.selectedCards.add(id);
        cardEl.classList.add('selected');
      } else {
        state.selectedCards.delete(id);
        cardEl.classList.remove('selected');
      }
      updatePlayButton();
    }
  });
  
  container.addEventListener('touchend', () => {
    isSelecting = false;
  });
}

// ========== 底牌渲染 ==========
function renderBottomCards(faceDown, cards) {
  const container = document.getElementById('bottom-cards');
  container.innerHTML = '';
  
  const cardsToShow = cards || state.game?.bottomCards || [];
  
  cardsToShow.forEach((card, idx) => {
    const el = document.createElement('div');
    if (faceDown) {
      el.className = 'card card-back bottom-card';
    } else {
      el.className = `card rank-${card.rank} ${card.color} bottom-card revealed`;
      el.innerHTML = createCardElement(card, idx, false).innerHTML;
    }
    el.style.animationDelay = `${idx * 0.3}s`;
    container.appendChild(el);
  });
}

// ========== 出牌区渲染 ==========
function renderPlayedCards(playerIndex, cards) {
  const containers = ['played-center', 'played-left', 'played-right'];
  const container = document.getElementById(containers[playerIndex]);
  container.innerHTML = '';
  
  cards.forEach((card, idx) => {
    const el = createCardElement(card, idx, false);
    el.classList.add('played-card');
    el.style.animationDelay = `${idx * 0.05}s`;
    container.appendChild(el);
  });
  
  // 清除其他玩家的出牌显示
  const otherContainers = [0, 1, 2].filter(i => i !== playerIndex);
  otherContainers.forEach(i => {
    const c = document.getElementById(containers[i]);
    if (c) c.innerHTML = '';
  });
}

function renderPass(playerIndex) {
  const labels = ['不要', '不要', '不要'];
  showToast(`${labels[playerIndex]}!`);
  // 清除该玩家的出牌区
  const containers = ['played-center', 'played-left', 'played-right'];
  const c = document.getElementById(containers[playerIndex]);
  if (c) c.innerHTML = '';
}

// ========== 记牌器 ==========
function renderCounter() {
  const container = document.getElementById('card-counter');
  if (!container) return;
  
  const data = state.counter.getCounterData();
  container.innerHTML = '';
  
  // 分组：王、2、A、K...3
  data.forEach(item => {
    const el = document.createElement('div');
    el.className = `counter-item ${item.isJoker ? 'joker' : ''} ${item.isBig ? 'big-card' : ''} ${item.remaining === 0 ? 'gone' : ''}`;
    el.innerHTML = `
      <span class="counter-label">${item.label}</span>
      <span class="counter-num">${item.remaining}</span>
    `;
    container.appendChild(el);
  });
  
  // 炸弹预警
  const possibleBombs = state.counter.getPossibleBombs();
  const bombWarning = document.getElementById('bomb-warning');
  if (bombWarning) {
    if (possibleBombs.length > 0) {
      bombWarning.textContent = `⚠️ 可能炸弹: ${possibleBombs.map(b => b.label).join(', ')}`;
      bombWarning.style.display = 'block';
    } else {
      bombWarning.style.display = 'none';
    }
  }
}

// ========== 游戏信息 ==========
function updateGameInfo() {
  const info = document.getElementById('game-info');
  if (!info) return;
  
  const g = state.game;
  const cfg = state.difficultyConfig[state.difficulty];
  const multiplier = g.multiplier || 1;
  const potentialWin = cfg.baseBet * multiplier;
  
  info.innerHTML = `
    <span>💰 底注: ${cfg.baseBet}</span>
    <span>📊 倍率: ${multiplier}x</span>
    <span>🏆 奖金: ${potentialWin}</span>
    <span>💣 炸弹: ${g.bombCount}</span>
  `;
}

// ========== 地主标记 ==========
function renderLandlordMark() {
  const g = state.game;
  // 玩家
  document.getElementById('my-landlord-mark').style.display = g.landlordIndex === 0 ? 'block' : 'none';
  document.getElementById('left-landlord-mark').style.display = g.landlordIndex === 1 ? 'block' : 'none';
  document.getElementById('right-landlord-mark').style.display = g.landlordIndex === 2 ? 'block' : 'none';
}

// ========== 叫分标记 ==========
function renderBidMarks() {
  const g = state.game;
  for (let i = 0; i < 3; i++) {
    const el = document.getElementById(`bid-mark-${i}`);
    if (el) {
      const score = g.bidScores[i];
      el.textContent = score > 0 ? `${score}分` : '';
      el.style.display = score > 0 ? 'block' : 'none';
    }
  }
}

// ========== 回合指示 ==========
function updateTurnIndicator(playerIndex) {
  const labels = ['my-turn', 'left-turn', 'right-turn'];
  labels.forEach((id, idx) => {
    const el = document.getElementById(id);
    if (el) el.style.display = idx === playerIndex ? 'block' : 'none';
  });
}

// ========== 叫地主按钮 ==========
function showBidButtons(minBid) {
  const container = document.getElementById('bid-buttons');
  container.innerHTML = '';
  
  // 不叫
  const passBtn = document.createElement('button');
  passBtn.className = 'bid-btn pass';
  passBtn.textContent = '不叫';
  passBtn.onclick = () => {
    state.audio.playSelectSound();
    state.game.placeBid(0, 0);
    hideBidButtons();
  };
  container.appendChild(passBtn);
  
  // 叫分按钮
  for (let s = minBid; s <= 3; s++) {
    const btn = document.createElement('button');
    btn.className = `bid-btn bid-${s}`;
    btn.textContent = `叫${s}分`;
    btn.onclick = () => {
      state.audio.playSelectSound();
      state.game.placeBid(0, s);
      hideBidButtons();
    };
    container.appendChild(btn);
  }
  
  container.style.display = 'flex';
  startTurnTimer(); // 叫地主也有计时
}

function hideBidButtons() {
  const container = document.getElementById('bid-buttons');
  if (container) container.style.display = 'none';
}

// ========== 特效 ==========
function triggerEffect(type) {
  const overlay = document.getElementById('effect-overlay');
  overlay.className = ''; // reset
  overlay.style.display = 'block';
  
  // 强制重绘
  void overlay.offsetWidth;
  
  overlay.classList.add(`fx-${type}`);
  
  setTimeout(() => {
    overlay.style.display = 'none';
    overlay.className = '';
  }, 2000);
}

// ========== 公告 ==========
function showAnnouncement(text) {
  const el = document.getElementById('announcement');
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  
  setTimeout(() => el.classList.remove('show'), 2500);
}

// ========== Toast ==========
function showToast(text) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = text;
  container.appendChild(toast);
  setTimeout(() => toast.classList.add('show'), 10);
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// ========== 振动 ==========
function vibrate(pattern) {
  if (!state.vibrateEnabled) return;
  if (navigator.vibrate) {
    navigator.vibrate(pattern);
  }
}

// ========== 发牌动画 ==========
function animateDeal(cardCount, callback) {
  const container = document.getElementById('my-hand');
  container.innerHTML = '';
  
  for (let i = 0; i < cardCount; i++) {
    setTimeout(() => {
      state.audio.playDealSound();
      const el = document.createElement('div');
      el.className = 'card card-back dealing';
      container.appendChild(el);
      setTimeout(() => el.remove(), 100);
    }, i * 50);
  }
  
  setTimeout(callback, cardCount * 50 + 200);
}

// ========== 游戏结束 ==========
function handleGameEnd(data) {
  clearTurnTimer();
  
  const isPlayerWin = (data.winnerIndex === 0) || 
    (data.landlordIndex === 0 && data.isLandlordWin) ||
    (data.landlordIndex !== 0 && !data.isLandlordWin);
  
  const cfg = state.difficultyConfig[state.difficulty];
  const winAmount = data.isLandlordWin ? 
    cfg.baseBet * data.multiplier * 2 : 
    cfg.baseBet * data.multiplier;
  const loseAmount = cfg.baseBet * data.multiplier;
  
  let coinDelta = 0;
  if (isPlayerWin) {
    coinDelta = winAmount;
    state.coins += winAmount;
    state.audio.playWinSound();
    vibrate([100, 50, 100, 50, 200]);
  } else {
    coinDelta = -loseAmount;
    state.coins -= loseAmount;
    state.audio.playLoseSound();
    vibrate([300, 100, 300]);
  }
  
  // 统计
  state.totalGames++;
  if (isPlayerWin) state.totalWins++;
  saveCoins();
  updateCoinDisplay();
  updateStats();
  
  // 显示结算
  setTimeout(() => {
    showResultScreen(isPlayerWin, data, coinDelta);
  }, 1500);
}

function showResultScreen(isWin, data, coinDelta) {
  showScreen('result-screen');
  
  const cfg = state.difficultyConfig[state.difficulty];
  const resultTitle = document.getElementById('result-title');
  const resultDetails = document.getElementById('result-details');
  const resultCoins = document.getElementById('result-coins');
  
  resultTitle.textContent = isWin ? '🎉 胜利！' : '😢 失败';
  resultTitle.className = isWin ? 'win' : 'lose';
  
  const roleText = state.game.landlordIndex === 0 ? '地主' : '农民';
  resultDetails.innerHTML = `
    <p>角色: ${roleText}</p>
    <p>底分: ${data.baseScore} | 倍率: ${data.multiplier}x</p>
    <p>炸弹: ${data.bombCount} 个</p>
    <p>难度: ${cfg.label}</p>
  `;
  
  resultCoins.textContent = `${coinDelta > 0 ? '+' : ''}${coinDelta} 金币`;
  resultCoins.className = coinDelta > 0 ? 'positive' : 'negative';
  
  // 获胜动画
  if (isWin) {
    triggerConfetti();
  }
}

// ========== 彩纸特效 ==========
function triggerConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  
  const particles = [];
  const colors = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff6bff', '#ff9f43'];
  
  for (let i = 0; i < 80; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 100,
      w: 8 + Math.random() * 8,
      h: 8 + Math.random() * 8,
      color: colors[Math.floor(Math.random() * colors.length)],
      speed: 2 + Math.random() * 5,
      angle: Math.random() * 360,
      spin: (Math.random() - 0.5) * 10,
      opacity: 0.7 + Math.random() * 0.3
    });
  }
  
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of particles) {
      p.y += p.speed;
      p.angle += p.spin;
      if (p.y < canvas.height + 20) alive = true;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle * Math.PI / 180);
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w/2, -p.h/2, p.w, p.h);
      ctx.restore();
    }
    if (alive) requestAnimationFrame(animate);
  }
  animate();
}

// ========== 返回菜单 ==========
function backToMenu() {
  clearTurnTimer();
  if (state.timers.ai) clearTimeout(state.timers.ai);
  state.selectedCards.clear();
  state.game = null;
  state.counter = null;
  showScreen('menu-screen');
  updateCoinDisplay();
  updateStats();
}

// ========== 设置面板 ==========
function toggleSettings() {
  const panel = document.getElementById('settings-panel');
  panel.classList.toggle('hidden');
}

// ========== 金币管理 ==========
function saveCoins() {
  localStorage.setItem('ddz_coins', String(state.coins));
  localStorage.setItem('ddz_wins', String(state.totalWins));
  localStorage.setItem('ddz_games', String(state.totalGames));
}

function updateCoinDisplay() {
  const el = document.getElementById('coin-display');
  if (el) el.textContent = `💰 ${state.coins}`;
}

function updateStats() {
  const winRate = state.totalGames > 0 ? Math.round(state.totalWins / state.totalGames * 100) : 0;
  const el = document.getElementById('stats-display');
  if (el) {
    el.textContent = `📊 ${state.totalWins}胜${state.totalGames - state.totalWins}负 | 胜率${winRate}%`;
  }
}

// ========== 工具函数 ==========
function getComboText(combo) {
  if (!combo) return '';
  const typeNames = {
    single: '单张', pair: '对子', triple: '三张',
    triple_single: '三带一', triple_pair: '三带二',
    straight: '顺子', pair_straight: '连对', triple_straight: '飞机',
    plane_singles: '飞机带翼', plane_pairs: '飞机带对',
    four_two: '四带二', four_two_pairs: '四带两对',
    bomb: '炸弹', rocket: '王炸'
  };
  return typeNames[combo.type] || '出牌';
}

function getErrorMessage(reason) {
  const messages = {
    'not_your_turn': '还没轮到你',
    'invalid_combo': '牌型不合法',
    'cannot_beat': '压不过上家的牌',
    'empty_cards': '请选择要出的牌',
    'invalid_card_ids': '选牌异常',
    'not_in_playing_phase': '游戏未开始',
    'cannot_pass_on_free_lead': '你是先手，必须出牌'
  };
  return messages[reason] || reason;
}

// ========== 全局错误处理 ==========
window.addEventListener('error', (e) => {
  console.error('Game Error:', e.error);
  showToast('⚠️ 游戏出错，已自动恢复');
});

// ========== 阻止双击缩放 ==========
document.addEventListener('dblclick', (e) => e.preventDefault());

// ========== 横屏提示 ==========
window.addEventListener('orientationchange', () => {
  if (window.orientation !== 90 && window.orientation !== -90) {
    showToast('📱 请旋转为横屏获得最佳体验');
  }
});

// ========== 弹窗控制 ==========
function showRules() { document.getElementById('rules-modal').classList.remove('hidden'); }
function showAbout() { document.getElementById('about-modal').classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }
