import './style.css';
import { ChristmasTreeScene } from './treeScene.js';
import { ChristmasAudio } from './audio.js';
import { BlindBoxController } from './blindBox.js';
import { THEMES } from './themes.js';

const STORAGE_WISHES_KEY = 'starlight_tree_wishes_v1';
const STORAGE_THEME_KEY = 'starlight_tree_theme_v1';
const STORAGE_FW_TEXT_KEY = 'starlight_tree_fw_text_v1';

// Personalized greeting & custom firework blessing via URL query params: ?to=Alice&msg=平安喜乐
const params = new URLSearchParams(window.location.search);
const recipient = (params.get('to') || '').trim().slice(0, 24);
const urlMsg = (params.get('msg') || '').trim().slice(0, 20);

const loaderEl = document.getElementById('loader');
const canvas = document.getElementById('scene-canvas');
const greetingSubEl = document.getElementById('greeting-sub');
const wishCounterEl = document.getElementById('wish-counter');
const wishToastEl = document.getElementById('wish-toast');
const gestureHintEl = document.getElementById('gesture-hint');

const btnAudio = document.getElementById('btn-audio');
const btnCard = document.getElementById('btn-card');
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnWish = document.getElementById('btn-wish');
const btnFirework = document.getElementById('btn-firework');
const btnFwText = document.getElementById('btn-fw-text');

const wishModal = document.getElementById('wish-modal');
const wishForm = document.getElementById('wish-form');
const wishInput = document.getElementById('wish-input');
const wishListEl = document.getElementById('wish-list');

const fwModal = document.getElementById('fw-modal');
const fwForm = document.getElementById('fw-form');
const fwInput = document.getElementById('fw-input');

const modeButtons = Array.from(document.querySelectorAll('.dock-btn[data-mode]'));
const swatchButtons = Array.from(document.querySelectorAll('.swatch[data-theme]'));

const SCENE_HINTS = {
  tree: '点苹果碰落 · 点铃铛响铃 · 点灯泡换色 · 点礼盒拆节日盲盒',
  realistic: '点雪杉摇雪 · 点苹果碰落 · 点铃铛响铃 · 点礼盒拆节日盲盒',
  galaxy: '点星云引爆超新星 · 点礼盒拆盲盒 · 移动鼠标拖星尘',
  spiral: '点旋涡加速升腾 · 点礼盒拆盲盒 · 移动鼠标留星轨',
};

const GIFT_BLESSINGS = [
  '愿你岁岁平安，所有心愿都悄悄发芽',
  '把好运打包进礼盒：健康、顺遂与好心情',
  '圣诞夜的小惊喜：愿你被世界温柔以待',
  '愿来年每一程都有星光引路，微风不燥',
  '拆开一份温暖：愿你所念之人皆在身旁',
  '愿新的一年钱包鼓鼓、笑容常在、万事胜意',
  '平安喜乐不止今晚，而是往后每一个日夜',
  '你值得世间所有闪闪发光的美好',
];

let hintTimer = null;
function showSceneHint(mode) {
  gestureHintEl.textContent = SCENE_HINTS[mode] || SCENE_HINTS.tree;
  gestureHintEl.classList.remove('dimmed');
  if (hintTimer) clearTimeout(hintTimer);
  hintTimer = setTimeout(() => {
    gestureHintEl.classList.add('dimmed');
  }, 5500);
}

let toastTimer = null;
function showToast(text, duration = 3200) {
  wishToastEl.textContent = text;
  wishToastEl.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    wishToastEl.classList.remove('show');
  }, duration);
}

function loadWishes() {
  try {
    const raw = localStorage.getItem(STORAGE_WISHES_KEY);
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.slice(-12) : [];
  } catch {
    return [];
  }
}

function saveWishes(list) {
  try {
    localStorage.setItem(STORAGE_WISHES_KEY, JSON.stringify(list.slice(-12)));
  } catch {
    // Ignore storage quota errors
  }
}

let currentFireworkText = urlMsg || (recipient ? `${recipient} 圣诞快乐` : '圣诞快乐');
if (!urlMsg) {
  try {
    const savedFw = localStorage.getItem(STORAGE_FW_TEXT_KEY);
    if (savedFw && savedFw.trim()) currentFireworkText = savedFw.trim().slice(0, 20);
  } catch {
    // Ignore
  }
}

let wishes = loadWishes();
let currentThemeId = 'champagne';
try {
  const savedTheme = localStorage.getItem(STORAGE_THEME_KEY);
  if (savedTheme && THEMES[savedTheme]) currentThemeId = savedTheme;
} catch {
  // Ignore
}

