/**
 * 最美的遇见斗地主 - 音效模块
 * Web Audio API 合成音效 + Speech Synthesis 语音播报
 */

class AudioManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.3;
    this.speechEnabled = true;
    this._initCtx();
  }
  
  _initCtx() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    } catch(e) {
      console.warn('Web Audio not supported');
    }
  }
  
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }
  
  setEnabled(enabled) { this.enabled = enabled; }
  setVolume(v) { this.volume = Math.max(0, Math.min(1, v)); }
  setSpeechEnabled(enabled) { this.speechEnabled = enabled; }
  
  // ========== 基础音效 ==========
  _tone(freq, duration, type = 'sine', vol = null) {
    if (!this.enabled || !this.ctx) return;
    const v = vol !== null ? vol : this.volume;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = v;
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.stop(this.ctx.currentTime + duration);
  }
  
  _chord(freqs, duration, type = 'sine', vol = null) {
    for (const f of freqs) this._tone(f, duration, type, vol);
  }
  
  // ========== 游戏音效 ==========
  playCardSound() {
    // 出牌音效 - 短促的木鱼声
    this._tone(800, 0.08, 'square', 0.15);
    setTimeout(() => this._tone(600, 0.06, 'square', 0.1), 50);
  }
  
  playPassSound() {
    // 过牌音效 - 低沉
    this._tone(200, 0.15, 'sine', 0.12);
    setTimeout(() => this._tone(150, 0.2, 'sine', 0.1), 80);
  }
  
  playSelectSound() {
    this._tone(1200, 0.03, 'sine', 0.08);
  }
  
  playDealSound() {
    // 发牌音效
    for (let i = 0; i < 3; i++) {
      setTimeout(() => this._tone(900 + i * 100, 0.05, 'triangle', 0.1), i * 60);
    }
  }
  
  playBidSound(score) {
    // 叫地主音效
    const freqs = [523, 659, 784, 1047]; // C E G C
    const idx = Math.min(score, 3);
    this._tone(freqs[idx] || 523, 0.2, 'sine', 0.2);
  }
  
  playLandlordSound() {
    // 确定地主 - 上扬和弦
    this._chord([523, 659, 784], 0.4, 'sine', 0.25);
    setTimeout(() => this._chord([659, 784, 1047], 0.5, 'sine', 0.2), 200);
  }
  
  playWinSound() {
    // 胜利 - 欢快旋律
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.2, 'sine', 0.25), i * 150);
    });
  }
  
  playLoseSound() {
    // 失败 - 下行
    const notes = [400, 350, 300, 250];
    notes.forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.3, 'sawtooth', 0.2), i * 200);
    });
  }
  
  playBombSound() {
    // 炸弹 - 低频爆炸
    if (!this.enabled || !this.ctx) return;
    const duration = 0.8;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(100, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(20, this.ctx.currentTime + duration);
    gain.gain.setValueAtTime(this.volume * 0.5, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
    
    // 加白噪声
    const bufferSize = this.ctx.sampleRate * 0.5;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(this.volume * 0.3, this.ctx.currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);
    noise.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);
    noise.start();
  }
  
  playRocketSound() {
    // 王炸 - 更震撼
    this.playBombSound();
    setTimeout(() => {
      this._chord([1047, 1319, 1568, 2093], 0.6, 'square', 0.3);
    }, 100);
    setTimeout(() => {
      this._chord([1568, 2093, 2637], 0.8, 'sine', 0.25);
    }, 400);
  }
  
  playStraightSound() {
    // 顺子音效 - 上行琶音
    const notes = [523, 587, 659, 698, 784];
    notes.forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.12, 'triangle', 0.15), i * 50);
    });
  }
  
  playPlaneSound() {
    // 飞机音效
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.15, 'sine', 0.2), i * 80);
    });
  }
  
  playTickSound() {
    // 倒计时滴答
    this._tone(1500, 0.03, 'sine', 0.08);
  }
  
  playWarningSound() {
    // 警告（最后3秒）
    this._tone(2000, 0.1, 'square', 0.15);
    setTimeout(() => this._tone(2000, 0.1, 'square', 0.15), 150);
  }
  
  // ========== 语音播报 ==========
  speak(text, priority = 'normal') {
    if (!this.speechEnabled) return;
    if (!window.speechSynthesis) return;
    
    try {
      // 取消当前语音（除非是高优先级）
      if (priority === 'high') {
        window.speechSynthesis.cancel();
      }
      
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-CN';
      utter.rate = 1.2;
      utter.pitch = 1.0;
      utter.volume = 0.8;
      
      // 尝试选择中文语音
      const voices = window.speechSynthesis.getVoices();
      const zhVoice = voices.find(v => v.lang.includes('zh') || v.lang.includes('CN'));
      if (zhVoice) utter.voice = zhVoice;
      
      window.speechSynthesis.speak(utter);
    } catch(e) {
      console.warn('Speech failed:', e);
    }
  }
  
  // 出牌播报
  announceCombo(playerName, combo) {
    if (!combo) return;
    let text = '';
    switch (combo.type) {
      case 'single': text = `${playerName}出单张`; break;
      case 'pair': text = `${playerName}出对子`; break;
      case 'triple': text = `${playerName}出三张`; break;
      case 'triple_single': text = `${playerName}出三带一`; break;
      case 'triple_pair': text = `${playerName}出三带二`; break;
      case 'straight': text = `${playerName}出顺子`; break;
      case 'pair_straight': text = `${playerName}出连对`; break;
      case 'triple_straight': text = `${playerName}出飞机`; break;
      case 'plane_singles': text = `${playerName}出飞机带翅膀`; break;
      case 'plane_pairs': text = `${playerName}出飞机带对子`; break;
      case 'four_two': text = `${playerName}出四带二`; break;
      case 'four_two_pairs': text = `${playerName}出四带两对`; break;
      case 'bomb': text = `${playerName}炸弹！`; break;
      case 'rocket': text = `${playerName}王炸！！`; break;
      default: text = `${playerName}出牌`;
    }
    this.speak(text);
  }
  
  announceBid(playerName, score) {
    if (score === 0) {
      this.speak(`${playerName}不叫`);
    } else if (score === 3) {
      this.speak(`${playerName}叫三分！`, 'high');
    } else {
      this.speak(`${playerName}叫${score}分`);
    }
  }
  
  announcePass(playerName) {
    this.speak(`${playerName}要不起`);
  }
  
  announceLandlord(playerName) {
    this.speak(`${playerName}是地主！`, 'high');
  }
  
  announceWin(playerName) {
    this.speak(`${playerName}获胜！`, 'high');
  }
}

// 单例
const audioManager = new AudioManager();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { AudioManager, audioManager };
}
