// Holiday Blind Box unboxing modal & collectible album.
// Click any gift box under the tree → zooms up from the exact clicked box color
// → tap/swipe to untie ribbon → tap/swipe up to pop lid → confetti burst & collectible reveal!

const STORAGE_COLLECTION_KEY = 'starlight_tree_blindbox_v1';

const RARITY_META = {
  N: { label: '普通 · N', color: '#cfd8e3', weight: 32 },
  R: { label: '稀有 · R', color: '#7ce0ff', weight: 28 },
  SR: { label: '超稀有 · SR', color: '#f7c96d', weight: 18 },
  SSR: { label: '隐藏款 · SSR', color: '#ff9ee8', weight: 7 },
};

// Individual per-gift drop rates sum to exactly 100.0% for authentic blind-box odds!
// (N total: 50% | R total: 38.5% | SR total: 10% | Hidden SSR: 1.5%)
export const HOLIDAY_GIFTS = [
  {
    id: 'apple',
    name: '丝带平安果',
    rarity: 'N',
    rate: 20.0,
    blessing: '脆甜红润的平安果，愿你往后岁岁皆平安。',
    svg: `<svg viewBox="0 0 120 120" fill="none">
      <defs><radialGradient id="ap" cx="35%" cy="32%" r="70%"><stop offset="0%" stop-color="#ff6b7d"/><stop offset="60%" stop-color="#d41e36"/><stop offset="100%" stop-color="#7c0d1e"/></radialGradient></defs>
      <path d="M60 32 C60 22 65 14 70 12" stroke="#6b4226" stroke-width="5" stroke-linecap="round"/>
      <path d="M63 23 C75 10 92 14 88 26 C81 30 70 28 63 23Z" fill="#3da35d"/>
      <path d="M60 34 C46 24 22 32 24 62 C26 90 46 105 60 98 C74 105 94 90 96 62 C98 32 74 24 60 34Z" fill="url(#ap)"/>
      <ellipse cx="44" cy="52" rx="8" ry="14" transform="rotate(-18 44 52)" fill="rgba(255,255,255,0.28)"/>
      <path d="M24 64 Q60 76 96 64" stroke="#ffd878" stroke-width="6" fill="none"/>
      <circle cx="60" cy="70" r="6" fill="#ffdf8a"/>
    </svg>`,
  },
  {
    id: 'gingerbread',
    name: '肉桂姜饼人',
    rarity: 'N',
    rate: 16.0,
    blessing: '刚出炉的肉桂甜香，愿你每天都被温柔填满。',
    svg: `<svg viewBox="0 0 120 120" fill="none">
      <path d="M60 20a18 18 0 1 1 0 36 18 18 0 0 1 0-36Z" fill="#c98042"/>
      <path d="M40 52 L80 52 L98 62 C104 66 100 76 92 74 L76 68 L80 98 C81 106 68 108 65 98 L60 82 L55 98 C52 108 39 106 40 98 L44 68 L28 74 C20 76 16 66 22 62 Z" fill="#c98042"/>
      <circle cx="53" cy="34" r="3" fill="#fff"/><circle cx="67" cy="34" r="3" fill="#fff"/>
      <path d="M52 44 Q60 51 68 44" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>
      <circle cx="60" cy="64" r="4" fill="#d92b40"/><circle cx="60" cy="76" r="4" fill="#3da35d"/>
      <path d="M44 58 L76 58" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'stocking',
    name: '绒毛圣诞袜',
    rarity: 'N',
    rate: 14.0,
    blessing: '鼓鼓囊囊装满好运，今晚的惊喜已经悄悄送达。',
    svg: `<svg viewBox="0 0 120 120" fill="none">
      <path d="M44 26 L78 26 L78 68 C78 78 96 76 98 89 C100 101 84 106 66 102 C48 98 42 86 44 68 Z" fill="#c92238"/>
      <rect x="38" y="18" width="46" height="16" rx="8" fill="#f7f4ef"/>
      <path d="M44 50 L78 50" stroke="#ffd878" stroke-width="4" stroke-dasharray="6 5"/>
      <circle cx="62" cy="74" r="7" fill="#ffd878"/>
      <circle cx="88" cy="89" r="9" fill="#f7f4ef" opacity="0.28"/>
    </svg>`,
  },
  {
    id: 'reindeer',
    name: '红鼻驯鹿公仔',
    rarity: 'R',
    rate: 12.0,
    blessing: '毛茸茸的小驯鹿，会把一整年的快乐都驮给你。',
    svg: `<svg viewBox="0 0 120 120" fill="none">
      <path d="M38 36 L26 16 M32 26 L20 26 M35 28 L38 14" stroke="#8a5a36" stroke-width="5" stroke-linecap="round"/>
      <path d="M82 36 L94 16 M88 26 L100 26 M85 28 L82 14" stroke="#8a5a36" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="34" cy="48" rx="11" ry="7" transform="rotate(-24 34 48)" fill="#a86d42"/>
      <ellipse cx="86" cy="48" rx="11" ry="7" transform="rotate(24 86 48)" fill="#a86d42"/>
      <ellipse cx="60" cy="64" rx="28" ry="30" fill="#b87c4f"/>
      <ellipse cx="60" cy="74" rx="18" ry="14" fill="#ecd5be"/>
      <circle cx="48" cy="56" r="4" fill="#231710"/><circle cx="72" cy="56" r="4" fill="#231710"/>
      <circle cx="49" cy="55" r="1.4" fill="#fff"/><circle cx="73" cy="55" r="1.4" fill="#fff"/>
      <circle cx="60" cy="71" r="8" fill="#e62b3f"/><ellipse cx="57" cy="68" rx="3" ry="2" fill="rgba(255,255,255,0.5)"/>
      <path d="M36 92 Q60 104 84 92" stroke="#c92238" stroke-width="10" stroke-linecap="round" fill="none"/>
    </svg>`,
  },
  {
    id: 'cocoa',
    name: '热可可棉花糖',
    rarity: 'R',
    rate: 10.0,
    blessing: '捧在手心的温暖甜饮，愿你这个冬天不被寒风吹冷。',
    svg: `<svg viewBox="0 0 120 120" fill="none">
      <path d="M46 24 Q42 16 48 10 M60 22 Q56 14 62 8 M74 24 Q70 16 76 10" stroke="rgba(255,244,224,0.65)" stroke-width="3" stroke-linecap="round" fill="none"/>
      <path d="M84 52 C102 50 104 82 82 84" stroke="#f0e6d8" stroke-width="8" fill="none" stroke-linecap="round"/>
      <rect x="28" y="40" width="58" height="58" rx="14" fill="#b82437"/>
      <ellipse cx="57" cy="42" rx="29" ry="9" fill="#f7f1e8"/>
      <ellipse cx="57" cy="42" rx="24" ry="6" fill="#542e1b"/>
      <rect x="40" y="34" width="12" height="9" rx="3" fill="#fff"/>
      <rect x="55" y="32" width="12" height="9" rx="3" fill="#fff4ea"/>
      <rect x="66" y="36" width="10" height="8" rx="3" fill="#fff"/>
      <path d="M28 68 Q57 76 86 68" stroke="#ffd878" stroke-width="4" fill="none"/>
    </svg>`,
  },
  {
    id: 'wreath',
    name: '冬青金铃花环',
    rarity: 'R',
    rate: 9.0,
    blessing: '松针与金铃编织的小花环，把好运牢牢挂在门前。',
    svg: `<svg viewBox="0 0 120 120" fill="none">
      <circle cx="60" cy="60" r="32" stroke="#1e6b45" stroke-width="18"/>
      <circle cx="60" cy="60" r="32" stroke="#3aa368" stroke-width="8" stroke-dasharray="10 8"/>
      <circle cx="34" cy="44" r="4.5" fill="#e62b3f"/><circle cx="86" cy="42" r="4.5" fill="#e62b3f"/>
      <circle cx="40" cy="84" r="4.5" fill="#e62b3f"/><circle cx="80" cy="82" r="4.5" fill="#e62b3f"/>
      <circle cx="60" cy="27" r="4" fill="#ffd878"/><circle cx="91" cy="62" r="4" fill="#ffd878"/>
      <path d="M60 88 L46 104 L58 100 Z M60 88 L74 104 L62 100 Z" fill="#d92238"/>
      <ellipse cx="48" cy="88" rx="10" ry="6" transform="rotate(-20 48 88)" fill="#e83549"/>
      <ellipse cx="72" cy="88" rx="10" ry="6" transform="rotate(20 72 88)" fill="#e83549"/>
      <circle cx="60" cy="88" r="5" fill="#ffdf85"/>
    </svg>`,
  },
  {
    id: 'snowman',
    name: '红围巾小雪人',
    rarity: 'R',
    rate: 7.5,
    blessing: '乖巧可爱的小雪人，陪你数过每一个闪烁的平安夜。',
    svg: `<svg viewBox="0 0 120 120" fill="none">
      <circle cx="60" cy="78" r="26" fill="#f0f6fc"/>
      <circle cx="60" cy="46" r="19" fill="#f8fbff"/>
      <rect x="44" y="18" width="32" height="14" rx="3" fill="#232c3d"/>
      <rect x="38" y="30" width="44" height="5" rx="2.5" fill="#d92238"/>
      <circle cx="53" cy="43" r="2.8" fill="#1e2430"/><circle cx="67" cy="43" r="2.8" fill="#1e2430"/>
      <path d="M60 47 L75 51 L60 54 Z" fill="#f27d29"/>
      <path d="M44 62 Q60 70 76 62" stroke="#d92238" stroke-width="8" stroke-linecap="round"/>
      <path d="M72 64 L78 82" stroke="#d92238" stroke-width="6" stroke-linecap="round"/>
      <circle cx="60" cy="78" r="2.8" fill="#232c3d"/><circle cx="60" cy="89" r="2.8" fill="#232c3d"/>
    </svg>`,
  },
  {
    id: 'snowglobe',
    name: '水晶飘雪球',
    rarity: 'SR',
    rate: 6.0,
    blessing: '轻轻一摇就漫天落雪，愿你心底永远藏着一座童话小镇。',
    svg: `<svg viewBox="0 0 120 120" fill="none">
      <defs><radialGradient id="sg" cx="35%" cy="28%" r="70%"><stop offset="0%" stop-color="#9ad8ff"/><stop offset="65%" stop-color="#2c598c"/><stop offset="100%" stop-color="#142947"/></radialGradient></defs>
      <circle cx="60" cy="52" r="36" fill="url(#sg)" stroke="#e6f4ff" stroke-width="3"/>
      <path d="M42 74 L78 74 L74 60 L60 52 L46 60 Z" fill="#e8ddd0"/>
      <path d="M40 61 L60 46 L80 61" stroke="#b82437" stroke-width="5" stroke-linejoin="round" fill="none"/>
      <rect x="55" y="61" width="10" height="10" fill="#ffe184"/>
      <circle cx="44" cy="36" r="2.5" fill="#fff"/><circle cx="72" cy="32" r="2" fill="#fff"/>
      <circle cx="66" cy="40" r="2.8" fill="#fff"/><circle cx="38" cy="52" r="2" fill="#fff"/>
      <circle cx="80" cy="48" r="2.2" fill="#fff"/>
      <ellipse cx="44" cy="38" rx="7" ry="13" transform="rotate(28 44 38)" fill="rgba(255,255,255,0.32)"/>
      <path d="M32 82 L88 82 L94 100 L26 100 Z" fill="#6b442a"/>
      <rect x="34" y="88" width="52" height="5" rx="2.5" fill="#f4cf82"/>
    </svg>`,
  },
  {
    id: 'musicbox',
    name: '星光八音盒',
    rarity: 'SR',
    rate: 4.0,
    blessing: '拧动金色发条，让《平安夜》的旋律陪你温柔入眠。',
    svg: `<svg viewBox="0 0 120 120" fill="none">
      <rect x="24" y="54" width="72" height="44" rx="8" fill="#7c1d2e" stroke="#f4cf82" stroke-width="3"/>
      <rect x="30" y="62" width="60" height="28" rx="4" fill="#591220"/>
      <circle cx="60" cy="76" r="9" fill="#f4cf82"/>
      <path d="M96 72 L106 72 L106 84" stroke="#f4cf82" stroke-width="4" stroke-linecap="round"/>
      <path d="M60 16 L64 29 L78 29 L67 37 L71 50 L60 42 L49 50 L53 37 L42 29 L56 29 Z" fill="#ffe38a" stroke="#fff8e0" stroke-width="1.5"/>
      <line x1="60" y1="42" x2="60" y2="54" stroke="#f4cf82" stroke-width="3"/>
    </svg>`,
  },
  {
    id: 'aurorastar',
    name: '极光许愿星',
    rarity: 'SSR',
    rate: 1.5,
    blessing: '万中无一的隐藏款星河至宝！愿你今夜所求皆如愿以偿。',
    svg: `<svg viewBox="0 0 120 120" fill="none">
      <defs><linearGradient id="ssr" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ff9ee8"/><stop offset="50%" stop-color="#ffe89e"/><stop offset="100%" stop-color="#7ceeff"/></linearGradient></defs>
      <circle cx="60" cy="60" r="42" stroke="url(#ssr)" stroke-width="2" stroke-dasharray="6 6" opacity="0.75"/>
      <ellipse cx="60" cy="60" rx="48" ry="18" transform="rotate(-24 60 60)" stroke="url(#ssr)" stroke-width="3" fill="none"/>
      <path d="M60 12 L71 46 L106 60 L71 74 L60 108 L49 74 L14 60 L49 46 Z" fill="url(#ssr)" stroke="#ffffff" stroke-width="2.5"/>
      <circle cx="60" cy="60" r="10" fill="#ffffff"/>
    </svg>`,
  },
];

export class BlindBoxController {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.stage = document.getElementById('blindbox-stage');
    this.boxWrap = document.getElementById('bb-box-wrap');
    this.boxEl = document.getElementById('bb-box');
    this.ribbonEl = document.getElementById('bb-ribbon');
    this.lidEl = document.getElementById('bb-lid');
    this.promptEl = document.getElementById('bb-prompt');
    this.revealEl = document.getElementById('bb-reveal');
    this.giftArtEl = document.getElementById('bb-gift-art');
    this.rarityEl = document.getElementById('bb-rarity');
    this.giftNameEl = document.getElementById('bb-gift-name');
    this.giftMsgEl = document.getElementById('bb-gift-msg');
    this.progressEl = document.getElementById('bb-progress');
    this.confettiCanvas = document.getElementById('bb-confetti');
    this.confettiCtx = this.confettiCanvas ? this.confettiCanvas.getContext('2d') : null;

    this.albumModal = document.getElementById('album-modal');
    this.albumGrid = document.getElementById('album-grid');
    this.albumCount = document.getElementById('album-count');
    this.navBadge = document.getElementById('collection-badge');

    this.state = 'closed'; // 'closed' | 'zooming' | 'ribbon' | 'lid' | 'revealed'
    this.collected = this._loadCollection();
    this.particles = [];
    this.animId = null;

    this._bindEvents();
    this._updateBadges();
  }

  _loadCollection() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_COLLECTION_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  _saveCollection() {
    try {
      localStorage.setItem(STORAGE_COLLECTION_KEY, JSON.stringify(this.collected));
    } catch {
      // Ignore storage errors
    }
  }

  _updateBadges() {
    const count = this.collected.length;
    const total = HOLIDAY_GIFTS.length;
    if (this.navBadge) {
      this.navBadge.textContent = count > 0 ? `${count}` : '';
      this.navBadge.classList.toggle('hidden', count === 0);
    }
    if (this.progressEl) {
      this.progressEl.textContent = `已解锁 ${count} / ${total} 款节日盲盒`;
    }
    if (this.albumCount) {
      this.albumCount.textContent = `已收集 ${count} / ${total} 款`;
    }
  }

  _pickGift() {
    // True weighted random draw strictly matching each gift's individual published drop rate
    const total = HOLIDAY_GIFTS.reduce((sum, g) => sum + g.rate, 0);
    let r = Math.random() * total;
    for (const g of HOLIDAY_GIFTS) {
      r -= g.rate;
      if (r <= 0) return g;
    }
    return HOLIDAY_GIFTS[0];
  }

  _bindEvents() {
    if (!this.stage) return;

    this.boxWrap.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.state === 'ribbon') {
        this._untieRibbon();
      } else if (this.state === 'lid') {
        this._popLidAndReveal();
      }
    });

    // Support tactile swipe-up to pop the lid!
    let touchStartY = 0;
    this.boxWrap.addEventListener('pointerdown', (e) => {
      touchStartY = e.clientY;
    });
    this.boxWrap.addEventListener('pointerup', (e) => {
      const dy = touchStartY - e.clientY;
      if (dy > 38) {
        if (this.state === 'ribbon') this._untieRibbon();
        else if (this.state === 'lid') this._popLidAndReveal();
      }
    });

    document.getElementById('bb-close').addEventListener('click', () => this.close());
    document.getElementById('bb-done').addEventListener('click', () => this.close());
    document.getElementById('bb-open-album').addEventListener('click', () => {
      this.close();
      this.openAlbum();
    });

    document.getElementById('btn-album').addEventListener('click', () => this.openAlbum());
    this.albumModal.querySelectorAll('[data-close-album]').forEach((el) => {
      el.addEventListener('click', () => this.closeAlbum());
    });
  }

  open({ boxColor = '#8c1423', ribbonColor = '#ffd47a', startX = null, startY = null } = {}) {
    if (this.state !== 'closed') return;
    this.state = 'zooming';

    // Apply clicked 3D box's exact palette to the giant CSS blind box
    this.stage.style.setProperty('--bb-box', boxColor);
    this.stage.style.setProperty('--bb-ribbon', ribbonColor);

    // Reset animation classes cleanly
    this.boxWrap.classList.remove('is-untied', 'is-opened', 'is-wiggle');
    this.revealEl.classList.add('hidden');
    this.revealEl.classList.remove('show');
    this.boxWrap.classList.remove('hidden');
    this.promptEl.textContent = '';

    // Start zoom straight from clicked box coordinates if available!
    const ox = startX != null ? startX - window.innerWidth / 2 : 0;
    const oy = startY != null ? startY - window.innerHeight / 2 : 140;
    this.boxWrap.style.transition = 'none';
    this.boxWrap.style.transform = `translate(${ox}px, ${oy}px) scale(0.12) rotate(-10deg)`;
    this.stage.classList.remove('hidden');
    this.stage.classList.add('visible');

    // Trigger silky smooth zoom up to nearly fill the screen!
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.boxWrap.style.transition = 'transform 0.62s cubic-bezier(0.22, 1.12, 0.36, 1)';
        this.boxWrap.style.transform = 'translate(0px, 0px) scale(1) rotate(0deg)';
      });
    });

    setTimeout(() => {
      if (this.state === 'zooming') {
        this.state = 'ribbon';
        this.boxWrap.classList.add('is-wiggle');
        this.promptEl.textContent = '轻点礼盒 · 解开丝带结 🎀';
      }
    }, 640);
  }

  _untieRibbon() {
    this.state = 'lid';
    this.boxWrap.classList.remove('is-wiggle');
    this.boxWrap.classList.add('is-untied');
    this.promptEl.textContent = '再点一下或上滑 · 掀开盒盖 ✨';
    this._fireConfetti(32, ['#ffe28a', '#ffffff', '#ff9db2']);
    if (this.callbacks.onUntie) this.callbacks.onUntie();
  }

  _popLidAndReveal() {
    this.state = 'revealed';
    this.boxWrap.classList.add('is-opened');
    this.promptEl.textContent = '';

    const gift = this._pickGift();
    const isNew = !this.collected.includes(gift.id);
    if (isNew) {
      this.collected.push(gift.id);
      this._saveCollection();
      this._updateBadges();
    }

    const meta = RARITY_META[gift.rarity];
    this._fireConfetti(
      gift.rarity === 'SSR' ? 120 : 84,
      gift.rarity === 'SSR'
        ? ['#ff9ee8', '#ffe38a', '#7ceeff', '#ffffff']
        : ['#ffe28a', '#ff7a8a', '#72f0b8', '#7ce8ff', '#fff7e6']
    );

    if (this.callbacks.onReveal) this.callbacks.onReveal(gift);

    setTimeout(() => {
      if (this.state !== 'revealed') return;
      this.boxWrap.classList.add('hidden');
      this.giftArtEl.innerHTML = gift.svg;
      this.rarityEl.textContent = `${meta.label} · 爆率 ${gift.rate}%${isNew ? ' · 新解锁' : ''}`;
      this.rarityEl.style.color = meta.color;
      this.rarityEl.style.borderColor = meta.color;
      this.rarityEl.classList.toggle('is-ssr', gift.rarity === 'SSR');
      this.giftNameEl.textContent = gift.name;
      this.giftMsgEl.textContent = gift.blessing;
      this._updateBadges();

      this.revealEl.classList.remove('hidden');
      requestAnimationFrame(() => this.revealEl.classList.add('show'));
    }, 520);
  }

  close() {
    if (this.state === 'closed') return;
    this.state = 'closed';
    this.stage.classList.remove('visible');
    setTimeout(() => {
      if (this.state === 'closed') {
        this.stage.classList.add('hidden');
      }
    }, 320);
  }

  openAlbum() {
    this._updateBadges();
    this.albumGrid.innerHTML = '';
    for (const g of HOLIDAY_GIFTS) {
      const owned = this.collected.includes(g.id);
      const cell = document.createElement('div');
      cell.className = `album-cell${owned ? ' owned' : ' locked'}${g.rarity === 'SSR' ? ' is-ssr' : ''}`;
      cell.innerHTML = owned
        ? `<div class="album-art">${g.svg}</div><div class="album-name">${g.name}</div><div class="album-rarity" style="color:${RARITY_META[g.rarity].color}">${g.rarity} · ${g.rate}%</div>`
        : `<div class="album-silhouette">?</div><div class="album-name">待解锁</div><div class="album-rarity">${g.rarity} · ${g.rate}%</div>`;
      this.albumGrid.appendChild(cell);
    }
    this.albumModal.classList.remove('hidden');
  }

  closeAlbum() {
    this.albumModal.classList.add('hidden');
  }

  _fireConfetti(count, colors) {
    if (!this.confettiCanvas || !this.confettiCtx) return;
    this.confettiCanvas.width = window.innerWidth;
    this.confettiCanvas.height = window.innerHeight;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;

    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 14;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 6,
        size: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        rotVel: (Math.random() - 0.5) * 0.28,
        col: colors[i % colors.length],
        life: 1.0,
      });
    }
    if (!this.animId) this._stepConfetti();
  }

  _stepConfetti() {
    const ctx = this.confettiCtx;
    ctx.clearRect(0, 0, this.confettiCanvas.width, this.confettiCanvas.height);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.24;
      p.vx *= 0.99;
      p.rot += p.rotVel;
      p.life -= 0.0085;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.col;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      ctx.restore();
    }

    if (this.particles.length > 0) {
      this.animId = requestAnimationFrame(() => this._stepConfetti());
    } else {
      ctx.clearRect(0, 0, this.confettiCanvas.width, this.confettiCanvas.height);
      this.animId = null;
    }
  }
}