function updateWishUI() {
  if (wishes.length > 0) {
    wishCounterEl.textContent = `✦ 星轨上已有 ${wishes.length} 颗心愿星`;
    wishCounterEl.classList.remove('hidden');
  } else {
    wishCounterEl.classList.add('hidden');
  }

  wishListEl.innerHTML = '';
  [...wishes].reverse().slice(0, 6).forEach((w) => {
    const chip = document.createElement('span');
    chip.className = 'wish-chip';
    chip.textContent = `✦ ${w}`;
    wishListEl.appendChild(chip);
  });
}

function updateGreetingText(themeId) {
  const theme = THEMES[themeId] || THEMES.champagne;
  if (recipient) {
    greetingSubEl.textContent = `致 ${recipient} · 圣诞快乐，万事顺遂`;
  } else {
    greetingSubEl.textContent = theme.subtitle;
  }
  document.documentElement.style.setProperty('--ui-accent', theme.uiAccent);
}

// Initialize pure Web Audio music box + interactive blind-box unwrapper + 3D scene
const audio = new ChristmasAudio();
const blindBox = new BlindBoxController({
  onUntie() {
    audio.playCandySpin();
  },
  onReveal(gift) {
    if (gift.rarity === 'SSR' || gift.rarity === 'SR') {
      audio.playStarBlessing();
    } else {
      audio.playGiftOpen();
    }
  },
});

const treeScene = new ChristmasTreeScene(canvas, {
  onFirstInteract() {
    gestureHintEl.classList.add('dimmed');
  },
  onRipple() {
    audio.playRippleChime();
  },
  onModeShift() {
    audio.playModeShift();
  },
  onFireworkBurst() {
    audio.playFireworkBurst();
  },
  onWishLaunch() {
    audio.playWishLaunch();
  },
  onWishArrived(text) {
    audio.playWishBloom();
    showToast(`✦ 心愿已化作星光：「${text}」`, 4200);
  },
  onGiftOpen(info) {
    audio.playGiftOpen();
    blindBox.open(info);
  },
  onStarBlessing() {
    audio.playStarBlessing();
    showToast('✦ 伯利恒星光庇佑 · 愿你星途璀璨', 3400);
  },
  onSnowShake() {
    audio.playSnowShake();
    showToast('❄ 轻摇雪杉，抖落一阵冬日初雪', 2400);
  },
  onScenePulse(mode) {
    audio.playPulseBurst();
    if (mode === 'galaxy') showToast('✦ 超新星脉冲已绽放', 2000);
    else if (mode === 'spiral') showToast('✦ 星光旋涡正在加速升腾', 2000);
  },
  onAppleDrop() {
    audio.playAppleDrop();
    showToast('🍎 碰掉一颗平安果 · 祝你平平安安', 2600);
  },
  onAppleBounce() {
    audio.playAppleBounce();
  },
  onBellRing() {
    audio.playJingleBell();
    showToast('🔔 叮叮当！圣诞铃铛为你奏响好运', 2400);
  },
  onBulbClick(name, isOn) {
    audio.playBulbClick(isOn);
    showToast(isOn ? `💡 彩灯切换为「${name}」` : '💡 已轻轻关掉这颗小灯', 1800);
  },
  onCandySpin() {
    audio.playCandySpin();
    showToast('🍬 转动拐杖糖，甜甜蜜蜜一整年', 2200);
  },
  onTextFirework(text) {
    showToast(`🎆 「${text}」礼花升空中…`, 1200);
  },
  onSkyConvergence() {
    audio.playSkyConvergence();
  },
  onSkyShowState(active) {
    document.body.classList.toggle('sky-show-active', active);
  },
});

// Apply initial theme & restore saved wishes silently as orbiting stars
function applyTheme(themeId) {
  if (!THEMES[themeId]) return;
  currentThemeId = themeId;
  treeScene.setTheme(themeId);
  updateGreetingText(themeId);
  swatchButtons.forEach((b) => b.classList.toggle('active', b.dataset.theme === themeId));
  try {
    localStorage.setItem(STORAGE_THEME_KEY, themeId);
  } catch {
    // Ignore
  }
}

applyTheme(currentThemeId);
wishes.forEach((w) => treeScene.launchWish(w, { instant: true }));
updateWishUI();

// Graceful fade out of loader after first frame warms up
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    loaderEl.classList.add('fade-out');
  });
});

// Mode switch controls
modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.mode;
    modeButtons.forEach((b) => b.classList.toggle('active', b === btn));
    treeScene.setMode(mode);
    showSceneHint(mode);
    if (mode === 'realistic') {
      showToast('✦ 已切换至写实雪杉模式 · 点树身可摇雪', 2400);
    } else if (mode === 'tree') {
      showToast('✦ 已切换至星光粒子模式', 1800);
    } else if (mode === 'galaxy') {
      showToast('✦ 星云绽放 · 点任意处引爆超新星', 2400);
    } else if (mode === 'spiral') {
      showToast('✦ 星光旋涡 · 点旋涡可加速升腾', 2400);
    }
  });
});

// Show initial contextual hint cleanly
showSceneHint('tree');

// Theme swatch controls
swatchButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    applyTheme(btn.dataset.theme);
  });
});

// Audio toggle
btnAudio.addEventListener('click', () => {
  const on = audio.toggle();
  btnAudio.classList.toggle('active', on);
  btnAudio.setAttribute('aria-pressed', String(on));
  showToast(on ? '♪ 音乐盒已开启 · 静夜星歌' : '♪ 音乐盒已暂停', 2000);
});

// Fireworks trigger — grand multi-shell finale + custom blessing sky-text
btnFirework.addEventListener('click', () => {
  treeScene.launchTextFirework(currentFireworkText);
  gestureHintEl.classList.add('dimmed');
});

// Custom firework blessing modal open / close / presets / submit
function openFwModal() {
  fwInput.value = currentFireworkText;
  fwModal.classList.remove('hidden');
  setTimeout(() => {
    fwInput.focus();
    fwInput.select();
  }, 60);
}

function closeFwModal() {
  fwModal.classList.add('hidden');
}

btnFwText.addEventListener('click', openFwModal);
fwModal.querySelectorAll('[data-close-fw]').forEach((el) => {
  el.addEventListener('click', closeFwModal);
});
fwModal.querySelectorAll('.fw-preset').forEach((chip) => {
  chip.addEventListener('click', () => {
    fwInput.value = chip.dataset.preset || '';
    fwInput.focus();
  });
});

fwForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = (fwInput.value || '').trim().slice(0, 20) || '圣诞快乐';
  currentFireworkText = text;
  try {
    localStorage.setItem(STORAGE_FW_TEXT_KEY, text);
  } catch {
    // Ignore
  }
  closeFwModal();
  treeScene.launchTextFirework(text);
  gestureHintEl.classList.add('dimmed');
});

// If opened with a shared ?msg=... link, bloom the blessing fireworks shortly after load!
if (urlMsg) {
  setTimeout(() => {
    treeScene.launchTextFirework(urlMsg);
  }, 1400);
}

// Fullscreen toggle
btnFullscreen.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    showToast('当前环境不支持全屏切换', 2000);
  }
});

document.addEventListener('fullscreenchange', () => {
  document.body.classList.toggle('is-fullscreen', Boolean(document.fullscreenElement));
});

// Postcard PNG export
btnCard.addEventListener('click', () => {
  try {
    const latestWish = wishes.length ? wishes[wishes.length - 1] : '';
    const subtitle = recipient ? `To ${recipient} · 平安夜快乐` : THEMES[currentThemeId].subtitle;
    const dataUrl = treeScene.exportPostcard({
      title: 'Merry Christmas',
      subtitle,
      wish: latestWish,
    });
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `christmas-tree-${currentThemeId}-2026.png`;
    link.click();
    showToast('✦ 圣诞贺卡已保存', 2400);
  } catch {
    showToast('保存贺卡失败，请稍后重试', 2400);
  }
});

// Wish modal open / close / submit
function openWishModal() {
  wishModal.classList.remove('hidden');
  updateWishUI();
  setTimeout(() => wishInput.focus(), 60);
}

function closeWishModal() {
  wishModal.classList.add('hidden');
}

btnWish.addEventListener('click', openWishModal);
wishModal.querySelectorAll('[data-close-wish]').forEach((el) => {
  el.addEventListener('click', closeWishModal);
});

wishForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = wishInput.value.trim();
  if (!text) return;
  wishInput.value = '';
  closeWishModal();

  wishes.push(text);
  if (wishes.length > 12) wishes = wishes.slice(-12);
  saveWishes(wishes);
  updateWishUI();

  treeScene.launchWish(text);
  showToast('✦ 正在放飞你的心愿星…', 2200);
});

// Subtle keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (blindBox.state !== 'closed') {
    if (e.key === 'Escape') blindBox.close();
    return;
  }
  if (!blindBox.albumModal.classList.contains('hidden')) {
    if (e.key === 'Escape') blindBox.closeAlbum();
    return;
  }
  if (!wishModal.classList.contains('hidden')) {
    if (e.key === 'Escape') closeWishModal();
    return;
  }
  if (!fwModal.classList.contains('hidden')) {
    if (e.key === 'Escape') closeFwModal();
    return;
  }
  if (e.key === ' ') {
    e.preventDefault();
    treeScene.triggerRipple();
  } else if (e.key === 'f' || e.key === 'F') {
    treeScene.launchTextFirework(currentFireworkText);
  }
});
