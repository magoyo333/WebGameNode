// --- Player Data & Skill Logic ---
function updateGoldHUD() {
    const el = document.getElementById('gold-hud-amount');
    if (el) el.textContent = playerGold;
    const legacy = document.getElementById('gold-text');
    if (legacy) legacy.textContent = `GOLD: ${playerGold}`;
}

// ============================================================
//  랜덤 드랍 박스 시스템
// ============================================================
const LOOT_BOX_RARITIES = {
    common:    { color: '#c8c8c8', glow: '#aaaaaa', rim: '#eeeeee', goldMin: 2,   goldMax: 6,   xpMin: 5,   xpMax: 20,  label: 'COMMON',    icon: '□' },
    uncommon:  { color: '#00dd55', glow: '#00ff66', rim: '#88ffbb', goldMin: 5,   goldMax: 15,  xpMin: 20,  xpMax: 60,  label: 'UNCOMMON',  icon: '◆' },
    rare:      { color: '#2277ff', glow: '#55aaff', rim: '#99ccff', goldMin: 15,  goldMax: 40,  xpMin: 60,  xpMax: 150, label: 'RARE',      icon: '★' },
    epic:      { color: '#cc33ff', glow: '#ee77ff', rim: '#ddaaff', goldMin: 40,  goldMax: 100, xpMin: 150, xpMax: 350, label: 'EPIC',      icon: '✦' },
    legendary: { color: '#ffaa00', glow: '#ffdd33', rim: '#ffe899', goldMin: 100, goldMax: 280, xpMin: 350, xpMax: 900, label: 'LEGENDARY', icon: '◈' },
};

// 드랍 확률 테이블 (누적 0~1)
// 전체 드랍율 ≈ 35% — 나머지 65%는 노드랍
const LOOT_BOX_DROP_TABLE = [
    { rarity: 'legendary', cumulative: 0.002  },   // 0.2 %
    { rarity: 'epic',      cumulative: 0.012  },   // 1.0 %
    { rarity: 'rare',      cumulative: 0.052  },   // 4.0 %
    { rarity: 'uncommon',  cumulative: 0.152  },   // 10  %
    { rarity: 'common',    cumulative: 0.352  },   // 20  %
    // > 0.352 → no drop
];

/**
 * 몬스터 사망 위치에 랜덤 박스를 드랍합니다.
 * @param {number} x @param {number} y @param {boolean} isBoss 보스면 드랍 확률 1
 */
function tryDropLootBox(x, y, isBoss = false) {
    const roll = Math.random();
    let rarity = null;
    if (isBoss) {
        // 보스는 rare 이상 고정 드랍
        const bossRoll = Math.random();
        rarity = bossRoll < 0.05 ? 'legendary' : bossRoll < 0.25 ? 'epic' : 'rare';
    } else {
        for (const entry of LOOT_BOX_DROP_TABLE) {
            if (roll < entry.cumulative) { rarity = entry.rarity; break; }
        }
    }
    if (!rarity) return; // no drop

    const cfg = LOOT_BOX_RARITIES[rarity];
    const gold = cfg.goldMin + Math.floor(Math.random() * (cfg.goldMax - cfg.goldMin + 1));
    const xp   = cfg.xpMin  + Math.floor(Math.random() * (cfg.xpMax  - cfg.xpMin  + 1));

    // 작은 스캐터 이동
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 60;
    dropItems.push({
        type:         'loot_box',
        rarity,
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius:       12,
        life:         12,         // 12초 후 소멸
        maxLife:      12,
        goldReward:   gold,
        xpReward:     xp,
        pulseT:       0,
        collected:    false,
    });
}

// ============================================================
//  게임 인벤토리 시스템 (우측 슬라이드 패널)
// ============================================================
const GAME_INV_STORAGE_KEY = 'nodebuster_game_inventory';
const GAME_INV_DEFAULT_SLOTS = 20;

// 아이템 정의 (타입 → 아이콘/이름/설명/희귀도)
const GAME_ITEM_DEFS = {
    // 소모품
    repair_kit:      { icon: '🔧', name: '수리 키트',         rarity: 'common',    desc: '타워 HP를 20% 회복합니다.', type: 'consumable' },
    energy_core:     { icon: '⚡', name: '에너지 코어',        rarity: 'uncommon',  desc: '다음 웨이브 동안 공격속도 +30%.', type: 'consumable' },
    shield_frag:     { icon: '🛡️', name: '실드 파편',          rarity: 'uncommon',  desc: '일시적으로 데미지 차단막을 생성합니다.', type: 'consumable' },
    gold_booster:    { icon: '💰', name: '골드 부스터',        rarity: 'rare',      desc: '10초 동안 골드 획득량 2배.', type: 'consumable' },
    emp_grenade:     { icon: '💥', name: 'EMP 수류탄',         rarity: 'rare',      desc: '화면 내 모든 적을 0.5초 스턴.', type: 'consumable' },
    // 재료 — 기본
    scrap_metal:        { icon: '🪛', name: '고철 조각',       rarity: 'common',    desc: '가장 흔한 기초 재료. 조합 재료로 사용됩니다.', type: 'material' },
    crystal_shard:      { icon: '💎', name: '크리스탈 파편',   rarity: 'uncommon',  desc: '중급 조합의 핵심 재료입니다.', type: 'material' },
    void_essence:       { icon: '🌀', name: '공허 정수',       rarity: 'epic',      desc: '전설급 조합 필수 재료입니다.', type: 'material' },
    // 재료 — 중간 (조합으로만 생성)
    refined_alloy:      { icon: '⚙️', name: '정제 합금',       rarity: 'uncommon',  desc: '고철 조각을 정제한 합금. 고급 제작 재료.', type: 'material' },
    resonance_crystal:  { icon: '🔮', name: '공명 결정',       rarity: 'rare',      desc: '크리스탈 파편을 결정화한 희귀 재료.', type: 'material' },
    void_fragment:      { icon: '✨', name: '공허 파편',       rarity: 'epic',      desc: '공허 정수를 응축한 최상급 조합 재료.', type: 'material' },
    // 상자 (수집 → 인벤토리 → 개봉)
    loot_box_common:    { icon: '📦', name: '일반 상자',   rarity: 'common',    desc: '개봉하면 Gold·XP·재료를 획득합니다. [인벤토리에서 개봉]', type: 'loot_box' },
    loot_box_uncommon:  { icon: '💚', name: '고급 상자',   rarity: 'uncommon',  desc: '개봉하면 Gold·XP·재료를 획득합니다. [인벤토리에서 개봉]', type: 'loot_box' },
    loot_box_rare:      { icon: '💙', name: '희귀 상자',   rarity: 'rare',      desc: '개봉하면 Gold·XP·재료를 획득합니다. [인벤토리에서 개봉]', type: 'loot_box' },
    loot_box_epic:      { icon: '💜', name: '영웅 상자',   rarity: 'epic',      desc: '개봉하면 Gold·XP·재료를 획득합니다. [인벤토리에서 개봉]', type: 'loot_box' },
    loot_box_legendary: { icon: '⭐', name: '전설 상자',   rarity: 'legendary', desc: '개봉하면 Gold·XP·재료를 획득합니다. [인벤토리에서 개봉]', type: 'loot_box' },
    // 장비
    turret_chip:     { icon: '🔩', name: '터렛 칩',            rarity: 'uncommon',  desc: '장착 시 사거리 +10%.', type: 'equipment' },
    phase_lens:      { icon: '🔭', name: '위상 렌즈',          rarity: 'rare',      desc: '장착 시 크리티컬 확률 +8%.', type: 'equipment' },
    quantum_module:  { icon: '🧬', name: '퀀텀 모듈',          rarity: 'epic',      desc: '장착 시 공격속도 +20%, 데미지 +15%.', type: 'equipment' },
    stellar_core:    { icon: '⭐', name: '항성 코어',          rarity: 'legendary', desc: '모든 스탯 +25%. 타워에 하나만 장착 가능.', type: 'equipment' },
};

const RARITY_COLORS = {
    common: '#aaa',
    uncommon: '#00dc50',
    rare: '#3c82ff',
    epic: '#b43cff',
    legendary: '#ffa500',
};

// 저장된 인벤 불러오기 (슬롯 배열 — null 은 빈 슬롯)
let gameInventoryData = JSON.parse(localStorage.getItem(GAME_INV_STORAGE_KEY)) || Array(GAME_INV_DEFAULT_SLOTS).fill(null);
// 슬롯 수가 부족하면 늘리기 (세이브 이전 버전 호환)
if (gameInventoryData.length < GAME_INV_DEFAULT_SLOTS) {
    gameInventoryData = gameInventoryData.concat(Array(GAME_INV_DEFAULT_SLOTS - gameInventoryData.length).fill(null));
}
let gameInvSelectedSlot = -1; // 현재 선택된 슬롯 인덱스
let gameInvOpen = false;

function saveGameInventory() {
    localStorage.setItem(GAME_INV_STORAGE_KEY, JSON.stringify(gameInventoryData));
}

/**
 * 인벤토리에 아이템 추가. qty 기본값 1.
 * 같은 타입의 스택 가능한 아이템(consumable/material)이 있으면 수량 합산.
 * 빈 슬롯이 없으면 false 반환.
 */
function addGameInventoryItem(itemId, qty = 1) {
    const def = GAME_ITEM_DEFS[itemId];
    if (!def) return false;
    const stackable = def.type === 'consumable' || def.type === 'material' || def.type === 'loot_box';
    if (stackable) {
        const existing = gameInventoryData.findIndex(s => s && s.id === itemId);
        if (existing !== -1) {
            gameInventoryData[existing].qty = (gameInventoryData[existing].qty || 1) + qty;
            saveGameInventory();
            renderGameInventory();
            return true;
        }
    }
    const empty = gameInventoryData.findIndex(s => s === null);
    if (empty === -1) return false; // full
    gameInventoryData[empty] = { id: itemId, qty };
    saveGameInventory();
    renderGameInventory();
    return true;
}

function removeGameInventoryItem(slotIndex, qty = 1) {
    const slot = gameInventoryData[slotIndex];
    if (!slot) return;
    slot.qty = (slot.qty || 1) - qty;
    if (slot.qty <= 0) gameInventoryData[slotIndex] = null;
    saveGameInventory();
    renderGameInventory();
}

function renderGameInventory() {
    const grid = document.getElementById('game-inv-grid');
    const countEl = document.getElementById('game-inv-slots-count');
    if (!grid) return;

    const usedSlots = gameInventoryData.filter(s => s !== null).length;
    const totalSlots = gameInventoryData.length;
    if (countEl) countEl.textContent = `${usedSlots} / ${totalSlots}`;

    grid.innerHTML = '';
    gameInventoryData.forEach((slot, i) => {
        const el = document.createElement('div');
        el.className = 'game-inv-slot';
        el.dataset.index = i;

        if (!slot) {
            el.classList.add('empty');
            el.innerHTML = '';
        } else {
            const def = GAME_ITEM_DEFS[slot.id] || { icon: '❓', name: slot.id, rarity: 'common', desc: '' };
            el.classList.add(`rarity-${def.rarity}`);
            if (i === gameInvSelectedSlot) el.classList.add('selected');
            const qtyTag = (slot.qty > 1) ? `<span class="slot-qty">x${slot.qty}</span>` : '';
            if (def.type === 'loot_box') {
                // CSS 변수 대신 인라인 SVG 박스 아이콘 (등급 색상 적용)
                const rarityKey = slot.id.replace('loot_box_', '');
                const rc = LOOT_BOX_RARITIES[rarityKey] || {};
                const c = rc.color || '#888888';
                const r = rc.rim   || c;
                el.innerHTML = `<span class="slot-icon">
                    <svg class="slot-box-svg" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg">
                      <rect x="1" y="3" width="26" height="9" rx="2" fill="${c}28" stroke="${c}" stroke-width="1.5"/>
                      <rect x="10" y="3" width="8" height="9" fill="${r}55" rx="1"/>
                      <rect x="2" y="12" width="24" height="13" rx="2" fill="${c}1e" stroke="${c}" stroke-width="1.5"/>
                      <rect x="10" y="12" width="8" height="13" fill="${r}40"/>
                      <rect x="5" y="15" width="7" height="3" rx="1" fill="${c}55"/>
                    </svg></span>${qtyTag}`;
            } else {
                el.innerHTML = `<span class="slot-icon">${def.icon}</span>${qtyTag}`;
            }
        }

        el.addEventListener('click', () => onGameInvSlotClick(i));
        grid.appendChild(el);
    });
}

function onGameInvSlotClick(index) {
    const slot = gameInventoryData[index];
    const tooltip = document.getElementById('game-inv-tooltip');
    const footer = document.getElementById('game-inv-footer-hint');

    if (!slot) {
        gameInvSelectedSlot = -1;
        if (tooltip) tooltip.classList.add('hidden');
        if (footer) footer.textContent = '슬롯을 클릭하면 아이템 정보가 표시됩니다';
        renderGameInventory();
        return;
    }

    if (gameInvSelectedSlot === index) {
        // 두 번 클릭 — 선택 해제
        gameInvSelectedSlot = -1;
        if (tooltip) tooltip.classList.add('hidden');
        if (footer) footer.textContent = '슬롯을 클릭하면 아이템 정보가 표시됩니다';
    } else {
        gameInvSelectedSlot = index;
        const def = GAME_ITEM_DEFS[slot.id] || { icon: '❓', name: slot.id, rarity: 'common', desc: '알 수 없는 아이템' };
        const rarityLabel = { common: 'COMMON', uncommon: 'UNCOMMON', rare: 'RARE', epic: 'EPIC', legendary: 'LEGENDARY' }[def.rarity] || '';
        const rarityColor = RARITY_COLORS[def.rarity] || '#aaa';
        if (tooltip) {
            tooltip.classList.remove('hidden');
            const isBox = def.type === 'loot_box';
            tooltip.innerHTML = `<div class="tip-name">${def.icon} ${def.name}</div><div class="tip-rarity" style="color:${rarityColor}">${rarityLabel}</div><div class="tip-desc">${def.desc}</div>${isBox ? `<button class="tip-open-btn" data-slot="${index}">🎁 개봉하기</button>` : ''}`;
            if (isBox) {
                tooltip.querySelector('.tip-open-btn')?.addEventListener('click', () => openLootBoxFromInventory(index));
            }
        }
        if (footer) footer.textContent = `수량: ${slot.qty || 1}`;
    }
    renderGameInventory();
}

function toggleGameInventory() {
    gameInvOpen = !gameInvOpen;
    const panel = document.getElementById('game-inventory-panel');
    if (panel) panel.classList.toggle('open', gameInvOpen);
    document.body.classList.toggle('game-inv-open', gameInvOpen);
    if (gameInvOpen) {
        if (currentInvTab === 'crafting') {
            const activeCat = document.querySelector('.craft-cat-btn.active')?.dataset.cat || 'all';
            renderCraftingPanel(activeCat);
        } else {
            renderGameInventory();
        }
    }
}

function closeGameInventory() {
    gameInvOpen = false;
    const panel = document.getElementById('game-inventory-panel');
    if (panel) panel.classList.remove('open');
    document.body.classList.remove('game-inv-open');
}

/** 인벤토리 슬롯의 상자를 개봉해 보상 지급 */
function openLootBoxFromInventory(slotIndex) {
    const slot = gameInventoryData[slotIndex];
    if (!slot || !slot.id.startsWith('loot_box_')) return;

    const rarityKey = slot.id.replace('loot_box_', '');
    const cfg = LOOT_BOX_RARITIES[rarityKey];
    if (!cfg) return;

    // 상자 1개 소비
    slot.qty = (slot.qty || 1) - 1;
    if (slot.qty <= 0) gameInventoryData[slotIndex] = null;
    saveGameInventory();

    // 보상 계산
    const gold = cfg.goldMin + Math.floor(Math.random() * (cfg.goldMax - cfg.goldMin + 1));
    const xp   = cfg.xpMin  + Math.floor(Math.random() * (cfg.xpMax  - cfg.xpMin  + 1));

    // 보상 지급
    playerGold += gold;
    updateGoldHUD();
    playerXP += xp;
    checkLevelUp();

    // 재료 드랍
    const matDrops = LOOT_BOX_MATERIAL_DROPS[rarityKey] || [];
    const matGained = [];
    for (const drop of matDrops) {
        if (Math.random() < drop.chance) {
            const qty = drop.qty[0] + Math.floor(Math.random() * (drop.qty[1] - drop.qty[0] + 1));
            if (addGameInventoryItem(drop.id, qty)) {
                const mDef = GAME_ITEM_DEFS[drop.id];
                matGained.push(`${mDef ? mDef.icon : ''}×${qty}`);
            }
        }
    }

    saveProgress();
    updateHUD();

    // 파티클 이펙트 (게임 중일 때만)
    if (typeof tower !== 'undefined' && gameState === 'playing') {
        const col = cfg.color;
        for (let p = 0; p < 20; p++) {
            const a = Math.random() * Math.PI * 2;
            const s = 100 + Math.random() * 200;
            particles.push({ x: tower.x, y: tower.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.8, size: 3 + Math.random() * 5, color: col, type: 'sparkle' });
        }
        particles.push({ x: tower.x, y: tower.y, vx: 0, vy: 0, life: 0.4, size: 60, color: col, type: 'flash' });
        particles.push({ x: tower.x, y: tower.y - 15, vx: 0, vy: -80, life: 1.5, size: 15, color: cfg.glow, type: 'goldtext', text: `+${gold}G  +${xp}XP` });
        if (matGained.length) {
            particles.push({ x: tower.x, y: tower.y - 38, vx: 0, vy: -50, life: 1.3, size: 12, color: '#aaffcc', type: 'goldtext', text: matGained.join('  ') });
        }
    }

    if (currentMode === 'observatory') {
        addObservatoryLog(`📦 [${cfg.label}] 개봉: +${gold}G +${xp}XP${matGained.length ? ' | ' + matGained.join(' ') : ''}`);
    }

    // 툴팁·푸터 초기화 후 인벤 재렌더
    gameInvSelectedSlot = -1;
    const tooltip = document.getElementById('game-inv-tooltip');
    const footer  = document.getElementById('game-inv-footer-hint');
    if (tooltip) tooltip.classList.add('hidden');
    if (footer)  footer.textContent = '슬롯을 클릭하면 아이템 정보가 표시됩니다';
    renderGameInventory();

    // ── 개봉 애니메이션 오버레이 ──
    showBoxOpenAnimation(cfg, gold, xp, matGained);
}

/**
 * 상자 개봉 2단계 애니메이션
 *   Phase 1 (0~0.95s): CSS 상자 흔들기 → 뚜껑 날아가기 + 스파크
 *   Phase 2 (0.95s~):  보상 카드 (등급, 골드 카운트업, XP, 재료)
 */
function showBoxOpenAnimation(cfg, gold, xp, matGained) {
    const overlay  = document.getElementById('box-open-overlay');
    if (!overlay) return;

    const bg       = document.getElementById('box-open-overlay-bg');
    const stage    = document.getElementById('box-anim-stage');
    const animWrap = document.getElementById('box-anim-wrap');
    const lidEl    = document.getElementById('box-lid-el');
    const bodyEl   = document.getElementById('box-body-el');
    const sparksEl = document.getElementById('box-sparks');
    const card     = document.getElementById('box-open-card');
    const badge    = document.getElementById('box-open-rarity-badge');
    const goldNum  = document.getElementById('box-open-gold-num');
    const xpLine   = document.getElementById('box-open-xp-line');
    const matsLine = document.getElementById('box-open-mats-line');

    const col  = cfg.color || '#aaaaaa';
    const glow = cfg.glow  || col;
    const rim  = cfg.rim   || col;

    // ── CSS 변수 주입 (상자 색상) ────────────────────────────
    const vars = {
        '--box-color-bg': `${col}22`,
        '--box-rim':      rim,
        '--box-glow':     glow,
        '--box-glow-dim': `${glow}30`,
        '--box-ribbon':   `${rim}44`,
    };
    Object.entries(vars).forEach(([k, v]) => overlay.style.setProperty(k, v));

    // ── 배경 ────────────────────────────────────────────────
    bg.style.background = `radial-gradient(ellipse at center, ${col}3a 0%, rgba(2,4,14,0.96) 70%)`;

    // ── 보상 카드 내용 세팅 (Phase 2용) ─────────────────────
    badge.textContent  = cfg.label || 'BOX';
    badge.style.color  = col;
    card.style.boxShadow = `0 0 30px ${glow}99, 0 0 8px ${glow}44`;
    goldNum.textContent  = '+0G';
    xpLine.textContent   = `+${xp.toLocaleString()} XP`;
    matsLine.textContent = matGained.length ? matGained.join('   ') : '';
    matsLine.style.display = matGained.length ? '' : 'none';

    // ── 초기 상태 설정 ───────────────────────────────────────
    card.style.display       = 'none';
    stage.style.display      = 'flex';
    stage.style.opacity      = '1';
    stage.style.transform    = '';
    stage.style.animation    = '';
    lidEl.style.opacity      = '1';
    lidEl.style.animation    = '';
    bodyEl.style.animation   = '';
    sparksEl.innerHTML       = '';

    // 이미 열려 있던 경우 closing 클래스 제거
    overlay.classList.remove('hidden', 'closing');
    overlay.style.animation = '';

    // ── 탭 닫기 / 자동닫기 등록 (Phase 2 진입 후 설정) ──────
    let autoCloseTimer = null;
    const onTap = () => {
        clearTimeout(autoCloseTimer);
        overlay.removeEventListener('click', onTap);
        closeBoxOpenOverlay(overlay);
    };

    // ── Phase 1-A: 상자 흔들기 (0ms~450ms) ─────────────────
    animWrap.style.animation = 'none';
    void animWrap.offsetWidth;
    animWrap.style.animation = 'boxShake 0.45s ease-in-out';

    // ── Phase 1-B: 뚜껑 날아가기 + 스파크 (450ms) ───────────
    setTimeout(() => {
        // 뚜껑 날아가기
        lidEl.style.animation = 'lidFlyOff 0.5s cubic-bezier(0.22, 0.61, 0.36, 1) forwards';

        // 본체 내부 글로우
        bodyEl.style.animation = 'bodyOpenGlow 0.45s 0.08s ease forwards';

        // 스파크 8방향 생성
        const sparkDirs = [
            [-38,-68],[  0,-76],[ 38,-68],[ 62,-22],
            [ 56, 26],[  0, 34],[-56, 26],[-62,-22],
        ];
        sparkDirs.forEach(([sx, sy], i) => {
            const s = document.createElement('div');
            s.className = 'box-spark';
            s.style.setProperty('--sx', `${sx}px`);
            s.style.setProperty('--sy', `${sy}px`);
            s.style.animationDelay = `${i * 22}ms`;
            const sz = 5 + Math.random() * 5;
            s.style.width  = `${sz}px`;
            s.style.height = `${sz}px`;
            sparksEl.appendChild(s);
        });
    }, 450);

    // ── Phase 2: 보상 카드 (950ms) ──────────────────────────
    setTimeout(() => {
        // 스테이지 페이드아웃
        stage.style.animation = 'stageFadeOut 0.2s ease forwards';
        setTimeout(() => {
            stage.style.display = 'none';

            // 카드 요소 애니메이션 리셋 (연속 개봉 시 재생을 위해)
            const reAnim = (el) => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; };
            [card, badge, goldNum, xpLine, matsLine].forEach(reAnim);

            card.style.display = 'flex';

            // 골드 카운트업 (goldNumPop 0.28s 이후 시작, 700ms 동안)
            const dur = 700;
            const t0  = performance.now();
            const tick = (now) => {
                const p = Math.min((now - t0) / dur, 1);
                const eased = 1 - (1 - p) * (1 - p); // ease-out quad
                goldNum.textContent = `+${Math.floor(eased * gold).toLocaleString()}G`;
                if (p < 1) requestAnimationFrame(tick);
                else       goldNum.textContent = `+${gold.toLocaleString()}G`;
            };
            setTimeout(() => requestAnimationFrame(tick), 280);

            // 자동 닫기 2.8s
            autoCloseTimer = setTimeout(() => {
                overlay.removeEventListener('click', onTap);
                closeBoxOpenOverlay(overlay);
            }, 2800);
            overlay.addEventListener('click', onTap);
        }, 200);
    }, 950);
}

function closeBoxOpenOverlay(overlay) {
    if (!overlay || overlay.classList.contains('hidden')) return;
    overlay.classList.add('closing');
    overlay.addEventListener('animationend', () => {
        overlay.classList.add('hidden');
        overlay.classList.remove('closing');
    }, { once: true });
}

// 버튼 이벤트 연결 (DOM ready 후)
document.addEventListener('DOMContentLoaded', () => {
    const btnInv = document.getElementById('btn-game-inventory');
    if (btnInv) btnInv.addEventListener('click', toggleGameInventory);

    const btnClose = document.getElementById('btn-game-inv-close');
    if (btnClose) btnClose.addEventListener('click', closeGameInventory);

    // 테스트용: 시작 아이템 없으면 샘플 지급
    if (gameInventoryData.every(s => s === null)) {
        addGameInventoryItem('repair_kit', 3);
        addGameInventoryItem('scrap_metal', 5);
        addGameInventoryItem('energy_core', 1);
        addGameInventoryItem('shield_frag', 1);
    }
    renderGameInventory();

    // 조합 탭 버튼
    document.getElementById('tab-inventory')?.addEventListener('click', () => switchInvTab('inventory'));
    document.getElementById('tab-crafting')?.addEventListener('click', () => switchInvTab('crafting'));

    // 카테고리 필터 버튼
    document.querySelectorAll('.craft-cat-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.craft-cat-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderCraftingPanel(btn.dataset.cat);
        });
    });
});

// ============================================================
//  조합 시스템 (Crafting System)
// ============================================================

// ── 드랍 박스 등급별 재료 추가 드랍 테이블 ──────────────────────────
const LOOT_BOX_MATERIAL_DROPS = {
    common:    [ { id: 'scrap_metal',      qty: [1, 2], chance: 0.50 } ],
    uncommon:  [ { id: 'scrap_metal',      qty: [2, 4], chance: 0.35 },
                 { id: 'crystal_shard',    qty: [1, 1], chance: 0.25 } ],
    rare:      [ { id: 'crystal_shard',    qty: [1, 3], chance: 0.55 },
                 { id: 'refined_alloy',    qty: [1, 1], chance: 0.20 } ],
    epic:      [ { id: 'crystal_shard',    qty: [2, 4], chance: 0.60 },
                 { id: 'void_essence',     qty: [1, 1], chance: 0.65 } ],
    legendary: [ { id: 'void_essence',     qty: [2, 3], chance: 1.00 },
                 { id: 'resonance_crystal',qty: [1, 1], chance: 0.60 } ],
};

// ── 레시피 전체 정의 ─────────────────────────────────────────────────
const CRAFT_RECIPES = [
    // 중간 재료 제작
    { id: 'r_refined_alloy',      category: 'material',   result: { id: 'refined_alloy',      qty: 1 },
      materials: [{ id: 'scrap_metal',        qty: 5  }],                                                         goldCost: 20   },
    { id: 'r_resonance_crystal',  category: 'material',   result: { id: 'resonance_crystal',  qty: 1 },
      materials: [{ id: 'crystal_shard',      qty: 4  }],                                                         goldCost: 50   },
    { id: 'r_void_fragment',      category: 'material',   result: { id: 'void_fragment',       qty: 1 },
      materials: [{ id: 'void_essence',       qty: 2  }, { id: 'resonance_crystal', qty: 1 }],                   goldCost: 120  },
    // 소모품 제작
    { id: 'r_repair_kit',         category: 'consumable', result: { id: 'repair_kit',          qty: 2 },
      materials: [{ id: 'scrap_metal',        qty: 3  }],                                                         goldCost: 10   },
    { id: 'r_energy_core',        category: 'consumable', result: { id: 'energy_core',         qty: 1 },
      materials: [{ id: 'refined_alloy',      qty: 1  }, { id: 'crystal_shard',    qty: 1 }],                    goldCost: 30   },
    { id: 'r_shield_frag',        category: 'consumable', result: { id: 'shield_frag',         qty: 1 },
      materials: [{ id: 'crystal_shard',      qty: 3  }],                                                         goldCost: 25   },
    { id: 'r_gold_booster',       category: 'consumable', result: { id: 'gold_booster',        qty: 1 },
      materials: [{ id: 'resonance_crystal',  qty: 1  }, { id: 'scrap_metal',      qty: 5 }],                    goldCost: 80   },
    { id: 'r_emp_grenade',        category: 'consumable', result: { id: 'emp_grenade',         qty: 1 },
      materials: [{ id: 'void_essence',       qty: 1  }, { id: 'refined_alloy',    qty: 2 }],                    goldCost: 150  },
    // 장비 제작
    { id: 'r_turret_chip',        category: 'equipment',  result: { id: 'turret_chip',         qty: 1 },
      materials: [{ id: 'scrap_metal',        qty: 10 }, { id: 'refined_alloy',    qty: 2 }],                    goldCost: 80   },
    { id: 'r_phase_lens',         category: 'equipment',  result: { id: 'phase_lens',          qty: 1 },
      materials: [{ id: 'resonance_crystal',  qty: 2  }, { id: 'refined_alloy',    qty: 3 }],                    goldCost: 200  },
    { id: 'r_quantum_module',     category: 'equipment',  result: { id: 'quantum_module',      qty: 1 },
      materials: [{ id: 'resonance_crystal',  qty: 4  }, { id: 'void_essence',     qty: 2 }, { id: 'refined_alloy', qty: 2 }], goldCost: 500  },
    { id: 'r_stellar_core',       category: 'equipment',  result: { id: 'stellar_core',        qty: 1 },
      materials: [{ id: 'void_fragment',      qty: 3  }, { id: 'resonance_crystal',qty: 5 }, { id: 'void_essence',  qty: 5 }], goldCost: 1500 },
];

// ── 헬퍼 함수 ────────────────────────────────────────────────────────

/** 인벤토리에서 특정 아이템 총 수량 반환 */
function countInventoryItem(itemId) {
    return gameInventoryData.reduce((sum, s) => s && s.id === itemId ? sum + (s.qty || 1) : sum, 0);
}

/** 인벤토리에서 수량만큼 소비 (수량 감소, 0이면 슬롯 null) */
function consumeInventoryItem(itemId, qty) {
    let remaining = qty;
    for (let i = 0; i < gameInventoryData.length && remaining > 0; i++) {
        const s = gameInventoryData[i];
        if (!s || s.id !== itemId) continue;
        const take = Math.min(s.qty || 1, remaining);
        s.qty = (s.qty || 1) - take;
        if (s.qty <= 0) gameInventoryData[i] = null;
        remaining -= take;
    }
    saveGameInventory();
}

/** 인벤토리에 빈 슬롯 수 반환 */
function freeInventorySlots() {
    return gameInventoryData.filter(s => s === null).length;
}

/**
 * 레시피 제작 가능 여부 확인
 * @returns {{ ok: boolean, reason: string }}
 */
function canCraft(recipe) {
    if (playerGold < recipe.goldCost)
        return { ok: false, reason: 'gold' };
    for (const mat of recipe.materials) {
        if (countInventoryItem(mat.id) < mat.qty)
            return { ok: false, reason: 'material', lacking: mat.id };
    }
    // 결과물이 스택 가능하면 슬롯 불필요, 아니면 빈 슬롯 필요
    const def = GAME_ITEM_DEFS[recipe.result.id];
    const stackable = def && (def.type === 'consumable' || def.type === 'material');
    const alreadyHas = stackable && gameInventoryData.some(s => s && s.id === recipe.result.id);
    if (!alreadyHas && freeInventorySlots() < 1)
        return { ok: false, reason: 'full' };
    return { ok: true, reason: '' };
}

/**
 * 실제 제작 실행
 * @returns {boolean} 성공 여부
 */
function executeCraft(recipe) {
    const check = canCraft(recipe);
    if (!check.ok) return false;

    // 재료 소비
    for (const mat of recipe.materials) consumeInventoryItem(mat.id, mat.qty);
    playerGold -= recipe.goldCost;
    updateGoldHUD();

    // 결과물 지급
    addGameInventoryItem(recipe.result.id, recipe.result.qty);
    saveProgress();
    return true;
}

// ── 탭 전환 ─────────────────────────────────────────────────────────
let currentInvTab = 'inventory';

function switchInvTab(tab) {
    currentInvTab = tab;
    const invContent   = document.getElementById('game-inv-content-inv');
    const craftContent = document.getElementById('game-inv-content-craft');
    const tabInv       = document.getElementById('tab-inventory');
    const tabCraft     = document.getElementById('tab-crafting');

    if (tab === 'inventory') {
        if (invContent)   invContent.style.display   = 'flex';
        if (craftContent) craftContent.style.display = 'none';
        tabInv?.classList.add('active');
        tabCraft?.classList.remove('active');
        renderGameInventory();
    } else {
        if (invContent)   invContent.style.display   = 'none';
        if (craftContent) craftContent.style.display = 'flex';
        tabInv?.classList.remove('active');
        tabCraft?.classList.add('active');
        const activeCat = document.querySelector('.craft-cat-btn.active')?.dataset.cat || 'all';
        renderCraftingPanel(activeCat);
    }
}

// ── 조합 패널 렌더 ───────────────────────────────────────────────────
function renderCraftingPanel(category = 'all') {
    const list = document.getElementById('craft-recipe-list');
    if (!list) return;

    const recipes = category === 'all'
        ? CRAFT_RECIPES
        : CRAFT_RECIPES.filter(r => r.category === category);

    list.innerHTML = '';

    recipes.forEach(recipe => {
        const resultDef = GAME_ITEM_DEFS[recipe.result.id] || { icon: '❓', name: recipe.result.id, rarity: 'common' };
        const { ok, reason } = canCraft(recipe);
        const rarityColor = RARITY_COLORS[resultDef.rarity] || '#aaa';

        const card = document.createElement('div');
        card.className = `craft-card${ok ? ' craftable' : ''}`;

        // 재료 행 HTML
        const matsHtml = recipe.materials.map(mat => {
            const mDef = GAME_ITEM_DEFS[mat.id] || { icon: '❓', name: mat.id };
            const have = countInventoryItem(mat.id);
            const enough = have >= mat.qty;
            return `<span class="craft-mat${enough ? '' : ' lacking'}" title="${mDef.name}">
                        ${mDef.icon}<span class="craft-mat-qty">${have}/${mat.qty}</span>
                    </span>`;
        }).join('');

        // 버튼 상태
        let btnLabel = '제작하기';
        let btnClass = 'craft-btn-ok';
        if (!ok) {
            if (reason === 'gold')     { btnLabel = '골드 부족';  btnClass = 'craft-btn-no'; }
            if (reason === 'material') { btnLabel = '재료 부족';  btnClass = 'craft-btn-no'; }
            if (reason === 'full')     { btnLabel = '인벤 가득';  btnClass = 'craft-btn-warn'; }
        }

        card.innerHTML = `
            <div class="craft-card-top">
                <span class="craft-result-icon">${resultDef.icon}</span>
                <div class="craft-card-info">
                    <span class="craft-result-name" style="color:${rarityColor}">${resultDef.name}
                        ${recipe.result.qty > 1 ? `<span class="craft-result-qty">×${recipe.result.qty}</span>` : ''}
                    </span>
                    <div class="craft-mats-row">${matsHtml}</div>
                </div>
                <span class="craft-gold-cost">💰${recipe.goldCost}G</span>
            </div>
            <button class="craft-btn ${btnClass}" data-recipe="${recipe.id}" ${ok ? '' : 'disabled'}>${btnLabel}</button>
        `;
        list.appendChild(card);
    });

    // 제작 버튼 이벤트
    list.querySelectorAll('.craft-btn[data-recipe]').forEach(btn => {
        btn.addEventListener('click', () => {
            const recipe = CRAFT_RECIPES.find(r => r.id === btn.dataset.recipe);
            if (!recipe) return;
            const success = executeCraft(recipe);
            if (success) {
                playCraftSuccessEffect(recipe);
            }
            // 패널 갱신
            const activeCat = document.querySelector('.craft-cat-btn.active')?.dataset.cat || 'all';
            renderCraftingPanel(activeCat);
        });
    });
}

/** 제작 성공 시 파티클 + 플로팅 텍스트 */
function playCraftSuccessEffect(recipe) {
    if (typeof tower === 'undefined') return;
    const def = GAME_ITEM_DEFS[recipe.result.id] || {};
    const col = RARITY_COLORS[def.rarity] || '#00ffff';
    for (let p = 0; p < 14; p++) {
        const a = Math.random() * Math.PI * 2;
        const s = 80 + Math.random() * 160;
        particles.push({ x: tower.x, y: tower.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            life: 0.7, size: 3 + Math.random() * 4, color: col, type: 'sparkle' });
    }
    particles.push({ x: tower.x, y: tower.y - 20, vx: 0, vy: -70, life: 1.5,
        size: 14, color: col, type: 'goldtext', text: `${def.icon || '✦'} ${def.name} 제작 완료!` });
}

let playerLevel = parseInt(localStorage.getItem('nodebuster_level')) || 1;
let playerXP = parseInt(localStorage.getItem('nodebuster_xp')) || 0;
let spentSP = parseInt(localStorage.getItem('nodebuster_spentSP')) || 0;
let playerGold = parseInt(localStorage.getItem('nodebuster_gold')) || 0;
let playerEternityShards = parseInt(localStorage.getItem('nodebuster_shards')) || 0;
let playerMineTime = parseInt(localStorage.getItem('nodebuster_mine_time')) || 0;
let playerCores = parseInt(localStorage.getItem('nodebuster_cores')) || 0;

let waveGoldGain = 0; // Track gold gained in current wave
let waveXPGain = 0;   // Track XP gained in current wave
let shopUpgrades = JSON.parse(localStorage.getItem('nodebuster_shop_upgrades')) || {};

// --- QA Tracking Globals ---
let qaTotalPlayTime = parseFloat(localStorage.getItem('nodebuster_qa_time')) || 0;
let qaTotalDamage = parseFloat(localStorage.getItem('nodebuster_qa_dmg')) || 0;
let qaTotalGold = parseInt(localStorage.getItem('nodebuster_qa_gold')) || 0;
let isResetting = false; // Flag to prevent saving during hard reset

// --- Unlock & Achievement System Globals ---
let unlockedItems = JSON.parse(localStorage.getItem('nodebuster_unlocked')) || [];
localStorage.setItem('nodebuster_unlocked', JSON.stringify(unlockedItems));

let maxWaveReached = parseInt(localStorage.getItem('nodebuster_max_wave')) || 0;
let totalKills = parseInt(localStorage.getItem('nodebuster_total_kills')) || 0;


// --- Monster Balance & Spawning Globals ---
let goldenGoblinEligible = false;
let goldenGoblinSpawnedThisWave = false;

const MONSTER_STATS = {
    'red_t1': { hp: 1, maxHp: 1, radius: 35, speedMult: 1.0, color: 'rgba(255, 0, 60, 0.4)', outlineColor: '#ff003c' },
    'red_t2': { hp: 2, maxHp: 2, radius: 38, speedMult: 0.9, color: 'rgba(255, 0, 60, 0.4)', outlineColor: '#ff003c' },
    'red_t3': { hp: 3, maxHp: 3, radius: 42, speedMult: 0.8, color: 'rgba(255, 0, 60, 0.4)', outlineColor: '#ff003c' },
    'red_t4': { hp: 4, maxHp: 4, radius: 46, speedMult: 0.7, color: 'rgba(255, 0, 60, 0.4)', outlineColor: '#ff003c' },

    // --- New Simple Variants (Nodes) ---
    'blue_t1': { hp: 1, maxHp: 1, radius: 32, speedMult: 1.6, color: 'rgba(0, 191, 255, 0.2)', outlineColor: '#00bfff', label: 'Swift Node' },
    'green_t1': { hp: 2, maxHp: 2, radius: 40, speedMult: 0.8, color: 'rgba(50, 205, 50, 0.2)', outlineColor: '#32cd32', label: 'Vital Node' },
    'yellow_t1': { hp: 1, maxHp: 1, radius: 32, speedMult: 1.1, color: 'rgba(255, 215, 0, 0.2)', outlineColor: '#ffd700', label: 'Shock Node' },
    'purple_t1': { hp: 1, maxHp: 1, radius: 35, speedMult: 0.9, color: 'rgba(138, 43, 226, 0.2)', outlineColor: '#8a2be2', label: 'Buffer Node' },
    'orange_t1': { hp: 1, maxHp: 1, radius: 33, speedMult: 0.7, color: 'rgba(255, 140, 0, 0.2)', outlineColor: '#ff8c00', label: 'Volatile Node' },
    'splitter': { hp: 1, maxHp: 3, radius: 60, speedMult: 0.6 },
    'blinker': { hp: 1, maxHp: 1, radius: 25, speedMult: 1.2 },
    'tanker': { hp: 1, maxHp: 5, radius: 45, speedMult: 0.5 },
    'summoner': { hp: 1, maxHp: 4, radius: 40, speedMult: 0.7 },
    'ghost_summoner': { hp: 20, maxHp: 20, radius: 50, speedMult: 0.45 },
    'shadow_ghost': { hp: 1, maxHp: 1, radius: 18, speed: 250 },
    'zigzagger': { hp: 1, maxHp: 2, radius: 30, speedMult: 1.1 },
    'parasite': { hp: 1, maxHp: 1, radius: 20, speedMult: 1.3 },
    'phantom': { hp: 1, maxHp: 2, radius: 30, speedMult: 1.2 },
    'magnetizer': { hp: 1, maxHp: 8, radius: 50, speedMult: 0.4 },
    'bomber': { hp: 1, maxHp: 2, radius: 28, speedMult: 0.2 },
    'chameleon': { hp: 1, maxHp: 3, radius: 25, speedMult: 1.0 },
    'anchor': { hp: 1, maxHp: 10, radius: 35, speed: 0 },
    'incubator': { hp: 1, radius: 40, speedMult: 0.3 },
    'little_splitter': { hp: 1, maxHp: 1, radius: 25, speedMult: 1.3 },
    'golden_goblin': { hp: 1, maxHp: 1, radius: 7.5, speed: 250 },
    'mineral_node': { hp: 1, maxHp: 5000, radius: 60, speed: 0 },
    'box': { hp: 3, maxHp: 3, radius: 35, speed: 0 },
    // 웨이브 3+ 필드 드롭(골드/XP/샤드)을 훔침. 티어는 스폰 시 wave 기준; 먹을수록 가속
    'scavenger': { hp: 1, maxHp: 2, radius: 22, speedMult: 0.42 },
    // --- Elite / Special Monsters ---
    'chrono_stalker': { hp: 12, maxHp: 12, radius: 25, speedMult: 0.8, color: '#c20059', outlineColor: '#ff0066', label: '크로노 스토커' },
    'titan_guard': { hp: 25, maxHp: 25, radius: 65, speedMult: 0.45, color: '#556677', outlineColor: '#00ffff', label: '티탄 가드' },
    'void_legion': { hp: 18, maxHp: 18, radius: 40, speedMult: 0.6, color: '#330088', outlineColor: '#b388ff', label: '보이드 리전' },
    'mirror_glass': { hp: 15, maxHp: 15, radius: 35, speedMult: 0.7, color: '#99ddff', outlineColor: '#ffffff', label: '미러 글래스' },
    'nebula_weaver': { hp: 14, maxHp: 14, radius: 30, speedMult: 0.9, color: '#aa77cc', outlineColor: '#e0b0ff', label: '네뷸라 위버' },
    'pulse_reactor': { hp: 10, maxHp: 10, radius: 32, speedMult: 1.1, color: '#ffcc00', outlineColor: '#ffffff', label: '펄스 리액터' },
    'gravity_anchor': { hp: 22, maxHp: 22, radius: 50, speedMult: 0.5, color: '#111111', outlineColor: '#777777', label: '그래비티 앵커' },
    'phase_shifter': { hp: 12, maxHp: 12, radius: 28, speedMult: 1.2, color: '#44ffff', outlineColor: '#ffffff', label: '페이즈 쉬프터' },
    'overclocker': { hp: 16, maxHp: 16, radius: 30, speedMult: 0.75, color: '#dd3300', outlineColor: '#ffaa00', label: '오버클러커' },
    'obsidian_goliath': { hp: 30, maxHp: 30, radius: 55, speedMult: 0.35, color: '#222222', outlineColor: '#ff4400', label: '옵시디언 골렘' }
};

// --- Map Dimension & Camera Globals ---
let gameScale = 1.0;
let targetScale = 1.0;
let currentBaseScale = 1.0;
let baseWidth = 1100;
let baseHeight = 800;
let virtualWidth = 1100;
let virtualHeight = 800;
let timeFreezeTimer = 0; // Cinematic pause
let mapBoundary = null;


// --- Mine Mode Globals ---
const MINE_DURATION = 30; // 30 seconds
let mineTimeLeft = MINE_DURATION;
let mineGold = 0;
let mineShards = 0;
let mineNodeCount = 0;
let mineShakeTimer = 0;
// Mine HUD DOM refs - script is at end of body so DOM is ready
let mineHud = document.getElementById('mine-hud');
let mineCountdownEl = document.getElementById('mine-countdown');
let mineGoldEl = document.getElementById('mine-gold-counter');
let mineShardsEl = document.getElementById('mine-shards-counter');
let mineNodesEl = document.getElementById('mine-nodes-counter');

// --- Turret Facility Globals ---
let facilityLastSaveTime = parseInt(localStorage.getItem('nodebuster_facility_time')) || Date.now();
let facilityState = JSON.parse(localStorage.getItem('nodebuster_facility_state')) || {
    sectors: Array(9).fill(null).map((_, i) => ({
        id: i,
        status: 'locked', // 'active', 'destroyed', 'locked'
        health: 100,
        maxHealth: 100,
        level: 0,
        incomeRate: 10,
        repairCost: 500,
        upgradeCost: 1000
    }))
};
let isFacilityMode = false;
let facilityModalSectorId = null;


// --- Jewel System Globals ---
let playerJewels = JSON.parse(localStorage.getItem('nodebuster_jewels')) || [];
let socketedJewels = JSON.parse(localStorage.getItem('nodebuster_socketed')) || {}; // { socketId: jewelObject }

// --- Material & Crafting System Globals ---
let playerMaterials = JSON.parse(localStorage.getItem('nodebuster_materials')) || {}; // { partId: count }
let materialConfig = {}; // Loaded from JSON
let shopConfig = {}; // Loaded from JSON
let monsterDropConfig = {}; // Loaded from JSON
// 쥬얼 타입 및 스탯 정의
const JEWEL_TYPES = {
    'ruby': { name: 'Ruby', color: '#ff3333', stat: 'damage', icon: '💎' },
    'sapphire': { name: 'Sapphire', color: '#33ccff', stat: 'cooldown', icon: '💎' },
    'emerald': { name: 'Emerald', color: '#33ff33', stat: 'range', icon: '💎' },
    'topaz': { name: 'Topaz', color: '#ffff33', stat: 'count', icon: '💎' }
};
const JEWEL_RARITIES = {
    'normal': { name: 'Normal', color: '#ffffff', mult: 1.05 },
    'magic': { name: 'Magic', color: '#1e90ff', mult: 1.10 },
    'rare': { name: 'Rare', color: '#00bfff', mult: 1.15 },
    'epic': { name: 'Epic', color: '#8a2be2', mult: 1.30 },
    'legendary': { name: 'Legendary', color: '#ffd700', mult: 1.50 }
};

// --- Specialized Skill Upgrade Costs ---
// Weapon-specific nodes are loaded from 03_weapon_nodes.json at startup via loadWeaponNodes()
let SKILL_TREE_DATA = {
    'global': [
        { id: 'TowerAtkUp',    x: 1500, y: 1350, icon: '🔥', name: '공격력 강화',
          desc: '관측맵 타워 무기의 데미지가 레벨당 +10% 증가합니다.',
          cost: 1, maxLevel: 10, req: 'Core', effect: { type: 'atkMult', value: 0.10 } },
        { id: 'XpUp',          x: 1350, y: 1500, icon: '✨', name: '경험치 증폭',
          desc: '관측맵 전투에서 획득하는 경험치가 레벨당 +10% 증가합니다.',
          cost: 1, maxLevel: 10, req: 'Core', effect: { type: 'xpMult', value: 0.10 } },
        { id: 'TowerRepairUp', x: 1500, y: 1650, icon: '🛠️', name: '수리 시간 단축',
          desc: '체력 회복 속도(자가 수리)가 레벨당 +15% 증가합니다.',
          cost: 1, maxLevel: 10, req: 'Core', effect: { type: 'regenMult', value: 0.15 } },
        { id: 'EmergencyRepair', x: 1500, y: 1800, icon: '⚡', name: '긴급 수리 시스템',
          desc: 'HP가 0이 되었을 때 게임오버 대신 자동 수리 모드로 전환됩니다.',
          cost: 3, maxLevel: 1, req: 'TowerRepairUp', effect: { type: 'passive', value: 0 } },
        { id: 'TowerAccUp',    x: 1650, y: 1500, icon: '🎯', name: '정확도 향상',
          desc: '치명타 확률이 레벨당 +3% 증가합니다.',
          cost: 1, maxLevel: 10, req: 'Core', effect: { type: 'critBonus', value: 0.03 } }
    ]
};

async function loadWeaponNodes() {
    // NOTE: Each socket node carries both isSocket:true (read by game rendering at line ~5986)
    // and nodeType:"socket" (read by 02_weapon_tool). When the tool writes back edited JSON,
    // it must regenerate isSocket = (nodeType === 'socket') to prevent silent breakage.
    try {
        const res = await fetch('03_weapon_nodes.json');
        const data = await res.json();
        // Convert from { weapons: { autoBlaster: { nodes: [...] } } }
        // to { autoBlaster: [...], chargingBow: [...] ... }
        for (const [weaponId, weaponData] of Object.entries(data.weapons)) {
            SKILL_TREE_DATA[weaponId] = weaponData.nodes;
        }
        console.log('[loadWeaponNodes] Loaded weapon nodes from 03_weapon_nodes.json');
    } catch (e) {
        console.warn('Failed to load weapon nodes from JSON:', e);
    }
}

const SKILL_COST_OVERRIDES = {
    'DualAmmoUp': [10, 20, 30],       // EXTRA AMMO
    'DualProjSpeed': [5, 10, 15],     // PROJECTILE SPEED
    'DualChargeSpeed': [10, 10, 30]   // FAST CHARGE
};

function getCurrentSkillCost(id, currentLevel, baseCost) {
    if (SKILL_COST_OVERRIDES[id]) {
        const costs = SKILL_COST_OVERRIDES[id];
        return costs[currentLevel] || costs[costs.length - 1];
    }
    return baseCost;
}

let weaponSkills = JSON.parse(localStorage.getItem('nodebuster_weapon_skills')) || {}; // Initialize as empty object instead of null
let weaponGrades = JSON.parse(localStorage.getItem('nodebuster_weapon_grades')) || {};

// --- SKILL TREE ROOTS ---
const SKILL_TREE_ROOTS = [
    { id: 'Core', x: 1500, y: 1500, icon: '⚛️', name: 'CORE', desc: '타워의 중심 코어입니다.', isRoot: true }
];

// --- Magnet Item Globals ---
let globalMagnetTimer = 0; // Duration of active vacuum effect

// Ensure basic weapon is natively owned (grade 0)
const ALL_WEAPONS = ['chargingBow', 'quickBow', 'autoBlaster', 'testBlaster', 'dualBow', 'dualBowToggle', 'dualTrigger', 'dualTriggerToggle', 'plasmaGrenade', 'teslaArc', 'meteorStrike', 'flickRevolver', 'homingBurst', 'chainSawChakram'];
if (typeof weaponGrades['chargingBow'] === 'undefined') {
    weaponGrades['chargingBow'] = 0;
}

// --- Mine Level System ---
let mineLevel = parseInt(localStorage.getItem('nodebuster_mine_level')) || 1; // max unlocked
let mineXP = parseInt(localStorage.getItem('nodebuster_mine_xp')) || 0;
let selectedMineLevel = 1; // which level the player chose for this run

const MINE_XP_THRESHOLDS = [0, 0, 500, 1500, 3000, 6000]; // XP needed to reach Lv 2~5

const MINE_LEVELS = {
    1: {
        name: '얕은 갱도', nameEn: 'SHALLOW SHAFT',
        bg: '#100515', grid: 'rgba(255,100,50,0.10)',
        nodeHp: 3000, nodeColor: '#ffd700',
        guardianHpMult: 1.0, guardianSpeedMult: 1.0,
        spawnInterval: 4000,
        nodeProb: 0.35, guardianProb: 0.65,
        goldMult: 1.0, shardMult: 1.0, mineXpMult: 1.0,
        stealRadius: 0, // no stealing
        specialEnemy: null
    },
    2: {
        name: '중간 갱도', nameEn: 'MID SHAFT',
        bg: '#0d0b1a', grid: 'rgba(255,140,50,0.13)',
        nodeHp: 4000, nodeColor: '#ffcc00',
        guardianHpMult: 1.5, guardianSpeedMult: 1.2,
        spawnInterval: 3000,
        nodeProb: 0.3, guardianProb: 0.55,
        goldMult: 1.5, shardMult: 1.5, mineXpMult: 1.3,
        stealRadius: 220,     // enemies steal gold
        specialEnemy: { type: 'gold_thief', prob: 0.15, hp: 1, maxHp: 2, radius: 22 }
    },
    3: {
        name: '깊은 갱도', nameEn: 'DEEP SHAFT',
        bg: '#1a0808', grid: 'rgba(255,80,30,0.15)',
        nodeHp: 6000, nodeColor: '#ff9900',
        guardianHpMult: 2.5, guardianSpeedMult: 1.5,
        spawnInterval: 2500,
        nodeProb: 0.3, guardianProb: 0.45,
        goldMult: 2.5, shardMult: 2.0, mineXpMult: 1.7,
        stealRadius: 280,
        specialEnemy: { type: 'thief_guardian', prob: 0.25, hp: 1, maxHp: 5, radius: 30 }
    },
    4: {
        name: '마그마 층', nameEn: 'MAGMA LAYER',
        bg: '#1a0d00', grid: 'rgba(255,60,10,0.18)',
        nodeHp: 9000, nodeColor: '#ff6600',
        guardianHpMult: 4.0, guardianSpeedMult: 1.8,
        spawnInterval: 2000,
        nodeProb: 0.25, guardianProb: 0.45,
        goldMult: 4.0, shardMult: 3.0, mineXpMult: 2.2,
        stealRadius: 350,
        specialEnemy: { type: 'rush_guardian', prob: 0.30, hp: 1, maxHp: 8, radius: 35 }
    },
    5: {
        name: '고대 결정층', nameEn: 'CRYSTAL CORE',
        bg: '#050520', grid: 'rgba(180,100,255,0.18)',
        nodeHp: 15000, nodeColor: '#cc88ff',
        guardianHpMult: 7.0, guardianSpeedMult: 2.2,
        spawnInterval: 1500,
        nodeProb: 0.25, guardianProb: 0.40,
        goldMult: 7.0, shardMult: 5.0, mineXpMult: 3.0,
        stealRadius: 400,
        specialEnemy: { type: 'splitter_guardian', prob: 0.35, hp: 1, maxHp: 12, radius: 35 }
    }
};

// --- Dimensional Map Globals ---
let currentDimension = 'standard'; // 'standard', 'void', 'neon', 'gravity', 'chrono'
let isDimensionMode = false;
let equippedDimensionWeapon = localStorage.getItem('nodebuster_equipped_dimension') || 'chargingBow';
let dimensionAimedAngle = 0; // Current target angle in dimension mode

const DIMENSION_CONFIG = {
    'standard': {
        name: '기본 차원',
        desc: '평범한 물리 법칙이 적용되는 기본 구역입니다.',
        bg: '#000000',
        gridColor: 'rgba(0, 255, 255, 0.05)',
        monsterHpMult: 1.0,
        monsterSpeedMult: 1.0,
        rewardMult: 1.0,
        gimmick: null
    },
    'void': {
        name: '보이드 차원',
        desc: '에너지가 희박하여 타워의 재생 능력이 감소하지만, 보상이 높습니다.',
        bg: '#05000a',
        gridColor: 'rgba(120, 0, 255, 0.1)',
        monsterHpMult: 1.5,
        monsterSpeedMult: 1.2,
        rewardMult: 2.0,
        gimmick: 'low_regen' // 타워 체력 회복 속도 50% 감소
    },
    'neon': {
        name: '네온 시티',
        desc: '적들이 매우 빠르지만 체력이 낮습니다.',
        bg: '#0a0a0f',
        gridColor: 'rgba(255, 0, 255, 0.15)',
        monsterHpMult: 0.7,
        monsterSpeedMult: 1.8,
        rewardMult: 1.5,
        gimmick: 'speed_pulse' // 주기적으로 적들이 가속함
    },
    'gravity': {
        name: '중력 심핵',
        desc: '강한 중력으로 탄환이 아래로 휘어지고 적의 이동이 불규칙해집니다.',
        bg: '#0a0500',
        gridColor: 'rgba(255, 100, 0, 0.1)',
        monsterHpMult: 2.0,
        monsterSpeedMult: 0.8,
        rewardMult: 2.5,
        gimmick: 'gravity_bend' // 탄환 궤적 휘어짐 효과
    }
};

// --- Tower Item System Globals ---
const TOWER_ITEM_SLOTS = ['core', 'chassis', 'processor'];

const TOWER_ITEM_GRADES = {
    'normal': { name: 'Normal', color: '#ffffff', mult: 1.0 },
    'rare': { name: 'Rare', color: '#00bfff', mult: 1.3 },
    'epic': { name: 'Epic', color: '#8a2be2', mult: 1.8 },
    'legendary': { name: 'Legendary', color: '#ffd700', mult: 2.5 }
};

const TOWER_ITEM_TEMPLATES = {
    'core_rebound': { name: '반발 코어', slot: 'core', baseStats: { damageMult: 0.1 } },
    'core_pulse': { name: '펄스 코어', slot: 'core', baseStats: { attackSpeedMult: 0.15 } },
    'chassis_titan': { name: '티탄 외갑', slot: 'chassis', baseStats: { maxHpAdd: 50 } },
    'chassis_nano': { name: '나노 수리판', slot: 'chassis', baseStats: { regenAdd: 1 } },
    'processor_aim': { name: '에임 프로세서', slot: 'processor', baseStats: { rangeMult: 0.2 } },
    'processor_gold': { name: '골드 프로세서', slot: 'processor', baseStats: { goldMult: 0.1 } }
};

let towerInventory = JSON.parse(localStorage.getItem('nodebuster_tower_inventory')) || [];
let equippedTowerItems = JSON.parse(localStorage.getItem('nodebuster_equipped_tower_items')) || {
    core: null,
    chassis: null,
    processor: null
};

TOWER_ITEM_TEMPLATES.processor_repair = {
    name: 'Rapid Repair Processor',
    slot: 'processor',
    baseStats: { repairTimeReduce: 0.18 }
};

TOWER_ITEM_TEMPLATES.processor_repair_matrix = {
    name: 'Observatory Repair Matrix',
    slot: 'processor',
    baseStats: { repairTimeReduce: 0.3 }
};

TOWER_ITEM_TEMPLATES.chassis_phase_shield = {
    name: 'Phase Shield Chassis',
    slot: 'chassis',
    baseStats: { shieldHpAdd: 45, shieldRegen: 4 }
};

// Initial Sample Items for New Players
if (towerInventory.length === 0) {
    towerInventory.push(generateTowerItem('core_rebound', 'normal'));
    towerInventory.push(generateTowerItem('chassis_titan', 'normal'));
    towerInventory.push(generateTowerItem('processor_aim', 'normal'));
    localStorage.setItem('nodebuster_tower_inventory', JSON.stringify(towerInventory));
}

if (!localStorage.getItem('nodebuster_obs_repair_item_granted')) {
    towerInventory.push(generateTowerItem('processor_repair', 'normal'));
    localStorage.setItem('nodebuster_tower_inventory', JSON.stringify(towerInventory));
    localStorage.setItem('nodebuster_obs_repair_item_granted', '1');
}

if (!localStorage.getItem('nodebuster_obs_repair_matrix_granted')) {
    towerInventory.push(generateTowerItem('processor_repair_matrix', 'rare'));
    localStorage.setItem('nodebuster_tower_inventory', JSON.stringify(towerInventory));
    localStorage.setItem('nodebuster_obs_repair_matrix_granted', '1');
}

if (!localStorage.getItem('nodebuster_obs_shield_item_granted')) {
    towerInventory.push(generateTowerItem('chassis_phase_shield', 'rare'));
    localStorage.setItem('nodebuster_tower_inventory', JSON.stringify(towerInventory));
    localStorage.setItem('nodebuster_obs_shield_item_granted', '1');
}

function generateTowerItem(templateId, gradeKey = 'normal') {
    const template = TOWER_ITEM_TEMPLATES[templateId];
    if (!template) return null;

    const grade = TOWER_ITEM_GRADES[gradeKey];
    const item = {
        id: 'item_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        templateId: templateId,
        name: grade.name + ' ' + template.name,
        slot: template.slot,
        grade: gradeKey,
        stats: {}
    };

    // Apply grade multiplier to stats
    for (let stat in template.baseStats) {
        item.stats[stat] = template.baseStats[stat] * grade.mult;
    }

    return item;
}

// --- Special Box Status Globals ---
let boostTimer = 0;
let alarmTimer = 0;
let towerSatellites = [];
let nextSpecialBoxSpawnTime = 0;

// [CONFIG] Special Box Settings (can be overridden by balance tool)
let SPECIAL_BOX_CONFIG = {
    default: {
        spawnInterval: 30000,
        spawnChance: 1.0,
        rewardMultiplier: 1.0,
        weights: {
            'explosive_box': 10,
            'vault_box': 10,
            'emp_box': 10,
            'repair_box': 10,
            'gravity_box': 10,
            'freezing_box': 10,
            'boost_box': 10,
            'ether_box': 10,
            'satellite_box': 10,
            'mimic_box': 5,
            'alarm_box': 5,
            'toxic_box': 5,
            'auto_weapon_core': 2,
            'magnet_item': 3
        }
    },
    waveOverrides: {}
};

/**
 * Returns the merged box configuration for a specific wave.
 * Wave overrides are cumulative or replacement based on the tool's implementation.
 */
function getBoxConfigAtWave(w) {
    let config = JSON.parse(JSON.stringify(SPECIAL_BOX_CONFIG.default));

    // Get sorted wave numbers
    const waves = Object.keys(SPECIAL_BOX_CONFIG.waveOverrides || {})
        .map(Number)
        .sort((a, b) => a - b);

    for (const waveNum of waves) {
        if (w >= waveNum) {
            const override = SPECIAL_BOX_CONFIG.waveOverrides[waveNum];
            if (override.spawnInterval !== undefined) config.spawnInterval = override.spawnInterval;
            if (override.spawnChance !== undefined) config.spawnChance = override.spawnChance;
            if (override.rewardMultiplier !== undefined) config.rewardMultiplier = override.rewardMultiplier;
            if (override.weights) {
                // Merge weights
                for (let key in override.weights) {
                    config.weights[key] = override.weights[key];
                }
            }
        }
    }
    return config;
}


const BOX_THEMES = {
    'explosive_box': { color: '#ff6600', icon: '!' },
    'vault_box': { color: '#ffd700', icon: '$' },
    'emp_box': { color: '#00ffff', icon: '⚡' },
    'repair_box': { color: '#00ff00', icon: '+' },
    'gravity_box': { color: '#9932cc', icon: '🌀' },
    'freezing_box': { color: '#add8e6', icon: '❄' },
    'boost_box': { color: '#ff4500', icon: '🚀' },
    'ether_box': { color: '#00fa9a', icon: '💎' },
    'satellite_box': { color: '#c0c0c0', icon: '🛰' },
    'mimic_box': { color: '#ffd700', icon: '$' }, // Mimic looks identical to Vault
    'alarm_box': { color: '#ffff00', icon: '🔔' },
    'toxic_box': { color: '#32cd32', icon: '☣' },
    'auto_weapon_core': { color: '#00ffaa', icon: '⚙️' },
    'magnet_item': { color: '#00ffff', icon: '🧲' }
};

function pickWeightedBox(w) {
    const config = getBoxConfigAtWave(w || wave);
    const weights = config.weights;
    const entries = Object.entries(weights);
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    if (total <= 0) return 'explosive_box';
    let roll = Math.random() * total;
    for (const [id, w] of entries) {
        roll -= w;
        if (roll <= 0) return id;
    }
    return entries[entries.length - 1][0];
}

function renderMineLevelSelector() {
    const container = document.getElementById('mine-level-buttons');
    const xpDisplay = document.getElementById('mine-xp-display');
    if (!container) return;
    container.innerHTML = '';
    for (let lv = 1; lv <= 5; lv++) {
        const cfg = MINE_LEVELS[lv];
        const unlockId = `mineLevel${lv}`;
        const isUnlocked = unlockedItems.includes(unlockId) || mineLevel >= lv;

        const btn = document.createElement('button');

        let unlockText = '';
        if (!isUnlocked) {
            const cond = UNLOCK_CONDITIONS[unlockId];
            if (cond) unlockText = `\n(Unlock: ${cond.type === 'wave' ? 'Wave ' + cond.value : cond.name})`;
        }

        btn.title = isUnlocked ? `${cfg.name}\nGold mult ×${cfg.goldMult}` : `LOCKED${unlockText}`;
        btn.style.cssText = `
            width:36px;height:36px;border-radius:4px;font-family:'Orbitron',sans-serif;
            font-size:0.65rem;font-weight:bold;cursor:${isUnlocked ? 'pointer' : 'default'};
            border:2px solid ${isUnlocked ? (selectedMineLevel === lv ? '#fff' : '#8a2be2') : '#444'};
            background:${isUnlocked ? (selectedMineLevel === lv ? '#8a2be2' : 'rgba(138,43,226,0.2)') : '#111'};
            color:${isUnlocked ? '#fff' : '#555'};pointer-events:auto;
        `;

        if (!isUnlocked) btn.classList.add('locked-item');
        btn.textContent = isUnlocked ? lv : '🔒';

        if (isUnlocked) {
            btn.addEventListener('click', () => {
                selectedMineLevel = lv;
                renderMineLevelSelector();
            });
        }
        container.appendChild(btn);
    }

    // XP display
    const nextThresh = MINE_XP_THRESHOLDS[Math.min(mineLevel + 1, 5)] || 0;
    const curThresh = MINE_XP_THRESHOLDS[mineLevel] || 0;
    const xpInLevel = mineXP - curThresh;
    const xpNeeded = nextThresh - curThresh;
    if (mineLevel >= 5) {
        xpDisplay.textContent = `Mine Lv. MAX ★`;
    } else {
        xpDisplay.textContent = `Mine XP: ${xpInLevel} / ${xpNeeded} → Lv.${mineLevel + 1}`;
    }
}

const WEAPON_GRADES_INFO = [
    { name: 'Normal', color: '#ffffff', mult: 1.0, cost: 500, currency: 'gold' },
    { name: 'Magic', color: '#00ff00', mult: 1.2, cost: 1500, currency: 'gold' },
    { name: 'Rare', color: '#00bfff', mult: 1.5, cost: 4000, currency: 'gold' },
    { name: 'Epic', color: '#8a2be2', mult: 2.0, cost: 50, currency: 'shards' },
    { name: 'Legendary', color: '#ffd700', mult: 3.0, cost: 200, currency: 'shards' },
    { name: 'Mythic', color: '#ff003c', mult: 5.0, cost: 0, currency: 'none' } // Max level
];

// Initialize shop default values for missing keys
const SHOP_ITEMS = {
    'maxHpUp': {
        name: '티타늄 선체',
        icon: '🛡️',
        desc: '레벨당 타워 최대 체력을 20 증가시킵니다.',
        currency: 'gold',
        basePrice: 100,
        multiplier: 1.5,
        maxLevel: 10,
        requiredLevel: 20,
        onApply: (level) => { /* Applied in logic */ }
    },
    'passiveRegen': {
        name: '나노봇 군단',
        icon: '🔧',
        desc: '레벨당 5초마다 1 HP를 자동으로 회복합니다.',
        currency: 'gold',
        basePrice: 500,
        multiplier: 2.0,
        maxLevel: 5,
        requiredLevel: 20,
        onApply: (level) => { /* Applied in logic */ }
    },
    'shardDropRate': {
        name: '양자 스캐너',
        icon: '🔮',
        desc: '미네랄 노드를 발견할 기본 확률이 증가합니다.',
        currency: 'shards',
        basePrice: 10,
        multiplier: 2.5,
        maxLevel: 3,
        requiredLevel: 20,
        onApply: (level) => { /* Applied in logic */ }
    },
    'bossDamage': {
        name: '코어 피어서',
        icon: '💥',
        desc: '보스와 도망치는 노드에게 레벨당 5%의 추가 데미지를 입힙니다.',
        currency: 'shards',
        basePrice: 15,
        multiplier: 2.0,
        maxLevel: 5,
        requiredLevel: 20,
        onApply: (level) => { /* Applied in logic */ }
    },
    'jewelBox': {
        name: '의문의 쥬얼 상자',
        icon: '🎁',
        desc: '궁극기 스킬을 강화하는 무작위 쥬얼이 들어있습니다.',
        currency: 'gold',
        basePrice: 5000,
        multiplier: 1.0,
        maxLevel: 999,
        requiredLevel: 20,
        isConsumable: true,
        onApply: () => { openJewelBox(true); }
    },
    'pulseRepeater': {
        name: '펄스 리피터',
        icon: '⚡',
        desc: '[1번 무기] 하이브리드 펄스 무기입니다. 마우스를 올려 사격하며, 자동 사격으로 업그레이드 가능합니다.',
        currency: 'gold',
        basePrice: 5000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 10,
        unlockId: 'pulseRepeater'
    },
    'autoBlaster': {
        name: '오토 블래스터',
        icon: '🔫',
        desc: '표준 자동 블래스터입니다. 커서 방향으로 탄환을 발사합니다.',
        currency: 'gold',
        basePrice: 10000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 10,
        unlockId: 'autoBlaster'
    },
    'dualBow': {
        name: '트윈 스트라이커',
        icon: '🏹',
        desc: '이중 충전 게이지를 가진 고급 활입니다.',
        currency: 'gold',
        basePrice: 25000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 5,
        unlockId: 'dualBow'
    },
    'dualBowToggle': {
        name: '트윈 스트라이커 (토글)',
        icon: '🏹',
        desc: '트윈 스트라이커와 동일하지만 조작 방식이 다릅니다: 한 번 클릭하면 충전, 다시 클릭하면 발사합니다.',
        currency: 'gold',
        basePrice: 25000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 5,
        unlockId: 'dualBowToggle'
    },
    'testBlaster': {
        name: '테스트 블래스터',
        icon: '⚡',
        desc: '고속 실험용 테스트 블래스터입니다.',
        currency: 'gold',
        basePrice: 50000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 5,
        unlockId: 'testBlaster'
    },
    'plasmaGrenade': {
        name: '플라즈마 유탄 발사기',
        icon: '💣',
        desc: '목표 지점에 도달 시 범위 데미지를 입히는 폭발물을 발사합니다.',
        currency: 'gold',
        basePrice: 80000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 10,
        unlockId: 'plasmaGrenade'
    },
    'teslaArc': {
        name: '테슬라 아크',
        icon: '🔗',
        desc: '여러 목표 사이에 튕기는 연쇄 번개를 발사합니다.',
        currency: 'gold',
        basePrice: 120000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 10,
        unlockId: 'teslaArc'
    },
    'meteorStrike': {
        name: '메테오 스트라이크',
        icon: '☄️',
        desc: '거대한 궤도 공격을 요청합니다. 착탄까지 지연 시간이 있습니다.',
        currency: 'gold',
        basePrice: 200000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 10,
        unlockId: 'meteorStrike'
    },
    'flickRevolver': {
        name: '플릭 리볼버',
        icon: '🎯',
        desc: '타워에 마우스를 올려 장전하고, 적을 직접 클릭해 공격하는 에임 연습용 리볼버입니다.',
        currency: 'gold',
        basePrice: 300000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 15,
        unlockId: 'flickRevolver'
    },
    'dualTrigger': {
        name: '듀얼 트리거',
        icon: '🔫',
        desc: '이중 총신 블래스터입니다. 정밀 사격(Precision)과 연사(Overclock) 모드를 오갑니다.',
        currency: 'gold',
        basePrice: 500,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 2,
        unlockId: 'dualTrigger'
    },
    'dualTriggerToggle': {
        name: '듀얼 트리거 (토글)',
        icon: '🔫',
        desc: '트리거 조작 방식이 토글로 변경됩니다: 한 번 클릭으로 충전 시작, 다시 클릭으로 발사.',
        currency: 'gold',
        basePrice: 500,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 1,
        unlockId: 'dualTriggerToggle'
    },
    'quickBow': {
        name: '퀘 보우',
        icon: '🏹',
        desc: '빠른 연사가 가능한 경량 활입니다.',
        currency: 'gold',
        basePrice: 3000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 2,
        unlockId: 'quickBow'
    },
    'homingBurst': {
        name: '호밍 버스트',
        icon: '🎯',
        desc: '적을 추적하는 유도탄을 연사합니다.',
        currency: 'gold',
        basePrice: 400000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 15,
        unlockId: 'homingBurst'
    },
    'chainSawChakram': {
        name: '체인 소우 처크람',
        icon: '🛡️',
        desc: '회전하며 적을 베는 처크람을 던집니다.',
        currency: 'gold',
        basePrice: 500000,
        multiplier: 1.0,
        maxLevel: 1,
        requiredLevel: 20,
        unlockId: 'chainSawChakram'
    }
};


// Ensure all upgrades exist in the tracker
for (let key in SHOP_ITEMS) {
    if (typeof shopUpgrades[key] === 'undefined') {
        shopUpgrades[key] = 0;
    }
}

if (!weaponSkills) {
    let oldSkills = JSON.parse(localStorage.getItem('nodebuster_skills'));
    weaponSkills = {
        'autoBlaster': Array.isArray(oldSkills) ? oldSkills : [],
        'chargingBow': [],
        'testBlaster': [],
        'dualBow': [],
        'dualTrigger': [],
        'dualTriggerToggle': [],
        'global': []
    };
} else {
    // Ensure nested objects
    if (!weaponSkills.autoBlaster) weaponSkills.autoBlaster = [];
    if (!weaponSkills.chargingBow) weaponSkills.chargingBow = [];
    if (!weaponSkills.testBlaster) weaponSkills.testBlaster = [];
    if (!weaponSkills.dualBow) weaponSkills.dualBow = [];
    if (!weaponSkills.dualBowToggle) weaponSkills.dualBowToggle = [];
    if (!weaponSkills.plasmaGrenade) weaponSkills.plasmaGrenade = [];
    if (!weaponSkills.teslaArc) weaponSkills.teslaArc = [];
    if (!weaponSkills.meteorStrike) weaponSkills.meteorStrike = [];
    if (!weaponSkills.flickRevolver) weaponSkills.flickRevolver = [];
    if (!weaponSkills.dualTrigger) weaponSkills.dualTrigger = [];
    if (!weaponSkills.dualTriggerToggle) weaponSkills.dualTriggerToggle = [];
    if (!weaponSkills.global) weaponSkills.global = [];
}



function saveProgress() {
    if (isResetting) return; // Don't save if we are in middle of a wipe

    localStorage.setItem('nodebuster_level', playerLevel);
    localStorage.setItem('nodebuster_xp', playerXP);
    localStorage.setItem('nodebuster_spentSP', spentSP);
    localStorage.setItem('nodebuster_gold', playerGold);
    localStorage.setItem('nodebuster_shards', playerEternityShards);
    localStorage.setItem('nodebuster_mine_time', playerMineTime);
    localStorage.setItem('nodebuster_cores', playerCores);

    localStorage.setItem('nodebuster_weapon_skills', JSON.stringify(weaponSkills));
    localStorage.setItem('nodebuster_shop_upgrades', JSON.stringify(shopUpgrades));
    localStorage.setItem('nodebuster_weapon_grades', JSON.stringify(weaponGrades));
    localStorage.setItem('nodebuster_equipped_weapon', equippedWeapon);
    localStorage.setItem('nodebuster_equipped_dimension', equippedDimensionWeapon);
    localStorage.setItem('nodebuster_jewels', JSON.stringify(playerJewels));
    localStorage.setItem('nodebuster_socketed', JSON.stringify(socketedJewels));
    localStorage.setItem('nodebuster_unlocked', JSON.stringify(unlockedItems));
    localStorage.setItem('nodebuster_max_wave', maxWaveReached);
    localStorage.setItem('nodebuster_total_kills', totalKills);
    localStorage.setItem('nodebuster_tower_inventory', JSON.stringify(towerInventory));
    localStorage.setItem('nodebuster_equipped_tower_items', JSON.stringify(equippedTowerItems));
    localStorage.setItem('nodebuster_obs_tower_state', JSON.stringify({
        level: tower.level,
        xp: tower.xp,
        maxXp: tower.maxXp
    }));

    // QA Stats
    localStorage.setItem('nodebuster_qa_time', qaTotalPlayTime);
    localStorage.setItem('nodebuster_qa_dmg', qaTotalDamage);
    localStorage.setItem('nodebuster_qa_gold', qaTotalGold);

    // Facility System
    localStorage.setItem('nodebuster_facility_state', JSON.stringify(facilityState));
    localStorage.setItem('nodebuster_facility_time', facilityLastSaveTime);

    // Materials System
    localStorage.setItem('nodebuster_materials', JSON.stringify(playerMaterials));
}

// --- Map Expansion System ---
class MapBoundary {
    constructor() {
        this.maxHp = 500;
        this.hp = 500;
        this.isActive = false;
        this.shake = 0;
        this.opacity = 0;
        this.glitchTimer = 0;
        this.cracks = []; // Visual cracks data
    }

    update(dt) {
        if (!this.isActive) return;
        if (this.shake > 0) this.shake -= dt * 10;
        if (this.glitchTimer > 0) this.glitchTimer -= dt;

        // Appear gradually when active
        if (this.opacity < 0.8) this.opacity += dt * 0.5;
    }

    onHit(dmg, x, y) {
        if (!this.isActive || this.hp <= 0) return;
        this.hp -= dmg;
        this.shake = 5;
        this.glitchTimer = 0.2;

        // Add a digital data crack/particle near hit point
        if (this.cracks.length < 50) {
            this.cracks.push({
                x: x, y: y,
                angle: Math.random() * Math.PI * 2,
                length: 20 + Math.random() * 40,
                opacity: 1.0,
                isData: Math.random() < 0.3
            });
        }

        // Data particles leak
        for (let i = 0; i < 3; i++) {
            particles.push({
                x: x, y: y,
                vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200,
                life: 0.8, size: 5, color: '#00ffff', type: 'sparkle'
            });
        }

        // Dynamic Camera Shake based on damage/remaining HP
        const shakeIntensity = 5 + (1.0 - this.hp / this.maxHp) * 10;
        triggerCameraShake(200, shakeIntensity);

        if (this.hp <= 0) {
            this.shatter();
        }
    }

    shatter() {
        this.isActive = false;
        this.opacity = 0;
        this.cracks = [];

        // [ADVANCED] Time Freeze & Frame Break
        timeFreezeTimer = 0.1; // Reduced from 0.5s to eliminate "lag" feel

        // HUD Glitch Shake - Manipulate CSS directly
        const hud = document.querySelector('.ingame-hud');
        if (hud) {
            hud.style.animation = 'none';
            void hud.offsetWidth; // Trigger reflow
            hud.style.animation = 'map-msg-fade 0.5s infinite'; // Reuse anim for glitchy look
            setTimeout(() => { if (hud) hud.style.animation = ''; }, 1000);
        }

        // Massive Cinematic Data Debris
        const rw = virtualWidth;
        const rh = virtualHeight;
        for (let i = 0; i < 80; i++) {
            let edge = Math.floor(Math.random() * 4);
            let px, py;
            if (edge === 0) { px = tower.x - rw / 2 + Math.random() * rw; py = tower.y - rh / 2; }
            else if (edge === 1) { px = tower.x + rw / 2; py = tower.y - rh / 2 + Math.random() * rh; }
            else if (edge === 2) { px = tower.x - rw / 2 + Math.random() * rw; py = tower.y + rh / 2; }
            else { px = tower.x - rw / 2; py = tower.y - rh / 2 + Math.random() * rh; }

            particles.push({
                x: px, y: py,
                vx: (px - tower.x) * 0.6 + (Math.random() - 0.5) * 150,
                vy: (py - tower.y) * 0.6 + (Math.random() - 0.5) * 150,
                life: 1.5, size: 14, color: '#00ffff',
                type: 'sparkle'
            });
        }

        // White flash particles
        for (let j = 0; j < 25; j++) {
            particles.push({
                x: tower.x + (Math.random() - 0.5) * rw, y: tower.y + (Math.random() - 0.5) * rh,
                vx: 0, vy: 0, life: 0.6, size: 25, color: 'rgba(255,255,255,0.9)', type: 'flash'
            });
        }

        cameraShakeTime = 2.0;
        cameraShakeIntensity = 25;

    }

    draw(ctx) {
        if (!this.isActive || this.opacity <= 0) return;

        ctx.save();
        const mainColor = this.glitchTimer > 0 ? '#ff00ff' : '#00ffff';
        ctx.strokeStyle = mainColor;
        ctx.lineWidth = 4;
        ctx.globalAlpha = this.opacity;

        if (this.glitchTimer > 0) {
            ctx.setLineDash([10, 5]);
        }

        const rw = virtualWidth;
        const rh = virtualHeight;
        const offset = (Math.random() - 0.5) * this.shake;

        ctx.strokeRect(-rw / 2 + tower.x + offset, -rh / 2 + tower.y + offset, rw, rh);

        // Draw Cracks
        ctx.setLineDash([]);
        ctx.lineWidth = 2;
        this.cracks.forEach(c => {
            ctx.strokeStyle = `rgba(0, 255, 255, ${c.opacity * this.opacity})`;
            ctx.beginPath();
            ctx.moveTo(c.x, c.y);
            ctx.lineTo(c.x + Math.cos(c.angle) * c.length, c.y + Math.sin(c.angle) * c.length);
            ctx.stroke();
        });

        // Draw corners as highlighted markers
        const corners = [
            [-rw / 2, -rh / 2], [rw / 2, -rh / 2], [rw / 2, rh / 2], [-rw / 2, rh / 2]
        ];
        ctx.fillStyle = mainColor;
        corners.forEach(c => {
            ctx.beginPath();
            ctx.arc(c[0] + tower.x, c[1] + tower.y, 8, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.restore();
    }
}


function createMapMessage(text) {
    const div = document.createElement('div');
    div.style.cssText = `
        position: fixed; top: 40%; left: 50%; transform: translate(-50%, -50%);
        color: #ff00ff; font-family: 'Orbitron', sans-serif; font-size: 2rem;
        font-weight: 900; z-index: 10000; pointer-events: none;
        will-change: transform, opacity;
        animation: map-msg-fade 3s forwards;
    `;
    div.textContent = text;
    document.body.appendChild(div);
    setTimeout(() => div.remove(), 3000);
}

// Add animation to style.css later or here
const style = document.createElement('style');
style.textContent = `
    @keyframes map-msg-fade {
        0% { opacity: 0; transform: translate(-50%, -40%) scale(0.8); }
        20% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
        80% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        100% { opacity: 0; transform: translate(-50%, -60%) scale(1.2); }
    }
`;
document.head.appendChild(style);



const UNLOCK_CONDITIONS = {
    'mineLevel1': { type: 'wave', value: 5, name: '코어 광산 (1구역)' },
    'mineLevel2': { type: 'wave', value: 15, name: '코어 광산 (2구역)' },
    'homingBurst': { type: 'wave', value: 50, name: '호밍 버스트' },
    'chainSawChakram': { type: 'wave', value: 55, name: '체인 소우 처크람' }
};

function checkUnlockConditions() {
    let newlyUnlocked = [];

    for (let id in UNLOCK_CONDITIONS) {
        if (unlockedItems.includes(id)) continue;

        const cond = UNLOCK_CONDITIONS[id];
        let met = false;

        if (cond.type === 'wave' && maxWaveReached >= cond.value) {
            met = true;
        }
        if (cond.type === 'level' && playerLevel >= cond.value) {
            met = true;
        }

        if (met) {
            unlockedItems.push(id); // Fixed: ensure it triggers only once
            // Non-purchase items like Mine Levels still unlock automatically
            if (id.startsWith('mineLevel')) {
                newlyUnlocked.push(cond.name);

                const lv = parseInt(id.replace('mineLevel', ''));
                if (lv > mineLevel) mineLevel = lv;
            } else {
                // Weapons just become "Available in Shop"
                newlyUnlocked.push(`${cond.name} (Now available in Store!)`);
            }
        }
    }

    if (newlyUnlocked.length > 0) {
        saveProgress();
        newlyUnlocked.forEach(name => {
            console.log(`[Unlock] ${name}`);
        });
        renderMineLevelSelector();
    }
    return newlyUnlocked;
}



function getRequiredXP(level) {
    // 레벨 1일 때 10부터 시작.
    // 공식: level * 10
    // 예: Lv1=10, Lv2=20, Lv3=30, Lv4=40...
    return level * 10;
}

function getObservatoryTowerRequiredXP(level) {
    return 50 + ((Math.max(1, level) - 1) * 25);
}

function addXP(amount) {
    // 관측맵 모드: 경험치 증폭 스킬 + 행성 배율 적용
    if (currentMode === 'observatory') {
        const _planet = PLANET_DATA[currentPlanet] || { xpMult: 1 };
        amount = Math.round(amount * _planet.xpMult * (1 + getSkillTreeEffect('xpMult')));
    }
    playerXP += amount;
    waveXPGain += amount; // Track XP for wave clear summary
    let reqXP = getRequiredXP(playerLevel);
    let leveledUp = false;

    while (playerXP >= reqXP) {
        playerXP -= reqXP;
        playerLevel++;
        reqXP = getRequiredXP(playerLevel);
        leveledUp = true;
    }

    saveProgress();
    updateIngameLevelUI(); // 인게임 레벨/XP 패널 실시간 갱신

    // 레벨업 애니메이션 처리
    if (leveledUp) {
        const panel = document.getElementById('ingame-level-panel');
        if (panel) {
            panel.classList.remove('level-up-anim'); // 기존 애니메이션 리셋
            void panel.offsetWidth; // 리플로우 강제 (애니메이션 재시작)
            panel.classList.add('level-up-anim');
        }

        // --- Feature Unlock System ---
        if (playerLevel >= 3) {
            const mineBtn = document.getElementById('btn-mine');
            // 아직 감쳐진 상태라면 애니메이션과 함께 해금
            if (mineBtn && mineBtn.classList.contains('locked-feature')) {
                triggerFeatureUnlock('btn-mine', 'CORE MINE', 'Unlimited resources: Extract Eternity Shards here.');
                triggerFeatureUnlock('mine-level-selector', '', '');
            }
        }

        // Check for weapon/item unlocks based on new level
        checkUnlockConditions();
    }
}

function updateIngameLevelUI() {
    const req = getRequiredXP(playerLevel);
    const el = document.getElementById('hud-level');
    const xpEl = document.getElementById('hud-xp');
    const spEl = document.getElementById('hud-sp');
    const shardsEl = document.getElementById('hud-shards');

    // Legacy mapping support for fallback
    const legacyEl = document.getElementById('ingame-level');
    const legacyXpEl = document.getElementById('ingame-xp');
    const legacyXpReqEl = document.getElementById('ingame-xp-req');
    const legacyXpBar = document.getElementById('ingame-xp-bar');

    if (el) el.textContent = `LEVEL ${playerLevel.toString().padStart(2, '0')}`;
    if (xpEl) xpEl.textContent = `XP: ${playerXP} / ${req}`;
    if (spEl) spEl.textContent = `SP: ${getAvailableSP()}`;
    if (shardsEl) shardsEl.innerHTML = `&#10022; ${typeof playerEternityShards !== 'undefined' ? playerEternityShards : 0}`;

    if (legacyEl) legacyEl.textContent = playerLevel;
    if (legacyXpEl) legacyXpEl.textContent = playerXP;
    if (legacyXpReqEl) legacyXpReqEl.textContent = req;
    if (legacyXpBar) legacyXpBar.style.width = Math.min(100, (playerXP / req) * 100) + '%';

    updateGoldHUD();

    const uiShards = document.getElementById('shard-text');
    if (uiShards) uiShards.innerHTML = `&#10022; ${typeof playerEternityShards !== 'undefined' ? playerEternityShards : 0}`;
}

function updateObservatoryTowerHUD() {
    const panel = document.getElementById('obs-tower-xp-hud');
    const hpTextEl = document.getElementById('obs-tower-hp-text');
    const hpFillEl = document.getElementById('obs-tower-hp-fill');
    const levelEl = document.getElementById('obs-tower-level-label');
    const xpEl = document.getElementById('obs-tower-xp-text');
    const fillEl = document.getElementById('obs-tower-xp-fill');
    const repairStatusEl = document.getElementById('obs-repair-status');
    const repairLabelEl = document.getElementById('obs-repair-label');
    const repairTimeEl = document.getElementById('obs-repair-time');
    const repairFillEl = document.getElementById('obs-repair-progress-fill');
    if (!panel || !levelEl || !xpEl || !fillEl || !hpTextEl || !hpFillEl) return;

    const maxXp = Math.max(1, tower.maxXp || getObservatoryTowerRequiredXP(tower.level || 1));
    const currentXp = Math.max(0, tower.xp || 0);
    const fillRatio = Math.max(0, Math.min(1, currentXp / maxXp));
    const hpRatio = Math.max(0, Math.min(1, tower.hp / Math.max(1, tower.maxHp || 1)));

    hpTextEl.textContent = `${Math.ceil(Math.max(0, tower.hp))} / ${tower.maxHp}`;
    hpFillEl.style.width = `${hpRatio * 100}%`;
    if (hpRatio > 0.6) hpFillEl.style.background = 'linear-gradient(90deg, #2cff88, #b6ff6b)';
    else if (hpRatio > 0.3) hpFillEl.style.background = 'linear-gradient(90deg, #ffb347, #ffd86b)';
    else hpFillEl.style.background = 'linear-gradient(90deg, #ff5a5a, #ff9a3c)';

    levelEl.textContent = `TOWER LV.${tower.level || 1}`;
    xpEl.textContent = `${currentXp} / ${maxXp} XP`;
    fillEl.style.width = `${fillRatio * 100}%`;

    if (repairStatusEl && repairLabelEl && repairTimeEl && repairFillEl) {
        if (tower.isRepairing) {
            const repairRatio = tower.repairDuration > 0
                ? Math.max(0, Math.min(1, 1 - (tower.repairTimer / tower.repairDuration)))
                : 0;
            repairStatusEl.classList.remove('hidden');
            repairLabelEl.textContent = 'AUTO REPAIR ACTIVE';
            repairTimeEl.textContent = `${Math.max(0, tower.repairTimer).toFixed(1)}s`;
            repairFillEl.style.width = `${repairRatio * 100}%`;
        } else {
            repairStatusEl.classList.add('hidden');
            repairLabelEl.textContent = 'SYSTEM STABLE';
            repairTimeEl.textContent = '0.0s';
            repairFillEl.style.width = '0%';
        }
    }
}

function getObservatoryRepairDuration() {
    const stats = getEquippedItemStats();
    const totalReduction = Math.max(0, Math.min(0.65, stats.repairTimeReduce || 0));
    return 60 * (1 - totalReduction);
}

function startObservatoryRepair() {
    tower.isRepairing = true;
    tower.repairDuration = getObservatoryRepairDuration();
    tower.repairTimer = tower.repairDuration;
    tower.repairLockHp = Math.max(1, Math.round(tower.maxHp * 0.4));
    tower.hp = 0;
    tower.fireTimer = Math.max(tower.fireTimer, 0.75);
    tower.pulse = 0.95;
    observatoryTarget = null;
    isAttackMode = false;
    addObservatoryLog('TOWER AUTO-REPAIR ENGAGED');
    triggerCameraShake(450, 14);
    updateObservatoryTowerHUD();
}

function finishObservatoryRepair() {
    tower.isRepairing = false;
    tower.repairTimer = 0;
    tower.hp = Math.max(1, tower.repairLockHp || Math.round(tower.maxHp * 0.4));
    tower.shield = tower.maxShield;
    tower.shieldRegenLock = 2.5;
    tower.fireTimer = Math.max(tower.fireTimer, 0.35);
    addObservatoryLog('TOWER REPAIR COMPLETE');
    for (let i = 0; i < 18; i++) {
        particles.push({
            x: tower.x + (Math.random() - 0.5) * 40,
            y: tower.y + (Math.random() - 0.5) * 40,
            vx: (Math.random() - 0.5) * 140,
            vy: (Math.random() - 0.5) * 140,
            life: 0.8,
            size: 4,
            color: '#6cffb0',
            type: 'sparkle'
        });
    }
    updateObservatoryTowerHUD();
}

function addObservatoryTowerXP(amount) {
    if (!tower || amount <= 0) return false;

    tower.level = Math.max(1, tower.level || 1);
    tower.maxXp = Math.max(1, tower.maxXp || getObservatoryTowerRequiredXP(tower.level));
    tower.xp = Math.max(0, tower.xp || 0) + amount;

    let leveledUp = false;
    while (tower.xp >= tower.maxXp) {
        tower.xp -= tower.maxXp;
        tower.level += 1;
        tower.maxXp = getObservatoryTowerRequiredXP(tower.level);
        leveledUp = true;
    }

    updateObservatoryTowerHUD();
    return leveledUp;
}

function getAvailableSP() {
    return (playerLevel - 1) - spentSP;
}

function hasSkill(id) {
    if (id === 'WeaponSocket' || id === 'Core') return true;
    if (!weaponSkills) return false;
    if (weaponSkills['global'] && weaponSkills['global'].includes(id)) return true;
    if (equippedWeapon && weaponSkills[equippedWeapon] && weaponSkills[equippedWeapon].includes(id)) return true;
    return false;
}
function getSkillLevel(id) {
    if (id === 'Core') return 1;
    if (!weaponSkills) return 0;
    let count = 0;
    if (weaponSkills['global']) count += weaponSkills['global'].filter(s => s === id).length;
    if (equippedWeapon && weaponSkills[equippedWeapon]) count += weaponSkills[equippedWeapon].filter(s => s === id).length;
    return count;
}

// --- Specific Feature Locks (Level-based) ---
function updateUILocks() {
    const mineBtn = document.getElementById('btn-mine');
    const mineSelector = document.getElementById('mine-level-selector');
    const facilityBtn = document.getElementById('btn-facility');

    // Core Mine: Level 3
    if (playerLevel < 3) {
        if (mineBtn) mineBtn.classList.add('locked-feature');
        if (mineSelector) mineSelector.classList.add('locked-feature');
    } else {
        if (mineBtn) mineBtn.classList.remove('locked-feature');
        if (mineSelector) mineSelector.classList.remove('locked-feature');
    }

    // Research Facility: Level 10
    if (playerLevel < 10) {
        if (facilityBtn) facilityBtn.classList.add('locked-feature');
    } else {
        if (facilityBtn) facilityBtn.classList.remove('locked-feature');
    }
}

function triggerFeatureUnlock(elementId, title, desc) {
    const el = document.getElementById(elementId);
    if (!el) return;

    // Remove lock and play animation
    el.classList.remove('locked-feature');
    el.classList.add('unlock-reveal');

    if (title) { // Show big notification only once (trigger for main button)
        const notify = document.createElement('div');
        notify.className = 'feature-unlock-notification';
        notify.innerHTML = `
            <div class="unlock-title">SYSTEM UNLOCKED</div>
            <div class="unlock-name">${title.toUpperCase()}</div>
            <div class="unlock-desc" style="margin-top:10px;">${desc}</div>
        `;
        document.body.appendChild(notify);

        setTimeout(() => {
            notify.style.opacity = '0';
            setTimeout(() => notify.remove(), 1000);
        }, 4000);
    }
}

function getFireRate() {
    let rate = 10000; // Base rate: 1 bullet per 10 seconds
    let speedLvl = getSkillLevel('AttackSpeed1');
    
    // Formula: 10s / (1 + level * 0.5)
    rate = rate / (1 + speedLvl * 0.5);

    // Apply Tower Item Bonus
    const stats = getEquippedItemStats();
    if (stats.attackSpeedMult) {
        rate /= (1 + stats.attackSpeedMult);
    }

    // Apply Observatory Upgrade if in observatory mode
    if (currentMode === 'observatory') {
        rate *= getObsFireMult();
        const obsFireRateLvl = observatoryUpgrades.fireRate || 0;
        rate *= Math.pow(0.8, obsFireRateLvl);
    }

    return rate;
}

// NEW: Helper to aggregate all equipped item stats
function getEquippedItemStats() {
    let totalStats = {
        damageMult: 0,
        attackSpeedMult: 0,
        maxHpAdd: 0,
        regenAdd: 0,
        rangeMult: 0,
        goldMult: 0,
        repairTimeReduce: 0,
        shieldHpAdd: 0,
        shieldRegen: 0
    };

    for (let slot in equippedTowerItems) {
        const item = equippedTowerItems[slot];
        if (item && item.stats) {
            for (let stat in item.stats) {
                if (totalStats[stat] !== undefined) {
                    totalStats[stat] += item.stats[stat];
                }
            }
        }
    }
    return totalStats;
}

// NEW: Centralized Tower Stat Updater
function updateTowerStats() {
    const stats = getEquippedItemStats();

    // 1. Max HP
    const hpLvl = getSkillLevel('HPUp');
    const shopHpBonus = (shopUpgrades.maxHpUp || 0) * 20;
    const obsHpBonus = (currentMode === 'observatory') ? getObsHpBonus() : 0;
    
    const oldMaxHp = tower.maxHp;
    const oldMaxShield = tower.maxShield || 0;
    tower.maxHp = 10 + (hpLvl * 50) + shopHpBonus + obsHpBonus + stats.maxHpAdd;
    tower.maxShield = currentMode === 'observatory' ? Math.max(0, Math.round(stats.shieldHpAdd || 0)) : 0;
    
    // If max HP increased, give some current HP
    if (tower.maxHp > oldMaxHp && tower.hp > 0) {
        tower.hp += (tower.maxHp - oldMaxHp);
    }
    tower.hp = Math.min(tower.hp, tower.maxHp);
    if (tower.maxShield > oldMaxShield) {
        tower.shield = Math.min(tower.maxShield, (tower.shield || 0) + (tower.maxShield - oldMaxShield));
    } else {
        tower.shield = Math.min(Math.max(0, tower.shield || 0), tower.maxShield);
    }

    // 2. Fire Rate
    tower.maxFireTimer = getFireRate();

    // 3. Update HUD if playing
    if (gameState === 'playing') {
        updateGaugesUI();
    }
}

function getBulletCount() {
    let base = hasSkill('MultiShot1') ? 2 : 1;
    if (boostTimer > 0) return base + 1; // Boost adds an extra bullet
    return base;
}

function getObservatoryWeaponFireInterval(weaponId) {
    const weapon = WEAPONS[weaponId];
    if (!weapon) return 3000;

    let interval = weapon.obsBaseFireInterval || 3000;
    interval *= getObsFireMult();
    interval *= Math.pow(0.8, observatoryUpgrades.fireRate || 0);

    // Level bonus
    if (typeof getObsWeaponLevelFireMult === 'function') {
        interval *= getObsWeaponLevelFireMult(weaponId);
    }

    // Socket bonus
    if (typeof getObsWeaponSocketEffect === 'function') {
        const sockEff = getObsWeaponSocketEffect(weaponId);
        interval *= sockEff.fireIntervalMult;
        // Emergency Power socket (low HP)
        if ((tower.hp / tower.maxHp) <= 0.3) {
            interval *= sockEff.lowHpFireMult;
        }
    }

    return Math.max(150, interval);
}

// --- Unified Weapon Utilities ---
function countActiveBullets(sourceId) {
    let count = 0;
    // 1. Check global bullets array
    for (let i = 0; i < bullets.length; i++) {
        let b = bullets[i];
        if (b && b.active !== false && b.life > 0 && b.sourceId === sourceId) {
            count++;
        }
    }
    // 2. Check enemy satellites (e.g. blackholes holding bullets)
    enemies.forEach(other => {
        if (!other.dead && other.satellites && other.satellites.length > 0) {
            other.satellites.forEach(s => {
                if (s && s.sourceId === sourceId) count++;
            });
        }
    });
    return count;
}

function getWeaponMaxAmmo(id) {
    if (id === 'chargingBow') return 1; // Always 1 for charging bow
    if (id === 'quickBow') return 1;
    if (id === 'autoBlaster' || id === 'testBlaster' || id === 'testBlaster_tower') return 5 + getSkillLevel('DualAmmoUp');
    if (id === 'dualBow' || id === 'dualBowToggle') return 3 + getSkillLevel('DualAmmoUp');
    if (id === 'dualTrigger' || id === 'dualTriggerToggle') return 3 + getSkillLevel('DualAmmoUp');
    if (id === 'flickRevolver') return 6;
    if (id === 'homingBurst') return 4 + getSkillLevel('DualAmmoUp');
    if (id === 'chainSawChakram') return 2;
    return 1;
}

let lastWeaponWarningTime = 0;
function showWeaponAmmoWarning(type, x, y, sourceObj) {
    if (performance.now() - lastWeaponWarningTime < 300) return; // Prevent spam
    lastWeaponWarningTime = performance.now();

    let text = (type === 'mana' || type === 'energy') ? 'RECHARGING' : 'NO AMMO!';
    
    spawnFloat(text, x, y - 60, '#ff3333', 14);
    
    // Tower recoil feedback
    tower.pulse = 0.8;
    if (sourceObj) {
        sourceObj.recoilOffsetX = (Math.random() - 0.5) * 15;
        sourceObj.recoilOffsetY = (Math.random() - 0.5) * 15;
    }
}

// --- Weapon System ---
const WEAPONS = {
    'chargingBow': {
        name: 'Charging Bow',
        ammoType: 'none', // No count limit since it's single shot charge
        onMouseDown: function (e) {
            isCharging = true;
            chargeStartTime = performance.now();
            this.hasExploded = false; // Add state flag to track explosion
            this.recoilOffsetX = 0;   // Recoil state
            this.recoilOffsetY = 0;
        },
        onMouseUp: function (e, angleToMouse, count, chargeDuration) {
            isCharging = false;
            let fireAngle = angleToMouse + Math.PI;

            // Skill: BowSpeed (+50 speed per level)
            let speedLvl = getSkillLevel('BowSpeed');
            let scaleFactor = 1 / Math.sqrt(currentBaseScale);
            let bulletSpeed = (100 + (speedLvl * 60)) * scaleFactor;

            // Skill: BowCharge (-500ms charge time per level)
            let chargeLvl = getSkillLevel('BowCharge');
            const jBonus = getJewelBonus('chargingBow');
            let baseChargeTime = (3000 - (chargeLvl * 500)) / jBonus.chargeSpeed;
            let reqChargeTime = baseChargeTime * (boostTimer > 0 ? 0.4 : 1.0); // Boost reduces charge time by 60%

            // Skill: BowDoubleShot (Fires one extra shot)
            let doubleShot = hasSkill('BowDoubleShot');

            if (chargeDuration >= reqChargeTime) {
                // Apply Jewel Bonuses
                const jBonus = getJewelBonus('chargingBow');
                let finalAngle = fireAngle;
                let gradeMult = WEAPON_GRADES_INFO[weaponGrades['chargingBow'] || 0].mult;
                let finalDamage = 5 * gradeMult * jBonus.damage;
                bulletSpeed *= jBonus.chargeSpeed; // Optional: sapphire can boost speed too

                for (let i = 0; i < count; i++) {
                    let spread = (i - (count - 1) / 2) * 0.1;
                    bullets.push({
                        attackPower: 1 + getSkillLevel('BulletAP'),
                        x: tower.x, y: tower.y,
                        vx: Math.cos(finalAngle + spread) * bulletSpeed,
                        vy: Math.sin(finalAngle + spread) * bulletSpeed,
                        radius: 8, damage: finalDamage, color: '#00ffee',
                        isChargingBow: true,
                        sourceId: 'chargingBow'
                    });
                }

                // Laser Trail Effect (Visuals)
                for (let d = 0; d < 50; d++) {
                    particles.push({
                        x: tower.x + Math.cos(finalAngle) * d * 20,
                        y: tower.y + Math.sin(finalAngle) * d * 20,
                        vx: 0, vy: 0,
                        life: 0.5, size: 4, color: '#00ffee', type: 'flash'
                    });
                }

                // If Double Shot is unlocked, queue the second shot
                if (doubleShot) {
                    tower.bowDelayedShot = {
                        speed: bulletSpeed,
                        angle: finalAngle,
                        damage: finalDamage,
                        timer: 150 // 0.15s delay
                    };
                }

                tower.pulse = 2.0;

                // Knockback Recoil effect (Push tower in opposite direction of fire)
                this.recoilOffsetX = Math.cos(angleToMouse) * 20;
                this.recoilOffsetY = Math.sin(angleToMouse) * 20;

            } else {
                // Fails to fire if not fully charged
                tower.pulse = 1.2;
            }
        },
        onUpdate: function (dt) {
            // Recoil recovery
            if (this.recoilOffsetX !== undefined) {
                this.recoilOffsetX -= this.recoilOffsetX * 10 * dt;
                this.recoilOffsetY -= this.recoilOffsetY * 10 * dt;
            }

            // Handle delayed double shot
            if (tower.bowDelayedShot) {
                tower.bowDelayedShot.timer -= dt * 1000;
                if (tower.bowDelayedShot.timer <= 0) {
                    let d = tower.bowDelayedShot;
                    bullets.push({
                        attackPower: 1 + getSkillLevel('BulletAP'),
                        x: tower.x, y: tower.y,
                        vx: Math.cos(d.angle) * d.speed,
                        vy: Math.sin(d.angle) * d.speed,
                        radius: 8, damage: d.damage, color: '#00ffee',
                        isChargingBow: true
                    });

                    for (let n = 0; n < 50; n++) {
                        particles.push({
                            x: tower.x + Math.cos(d.angle) * n * 20,
                            y: tower.y + Math.sin(d.angle) * n * 20,
                            vx: 0, vy: 0,
                            life: 0.5, size: 4, color: '#00ffee', type: 'flash'
                        });
                    }
                    tower.pulse = 1.5;
                    this.recoilOffsetX += Math.cos(d.angle + Math.PI) * 10;
                    this.recoilOffsetY += Math.sin(d.angle + Math.PI) * 10;

                    tower.bowDelayedShot = null;
                }
            }

            if (isAttackMode) {
                // Auto-Battler logic for charging bow: build up charge and auto fire
                if (!isCharging) {
                    isCharging = true;
                    chargeStartTime = performance.now();
                }
            }

            if (isCharging) {
                let duration = performance.now() - chargeStartTime;
                let chargeLvl = getSkillLevel('BowCharge');
                let baseChargeTime = 3000 - (chargeLvl * 500);
                let reqChargeTime = baseChargeTime * (boostTimer > 0 ? 0.4 : 1.0);
                currentChargeRatio = Math.min(1, duration / reqChargeTime);

                // Auto-fire if full and in attack mode
                if (isAttackMode && currentChargeRatio >= 1) {
                    this.onMouseUp(null, Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x), getBulletCount(), reqChargeTime);
                    currentChargeRatio = 0;
                }

                // 1. Particle Explosion at exact full charge (Reduced)
                if (currentChargeRatio >= 1 && !this.hasExploded && !isAttackMode) {
                    this.hasExploded = true;
                    tower.pulse = 2.0; // Reduced burst size
                    for (let i = 0; i < 15; i++) { // Halved particles
                        let a = Math.random() * Math.PI * 2;
                        particles.push({
                            x: tower.x, y: tower.y,
                            vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, // Slower
                            life: 0.8, size: 3, color: '#ffee00', type: 'flash' // Yellowish flash
                        });
                    }
                }
            } else {
                currentChargeRatio = 0;
                this.hasExploded = false;
            }
        },
        onRender: function (ctx, angleToMouse) {
            let shakeX = 0, shakeY = 0;

            // 2. Tower Shaking when Fully Charged
            if (isCharging && currentChargeRatio >= 1) {
                shakeX = (Math.random() - 0.5) * 2; // Further reduced shake
                shakeY = (Math.random() - 0.5) * 2;
            }

            // Apply recoil offset
            let rx = (this.recoilOffsetX || 0) + shakeX;
            let ry = (this.recoilOffsetY || 0) + shakeY;

            if (isCharging) {
                // Keep internal charging ball cyan (#0ff) as before, but cap it exactly at inner border!
                ctx.fillStyle = '#0ff';
                ctx.beginPath();
                ctx.arc(tower.x + rx, tower.y + ry, (tower.radius - 2) * currentChargeRatio * tower.pulse, 0, Math.PI * 2);
                ctx.fill();

                // Draw physical Charge Bar below tower
                if (equippedWeapon !== 'meteorStrike') {
                    ctx.fillStyle = 'rgba(0,0,0,0.5)';
                    ctx.fillRect(tower.x - 30 + rx, tower.y + 40 + ry, 60, 8);
                    ctx.fillStyle = currentChargeRatio >= 1 ? '#ffcc00' : '#00aa00'; // Make bar yellow when full
                    ctx.fillRect(tower.x - 30 + rx, tower.y + 40 + ry, 60 * currentChargeRatio, 8);
                }

                // Draw Predicted Trajectory Line
                let fireAngle = angleToMouse + Math.PI;
                ctx.save();

                // Completely revert to original dashed line behavior
                ctx.strokeStyle = 'rgba(0, 255, 255, 0.5)';
                ctx.lineWidth = 2;
                ctx.setLineDash([10, 10]);
                let dashOffset = -(performance.now() / 20) % 20;
                ctx.lineDashOffset = dashOffset;

                // Simple glow on full charge
                if (currentChargeRatio >= 1) {
                    ctx.shadowBlur = 5;
                    ctx.shadowColor = '#00ffff';
                }

                ctx.beginPath();
                // Draw line starting from the true center (or recoil center) to keep aim completely stable
                let trX = (this.recoilOffsetX || 0);
                let trY = (this.recoilOffsetY || 0);
                ctx.moveTo(tower.x + trX, tower.y + trY);
                ctx.lineTo(tower.x + trX + Math.cos(fireAngle) * 2000, tower.y + trY + Math.sin(fireAngle) * 2000);
                ctx.stroke();
                ctx.restore();
            }
        },
        onEquip: function () {
            isCharging = false;
            this.hasExploded = false;
            this.recoilOffsetX = 0;
            this.recoilOffsetY = 0;
        }
    },
    'autoBlaster': {
        name: 'Auto Blaster',
        ammoType: 'projectile',
        onUpdate: function (dt, angleToMouse, count) {
            this.ammo = getWeaponMaxAmmo('autoBlaster') - countActiveBullets('autoBlaster');
            if (this.ammo < 0) this.ammo = 0;

            if (isAttackMode || isHovering) {
                if (this.ammo <= 0) {
                    showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
                    tower.fireTimer = 500; // Delay next warning
                    return;
                }
                tower.fireTimer -= dt * 1000;
                if (tower.fireTimer <= 0) {
                    const jBonus = getJewelBonus('autoBlaster');
                    let scaleFactor = 1 / Math.sqrt(currentBaseScale);
                    for (let i = 0; i < count; i++) {
                        let spread = (i - (count - 1) / 2) * 0.15;
                        let gradeMult = WEAPON_GRADES_INFO[weaponGrades['autoBlaster'] || 0].mult;
                        bullets.push({
                            attackPower: 1 + getSkillLevel('BulletAP'),
                            x: tower.x, y: tower.y,
                            vx: Math.cos(angleToMouse + spread) * 600 * scaleFactor,
                            vy: Math.sin(angleToMouse + spread) * 600 * scaleFactor,
                            radius: 8, damage: 1 * gradeMult * jBonus.damage, color: '#0ff',
                            sourceId: 'autoBlaster'
                        });
                    }
                    tower.maxFireTimer = (getFireRate() * (boostTimer > 0 ? 0.3 : 1.0)) / jBonus.chargeSpeed;
                    tower.fireTimer = tower.maxFireTimer;
                    tower.pulse = 1.4; // Expansion effect
                }

            } else {
                tower.fireTimer = tower.maxFireTimer;
            }
        },
        onRender: function (ctx, angleToMouse) {
            if (isAttackMode || isHovering) {
                let progress = 1 - (tower.fireTimer / tower.maxFireTimer);
                let chargeRatio = Math.max(0, Math.min(1, progress));

                // 1. Targeting Laser
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(tower.x, tower.y);
                ctx.lineTo(gameMouseX, gameMouseY);
                ctx.strokeStyle = `rgba(0, 255, 255, ${0.1 + chargeRatio * 0.4})`;
                ctx.lineWidth = 1 + chargeRatio * 2;
                if (tower.fireTimer < 200) {
                    ctx.strokeStyle = '#fff';
                    ctx.lineWidth = 4;
                    ctx.shadowBlur = 15;
                    ctx.shadowColor = '#0ff';
                }
                ctx.stroke();
                ctx.restore();

                // 2. Shrinking Energy Ring
                ctx.save();
                ctx.beginPath();
                let ringRadius = tower.radius + 40 * (1 - chargeRatio);
                ctx.arc(tower.x, tower.y, ringRadius, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(0, 255, 255, ${chargeRatio})`;
                ctx.lineWidth = 2;
                ctx.shadowBlur = 10;
                ctx.shadowColor = '#0ff';
                ctx.stroke();
                ctx.restore();

                // 3. Muzzle Core Pulse
                if (chargeRatio > 0.8) {
                    let coreSize = 5 + (chargeRatio - 0.8) * 50;
                    ctx.fillStyle = `rgba(0, 255, 255, ${chargeRatio - 0.5})`;
                    ctx.beginPath();
                    ctx.arc(tower.x, tower.y, coreSize, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        },
        onEquip: function () {
            tower.fireTimer = tower.maxFireTimer;
        }
    },
    'testBlaster': {
        name: 'Test Blaster',
        ammoType: 'projectile',
        onUpdate: function (dt, angleToMouse, count) {
            this.ammo = getWeaponMaxAmmo('testBlaster') - countActiveBullets('testBlaster');
            if (isAttackMode || isHovering) {
                if (this.ammo <= 0) {
                    showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
                    tower.fireTimer = 500;
                    return;
                }
                tower.fireTimer -= dt * 1000;
                if (tower.fireTimer <= 0) {
                    const jBonus = getJewelBonus('testBlaster');
                    let scaleFactor = 1 / Math.sqrt(currentBaseScale);
                    let gradeMult = WEAPON_GRADES_INFO[weaponGrades['testBlaster'] || 0].mult;
                    bullets.push({
                        attackPower: 1 + getSkillLevel('BulletAP'),
                        x: tower.x, y: tower.y,
                        vx: Math.cos(angleToMouse) * 1500 * scaleFactor,
                        vy: Math.sin(angleToMouse) * 1500 * scaleFactor,
                        radius: 8, damage: 1 * gradeMult * jBonus.damage, color: '#ff00ff',
                        sourceId: 'testBlaster'
                    });
                    tower.maxFireTimer = 1000 / jBonus.chargeSpeed;
                    tower.fireTimer = tower.maxFireTimer;
                    tower.pulse = 1.2;
                }

            } else {
                tower.fireTimer = tower.maxFireTimer;
            }
        },
        onEquip: function () {
            tower.fireTimer = 0; // 장착 즉시 한발 발사 시작
        }
    },
    'quickBow': {
        name: 'Quick Bow',
        ammoType: 'projectile',
        onMouseDown: function (e) {
            this.ammo = getWeaponMaxAmmo('quickBow') - countActiveBullets('quickBow');
            if (this.ammo <= 0) {
                showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
                return;
            }
            isCharging = true;
            chargeStartTime = performance.now();
            this.recoilOffsetX = 0;
            this.recoilOffsetY = 0;
        },
        onMouseUp: function (e, angleToMouse, count, chargeDuration) {
            if (!isCharging) return;
            isCharging = false;
            let fireAngle = angleToMouse + Math.PI;

            // Skill Variables
            let speedLvl = getSkillLevel('BowSpeed');
            let scaleFactor = 1 / Math.sqrt(currentBaseScale);
            let baseSpeed = (100 + (speedLvl * 60)) * scaleFactor;
            let chargeLvl = getSkillLevel('BowCharge');
            let reqChargeTime = (3000 - (chargeLvl * 500));
            
            // Ratio clamping between 0.3 (30%) to 1.2 (120%) dependent on charge duration
            let chargeRatio = Math.min(1.0, chargeDuration / reqChargeTime);
            let speedMultiplier = 0.3 + (0.9 * chargeRatio); // Min 30% speed, Max 120% speed
            let finalSpeed = baseSpeed * speedMultiplier;

            let finalAngle = fireAngle;
            let gradeMult = WEAPON_GRADES_INFO[weaponGrades['quickBow'] || 0].mult;
            let finalDamage = 5 * gradeMult;
            bullets.push({
                attackPower: 1 + getSkillLevel('BulletAP'),
                x: tower.x, y: tower.y,
                vx: Math.cos(finalAngle) * finalSpeed,
                vy: Math.sin(finalAngle) * finalSpeed,
                radius: 8, damage: finalDamage, color: '#ffbbaa', // Slightly different color for distinction
                isChargingBow: true,
                sourceId: 'quickBow'
            });

            // Effect based on charge amount
            let trailLength = Math.floor(10 + (40 * chargeRatio));
            for (let d = 0; d < trailLength; d++) {
                particles.push({
                    x: tower.x + Math.cos(finalAngle) * d * 20,
                    y: tower.y + Math.sin(finalAngle) * d * 20,
                    vx: 0, vy: 0,
                    life: 0.5, size: 3, color: '#ffbbaa', type: 'flash'
                });
            }

            if (doubleShot) {
                tower.quickBowDelayedShot = {
                    speed: finalSpeed,
                    angle: finalAngle,
                    damage: finalDamage,
                    timer: 150
                };
            }

            tower.pulse = 1.2 + (0.8 * chargeRatio);
            this.recoilOffsetX = Math.cos(angleToMouse) * (5 + 15 * chargeRatio);
            this.recoilOffsetY = Math.sin(angleToMouse) * (5 + 15 * chargeRatio);
        },
        onUpdate: function (dt) {
            if (this.recoilOffsetX !== undefined) {
                this.recoilOffsetX -= this.recoilOffsetX * 10 * dt;
                this.recoilOffsetY -= this.recoilOffsetY * 10 * dt;
            }
            if (tower.quickBowDelayedShot) {
                tower.quickBowDelayedShot.timer -= dt * 1000;
                if (tower.quickBowDelayedShot.timer <= 0) {
                    let d = tower.quickBowDelayedShot;
                    bullets.push({
                        attackPower: 1 + getSkillLevel('BulletAP'),
                        x: tower.x, y: tower.y,
                        vx: Math.cos(d.angle) * d.speed,
                        vy: Math.sin(d.angle) * d.speed,
                        radius: 8, damage: d.damage, color: '#ffbbaa',
                        isChargingBow: true
                    });
                    for (let n = 0; n < 50; n++) {
                        particles.push({
                            x: tower.x + Math.cos(d.angle) * n * 20,
                            y: tower.y + Math.sin(d.angle) * n * 20,
                            vx: 0, vy: 0,
                            life: 0.5, size: 4, color: '#ffbbaa', type: 'flash'
                        });
                    }
                    tower.pulse = 1.5;
                    this.recoilOffsetX += Math.cos(d.angle + Math.PI) * 10;
                    this.recoilOffsetY += Math.sin(d.angle + Math.PI) * 10;

                    tower.quickBowDelayedShot = null;
                }
            }

            if (isAttackMode && !isCharging) {
                isCharging = true;
                chargeStartTime = performance.now();
            }

            if (isCharging) {
                let duration = performance.now() - chargeStartTime;
                let chargeLvl = getSkillLevel('BowCharge');
                let reqChargeTime = 3000 - (chargeLvl * 500);
                let currentChargeRatio = Math.min(1, duration / reqChargeTime);

                // Auto-fire if full and in attack mode
                if (isAttackMode && currentChargeRatio >= 1) {
                    this.onMouseUp(null, Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x), getBulletCount(), reqChargeTime);
                    currentChargeRatio = 0;
                }

                // Particle Explosion at exact full charge
                if (currentChargeRatio >= 1 && !this.hasExploded) {
                    this.hasExploded = true;
                    tower.pulse = 2.0;
                    for (let i = 0; i < 15; i++) {
                        let a = Math.random() * Math.PI * 2;
                        particles.push({
                            x: tower.x, y: tower.y,
                            vx: Math.cos(a) * 150, vy: Math.sin(a) * 150,
                            life: 0.8, size: 3, color: '#ffbbaa', type: 'flash'
                        });
                    }
                }
            } else {
                this.hasExploded = false;
            }
        },
        onRender: function (ctx, angleToMouse) {
            let shakeX = 0, shakeY = 0;
            let chargeRatio = 0;

            if (isCharging) {
                let duration = performance.now() - chargeStartTime;
                let chargeLvl = getSkillLevel('BowCharge');
                let reqChargeTime = 3000 - (chargeLvl * 500);
                chargeRatio = Math.min(1, duration / reqChargeTime);

                // Tower Shaking when Fully Charged
                if (chargeRatio >= 1) {
                    shakeX = (Math.random() - 0.5) * 2;
                    shakeY = (Math.random() - 0.5) * 2;
                }
            }

            // Apply recoil offset
            let rx = (this.recoilOffsetX || 0) + shakeX;
            let ry = (this.recoilOffsetY || 0) + shakeY;

            if (isCharging) {
                ctx.fillStyle = '#ffbbaa';
                ctx.beginPath();
                ctx.arc(tower.x + rx, tower.y + ry, (tower.radius - 2) * chargeRatio * tower.pulse, 0, Math.PI * 2);
                ctx.fill();

                // Draw Predicted Trajectory Line
                let fireAngle = angleToMouse + Math.PI;
                ctx.save();

                ctx.strokeStyle = 'rgba(255, 187, 170, 0.5)';
                ctx.lineWidth = 2;
                ctx.setLineDash([10, 10]);
                let dashOffset = -(performance.now() / 20) % 20;
                ctx.lineDashOffset = dashOffset;

                if (chargeRatio >= 1) {
                    ctx.shadowBlur = 5;
                    ctx.shadowColor = '#ffbbaa';
                }

                ctx.beginPath();
                ctx.moveTo(tower.x + rx, tower.y + ry);
                ctx.lineTo(tower.x + rx + Math.cos(fireAngle) * 2000, tower.y + ry + Math.sin(fireAngle) * 2000);
                ctx.stroke();

                ctx.restore();
            }
        }
    },
    'dualBow': {
        name: 'Dual Gauge Bow',
        ammoType: 'projectile',
        onMouseDown: function (e) {
            this.ammo = getWeaponMaxAmmo('dualBow') - countActiveBullets('dualBow');
            if (this.ammo <= 0) {
                showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
                return;
            }
            isCharging = true;
            chargeStartTime = performance.now();
            this.recoilOffsetX = 0;
            this.recoilOffsetY = 0;
            this.hasExploded1 = false;
            this.hasExploded2 = false;
        },
        onMouseUp: function (e, angleToMouse, count, chargeDuration) {
            if (!isCharging) return;
            isCharging = false;

            if (this.ammo <= 0) return;
            // this.ammo--; 전장 제한 방식을 쓰므로 수동 차감을 제거하거나 무시합니다.

            let fireAngle = angleToMouse + Math.PI;

            // Skill: Fast Charge (Speed up gauge fill)
            let speedLvl = getSkillLevel('DualChargeSpeed');
            const jBonus = getJewelBonus('dualBow');
            let baseReqTime = (2000 - (speedLvl * 300)) / jBonus.chargeSpeed; // Level 0 -> 2s, Level 3 -> 1.1s

            let chargeRatio = Math.min(1.0, chargeDuration / baseReqTime);


            // Skill: Ultimate Unlock
            let hasUltimate = hasSkill('DualUltimate');
            let isUltimate = false;

            if (hasUltimate && chargeDuration >= baseReqTime) {
                let ultDuration = chargeDuration - baseReqTime;
                let ultReqTime = (2000 - (speedLvl * 300)) + 1000; // 1초 추가 증대 (롤백)
                let ultRatio = Math.min(1.0, ultDuration / ultReqTime);
                if (ultRatio >= 1.0) {
                    isUltimate = true;
                }
            }

            let gradeMult = WEAPON_GRADES_INFO[weaponGrades['dualBow'] || 0].mult;

            let scaleFactor = 1 / Math.sqrt(currentBaseScale);
            if (isUltimate) {
                let finalDamage = 60 * gradeMult * jBonus.damage; // Speed-heavy damage boost
                bullets.push({
                    attackPower: 1 + getSkillLevel('BulletAP'),
                    x: tower.x, y: tower.y,
                    vx: Math.cos(fireAngle) * 1200 * scaleFactor, // Massive speed
                    vy: Math.sin(fireAngle) * 1200 * scaleFactor,
                    radius: 10 * jBonus.size, damage: finalDamage, color: '#00ccff',
                    isChargingBow: true,
                    isDualBowBullet: true,
                    isHighSpeed: true, // For extra visual trails
                    isUltimate: true,
                    life: 1.0, // Ensure it has a life value for cleanup even if not strictly timed
                    bounces: 0,
                    sourceId: 'dualBow'
                });


                // Ultimate visuals (Radial burst instead of straight line)
                for (let d = 0; d < 30; d++) {
                    let randomAngle = Math.random() * Math.PI * 2;
                    let speed = Math.random() * 200 + 50;
                    particles.push({
                        x: tower.x,
                        y: tower.y,
                        vx: Math.cos(randomAngle) * speed + Math.cos(fireAngle) * 50,
                        vy: Math.sin(randomAngle) * speed + Math.sin(fireAngle) * 50,
                        life: 1.0, size: Math.random() * 4 + 2, color: '#00ccff', type: 'flash'
                    });
                }

                // Screen shake/recoil
                tower.pulse = 2.5;
                this.recoilOffsetX = Math.cos(angleToMouse) * 30;
                this.recoilOffsetY = Math.sin(angleToMouse) * 30;

            } else {
                let scaleFactor = 1 / Math.sqrt(currentBaseScale);
                let speedBonus = 1 + (getSkillLevel('DualProjSpeed') * 0.1); // Reduced from 0.2 for balance
                let baseSpeed = 100 * scaleFactor * speedBonus;
                let speedMultiplier = 0.5 + (1.5 * chargeRatio);
                let finalSpeed = baseSpeed * speedMultiplier;

                // Damage scales slightly with charge, from 50% to 150%
                let finalDamage = 8 * gradeMult * (0.5 + chargeRatio);

                bullets.push({
                    attackPower: 1 + getSkillLevel('BulletAP'),
                    x: tower.x, y: tower.y,
                    vx: Math.cos(fireAngle) * finalSpeed,
                    vy: Math.sin(fireAngle) * finalSpeed,
                    radius: 8, damage: finalDamage, color: '#00ffff',
                    isChargingBow: true,
                    isDualBowBullet: true,
                    isFullyCharged: chargeRatio >= 0.95,
                    life: 1.0,
                    bounces: 0,
                    sourceId: 'dualBow'
                });

                tower.pulse = 1.2 + (0.8 * chargeRatio);
                this.recoilOffsetX = Math.cos(angleToMouse) * (5 + 15 * chargeRatio);
                this.recoilOffsetY = Math.sin(angleToMouse) * (5 + 15 * chargeRatio);
            }
        },
        onUpdate: function (dt) {
            // Recoil recovery
            if (this.recoilOffsetX !== undefined) {
                this.recoilOffsetX -= this.recoilOffsetX * 10 * dt;
                this.recoilOffsetY -= this.recoilOffsetY * 10 * dt;
            }

            // Ammo logic
            this.ammo = getWeaponMaxAmmo('dualBow') - countActiveBullets('dualBow');
            if (this.ammo < 0) this.ammo = 0;

            if (isAttackMode && !isCharging && this.ammo > 0) {
                isCharging = true;
                chargeStartTime = performance.now();
            }

            // Charge visuals
            if (isCharging) {
                let duration = performance.now() - chargeStartTime;
                let speedLvl = getSkillLevel('DualChargeSpeed');
                const jBonus = getJewelBonus('dualBow');
                let baseReqTime = (2000 - (speedLvl * 300)) / jBonus.chargeSpeed;
                let chargeRatio = Math.min(1.0, duration / baseReqTime);

                // Auto-fire if full and in attack mode
                if (isAttackMode && (chargeRatio >= 1 || (this.ammo <= 0))) {
                    this.onMouseUp(null, Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x), getBulletCount(), duration);
                }

                // 1st gauge explosion
                if (chargeRatio >= 1 && !this.hasExploded1) {
                    this.hasExploded1 = true;
                    tower.pulse = 1.5;
                    for (let i = 0; i < 15; i++) {
                        let a = Math.random() * Math.PI * 2;
                        particles.push({
                            x: tower.x, y: tower.y,
                            vx: Math.cos(a) * 100, vy: Math.sin(a) * 100,
                            life: 0.6, size: 3, color: '#ffaa00', type: 'flash'
                        });
                    }
                }

                // 2nd gauge explosion
                if (hasSkill('DualUltimate') && duration > baseReqTime) {
                    let ultDuration = duration - baseReqTime;
                    let ultReqTime = (2000 - (speedLvl * 300)) + 1000; // 1초 추가 증대 (롤백)
                    let ultRatio = Math.min(1.0, ultDuration / ultReqTime);

                    // 직전 이펙트 (게이지 85% 이상일 때 기 모으는 파티클)
                    if (ultRatio > 0.85 && ultRatio < 1.0) {
                        if (Math.random() < 0.4) {
                            let a = Math.random() * Math.PI * 2;
                            let dist = tower.radius + 40;
                            particles.push({
                                x: tower.x + Math.cos(a) * dist,
                                y: tower.y + Math.sin(a) * dist,
                                vx: -Math.cos(a) * 120, vy: -Math.sin(a) * 120, // 빨려들어오는 물리 효과
                                life: 0.3, size: Math.random() * 2 + 1.5, color: '#ff0055', type: 'flash'
                            });
                        }
                    }

                    if (ultRatio >= 1 && !this.hasExploded2) {
                        this.hasExploded2 = true;
                        tower.pulse = 2.0;
                        for (let i = 0; i < 25; i++) {
                            let a = Math.random() * Math.PI * 2;
                            particles.push({
                                x: tower.x, y: tower.y,
                                vx: Math.cos(a) * 150, vy: Math.sin(a) * 150,
                            });
                        }
                    }
                }
            } else {
                this.hasExploded1 = false;
                this.hasExploded2 = false;
            }
        },
        onRender: function (ctx, angleToMouse) {
            let shakeX = 0, shakeY = 0;
            let duration = isCharging ? performance.now() - chargeStartTime : 0;
            let speedLvl = getSkillLevel('DualChargeSpeed');
            let baseReqTime = 2000 - (speedLvl * 300);

            let chargeRatio = Math.min(1.0, duration / baseReqTime);
            let ultRatio = 0;
            let hasUltimate = hasSkill('DualUltimate');

            if (isCharging && duration > baseReqTime && hasUltimate) {
                let ultDuration = duration - baseReqTime;
                let ultReqTime = (2000 - (speedLvl * 300)) + 1000; // 시각적 게이지도 1초 늦게 차오르도록 동기화
                ultRatio = Math.min(1.0, ultDuration / ultReqTime);
            }

            // Tower shaking
            if (isCharging) {
                if (ultRatio >= 1) {
                    shakeX = (Math.random() - 0.5) * 4;
                    shakeY = (Math.random() - 0.5) * 4;
                } else if (chargeRatio >= 1) {
                    shakeX = (Math.random() - 0.5) * 2;
                    shakeY = (Math.random() - 0.5) * 2;
                }
            }

            let rx = (this.recoilOffsetX || 0) + shakeX;
            let ry = (this.recoilOffsetY || 0) + shakeY;

            // Render Ammo above tower
            let maxAmmo = 3 + getSkillLevel('DualAmmoUp');
            let ammo = this.ammo !== undefined ? this.ammo : maxAmmo;
            let pipWidth = 6;
            let pipSpacing = 3;
            let totalWidth = (maxAmmo * pipWidth) + ((maxAmmo - 1) * pipSpacing);
            let startX = tower.x + rx - totalWidth / 2;
            let startY = tower.y + ry - 45;

            // Backing for ammo
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(startX - 2, startY - 2, totalWidth + 4, 10);

            for (let i = 0; i < maxAmmo; i++) {
                ctx.fillStyle = i < ammo ? '#00ffff' : 'rgba(0,255,255,0.2)';
                ctx.fillRect(startX + i * (pipWidth + pipSpacing), startY, pipWidth, 6);
            }

            if (isCharging) {
                // Inner charging ball
                ctx.fillStyle = ultRatio > 0 ? '#ff0055' : '#ffaa00';
                let scale = ultRatio > 0 ? ultRatio : chargeRatio;
                ctx.beginPath();
                ctx.arc(tower.x + rx, tower.y + ry, (tower.radius - 2) * scale * tower.pulse, 0, Math.PI * 2);
                ctx.fill();

                // 1st Gauge UI below tower
                ctx.fillStyle = 'rgba(0,0,0,0.5)';
                ctx.fillRect(tower.x + rx - 30, tower.y + ry + 40, 60, 6);
                ctx.fillStyle = chargeRatio >= 1 ? '#ffcc00' : '#ffaa00';
                ctx.fillRect(tower.x + rx - 30, tower.y + ry + 40, 60 * chargeRatio, 6);

                // 2nd Gauge UI if ultimate unlocked
                if (hasUltimate) {
                    ctx.fillStyle = 'rgba(0,0,0,0.5)';
                    ctx.fillRect(tower.x + rx - 30, tower.y + ry + 48, 60, 6);
                    ctx.fillStyle = ultRatio >= 1 ? '#ff0055' : '#cc0044';
                    ctx.fillRect(tower.x + rx - 30, tower.y + ry + 48, 60 * ultRatio, 6);
                }

                // Trajectory Line
                let fireAngle = angleToMouse + Math.PI;
                ctx.save();
                ctx.strokeStyle = ultRatio > 0 ? 'rgba(0, 204, 255, 0.5)' : 'rgba(0, 255, 255, 0.5)';
                ctx.lineWidth = ultRatio > 0 ? 3 : 2;
                ctx.setLineDash([10, 10]);
                ctx.lineDashOffset = -(performance.now() / 20) % 20;

                if (ultRatio >= 1) {
                    ctx.shadowBlur = 10;
                    ctx.shadowColor = '#00ccff';
                } else if (chargeRatio >= 1) {
                    ctx.shadowBlur = 5;
                    ctx.shadowColor = '#00ffff';
                }

                let startX = tower.x + rx;
                let startY = tower.y + ry;
                let dirX = Math.cos(fireAngle);
                let dirY = Math.sin(fireAngle);

                let minX = isTestMode ? canvas.width / 2 - canvas.width : 0;
                let maxX = isTestMode ? canvas.width / 2 + canvas.width : canvas.width;
                let minY = isTestMode ? canvas.height / 2 - canvas.height : 0;
                let maxY = isTestMode ? canvas.height / 2 + canvas.height : canvas.height;

                let tMin = Infinity;
                let normalX = 0, normalY = 0;

                // Screen Edges Raycast
                if (dirX !== 0) {
                    let tx = dirX > 0 ? (maxX - startX) / dirX : (minX - startX) / dirX;
                    if (tx > 0 && tx < tMin) { tMin = tx; normalX = dirX > 0 ? -1 : 1; normalY = 0; }
                }
                if (dirY !== 0) {
                    let ty = dirY > 0 ? (maxY - startY) / dirY : (minY - startY) / dirY;
                    if (ty > 0 && ty < tMin) { tMin = ty; normalX = 0; normalY = dirY > 0 ? -1 : 1; }
                }

                // Custom Walls AABB Raycast
                for (let w of customWalls) {
                    if (w.type === 'BounceWall' || w.type === 'RefractWall') {
                        let tNearX = (w.x - startX) / dirX;
                        let tFarX = (w.x + w.width - startX) / dirX;
                        if (tNearX > tFarX) { let tmp = tNearX; tNearX = tFarX; tFarX = tmp; }
                        let tNearY = (w.y - startY) / dirY;
                        let tFarY = (w.y + w.height - startY) / dirY;
                        if (tNearY > tFarY) { let tmp = tNearY; tNearY = tFarY; tFarY = tmp; }

                        let tNear = Math.max(tNearX, tNearY);
                        let tFar = Math.min(tFarX, tFarY);

                        if (tNear <= tFar && tNear > 0 && tNear < tMin) {
                            tMin = tNear;
                            if (tNearX > tNearY) {
                                normalX = dirX > 0 ? -1 : 1; normalY = 0;
                            } else {
                                normalX = 0; normalY = dirY > 0 ? -1 : 1;
                            }
                        }
                    }
                }

                ctx.beginPath();
                ctx.moveTo(startX, startY);

                let bounceLevel = getSkillLevel('DualBounceAim');
                let maxDist = 150 + (bounceLevel * 80); // 레벨0: 150, 레벨10: 950

                if (bounceLevel > 0 && tMin < maxDist) {
                    let hitX = startX + dirX * tMin;
                    let hitY = startY + dirY * tMin;
                    ctx.lineTo(hitX, hitY); // 부딪히는 곳까지의 선

                    // 입사각/반사각 공식: R = D - 2(D·N)N
                    let dot = dirX * normalX + dirY * normalY;
                    let rxDir = dirX - 2 * dot * normalX;
                    let ryDir = dirY - 2 * dot * normalY;

                    let remainingDist = maxDist - tMin;
                    ctx.lineTo(hitX + rxDir * remainingDist, hitY + ryDir * remainingDist); // 남은 거리만큼 튕겨나가는 선
                } else {
                    // 스킬을 덜 찍었거나(0) 벽과의 거리가 예측선보다 먼 경우 직선으로 표시
                    ctx.lineTo(startX + dirX * maxDist, startY + dirY * maxDist);
                }

                ctx.stroke();
                ctx.restore();
            }
        },
        onEquip: function () {
            isCharging = false;
            let maxAmmo = 3 + getSkillLevel('DualAmmoUp');
            this.ammo = maxAmmo;
            this.ammoRechargeTimer = 0;
            this.hasExploded1 = false;
            this.hasExploded2 = false;
            this.recoilOffsetX = 0;
            this.recoilOffsetY = 0;
        }
    },
    'dualBowToggle': {
        name: 'Dual Bow (Toggle)',
        ammoType: 'projectile',
        onMouseDown: function (e) {
            this.ammo = getWeaponMaxAmmo('dualBow') - countActiveBullets('dualBow');
            if (this.ammo <= 0 && !isCharging) {
                showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
                return;
            }
            if (!isCharging) {
                // First click: Start charging
                WEAPONS['dualBow'].onMouseDown.call(this, e);
            } else {
                // Second click: Fire
                let angleToMouse = Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x);
                let duration = performance.now() - chargeStartTime;
                WEAPONS['dualBow'].onMouseUp.call(this, e, angleToMouse, getBulletCount(), duration);
            }
        },
        onMouseUp: function (e) {
            // Do nothing to prevent default release-to-fire behavior
        },
        onUpdate: function (dt, angleToMouse, count) {
            return WEAPONS['dualBow'].onUpdate.call(this, dt, angleToMouse, count);
        },
        onRender: function (ctx, angleToMouse) {
            return WEAPONS['dualBow'].onRender.call(this, ctx, angleToMouse);
        },
        onEquip: function () {
            return WEAPONS['dualBow'].onEquip.call(this);
        }
    },
    'dualTrigger': {
        name: 'Dual Trigger',
        ammoType: 'projectile',
        onMouseDown: function (e) {
            this.ammo = getWeaponMaxAmmo('dualTrigger') - countActiveBullets('dualTrigger');
            if (!isCharging) {
                if (this.ammo <= 0) {
                    showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
                    return;
                }
                isCharging = true;
                chargeStartTime = performance.now();
                this.recoilOffsetX = 0;
                this.recoilOffsetY = 0;
                this.hasExploded1 = false;
                this.hasExploded2 = false;
            } else {
                // Firing logic for Non-Toggle release or Toggle second-click
                this.fireSequence();
            }
        },
        onMouseUp: function (e) {
            // Normal mode: Release to fire
            if (isCharging) {
                this.fireSequence();
            }
        },
        fireSequence: function() {
            isCharging = false;
            let angleToMouse = Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x);
            let duration = performance.now() - chargeStartTime;
            this.fire(angleToMouse, duration);
        },
        fire: function (angleToMouse, chargeDuration) {
            this.ammo = getWeaponMaxAmmo('dualTrigger') - countActiveBullets('dualTrigger');
            if (this.ammo <= 0) return;

            let fireAngle = angleToMouse;
            let isTog = (equippedWeapon === 'dualTriggerToggle');
            let pref = isTog ? 'DualTrigTog_' : 'DualTrig_';

            let speedLvl = getSkillLevel(pref + 'DualChargeSpeed');
            const jBonus = getJewelBonus(equippedWeapon);
            let baseReqTime = (2000 - (speedLvl * 300)) / jBonus.chargeSpeed;
            let chargeRatio = Math.min(1.0, chargeDuration / baseReqTime);

            let hasUltimate = hasSkill(pref + 'Burst');
            let isUltimate = false;
            if (hasUltimate && chargeDuration >= baseReqTime) {
                let ultDuration = chargeDuration - baseReqTime;
                let ultReqTime = (2000 - (speedLvl * 300)) + 1000;
                let ultRatio = Math.min(1.0, ultDuration / ultReqTime);
                if (ultRatio >= 1.0) isUltimate = true;
            }

            let gradeMult = WEAPON_GRADES_INFO[weaponGrades['dualTrigger'] || 0].mult;
            let scaleFactor = 1 / Math.sqrt(currentBaseScale);

            if (isUltimate) {
                let finalDamage = 1; // [REQUEST] Damage set to 1
                for (let i = 0; i < 2; i++) {
                    let offsetAngle = (i === 0 ? -0.05 : 0.05);
                    bullets.push({
                        attackPower: 1,
                        x: tower.x, y: tower.y,
                        vx: Math.cos(fireAngle + offsetAngle) * 1200 * scaleFactor,
                        vy: Math.sin(fireAngle + offsetAngle) * 1200 * scaleFactor,
                        radius: 8 * jBonus.size, damage: finalDamage, color: '#00ccff',
                        isDualTriggerBullet: true,
                        isUltimate: true,
                        trail: [], // Added trajectory trail
                        life: 1.0, bounces: 0,
                        sourceId: 'dualTrigger'
                    });
                }
                tower.pulse = 2.5;
                this.recoilOffsetX = Math.cos(angleToMouse) * 30;
                this.recoilOffsetY = Math.sin(angleToMouse) * 30;
                triggerCameraShake(200, 10);
            } else {
                let speedBonus = 1 + (getSkillLevel(pref + 'DualProjSpeed') * 0.1);
                let finalSpeed = 100 * scaleFactor * speedBonus * (0.5 + 1.5 * chargeRatio);
                let finalDamage = 1; // [REQUEST] Damage set to 1

                bullets.push({
                    attackPower: 1,
                    x: tower.x, y: tower.y,
                    vx: Math.cos(fireAngle) * finalSpeed,
                    vy: Math.sin(fireAngle) * finalSpeed,
                    radius: 8, damage: finalDamage, color: '#00ffff',
                    isDualTriggerBullet: true,
                    isFullyCharged: chargeRatio >= 0.95,
                    trail: [], // Added trajectory trail
                    life: 1.0, bounces: 0,
                    sourceId: 'dualTrigger'
                });
                tower.pulse = 1.2 + (0.8 * chargeRatio);
                this.recoilOffsetX = Math.cos(angleToMouse) * (5 + 15 * chargeRatio);
                this.recoilOffsetY = Math.sin(angleToMouse) * (5 + 15 * chargeRatio);
            }
        },
        onUpdate: function (dt) {
            if (this.recoilOffsetX !== undefined) {
                this.recoilOffsetX -= this.recoilOffsetX * 10 * dt;
                this.recoilOffsetY -= this.recoilOffsetY * 10 * dt;
            }
            // Ammo logic
            this.ammo = getWeaponMaxAmmo('dualTrigger') - countActiveBullets('dualTrigger');
            if (this.ammo < 0) this.ammo = 0;

            if (isAttackMode && !isCharging && this.ammo > 0) {
                isCharging = true;
                chargeStartTime = performance.now();
            }

            if (isCharging) {
                let duration = performance.now() - chargeStartTime;
                let isTog = (equippedWeapon === 'dualTriggerToggle');
                let pref = isTog ? 'DualTrigTog_' : 'DualTrig_';
                let speedLvl = getSkillLevel(pref + 'DualChargeSpeed');
                const jBonus = getJewelBonus(equippedWeapon);
                let baseReqTime = (2000 - (speedLvl * 300)) / jBonus.chargeSpeed;
                let chargeRatio = Math.min(1.0, duration / baseReqTime);

                // Auto-fire if full
                if (isAttackMode && (chargeRatio >= 1 || this.ammo <= 0)) {
                    this.fireSequence();
                }

                if (chargeRatio >= 1 && !this.hasExploded1) {
                    this.hasExploded1 = true;
                    tower.pulse = 1.5;
                }
                if (hasSkill(pref + 'Burst') && duration > baseReqTime) {
                    let ultDuration = duration - baseReqTime;
                    let ultReqTime = (2000 - (speedLvl * 300)) + 1000;
                    let ultRatio = Math.min(1.0, ultDuration / ultReqTime);
                    if (ultRatio >= 1 && !this.hasExploded2) {
                        this.hasExploded2 = true;
                        tower.pulse = 2.0;
                    }
                }
            } else { this.hasExploded1 = false; this.hasExploded2 = false; }
        },
        onRender: function (ctx, angleToMouse) {
            let shakeX = 0, shakeY = 0;
            let duration = isCharging ? performance.now() - chargeStartTime : 0;
            let isTog = (equippedWeapon === 'dualTriggerToggle');
            let pref = isTog ? 'DualTrigTog_' : 'DualTrig_';
            let speedLvl = getSkillLevel(pref + 'DualChargeSpeed');
            let baseReqTime = 2000 - (speedLvl * 300);
            let chargeRatio = Math.min(1.0, duration / baseReqTime);
            let ultRatio = 0;
            if (isCharging && duration > baseReqTime && hasSkill(pref + 'Burst')) {
                ultRatio = Math.min(1.0, (duration - baseReqTime) / (baseReqTime + 1000));
            }
            if (isCharging) {
                if (ultRatio >= 1) { shakeX = (Math.random() - 0.5) * 4; shakeY = (Math.random() - 0.5) * 4; }
                else if (chargeRatio >= 1) { shakeX = (Math.random() - 0.5) * 2; shakeY = (Math.random() - 0.5) * 2; }
            }
            let rx = (this.recoilOffsetX || 0) + shakeX, ry = (this.recoilOffsetY || 0) + shakeY;

            let maxAmmo = 3 + getSkillLevel(pref + 'DualAmmoUp');
            let ammo = this.ammo !== undefined ? this.ammo : maxAmmo;
            let totalWidth = (maxAmmo * 6) + ((maxAmmo - 1) * 3);
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(tower.x + rx - totalWidth / 2 - 2, tower.y + ry - 47, totalWidth + 4, 10);
            for (let i = 0; i < maxAmmo; i++) {
                ctx.fillStyle = i < ammo ? '#00ccff' : 'rgba(0,204,255,0.2)';
                ctx.fillRect(tower.x + rx - totalWidth / 2 + i * 9, tower.y + ry - 45, 6, 6);
            }

            // Trajectory Line
            if (isCharging) {
                let fireAngle = angleToMouse;
                ctx.save();
                ctx.strokeStyle = ultRatio > 0 ? 'rgba(0, 204, 255, 0.5)' : 'rgba(0, 255, 255, 0.5)';
                ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
                ctx.beginPath();
                ctx.moveTo(tower.x + rx, tower.y + ry);
                ctx.lineTo(tower.x + rx + Math.cos(fireAngle) * 500, tower.y + ry + Math.sin(fireAngle) * 500);
                ctx.stroke();
                ctx.restore();

                ctx.fillStyle = ultRatio > 0 ? '#00ccff' : '#0ff';
                let scale = ultRatio > 0 ? ultRatio : chargeRatio;
                ctx.beginPath();
                ctx.arc(tower.x + rx, tower.y + ry, (tower.radius - 2) * scale * tower.pulse, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = 'rgba(0,0,0,0.5)';
                ctx.fillRect(tower.x + rx - 30, tower.y + ry + 40, 60, 6);
                ctx.fillStyle = chargeRatio >= 1 ? '#ffcc00' : '#00ffff';
                ctx.fillRect(tower.x + rx - 30, tower.y + ry + 40, 60 * chargeRatio, 6);
                if (hasSkill(pref + 'Burst')) {
                    ctx.fillStyle = 'rgba(0,0,0,0.5)';
                    ctx.fillRect(tower.x + rx - 30, tower.y + ry + 48, 60, 6);
                    ctx.fillStyle = ultRatio >= 1 ? '#00ccff' : '#006688';
                    ctx.fillRect(tower.x + rx - 30, tower.y + ry + 48, 60 * ultRatio, 6);
                }
            }
        },
        onEquip: function () {
            this.recoilOffsetX = 0; this.recoilOffsetY = 0; isCharging = false;
        }
    },
    'dualTriggerToggle': {
        name: 'Dual Trigger (Toggle)',
        ammoType: 'projectile',
        onEquip: function () {
            tower.pulseActive = false;
        },
        onMouseDown: function (e) {
            WEAPONS['dualTrigger'].onMouseDown.call(this, e);
        },
        onMouseUp: function (e) {
            // Toggle mode: Release DOES NOTHING. Only clicks trigger action.
        },
        onUpdate: function (dt) {
            WEAPONS['dualTrigger'].onUpdate.call(this, dt);
        },
        fireSequence: function() { WEAPONS['dualTrigger'].fireSequence.call(this); },
        fire: function(a, d) { WEAPONS['dualTrigger'].fire.call(this, a, d); }
    },
    'plasmaGrenade': {
        name: 'Plasma Grenade Launcher',
        ammoType: 'mana',
        onMouseDown: function (e) { 
            if (tower.fireTimer > 0) {
                showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
            }
            this.isHolding = true; 
        },
        onMouseUp: function (e) { this.isHolding = false; },
        onUpdate: function (dt, angleToMouse, count) {
            if (tower.fireTimer > 0) tower.fireTimer -= dt * 1000;
            if ((this.isHolding || isAttackMode) && tower.fireTimer <= 0) {
                const jBonus = getJewelBonus('plasmaGrenade');
                let gradeMult = WEAPON_GRADES_INFO[weaponGrades['plasmaGrenade'] || 0].mult;
                let scaleFactor = 1 / Math.sqrt(currentBaseScale);
                let speed = 400 * jBonus.chargeSpeed * scaleFactor;

                let targetX = gameMouseX;
                let targetY = gameMouseY;
                let angle = Math.atan2(targetY - tower.y, targetX - tower.x);

                let dmgLvl = getSkillLevel('PlasmaDamage');
                let radLvl = getSkillLevel('PlasmaRadius');
                let expRadius = 60 * jBonus.size * (1 + 0.15 * radLvl);
                let distToTarget = Math.hypot(targetX - tower.x, targetY - tower.y);

                // Base damage 1 + Scaling (150% per level)
                let finalDmg = 1 * gradeMult * jBonus.damage * (1 + 1.5 * dmgLvl);

                bullets.push({
                    attackPower: 1 + getSkillLevel('BulletAP'),
                    x: tower.x, y: tower.y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    radius: 6, damage: finalDmg, color: '#ff0055',
                    isPlasmaGrenade: true, isCluster: false,
                    targetX: targetX, targetY: targetY,
                    startDist: distToTarget, traveledDist: 0,
                    explosionRadius: expRadius,
                    sourceId: 'plasmaGrenade'
                });

                let frLvl = getSkillLevel('PlasmaFireRate');
                tower.maxFireTimer = 1500 * (1 - 0.15 * frLvl);
                tower.fireTimer = tower.maxFireTimer;
                tower.pulse = 1.5;
            }
        },
        onRender: function (ctx, angleToMouse) {
            // Draw reloading UI around tower
            if (tower.fireTimer > 0) {
                let progress = 1 - (tower.fireTimer / tower.maxFireTimer);

                ctx.save();
                ctx.beginPath();
                ctx.strokeStyle = '#ff0055';
                ctx.lineWidth = 3;
                ctx.shadowBlur = 10;
                ctx.shadowColor = '#ff0055';
                ctx.arc(tower.x, tower.y, tower.radius + 15, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * progress));
                ctx.stroke();
                ctx.restore();

                // Pulsing central dot for loading
                let pulse = Math.abs(Math.sin(performance.now() / 150)) * 5;
                ctx.fillStyle = '#ff0055';
                ctx.beginPath();
                ctx.arc(tower.x, tower.y, 5 + pulse, 0, Math.PI * 2);
                ctx.fill();
            } else {
                // Ready state visual
                ctx.save();
                ctx.beginPath();
                ctx.strokeStyle = 'rgba(255, 0, 85, 0.4)';
                ctx.setLineDash([5, 5]);
                ctx.lineWidth = 2;
                ctx.arc(tower.x, tower.y, tower.radius + 15, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        },
        onEquip: function () { tower.fireTimer = 1000; this.isHolding = false; }
    },
    'teslaArc': {
        name: 'Tesla Arc',
        ammoType: 'mana',
        onEquip: function () { tower.fireTimer = 800; this.isHolding = false; },
        onMouseDown: function (e) { 
            if (tower.fireTimer > 0) {
                showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
            }
            this.isHolding = true; 
        },
        onMouseUp: function (e) { this.isHolding = false; },
        onUpdate: function (dt, angleToMouse, count) {
            if (tower.fireTimer > 0) tower.fireTimer -= dt * 1000;
            if ((this.isHolding || isAttackMode) && tower.fireTimer <= 0) {
                const jBonus = getJewelBonus('teslaArc');
                let gradeMult = WEAPON_GRADES_INFO[weaponGrades['teslaArc'] || 0].mult;

                let bounceLvl = getSkillLevel('TeslaBounces');
                let maxBounces = 3 + Math.floor(jBonus.size) + (bounceLvl * 2);

                let rangeLvl = getSkillLevel('TeslaRange');
                let scaleFactor = 1 / Math.sqrt(gameScale);
                let bounceRange = 250 * (1 + 0.20 * rangeLvl) * scaleFactor;

                let firstTarget = triggerChainLightning(tower.x, tower.y, 8 * gradeMult * jBonus.damage, maxBounces, bounceRange, '#00ffff');
                if (firstTarget && getSkillLevel('TeslaNova') > 0) {
                    triggerExplosion(firstTarget.x, firstTarget.y, 120, 20 * gradeMult * jBonus.damage, '#00ffff');
                }

                tower.maxFireTimer = 800 / jBonus.chargeSpeed;
                tower.fireTimer = tower.maxFireTimer;
                tower.pulse = 1.3;
            }
        }
    },
    'meteorStrike': {
        name: 'Meteor Strike',
        ammoType: 'mana',
        onEquip: function () { tower.fireTimer = 0; isCharging = false; },
        onMouseDown: function (e) {
            if (tower.fireTimer <= 0) {
                isCharging = true;
                chargeStartTime = performance.now();
                currentChargeRatio = 0;
            } else {
                showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
            }
        },
        onMouseUp: function (e, angleToMouse, count, chargeDuration) {
            if (!isCharging) return;
            isCharging = false;

            const jBonus = getJewelBonus('meteorStrike');
            let baseChargeTime = 1500 / jBonus.chargeSpeed;

            if (chargeDuration >= baseChargeTime * 0.1 && tower.fireTimer <= 0) {
                let gradeMult = WEAPON_GRADES_INFO[weaponGrades['meteorStrike'] || 0].mult;

                // SLINGSHOT ANGLE (Opposite of Mouse)
                let finalAngle = angleToMouse + Math.PI;

                let chargeRatio = Math.min(1, chargeDuration / baseChargeTime);
                let speed = 150 * jBonus.chargeSpeed * (0.6 + 0.4 * chargeRatio); // Slow giant cannonball

                let dmgLvl = getSkillLevel('MeteorDamage');
                let finalDmg = 30 * gradeMult * jBonus.damage * (1 + 0.3 * dmgLvl) * chargeRatio;

                let radLvl = getSkillLevel('MeteorRadius');
                let expRadius = 100 * jBonus.size * (1 + 0.2 * radLvl);

                let maxDist = 700 / currentBaseScale; // max distance from tower scales with map
                let startDist = Math.max(50, maxDist * chargeRatio);

                let targetX = tower.x + Math.cos(finalAngle) * startDist;
                let targetY = tower.y + Math.sin(finalAngle) * startDist;

                bullets.push({
                    attackPower: 1 + getSkillLevel('BulletAP'),
                    x: tower.x, y: tower.y,
                    vx: Math.cos(finalAngle) * speed,
                    vy: Math.sin(finalAngle) * speed,
                    radius: 10 + (8 * chargeRatio), // Visually scales with charge
                    damage: finalDmg, color: '#ff6600',
                    isMeteorStrike: true, isShower: false,
                    targetX: targetX, targetY: targetY,
                    startDist: startDist, traveledDist: 0,
                    explosionRadius: expRadius,
                    isParabolic: getSkillLevel('MeteorArc') > 0 // Activate drawn arcs
                });

                tower.maxFireTimer = 2000;
                tower.fireTimer = tower.maxFireTimer;
                tower.pulse = 2.0;
            }
            currentChargeRatio = 0;
        },
        onUpdate: function (dt, angleToMouse, count) {
            if (tower.fireTimer > 0) tower.fireTimer -= dt * 1000;
            
            if (isAttackMode && tower.fireTimer <= 0 && !isCharging) {
                isCharging = true;
                chargeStartTime = performance.now();
                currentChargeRatio = 0;
            }

            if (isCharging && tower.fireTimer <= 0) {
                const jBonus = getJewelBonus('meteorStrike');
                let baseChargeTime = 1500 / jBonus.chargeSpeed;
                let duration = performance.now() - chargeStartTime;
                currentChargeRatio = Math.min(1.0, duration / baseChargeTime);
                tower.chargeRatio = currentChargeRatio;

                // Auto-fire at full charge
                if (isAttackMode && currentChargeRatio >= 1) {
                    this.onMouseUp(null, Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x), 1, duration);
                }
            } else if (isCharging) {
                isCharging = false;
            }
        },
        onRender: function (ctx, angleToMouse) {
            if (isCharging) {
                const jBonus = getJewelBonus('meteorStrike');
                let baseChargeTime = 1500 / jBonus.chargeSpeed;
                let finalAngle = angleToMouse + Math.PI;
                let chargeDuration = performance.now() - chargeStartTime;
                let chargeRatio = Math.min(1.0, chargeDuration / baseChargeTime);

                let maxDist = 700;
                let startDist = Math.max(50, maxDist * chargeRatio);
                let targetX = tower.x + Math.cos(finalAngle) * startDist;
                let targetY = tower.y + Math.sin(finalAngle) * startDist;

                let isParabolicUnlocked = getSkillLevel('MeteorArc') > 0;

                ctx.save();
                ctx.strokeStyle = 'rgba(255, 102, 0, 0.6)';
                ctx.lineWidth = 2;
                ctx.setLineDash([10, 10]);
                ctx.lineDashOffset = -(performance.now() / 20) % 20;

                ctx.beginPath();
                if (isParabolicUnlocked) {
                    ctx.moveTo(tower.x, tower.y);
                    let steps = 20;
                    for (let i = 1; i <= steps; i++) {
                        let p = i / steps;
                        let cx = tower.x + (targetX - tower.x) * p;
                        let cy = tower.y + (targetY - tower.y) * p;
                        let height = startDist * 0.35;
                        cy -= 4 * height * p * (1 - p);
                        ctx.lineTo(cx, cy);
                    }
                } else {
                    ctx.moveTo(tower.x, tower.y);
                    ctx.lineTo(targetX, targetY);
                }
                ctx.stroke();

                ctx.setLineDash([]);
                ctx.beginPath();
                ctx.arc(targetX, targetY, 15 + (15 * chargeRatio), 0, Math.PI * 2);
                ctx.stroke();

                // Custom segmented power gauge for meteor strike
                let gw = 100;
                let gh = 10;
                let gx = tower.x - gw / 2;
                let gy = tower.y + 45;

                ctx.fillStyle = 'rgba(0,0,0,0.7)';
                ctx.fillRect(gx, gy, gw, gh);

                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 1;
                ctx.strokeRect(gx, gy, gw, gh);

                ctx.fillStyle = chargeRatio >= 1 ? '#ffcc00' : '#ff6600';
                ctx.fillRect(gx, gy, gw * chargeRatio, gh);

                ctx.strokeStyle = 'rgba(255,255,255,0.8)';
                ctx.beginPath();
                for (let i = 1; i < 4; i++) {
                    let lx = gx + (gw * i / 4);
                    ctx.moveTo(lx, gy);
                    ctx.lineTo(lx, gy + gh);
                }
                ctx.stroke();

                ctx.fillStyle = '#fff';
                ctx.textAlign = 'center';
                ctx.font = 'bold 12px Arial';
                ctx.fillText(`POWER ${Math.floor(chargeRatio * 100)}%`, tower.x, gy + gh + 14);

                ctx.restore();
            }
        }
    },
    'flickRevolver': {
        name: 'Flick Revolver',
        ammoType: 'projectile',
        onEquip: function () {
            tower.fireTimer = 0;
            isCharging = false;
        },
        onMouseDown: function (e) {
            this.ammo = getWeaponMaxAmmo('flickRevolver') - countActiveBullets('flickRevolver');
            if (this.ammo <= 0) {
                showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
                return;
            }
            if (tower.fireTimer <= 0) {
                isCharging = true;
                chargeStartTime = performance.now();
                this.recoilOffsetX = 0;
                this.recoilOffsetY = 0;
            }
        },
        onMouseUp: function (e, angleToMouse, count, chargeDuration) {
            if (!isCharging) return;
            isCharging = false;
            
            const jBonus = getJewelBonus('flickRevolver');
            let baseReqTime = 800 / jBonus.chargeSpeed;
            if (chargeDuration >= baseReqTime) {
                let gradeMult = WEAPON_GRADES_INFO[weaponGrades['flickRevolver'] || 0].mult;
                let scaleFactor = 1 / Math.sqrt(currentBaseScale);
                
                bullets.push({
                    attackPower: 1 + getSkillLevel('BulletAP'),
                    x: tower.x, y: tower.y,
                    vx: Math.cos(angleToMouse + Math.PI) * 1200 * scaleFactor,
                    vy: Math.sin(angleToMouse + Math.PI) * 1200 * scaleFactor,
                    radius: 10 * jBonus.size, damage: 40 * gradeMult * jBonus.damage, color: '#ffd700',
                    isFlickBullet: true,
                    bounces: 3 + getSkillLevel('FlickBounces'),
                    life: 1.0,
                    sourceId: 'flickRevolver'
                });
            }
        },
        onUpdate: function (dt, angleToMouse, count) {
            if (tower.fireTimer > 0) tower.fireTimer -= dt * 1000;

            if (isAttackMode && !isCharging && tower.fireTimer <= 0) {
                this.ammo = getWeaponMaxAmmo('flickRevolver') - countActiveBullets('flickRevolver');
                if (this.ammo > 0) {
                    isCharging = true;
                    chargeStartTime = performance.now();
                }
            }

            if (isCharging && isAttackMode) {
                const jBonus = getJewelBonus('flickRevolver');
                let baseReqTime = 800 / jBonus.chargeSpeed;
                let duration = performance.now() - chargeStartTime;
                if (duration >= baseReqTime) {
                    this.onMouseUp(null, angleToMouse, count, duration);
                    tower.fireTimer = 200; // Small delay between auto-flicks
                }
            }
        },
        onRender: function (ctx, angleToMouse) {
            // Render logic
        }
    },
    'pulseRepeater': {
        name: 'Pulse Repeater',
        onEquip: function () { tower.fireTimer = 0; tower.pulseActive = false; },
        onUpdate: function (dt, angleToMouse, count) {
            const jBonus = getJewelBonus('pulseRepeater');
            let isAuto = getSkillLevel('PulseAutomation') > 0;
            let isOverdrive = getSkillLevel('PulseOverdrive') > 0;

            let dist = Math.hypot(gameMouseX - tower.x, gameMouseY - tower.y);
            let isHover = dist < 60;

            let fireRateBase = 0.2; // Slow start
            if (isOverdrive && isHover && isAuto) fireRateBase = 1.0;
            else if (isAuto) fireRateBase = 0.4;
            else if (isHover) fireRateBase = 0.3;
            else fireRateBase = 0;

            if (fireRateBase > 0) {
                tower.fireTimer += dt * fireRateBase * jBonus.chargeSpeed;
                if (tower.fireTimer >= 0.1) {
                    tower.fireTimer = 0;
                    let angle = angleToMouse;
                    if (isAuto && !isHover) {
                        let target = findNearestEnemy(tower.x, tower.y, 500);
                        if (target) {
                            angle = Math.atan2(target.y - tower.y, target.x - tower.x);
                        } else {
                            return;
                        }
                    }

                    bullets.push({
                        attackPower: 1 + getSkillLevel('BulletAP'),
                        x: tower.x, y: tower.y,
                        vx: Math.cos(angle) * 600, vy: Math.sin(angle) * 600,
                        radius: 5, color: '#00ffff', damage: 5 * jBonus.damage,
                        life: 1.5, type: 'pulse'
                    });

                    if (isOverdrive && isHover && isAuto) {
                        for (let i = 0; i < 3; i++) {
                            particles.push({
                                x: tower.x, y: tower.y,
                                vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200,
                                life: 0.3, size: 3, color: '#00ffff', type: 'sparkle'
                            });
                        }
                    }
                }
            }
        },
        onRender: function (ctx, angleToMouse) {
            let dist = Math.hypot(gameMouseX - tower.x, gameMouseY - tower.y);
            let isHover = dist < 60;
            if (isHover) {
                ctx.save();
                ctx.strokeStyle = 'rgba(0, 255, 255, 0.5)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(tower.x, tower.y, 55, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        }
    },
    'homingBurst': {
        name: 'Homing Burst',
        ammoType: 'projectile',
        onUpdate: function (dt, angleToMouse, count) {
            this.ammo = getWeaponMaxAmmo('homingBurst') - countActiveBullets('homingBurst');
            if (tower.fireTimer > 0) tower.fireTimer -= dt * 1000;
            if ((isAttackMode || isHovering) && tower.fireTimer <= 0) {
                if (this.ammo <= 0) {
                    showWeaponAmmoWarning(this.ammoType, tower.x, tower.y, this);
                    tower.fireTimer = 500;
                    return;
                }
                const jBonus = getJewelBonus('homingBurst');
                let gradeMult = WEAPON_GRADES_INFO[weaponGrades['homingBurst'] || 0].mult;
                let scaleFactor = 1 / Math.sqrt(currentBaseScale);

                for (let i = 0; i < count; i++) {
                    let spread = (i - (count - 1) / 2) * 0.4;
                    bullets.push({
                        attackPower: 1 + getSkillLevel('BulletAP'),
                        x: tower.x, y: tower.y,
                        vx: Math.cos(angleToMouse + spread) * 250 * scaleFactor,
                        vy: Math.sin(angleToMouse + spread) * 250 * scaleFactor,
                        radius: 6, damage: 2 * gradeMult * jBonus.damage, color: '#ccff00',
                        isHoming: true, homingPower: 0.2, maxSpeed: 700 * scaleFactor,
                        target: null, accel: 400
                    });
                }
                tower.maxFireTimer = 300 / jBonus.chargeSpeed;
                tower.fireTimer = tower.maxFireTimer;
                tower.pulse = 1.3;
            }
        },
        onEquip: function () { tower.fireTimer = 0; }
    },
    'coreRayMk1': {
        name: 'Core Ray Mk.1',
        isObservatoryCompatible: true,
        obsBaseFireInterval: 3000,
        obsBaseDamage: 1,
        obsRange: 420,
        onUpdate: function (dt, angleToMouse) {
            if (tower.fireTimer > 0) tower.fireTimer -= dt * 1000;
            if (!isAttackMode || tower.fireTimer > 0) return;

            const target = observatoryTarget;
            if (!target || target.dead) return;

            const dist = Math.hypot(target.x - tower.x, target.y - tower.y);
            if (dist > this.obsRange) return;

            const scaleFactor = 1 / Math.sqrt(currentBaseScale);
            const bulletSpeed = 320 * scaleFactor * getObsSpeedMult();

            bullets.push({
                attackPower: 1,
                x: tower.x,
                y: tower.y,
                vx: Math.cos(angleToMouse) * bulletSpeed,
                vy: Math.sin(angleToMouse) * bulletSpeed,
                radius: 8,
                damage: this.obsBaseDamage,
                color: '#8ffcff',
                life: 1.8,
                sourceId: 'coreRayMk1'
            });

            tower.maxFireTimer = getObservatoryWeaponFireInterval('coreRayMk1');
            tower.fireTimer = tower.maxFireTimer;
            tower.pulse = 1.18;
            this.recoilOffsetX = Math.cos(angleToMouse + Math.PI) * 4;
            this.recoilOffsetY = Math.sin(angleToMouse + Math.PI) * 4;
        },
        onRender: function (ctx) {
            const rx = this.recoilOffsetX || 0;
            const ry = this.recoilOffsetY || 0;
            this.recoilOffsetX = rx * 0.82;
            this.recoilOffsetY = ry * 0.82;

            if (currentMode !== 'observatory') return;

            const target = observatoryTarget;
            if (target && !target.dead) {
                ctx.save();
                ctx.strokeStyle = 'rgba(143, 252, 255, 0.28)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(tower.x + rx, tower.y + ry);
                ctx.lineTo(target.x, target.y);
                ctx.stroke();
                ctx.restore();
            }

            const ratio = tower.maxFireTimer > 0
                ? Math.max(0, Math.min(1, 1 - (tower.fireTimer / tower.maxFireTimer)))
                : 0;

            ctx.save();
            ctx.strokeStyle = '#8ffcff';
            ctx.shadowBlur = 14;
            ctx.shadowColor = '#8ffcff';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(tower.x + rx, tower.y + ry, tower.radius + 10, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * ratio));
            ctx.stroke();
            ctx.restore();
        },
        onEquip: function () {
            tower.fireTimer = 0;
            tower.maxFireTimer = getObservatoryWeaponFireInterval('coreRayMk1');
            this.recoilOffsetX = 0;
            this.recoilOffsetY = 0;
        }
    },
    'arcNode': {
        name: '아크 노드',
        isObservatoryCompatible: true,
        obsBaseFireInterval: 2500,
        obsBaseDamage: 2,
        obsRange: 380,
        obsChainRadius: 200,
        obsChainCount: 2,
        _arcFlashes: [],        // [{x1,y1,x2,y2,life}] for rendering
        _burstQueue: null,      // {target, hitsLeft, nextHitTimer} or null
        onUpdate: function (dt, angleToMouse) {
            if (tower.fireTimer > 0) tower.fireTimer -= dt * 1000;

            const branch = getObsWeaponBranch('arcNode');
            const grade  = getObsWeaponGrade('arcNode');
            const sockEff = getObsWeaponSocketEffect('arcNode');

            // --- Focus Arc: drain burst queue first ---
            if (branch === 'focusArc' && this._burstQueue) {
                const bq = this._burstQueue;
                bq.nextHitTimer -= dt * 1000;
                if (bq.nextHitTimer <= 0 && !bq.target.dead) {
                    const isLastHit = bq.hitsLeft === 1;
                    const dmgBase = this.obsBaseDamage * getObsAtkMult() * getObsWeaponLevelAtkMult('arcNode') * sockEff.atkMult;
                    const crit = checkObsCrit();
                    const slowedBonus = 1 + (bq.target.slowTimer > 0 ? sockEff.slowedDmgBonus : 0);
                    const dmg = dmgBase * crit.mult * slowedBonus * (isLastHit ? 2 : 1);
                    applyDamageToEnemy(bq.target, dmg, { lifeSteal: sockEff.lifeSteal });
                    applyArcNodeSlow(bq.target);
                    this._arcFlashes.push({ x1: tower.x, y1: tower.y, x2: bq.target.x, y2: bq.target.y, life: 0.18 });
                    bq.hitsLeft--;
                    if (bq.hitsLeft <= 0) {
                        // Grade A overload hit after 300ms
                        if (grade === 'A') {
                            const capTarget = bq.target;
                            const capDmgBase = dmgBase;
                            setTimeout(() => {
                                if (!capTarget.dead) {
                                    applyDamageToEnemy(capTarget, capDmgBase * 3, { lifeSteal: sockEff.lifeSteal });
                                    this._arcFlashes.push({ x1: tower.x, y1: tower.y, x2: capTarget.x, y2: capTarget.y, life: 0.35 });
                                }
                            }, 300);
                        }
                        this._burstQueue = null;
                        tower.maxFireTimer = getObservatoryWeaponFireInterval('arcNode');
                        tower.fireTimer = tower.maxFireTimer;
                    } else {
                        bq.nextHitTimer = 150; // 0.15s between hits
                    }
                } else if (bq.nextHitTimer <= 0 && bq.target.dead) {
                    this._burstQueue = null;
                    tower.maxFireTimer = getObservatoryWeaponFireInterval('arcNode');
                    tower.fireTimer = tower.maxFireTimer;
                }
                return;  // skip normal fire while burst active
            }

            if (!isAttackMode || tower.fireTimer > 0) return;
            const primary = observatoryTarget;
            if (!primary || primary.dead) return;

            const effectiveRange = this.obsRange + getObsWeaponLevelRangeBonus('arcNode') + sockEff.rangeBonus;
            const dist = Math.hypot(primary.x - tower.x, primary.y - tower.y);
            if (dist > effectiveRange) return;

            const dmgBase = this.obsBaseDamage * getObsAtkMult() * getObsWeaponLevelAtkMult('arcNode') * sockEff.atkMult;
            const crit = checkObsCrit();
            const critPropagates = (grade === 'C' || grade === 'B' || grade === 'A') && crit.isCrit;
            const slowedBonus = 1 + (primary.slowTimer > 0 ? sockEff.slowedDmgBonus : 0);
            const dmg1 = dmgBase * crit.mult * slowedBonus;

            if (branch === 'focusArc') {
                // Start 3-hit burst instead of chain
                applyDamageToEnemy(primary, dmg1, { lifeSteal: sockEff.lifeSteal });
                applyArcNodeSlow(primary);
                this._arcFlashes.push({ x1: tower.x, y1: tower.y, x2: primary.x, y2: primary.y, life: 0.18 });
                this._burstQueue = { target: primary, hitsLeft: 2, nextHitTimer: 150 };
                // Don't reset fireTimer yet; it resets when burst completes
                tower.pulse = 1.18;
                return;
            }

            // --- Storm Arc / Default chain ---
            applyDamageToEnemy(primary, dmg1, { lifeSteal: sockEff.lifeSteal });
            applyArcNodeSlow(primary);
            this._arcFlashes.push({ x1: tower.x, y1: tower.y, x2: primary.x, y2: primary.y, life: 0.18 });

            const chainCountEff = (branch === 'stormArc') ? 4 : this.obsChainCount;
            const chainDecayRate = (branch === 'stormArc') ? 0.85 : 0.7;
            const chainRadiusEff = this.obsChainRadius * (branch === 'stormArc' ? 1.3 : 1) + sockEff.chainRadius * (obsEquippedWeapon === 'arcNode' ? 2 : 1);

            const chainTargets = findChainTargets(primary, chainRadiusEff, chainCountEff, [primary]);
            let prev = primary;
            let decay = chainDecayRate;
            chainTargets.forEach(ct => {
                const chainCrit = critPropagates ? crit : { isCrit: false, mult: 1.0 };
                const chainSlowed = 1 + (ct.slowTimer > 0 ? sockEff.slowedDmgBonus : 0);
                const chainDmg = dmg1 * decay * chainCrit.mult * chainSlowed;
                applyDamageToEnemy(ct, chainDmg, { lifeSteal: sockEff.lifeSteal });
                applyArcNodeSlow(ct);

                // Grade A Storm Arc: tag for death discharge
                if (grade === 'A' && branch === 'stormArc') {
                    ct._onDeathProc = 'arcDischarge';
                }

                this._arcFlashes.push({ x1: prev.x, y1: prev.y, x2: ct.x, y2: ct.y, life: 0.18 });
                prev = ct;
                decay *= chainDecayRate;
            });

            tower.maxFireTimer = getObservatoryWeaponFireInterval('arcNode');
            tower.fireTimer = tower.maxFireTimer;
            tower.pulse = 1.18;
        },
        onRender: function (ctx) {
            if (currentMode !== 'observatory') return;

            // Charge arc ring
            const ratio = tower.maxFireTimer > 0
                ? Math.max(0, Math.min(1, 1 - (tower.fireTimer / tower.maxFireTimer)))
                : 0;
            ctx.save();
            ctx.strokeStyle = '#bf7fff';
            ctx.shadowBlur = 14;
            ctx.shadowColor = '#bf7fff';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(tower.x, tower.y, tower.radius + 10, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * ratio));
            ctx.stroke();
            ctx.restore();

            // Draw & age arc flashes
            this._arcFlashes = this._arcFlashes.filter(f => f.life > 0);
            this._arcFlashes.forEach(f => {
                const alpha = f.life / 0.18;
                ctx.save();
                ctx.strokeStyle = `rgba(191,127,255,${alpha})`;
                ctx.shadowBlur = 18 * alpha;
                ctx.shadowColor = '#bf7fff';
                ctx.lineWidth = 2 * alpha + 1;
                const mx = (f.x1 + f.x2) / 2 + (Math.random() - 0.5) * 20;
                const my = (f.y1 + f.y2) / 2 + (Math.random() - 0.5) * 20;
                ctx.beginPath();
                ctx.moveTo(f.x1, f.y1);
                ctx.lineTo(mx, my);
                ctx.lineTo(f.x2, f.y2);
                ctx.stroke();
                ctx.restore();
                f.life -= (1 / 60);
            });

            // Range indicator
            const target = observatoryTarget;
            if (target && !target.dead) {
                ctx.save();
                ctx.strokeStyle = 'rgba(191,127,255,0.2)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.arc(tower.x, tower.y, this.obsRange, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        },
        onEquip: function () {
            tower.fireTimer = 0;
            tower.maxFireTimer = getObservatoryWeaponFireInterval('arcNode');
            this._arcFlashes = [];
        }
    },
    'chainSawChakram': {
        name: 'Chain Saw Chakram',
        onMouseDown: function (e) { this.isHolding = true; },
        onMouseUp: function (e) { this.isHolding = false; },
        onUpdate: function (dt, angleToMouse, count) {
            if (tower.fireTimer > 0) tower.fireTimer -= dt * 1000;
            if ((this.isHolding || isAttackMode) && tower.fireTimer <= 0) {
                const jBonus = getJewelBonus('chainSawChakram');
                let gradeMult = WEAPON_GRADES_INFO[weaponGrades['chainSawChakram'] || 0].mult;
                let scaleFactor = 1 / Math.sqrt(currentBaseScale);

                let skillLvl = getSkillLevel('ChakramMastery');
                let damage = (8 + skillLvl * 2.5) * gradeMult * jBonus.damage;
                let speed = 400 * (1 + skillLvl * 0.05) * jBonus.chargeSpeed * scaleFactor;
                let radius = 22 * (1 + getSkillLevel('ChakramRadius') * 0.15) * jBonus.size;
                let pierceCount = 3 + getSkillLevel('ChakramPierce') * 2;
                let bounceCount = 3 + getSkillLevel('ChakramBounce') * 2;

                let dualLvl = getSkillLevel('ChakramDual');
                let shotCount = dualLvl > 0 ? 2 : 1;

                for (let i = 0; i < shotCount; i++) {
                    let finalAngle = angleToMouse + (i === 1 ? 0.3 : 0);
                    bullets.push({
                        attackPower: 1 + getSkillLevel('BulletAP'),
                        x: tower.x, y: tower.y,
                        vx: Math.cos(finalAngle) * speed,
                        vy: Math.sin(finalAngle) * speed,
                        radius: radius, damage: damage, color: '#ff5500',
                        isChakram: true, rotation: 0,
                        pierce: pierceCount, bounces: bounceCount,
                        hitCooldowns: new Map(), // Map enemyId -> timestamp
                        life: 8.0,
                        isHighSpeed: true // Trailing effect
                    });
                }

                tower.maxFireTimer = 1800 / jBonus.chargeSpeed;
                tower.fireTimer = tower.maxFireTimer;
                tower.pulse = 1.4;
            }
        },
        onEquip: function () { tower.fireTimer = 1800; this.isHolding = false; }
    }
};

// --- DOM Elements ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const cursor = document.getElementById('custom-cursor');

const hud = document.getElementById('hud');
const hudLevel = document.getElementById('hud-level');
const hudXp = document.getElementById('hud-xp');
const hudSp = document.getElementById('hud-sp');
const hudShards = document.getElementById('hud-shards');
const hudCores = document.getElementById('core-text');
const hudCoresShop = document.getElementById('shop-cores-display');

const startPanel = document.getElementById('start-panel');
const observationMapPanel = document.getElementById('observation-map-panel');
const observationMapNodesEl = document.getElementById('observation-map-nodes');
const observationMapTooltip = document.getElementById('observation-map-tooltip');
const btnObservationMapBack = document.getElementById('btn-observation-map-back');
const skillPanel = document.getElementById('skill-panel');
const weaponSkillPanel = document.getElementById('weapon-skill-panel');
const gameOverPanel = document.getElementById('game-over-panel');
const ingameHud = document.getElementById('ingame-hud');
const waveText = document.getElementById('wave-text');
const finalScoreText = document.getElementById('final-score');
const xpGainedText = document.getElementById('xp-gained');
const waveClearPanel = document.getElementById('wave-clear-panel');
const waveClearTitle = document.getElementById('wave-clear-title');

// const waveSegments = document.querySelectorAll('#wave-gauge .segment'); // Removed
const waveFill = document.getElementById('wave-fill');
const waveTextGauge = document.getElementById('wave-text-gauge');
// const dangerSegments = document.querySelectorAll('#danger-gauge .segment'); // Removed in favor of continuous gauge
const dangerGauge = document.getElementById('danger-gauge');
const dangerFill = document.getElementById('danger-fill');
const dangerText = document.getElementById('danger-text');

const btnStart = document.getElementById('btn-start');
const btnObservatory = document.getElementById('btn-observatory');
const btnMine = document.getElementById('btn-mine');
const btnTestMap = document.getElementById('btn-test-map');
const btnSkillTree = document.getElementById('btn-skill-tree');
const btnWeaponSkillTree = document.getElementById('btn-weapon-skill-tree');
const btnItemSkills = document.getElementById('btn-to-item-skills');
const btnWeaponSkillBack = document.getElementById('btn-weapon-skill-back');
const btnWeaponSkillToGame = document.getElementById('btn-wpn-skill-to-game');
const btnShop = document.getElementById('btn-shop');
const btnBack = document.getElementById('btn-back');
const btnShopBack = document.getElementById('btn-shop-back');
const btnRestart = document.getElementById('btn-restart');
const btnOverHome = document.getElementById('btn-over-home');
const btnClearHome = document.getElementById('btn-clear-home');
const finalXpValEl = document.getElementById('final-xp-val');
const waveXpValEl = document.getElementById('wave-xp-val');
const waveGoldValEl = document.getElementById('wave-gold-val');

function applyObservationMapLobbyLabels() {
    if (btnStart) btnStart.textContent = '게임 시작';
    // btnSkillTree는 항상 스킬트리로 유지 (관측맵과 별개)
    if (btnObservatory) btnObservatory.style.display = 'none';
    if (btnTestMap) btnTestMap.style.display = 'none';
    if (btnRestart) btnRestart.textContent = '관측맵 재진입';
    const clearRestartBtn = document.getElementById('btn-clear-restart');
    if (clearRestartBtn) clearRestartBtn.textContent = '관측맵 재진입';
}

applyObservationMapLobbyLabels();

const OBSERVATION_MAP_NODES = {
    start: {
        id: 'start',
        type: 'battle',
        name: '초기 관측점',
        desc: '관측맵의 첫 전투 노드입니다.',
        links: ['reward_1', 'battle_1']
    },
    reward_1: {
        id: 'reward_1',
        type: 'reward',
        name: '파편 반응',
        desc: '차원 파편을 회수합니다.',
        reward: { shards: 5 },
        links: ['battle_2']
    },
    battle_1: {
        id: 'battle_1',
        type: 'battle',
        name: '불안정 노드',
        desc: '기본보다 적 밀도가 높은 관측 전투입니다.',
        links: ['upgrade_1']
    },
    upgrade_1: {
        id: 'upgrade_1',
        type: 'upgrade',
        name: '관측 증폭',
        desc: '다음 관측을 위한 강화 지점입니다.',
        links: ['boss_1']
    },
    battle_2: {
        id: 'battle_2',
        type: 'battle',
        name: '편향 노드',
        desc: '우회 경로의 관측 전투입니다.',
        links: ['boss_1']
    },
    boss_1: {
        id: 'boss_1',
        type: 'boss',
        name: '구역 핵',
        desc: '첫 관측 구역의 마무리 노드입니다.',
        links: []
    }
};

let observationMapState = JSON.parse(localStorage.getItem('nodebuster_observation_map_state')) || {
    cleared: [],
    unlocked: ['start']
};
let currentObservationNodeId = null;

function saveObservationMapState() {
    localStorage.setItem('nodebuster_observation_map_state', JSON.stringify(observationMapState));
}

function unlockObservationLinks(nodeId) {
    const node = OBSERVATION_MAP_NODES[nodeId];
    if (!node) return;
    node.links.forEach(linkId => {
        if (!observationMapState.unlocked.includes(linkId)) {
            observationMapState.unlocked.push(linkId);
        }
    });
    saveObservationMapState();
}

function completeObservationNode(nodeId) {
    if (!observationMapState.cleared.includes(nodeId)) {
        observationMapState.cleared.push(nodeId);
    }
    unlockObservationLinks(nodeId);
}

function renderObservationMap() {
    if (!observationMapNodesEl) return;
    observationMapNodesEl.innerHTML = '';

    Object.values(OBSERVATION_MAP_NODES).forEach(node => {
        const isUnlocked = observationMapState.unlocked.includes(node.id);
        const isCleared = observationMapState.cleared.includes(node.id);
        const button = document.createElement('button');
        button.className = `neon-button observation-map-node ${isCleared ? 'cleared' : ''}`;
        button.dataset.nodeId = node.id;
        button.disabled = !isUnlocked;
        button.style.minHeight = '118px';
        button.style.textAlign = 'left';
        button.style.whiteSpace = 'normal';
        button.style.borderColor = isCleared ? '#00ffaa' : (isUnlocked ? '#cc66ff' : '#555');
        button.style.color = isCleared ? '#00ffaa' : (isUnlocked ? '#f0d8ff' : '#777');
        button.innerHTML = `
            <div style="font-size:0.72rem;letter-spacing:2px;color:${isCleared ? '#00ffaa' : '#cc66ff'};">${node.type.toUpperCase()}</div>
            <div style="font-size:1rem;margin:6px 0;">${node.name}</div>
            <div style="font-size:0.72rem;line-height:1.35;opacity:0.8;">${isUnlocked ? node.desc : '잠긴 관측 노드입니다.'}</div>
        `;
        observationMapNodesEl.appendChild(button);
    });
}

const OBSERVATION_MAP_NODE_VIEW = {
    start: { x: 92, y: 288, icon: '◆', color: '#ff4b5f' },
    reward_1: { x: 182, y: 288, icon: '●', color: '#e5d94d' },
    battle_1: { x: 260, y: 222, icon: '◇', color: '#36d96d' },
    upgrade_1: { x: 404, y: 222, icon: '+', color: '#5cc8ff' },
    battle_2: { x: 336, y: 336, icon: '^', color: '#e5d94d' },
    boss_1: { x: 560, y: 222, icon: '!', color: '#ff4b5f' }
};

function getObservationNodeView(node) {
    return OBSERVATION_MAP_NODE_VIEW[node.id] || { x: 380, y: 215, icon: '?', color: '#dddddd' };
}

function renderObservationMap() {
    if (!observationMapNodesEl) return;
    observationMapNodesEl.innerHTML = '';

    // 콘텐츠 래퍼 — 이 div 에 transform(팬/줌)을 적용
    const content = document.createElement('div');
    content.id = 'obs-map-content';
    content.style.cssText = 'position:absolute;top:0;left:0;transform-origin:0 0;width:0;height:0;';
    observationMapNodesEl.appendChild(content);

    const nodes = Object.values(OBSERVATION_MAP_NODES);

    // SVG 연결선 (760×430 좌표계 고정)
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'observation-map-links');
    svg.setAttribute('viewBox', '0 0 760 430');
    svg.setAttribute('width', '760');
    svg.setAttribute('height', '430');
    nodes.forEach(node => {
        const from = getObservationNodeView(node);
        node.links.forEach(linkId => {
            const target = OBSERVATION_MAP_NODES[linkId];
            if (!target) return;
            const to = getObservationNodeView(target);
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', from.x); line.setAttribute('y1', from.y);
            line.setAttribute('x2', to.x);   line.setAttribute('y2', to.y);
            if (observationMapState.cleared.includes(node.id) || observationMapState.unlocked.includes(target.id)) {
                line.setAttribute('class', 'active');
            }
            svg.appendChild(line);
        });
    });
    content.appendChild(svg);

    // 노드 버튼 (px 절대 위치 — 스킬트리와 동일 방식)
    nodes.forEach(node => {
        const view = getObservationNodeView(node);
        const isUnlocked = observationMapState.unlocked.includes(node.id);
        const isCleared = observationMapState.cleared.includes(node.id);
        const button = document.createElement('button');
        button.className = `observation-map-node ${isCleared ? 'cleared' : ''} ${isUnlocked ? 'unlocked' : 'locked'}`;
        button.dataset.nodeId = node.id;
        button.type = 'button';
        button.style.left = `${view.x}px`;
        button.style.top  = `${view.y}px`;
        button.style.setProperty('--node-color', isUnlocked ? view.color : '#777777');
        button.textContent = view.icon;
        button.setAttribute('aria-label', node.name);
        button.addEventListener('mouseenter', (event) => showObservationMapTooltip(node, view, isUnlocked, isCleared, event));
        button.addEventListener('mousemove', moveObservationMapTooltip);
        button.addEventListener('mouseleave', hideObservationMapTooltip);
        content.appendChild(button);
    });
}

function showObservationMapTooltip(node, view, isUnlocked, isCleared, event) {
    if (!observationMapTooltip) return;
    observationMapTooltip.classList.remove('hidden');
    observationMapTooltip.style.color = isUnlocked ? view.color : '#777777';
    observationMapTooltip.innerHTML = `
        <div><span class="type">${view.icon}</span><span class="name">${node.name}</span></div>
        <div class="desc">${isUnlocked ? node.desc : '잠긴 관측 노드입니다.'}</div>
        <div class="state">${isCleared ? 'MAX' : (isUnlocked ? node.type.toUpperCase() : 'LOCKED')}</div>
    `;
    moveObservationMapTooltip(event);
}

function moveObservationMapTooltip(event) {
    if (!observationMapTooltip || observationMapTooltip.classList.contains('hidden')) return;
    observationMapTooltip.style.left = `${event.clientX + 18}px`;
    observationMapTooltip.style.top = `${event.clientY + 18}px`;
}

function hideObservationMapTooltip() {
    if (observationMapTooltip) observationMapTooltip.classList.add('hidden');
}

// --- Observation Map Pan/Zoom State ---
let obsMapScale = 1;
let obsMapX = 0;
let obsMapY = 0;
let obsMapIsPanning = false;
let obsMapStartX = 0, obsMapStartY = 0;

function updateObsMapTransform() {
    const content = document.getElementById('obs-map-content');
    if (content) content.style.transform = `translate(${obsMapX}px, ${obsMapY}px) scale(${obsMapScale})`;
}

function initObsMapView() {
    // 콘텐츠(760×430)를 캔버스 중앙에 맞춤
    const el = observationMapNodesEl;
    if (!el) return;
    obsMapScale = 1;
    obsMapX = (el.clientWidth  - 760) / 2;
    obsMapY = (el.clientHeight - 430) / 2;
    updateObsMapTransform();
}

// 팬 이벤트
if (observationMapNodesEl) {
    observationMapNodesEl.addEventListener('mousedown', (e) => {
        if (observationMapPanel.classList.contains('hidden')) return;
        if (e.target.closest('.observation-map-node')) return; // 노드 클릭은 팬 제외
        obsMapIsPanning = true;
        obsMapStartX = e.clientX - obsMapX;
        obsMapStartY = e.clientY - obsMapY;
        observationMapNodesEl.style.cursor = 'grabbing';
    });
}

window.addEventListener('mousemove', (e) => {
    if (!obsMapIsPanning) return;
    obsMapX = e.clientX - obsMapStartX;
    obsMapY = e.clientY - obsMapStartY;
    updateObsMapTransform();
});

window.addEventListener('mouseup', () => {
    if (obsMapIsPanning) {
        obsMapIsPanning = false;
        if (observationMapNodesEl) observationMapNodesEl.style.cursor = 'grab';
    }
});

// 줌 이벤트 (Alt + 휠)
if (observationMapNodesEl) {
    observationMapNodesEl.addEventListener('wheel', (e) => {
        if (observationMapPanel.classList.contains('hidden')) return;
        if (!e.altKey) return;
        e.preventDefault();
        const wheel = e.deltaY < 0 ? 1 : -1;
        const zoomFactor = Math.exp(wheel * 0.1);
        const newScale = Math.max(0.3, Math.min(obsMapScale * zoomFactor, 4.0));

        const rect = observationMapNodesEl.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const targetX = (mx - obsMapX) / obsMapScale;
        const targetY = (my - obsMapY) / obsMapScale;

        obsMapScale = newScale;
        obsMapX = mx - targetX * obsMapScale;
        obsMapY = my - targetY * obsMapScale;
        updateObsMapTransform();
    }, { passive: false });
}

function renderPlanetSelector() {
    const el = document.getElementById('planet-selector');
    if (!el || !Object.keys(PLANET_DATA).length) return;

    const planetProgress = JSON.parse(localStorage.getItem('nodebuster_planet_progress') || '{"clearedBosses":{}}');

    el.innerHTML = Object.entries(PLANET_DATA).map(([id, p]) => {
        const isUnlocked = !p.unlockReq || planetProgress.clearedBosses?.[p.unlockReq];
        const isSelected = currentPlanet === id;
        const stars = '★'.repeat(p.difficulty || 1) + '☆'.repeat(Math.max(0, 5 - (p.difficulty || 1)));
        return `<button
            onclick="selectPlanet('${id}')"
            ${!isUnlocked ? 'disabled' : ''}
            style="
                font-family:'Orbitron',sans-serif;font-size:9px;letter-spacing:1px;
                padding:6px 14px;border-radius:2px;cursor:${isUnlocked?'pointer':'not-allowed'};
                background:${isSelected ? 'rgba(200,100,255,0.18)' : 'transparent'};
                border:1px solid ${isSelected ? '#cc66ff' : isUnlocked ? '#444' : '#222'};
                color:${isSelected ? '#cc66ff' : isUnlocked ? '#aaa' : '#444'};
                transition:all 0.15s;
            ">
            ${p.icon || ''} ${p.name}
            <span style="display:block;font-size:8px;color:#555;margin-top:2px">${stars} XP×${p.xpMult} G×${p.goldMult}</span>
            ${!isUnlocked ? '<span style="display:block;font-size:8px;color:#444">🔒 LOCKED</span>' : ''}
        </button>`;
    }).join('');
}

function selectPlanet(id) {
    currentPlanet = id;
    localStorage.setItem('nodebuster_current_planet', id);
    renderPlanetSelector();
}

function openObservationMap() {
    if (startPanel) startPanel.classList.add('hidden');
    if (skillPanel) skillPanel.classList.add('hidden');
    if (weaponSkillPanel) weaponSkillPanel.classList.add('hidden');
    renderPlanetSelector();
    if (observationMapPanel) observationMapPanel.classList.remove('hidden');
    renderObservationMap();
    // 열릴 때마다 뷰 초기화 (콘텐츠 중앙 정렬)
    requestAnimationFrame(initObsMapView);
}

function handleObservationNode(nodeId) {
    const node = OBSERVATION_MAP_NODES[nodeId];
    if (!node || !observationMapState.unlocked.includes(nodeId)) return;

    if (node.type === 'reward') {
        if (!observationMapState.cleared.includes(nodeId)) {
            playerEternityShards += node.reward?.shards || 0;
            saveProgress();
            completeObservationNode(nodeId);
        }
        renderObservationMap();
        return;
    }

    if (node.type === 'upgrade') {
        completeObservationNode(nodeId);
        renderObservationMap();
        return;
    }

    if (observationMapPanel) observationMapPanel.classList.add('hidden');
    currentObservationNodeId = nodeId;
    startGame('observatory');
}
const btnIngameBack = document.getElementById('btn-ingame-back');
const btnNextWave = document.getElementById('btn-next-wave');
const btnClearSkill = document.getElementById('btn-clear-skill');
const btnOverSkill = document.getElementById('btn-over-skill');

// Shop UI Elements
const shopPanel = document.getElementById('shop-panel');
const shopGoldDisplay = document.getElementById('shop-gold-display');
const shopShardsDisplay = document.getElementById('shop-shards-display');
const shopItemsContainer = document.getElementById('shop-items-container');

// Facility UI Elements
const btnFacility = document.getElementById('btn-facility');
const btnFacilityBack = document.getElementById('btn-facility-back');
const facilityPanel = document.getElementById('facility-panel');
const facilityGrid = document.getElementById('facility-grid');
const facilityModal = document.getElementById('sector-modal');
const facilityTotalIncomeEl = document.getElementById('facility-total-income');

// --- Skill Tree Zoom/Pan State ---
let skillTreeScale = 1;
let skillTreeX = 0;
let skillTreeY = 0;
let isPanning = false;
let startPanX = 0, startPanY = 0;

const skillViewport = document.getElementById('skill-tree-viewport');
const skillContent = document.getElementById('skill-tree-content');
const skillSvg = document.getElementById('skill-tree-svg');
const weaponSkillViewport = document.getElementById('weapon-skill-tree-viewport');
const weaponSkillContent = document.getElementById('weapon-skill-tree-content');
const weaponSkillSvg = document.getElementById('weapon-skill-tree-svg');
const skillTooltip = document.getElementById('skill-tooltip');
const skillSpLabel = document.getElementById('skill-tree-sp');

let mouseX = 0, mouseY = 0, gameMouseX = 0, gameMouseY = 0, isHovering = false;
let isCharging = false;
let chargeStartTime = 0;
let currentChargeRatio = 0;
let equippedWeapon = localStorage.getItem('nodebuster_equipped_weapon') || 'dualBow';
const OBSERVATORY_COMPATIBLE_WEAPONS = ['coreRayMk1', 'arcNode'];

// Force Dual Bow as starting weapon for existing users one-time
if (!localStorage.getItem('nodebuster_dual_bow_forced')) {
    equippedWeapon = 'dualBow';
    localStorage.setItem('nodebuster_equipped_weapon', 'dualBow');
    localStorage.setItem('nodebuster_dual_bow_forced', 'true');
    // Ensure it's in unlockedItems too
    if (!unlockedItems.includes('dualBow')) {
        unlockedItems.push('dualBow');
        localStorage.setItem('nodebuster_unlocked', JSON.stringify(unlockedItems));
    }
}

let currentMode = 'normal';
let isTestMode = false; // Backward compatibility for specific test zooming

function isManualWeaponInputDisabled() {
    return currentMode === 'observatory' || isDimensionMode;
}

// --- Resize ---
canvas.width = 1100;
canvas.height = 800;
mapBoundary = new MapBoundary();
window.addEventListener('resize', () => {
    // Keep internal logic centered if needed, but width/height are fixed
    if (gameState === 'playing') {
        tower.x = canvas.width / 2;
        tower.y = canvas.height / 2;
    }
});

function screenToGameCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    let rawX = (clientX - rect.left) * (canvas.width / rect.width);
    let rawY = (clientY - rect.top) * (canvas.height / rect.height);

    // Apply Game Scale correction: centered around canvas middle
    const gx = canvas.width / 2 + (rawX - canvas.width / 2) / gameScale;
    const gy = canvas.height / 2 + (rawY - canvas.height / 2) / gameScale;
    return { x: gx, y: gy };
}

// --- Mouse Tracking ---
window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    cursor.style.left = mouseX + 'px';
    cursor.style.top = mouseY + 'px';

    const coords = screenToGameCoords(e.clientX, e.clientY);
    gameMouseX = coords.x;
    gameMouseY = coords.y;

    if (isPanning) {
        skillTreeX = e.clientX - startPanX;
        skillTreeY = e.clientY - startPanY;
        updateSkillTreeTransform();
    }
});

// Mine Mode: click anywhere on canvas to collect nearby gold coins
canvas.addEventListener('click', e => {
    if (currentMode !== 'mine' || gameState !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    let cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    let cy = (e.clientY - rect.top) * (canvas.height / rect.height);
    dropItems.forEach(item => {
        if (item.collected || item.type !== 'gold') return;
        let dist = Math.hypot(item.x - cx, item.y - cy);
        if (dist < 80) {
            item.collected = true;
            playerGold += item.value;
            qaTotalGold += item.value;
            waveGoldGain += item.value; // Track gold for wave summary
            mineGold += item.value;
            updateGoldHUD();
            if (mineGoldEl) mineGoldEl.textContent = mineGold;
            saveProgress();
            for (let p = 0; p < 6; p++) particles.push({ x: item.x, y: item.y, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, life: 0.5, size: 4, color: '#ffd700', type: 'sparkle' });
        }
    });

    // --- Nano Core Collection Loop ---
    dropItems.forEach(item => {
        if (item.collected || item.type !== 'core') return;
        let dist = Math.hypot(item.x - cx, item.y - cy);
        if (dist < 80) {
            item.collected = true;
            playerCores++;
            updateHUD();
            saveProgress();
            // Emerald sparkle particles
            for (let p = 0; p < 8; p++) particles.push({ x: item.x, y: item.y, vx: (Math.random() - 0.5) * 150, vy: (Math.random() - 0.5) * 150, life: 0.6, size: 4, color: '#00ffaa', type: 'sparkle' });
        }
    });
});
// ─── 랜덤 박스 클릭 수집 핸들러 (클릭으로도 인벤에 추가) ──────────────
canvas.addEventListener('click', e => {
    if (gameState !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);

    for (const item of dropItems) {
        if (item.collected || item.type !== 'loot_box') continue;
        const dist = Math.hypot(item.x - cx, item.y - cy);
        if (dist > item.radius * 2.5) continue;
        item.collected = true;
        const cfg2 = LOOT_BOX_RARITIES[item.rarity] || LOOT_BOX_RARITIES.common;
        addGameInventoryItem('loot_box_' + item.rarity, 1);
        for (let p = 0; p < 10; p++) {
            const a = Math.random() * Math.PI * 2;
            particles.push({ x: item.x, y: item.y, vx: Math.cos(a) * (80 + Math.random() * 120), vy: Math.sin(a) * (80 + Math.random() * 120), life: 0.6, size: 3 + Math.random() * 3, color: cfg2.glow, type: 'sparkle' });
        }
        particles.push({ x: item.x, y: item.y - 12, vx: 0, vy: -65, life: 1.1, size: 12, color: cfg2.glow, type: 'goldtext', text: '📦 ' + cfg2.label + ' 획득!' });
        break;
    }
});

// =====================================================================
// MINE ENEMY FACTORY – 기획서 기반 광산 전용 몬스터 생성
// =====================================================================
function spawnMineEnemy(type, x, y, poolConfig) {
    const lvCfg = MINE_LEVELS[selectedMineLevel] || MINE_LEVELS[1];
    let angleToCenter = Math.atan2(tower.y - y, tower.x - x);
    angleToCenter += (Math.random() - 0.5) * 0.8;

    // Portal spawn effect
    portals.push({ x, y, life: 1.0, radius: 30, maxRadius: 50, color: '#8a2be2', persistent: false });

    // --- Per-type config ---
    if (type === 'meteorite_mineral') {
        type = 'mineral_node';
    }

    const MINE_ENEMY_DEFS = {
        mine_guardian: {
            // Lv1 기본 가디언: 느리고 두꺼운 오렌지 원형, 타워만 노린다
            color: '#cc7700', outlineColor: '#ff9900', glowColor: '#ff990055',
            radius: 40, baseHp: Math.round(3 * lvCfg.guardianHpMult),
            speed: Math.round(60 * lvCfg.guardianSpeedMult),
            label: 'GUARDIAN'
        },
        gold_thief: {
            // Lv2 금화 도둑: 날씬한 보라색, 금화를 최우선으로 추적
            color: '#ff44cc', outlineColor: '#ff88ff', glowColor: '#ff44cc55',
            radius: 18, baseHp: 3,
            speed: 180,
            label: 'THIEF'
        },
        thief_guardian: {
            // Lv3 도둑 가디언: 청록색, 처음엔 타워 → 금화 등장하면 전환
            color: '#00ccaa', outlineColor: '#00ffcc', glowColor: '#00ffcc44',
            radius: 30, baseHp: Math.round(5 * lvCfg.guardianHpMult * 0.5),
            speed: Math.round(90 * lvCfg.guardianSpeedMult),
            label: 'THIEF GDN'
        },
        rush_guardian: {
            // Lv4 돌격 가디언: 붉은색, HP 30% 이하 시 급속 돌격
            color: '#cc2200', outlineColor: '#ff4400', glowColor: '#ff440055',
            radius: 35, baseHp: Math.round(8 * lvCfg.guardianHpMult * 0.4),
            speed: Math.round(70 * lvCfg.guardianSpeedMult),
            label: 'RUSHER'
        },
        splitter_guardian: {
            // Lv5 분열 가디언: 진보라, 죽으면 금화 도둑 2마리
            color: '#660099', outlineColor: '#aa33ff', glowColor: '#aa33ff55',
            radius: 42, baseHp: Math.round(12 * lvCfg.guardianHpMult * 0.35),
            speed: Math.round(55 * lvCfg.guardianSpeedMult),
            label: 'SPLITTER'
        },
        mineral_node: null // handled by spawnAnomalyEnemy
    };

    if (type === 'mineral_node' || type === 'meteorite_mineral') {
        // mineral_node와 meteorite_mineral은 기존 시스템으로 처리
        const angle = Math.atan2(tower.y - y, tower.x - x);
        spawnAnomalyEnemy(type, x, y, angle, 0, poolConfig);
        return;
    }

    const def = MINE_ENEMY_DEFS[type];
    if (!def) return;

    const enemy = {
        x, y,
        vx: Math.cos(angleToCenter) * def.speed,
        vy: Math.sin(angleToCenter) * def.speed,
        hp: poolConfig?.maxHp || def.baseHp,
        maxHp: poolConfig?.maxHp || def.baseHp,
        radius: def.radius,
        type: type,
        originalType: type,
        baseSpeed: def.speed,
        angleToCenter: angleToCenter,
        dead: false,
        color: def.color,
        outlineColor: def.outlineColor,
        glowColor: def.glowColor,
        isMineEnemy: true,  // flag for custom rendering
        isGuardian: type.includes('guardian'),
        label: def.label,
        // Special state flags
        _rushing: false,
        _switchedToGold: false
    };
    enemies.push(enemy);
}

function killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    // 죽음 모션: 보스·passive 제외한 일반 몬스터에만 적용
    if (!e.type.includes('boss') && !isPassiveEntity(e)) {
        e.deathAnimTime = 0.30;
        e.deathInitR = e.radius;
    }

    if (currentMode === 'observatory') {
        const _planet = PLANET_DATA[currentPlanet] || { xpMult: 1, goldMult: 1 };
        const goldReward = 1;
        const xpReward = Math.round(
            (10 + Math.floor(Math.random() * 10)) * _planet.xpMult * (1 + getSkillTreeEffect('xpMult'))
        );
        const towerXpReward = 6 + Math.floor(Math.random() * 5);
        playerGold += goldReward;
        updateGoldHUD();
        playerXP += xpReward;
        const towerLeveledUp = addObservatoryTowerXP(towerXpReward);
        
        // Fragment Luck: Chance to get Eternity Shards
        const luckLvl = observatoryUpgrades.fragmentLuck || 0;
        const shardChance = 0.05 + (luckLvl * 0.03); // 5% base + 3% per level
        if (Math.random() < shardChance) {
            playerEternityShards += 1;
            addObservatoryLog(`DIMENSION FRAGMENT ACQUIRED! (+1 Shard)`);
            particles.push({ x: e.x, y: e.y, vx: 0, vy: -100, life: 1.5, size: 18, color: '#e066ff', type: 'goldtext', text: '+1 SHARD' });
        } else {
            addObservatoryLog(`TGT NEUTRALIZED: +${goldReward}G +${xpReward}XP +${towerXpReward} TXP`);
        }

        if (towerLeveledUp) {
            addObservatoryLog(`TOWER LEVEL UP! LV.${tower.level}`);
            particles.push({ x: tower.x, y: tower.y - 40, vx: 0, vy: -70, life: 1.6, size: 20, color: '#00ffff', type: 'goldtext', text: `TOWER LV.${tower.level}` });
        }
        
        checkLevelUp(); // Ensure level up logic still works
        saveProgress();
        updateHUD();

        // 랜덤 드랍 박스
        const isBossEnemy = e.type && e.type.includes('boss');
        tryDropLootBox(e.x, e.y, isBossEnemy);
    }

    // Death explosion (v1.1.0 Rollback)
    for (let p = 0; p < 30; p++) {
        let angle = Math.random() * Math.PI * 2;
        let speed = 100 + Math.random() * 250;
        particles.push({
            x: e.x, y: e.y,
            vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
            life: 1.0,
            size: 2 + Math.random() * 4,
            color: e.color || ((e.type === 'red' || e.type === 'tanker' || e.type === 'bomber') ? '#ff003c' : '#fff'),
            angle: angle,
            rotSpeed: (Math.random() - 0.5) * 10
        });
    }

    // Handle Cluster Split for Volatile Node (Orange)
    if (e.originalType === 'orange_t1') {
        const shardCount = 4 + Math.floor(Math.random() * 3);
        for (let i = 0; i < shardCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const dist = e.radius * 0.5;
            const px = e.x + Math.cos(angle) * dist;
            const py = e.y + Math.sin(angle) * dist;
            // Shards are small red nodes with low HP and high speed
            spawnAnomalyEnemy('red_t1', px, py, angle, 200, {
                hp: 1, maxHp: 1, radius: 15
            });
        }
        createMapMessage("NODE SHATTERED!", e.x, e.y, "#ff8c00");
    }

    // --- Dynamic Material/Part Drops ---
    if (monsterDropConfig[e.originalType]) {
        monsterDropConfig[e.originalType].forEach(drop => {
            if (Math.random() < drop.chance) {
                let angle = Math.random() * Math.PI * 2;
                let speed = 80 + Math.random() * 100;
                let matData = materialConfig[drop.id] || { name: 'Part', color: '#fff' };
                dropItems.push({
                    x: e.x, y: e.y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    type: 'material', 
                    materialId: drop.id,
                    value: 1, 
                    radius: 10, 
                    life: 45.0,
                    color: matData.color,
                    label: matData.name
                });
                
                // Extra visual flash
                for (let i = 0; i < 10; i++) {
                    let a = Math.random() * Math.PI * 2;
                    particles.push({
                        x: e.x, y: e.y,
                        vx: Math.cos(a) * 150, vy: Math.sin(a) * 150,
                        life: 0.6, size: 3, color: matData.color, type: 'sparkle'
                    });
                }
            }
        });
    }

    if (e.type === 'golden_goblin') {
        score += 500;
        
        // --- WAVE BASED REWARD INTEGRATION ---
        let rewardConfig = null;
        // Find exact or nearest preceding wave reward
        for (let i = WAVE_DATA.length - 1; i >= 0; i--) {
            if (wave >= WAVE_DATA[i].w && WAVE_DATA[i].rewards) {
                rewardConfig = WAVE_DATA[i].rewards;
                break;
            }
        }

        // Base reward formula (fallback)
        let goblinGoldMult = rewardConfig ? rewardConfig.goblinGold : 1.0;
        let xpBonus = rewardConfig ? rewardConfig.goblinXP : (50 + (wave * 20));

        // Wave-based scaling for rewards
        let itemCount = Math.floor(((wave === 1) ? 10 : 10 + Math.floor(wave * 2.5)) * goblinGoldMult);
        let coinValue = 1;

        // Physical XP Crystal Drops
        let xpCrystalCount = 5 + Math.floor(wave / 2);
        let xpCrystalValue = Math.floor(xpBonus / xpCrystalCount);
        for (let k = 0; k < xpCrystalCount; k++) {
            let angle = Math.random() * Math.PI * 2;
            let speed = 120 + Math.random() * 200;
            dropItems.push({
                x: e.x, y: e.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                type: 'xp', value: xpCrystalValue, radius: 8, life: 30.0
            });
        }

        // Physical Gold Drops
        for (let k = 0; k < itemCount; k++) {
            let angle = Math.random() * Math.PI * 2;
            let speed = 150 + Math.random() * 350;
            dropItems.push({
                x: e.x, y: e.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                type: 'gold', value: coinValue, radius: 7, life: 25.0
            });
        }

        // Particle Visuals
        for (let k = 0; k < 60; k++) {
            let angle = Math.random() * Math.PI * 2;
            let speed = 200 + Math.random() * 500;
            particles.push({
                x: e.x, y: e.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1.5,
                size: 3 + Math.random() * 4,
                angle: angle,
                rotSpeed: (Math.random() - 0.5) * 15,
                color: '#ffd700'
            });
        }
    }

    // --- Nano Core Drop (3% Chance for all enemies) ---
    if (Math.random() < 0.03) {
        let angle = Math.random() * Math.PI * 2;
        let speed = 80 + Math.random() * 100;
        dropItems.push({
            x: e.x, y: e.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            type: 'core', value: 1, radius: 8, life: 40.0
        });
    }

    // --- Mine Time Extension Drop ---
    if (currentMode === 'mine' && (e.type !== 'mineral_node')) {
        let dropProb = 0.1; // 10% drop rate for all
        if (Math.random() < dropProb) {
            let angle = Math.random() * Math.PI * 2;
            let speed = 120 + Math.random() * 80;
            dropItems.push({
                x: e.x, y: e.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                type: 'mine_timer', value: 10, radius: 10, life: 25.0
            });
        }
    } else if (currentMode !== 'mine' && currentMode !== 'test' && playerLevel >= 3) {
        // --- Time Piece Drop (Outside Mine/Test) ---
        // Base 4% chance, +1% per level of TimePieceLuck
        let timeLuck = getSkillLevel('TimePieceLuck');
        let clockChance = 0.04 + (timeLuck * 0.01);
        if (Math.random() < clockChance) {
            let angle = Math.random() * Math.PI * 2;
            let speed = 100 + Math.random() * 100;
            dropItems.push({
                x: e.x, y: e.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                type: 'mine_timer', value: 30, radius: 10, life: 30.0
            });
        }
    }

    if (e.type === 'ghost_summoner') {
        // [MINI-BOSS] Chain reaction: Kill all owned ghosts
        if (e.ownedGhosts) {
            e.ownedGhosts.forEach(g => {
                if (!g.dead) {
                    g.hp = 0;
                    killEnemy(g);
                }
            });
        }
        // Big purple explosion
        for (let p = 0; p < 40; p++) {
            particles.push({
                x: e.x, y: e.y, vx: (Math.random() - 0.5) * 400, vy: (Math.random() - 0.5) * 400,
                life: 1.2, size: 4, color: '#9370db', type: 'sparkle'
            });
        }
    } else if (e.type === 'splitter') {
        spawnAnomalyEnemy('little_splitter', e.x + 10, e.y, e.angleToCenter, e.baseSpeed);
        spawnAnomalyEnemy('little_splitter', e.x - 10, e.y, e.angleToCenter, e.baseSpeed);
    } else if (e.type === 'splitter_guardian') {
        for (let s = 0; s < 2; s++) {
            let a = Math.random() * Math.PI * 2;
            enemies.push({ x: e.x, y: e.y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, hp: 1, maxHp: 1, radius: 15, type: 'gold_thief', color: '#ff6600', dead: false, baseSpeed: 160 });
        }
        for (let p = 0; p < 20; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, life: 0.9, size: 4, color: '#ff9900', type: 'sparkle' });
    } else if (e.type === 'mineral_node') {
        let goldGain = 500 + Math.floor(Math.random() * 500);
        let shardGain = 3 + Math.floor(Math.random() * 8);
        if (currentMode === 'mine') {
            mineShards += shardGain;
            mineNodeCount++;
            if (mineGoldEl) mineGoldEl.textContent = mineGold;
            if (mineShardsEl) mineShardsEl.textContent = mineShards;
            if (mineNodesEl) mineNodesEl.textContent = mineNodeCount;
            triggerCameraShake(600, 20);
            for (let p = 0; p < 60; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 700, vy: (Math.random() - 0.5) * 700, life: 1.5, size: 5, color: p % 2 === 0 ? '#ffd700' : '#ffaa00', type: 'sparkle' });
            particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 1.0, size: 130, color: '#ffbb00', type: 'flash' });
            for (let k = 0; k < 15; k++) {
                let angle = Math.random() * Math.PI * 2;
                let speed = 150 + Math.random() * 300;
                dropItems.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, type: 'gold', value: 1, radius: 7, life: 20.0 });
            }
            for (let k = 0; k < shardGain; k++) {
                let angle = Math.random() * Math.PI * 2;
                let speed = 100 + Math.random() * 200;
                dropItems.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, type: 'eternity_shard', value: 1, radius: 7, life: 20.0 });
            }
        } else {
            let shardAmount = 5 + Math.floor(Math.random() * 10);
            for (let k = 0; k < shardAmount; k++) {
                let angle = Math.random() * Math.PI * 2;
                let speed = 100 + Math.random() * 200;
                dropItems.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, type: 'eternity_shard', value: 1, radius: 7, life: 20.0 });
            }
            for (let p = 0; p < 40; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 500, vy: (Math.random() - 0.5) * 500, life: 2.0, size: 5, color: '#e066ff', type: 'sparkle' });
            particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 1.0, size: 100, color: '#8a2be2', type: 'flash' });
        }
    } else if (e.type === 'explosive_box') {
        const rewardMult = getBoxConfigAtWave(wave).rewardMultiplier || 1.0;
        // 폭탄 상자 폭발: 주변 적에게 강력한 데미지
        let explosionRadius = 250;
        let explosionDamage = 50;

        // 시각 효과
        particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 1.0, size: explosionRadius, color: 'rgba(255, 100, 0, 0.4)', type: 'flash' });
        for (let p = 0; p < 50; p++) {
            let angle = Math.random() * Math.PI * 2;
            let speed = Math.random() * 500;
            particles.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1.2, size: 5, color: '#ff6600', type: 'sparkle' });
        }
        triggerCameraShake(800, 25);

        // 주변 적 데미지 처리
        enemies.forEach(other => {
            if (other !== e && !other.dead && other.type !== 'laser_tick_dummy' && other.type !== 'blackhole_effect') {
                let dist = Math.hypot(other.x - e.x, other.y - e.y);
                if (dist < explosionRadius + other.radius) {
                    let actualDmg = Math.min(other.hp, explosionDamage);
                    other.hp -= explosionDamage;
                    qaTotalDamage += actualDmg;
                    other.hitFlash = performance.now();
                    if (other.hp <= 0) killEnemy(other);
                }
            }
        });
    } else if (e.type === 'vault_box') {
        // 금고 상자 파손: 다량의 골드 드랍
        let goldAmount = (10 + Math.floor(Math.random() * 6)) * rewardMult; // 10~15개 * multiplier
        for (let k = 0; k < goldAmount; k++) {
            let angle = Math.random() * Math.PI * 2;
            let speed = 150 + Math.random() * 300;
            dropItems.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, type: 'gold', value: 10, radius: 7, life: 20.0 });
        }
        // 시각 효과
        for (let p = 0; p < 30; p++) {
            let angle = Math.random() * Math.PI * 2;
            let speed = Math.random() * 400;
            particles.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1.0, size: 4, color: '#ffd700', type: 'sparkle' });
        }
        triggerCameraShake(500, 15);
    } else if (e.type === 'emp_box') {
        // EMP: 전역 스턴 (보스/운석 제외)
        enemies.forEach(other => {
            if (!other.dead && other !== e && !other.type.includes('boss') && !other.type.includes('meteorite')) {
                let dist = Math.hypot(other.x - e.x, other.y - e.y);
                if (dist < 500) other.stunTime = 4.0;
            }
        });
        for (let p = 0; p < 40; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 800, vy: (Math.random() - 0.5) * 800, life: 1.2, size: 4, color: '#00ffff', type: 'sparkle' });
        particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.8, size: 300, color: '#00ffff', type: 'flash' });
    } else if (e.type === 'repair_box') {
        // 리페어: 타워 체력 회복
        tower.hp = Math.min(tower.maxHp, tower.hp + 15);
        for (let p = 0; p < 30; p++) particles.push({ x: tower.x + (Math.random() - 0.5) * 50, y: tower.y + (Math.random() - 0.5) * 50, vx: 0, vy: -50, life: 1.0, size: 5, color: '#00ff00', type: 'sparkle' });
    } else if (e.type === 'gravity_box') {
        // 그래비티: 미니 블랙홀 생성
        enemies.push({ type: 'blackhole_effect', x: e.x, y: e.y, lifeTimer: performance.now() + 3000, radius: 0 });
        for (let p = 0; p < 30; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 100, life: 2.0, size: 3, color: '#9932cc', type: 'sparkle' });
    } else if (e.type === 'freezing_box') {
        // 프리징: 전역 감속
        enemies.forEach(other => {
            if (!other.dead && other !== e && !other.type.includes('boss')) {
                let dist = Math.hypot(other.x - e.x, other.y - e.y);
                if (dist < 600) other.slowTime = 6.0;
            }
        });
        for (let p = 0; p < 40; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 600, vy: (Math.random() - 0.5) * 600, life: 1.5, size: 4, color: '#add8e6', type: 'sparkle' });
    } else if (e.type === 'boost_box') {
        // 부스트: 연사력 증가 타이머 세팅
        boostTimer = 6.0;
        for (let p = 0; p < 30; p++) particles.push({ x: tower.x + (Math.random() - 0.5) * 40, y: tower.y + (Math.random() - 0.5) * 40, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 100, life: 0.8, size: 4, color: '#ff4500', type: 'sparkle' });
    } else if (e.type === 'ether_box') {
        // 에테르: 대량 경험치
        let xpCount = Math.floor(20 * rewardMult);
        for (let k = 0; k < xpCount; k++) {
            let angle = Math.random() * Math.PI * 2;
            let speed = 100 + Math.random() * 200;
            dropItems.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, type: 'xp', value: 50, radius: 8, life: 25.0 });
        }
    } else if (e.type === 'satellite_box') {
        // 위성: 타워 주변에 임시 위성 4개 추가
        for (let k = 0; k < 4; k++) {
            towerSatellites.push({ angle: (Math.PI * 2 / 4) * k, color: '#c0c0c0', life: 15.0 });
        }
    } else if (e.type === 'mimic_box') {
        // 미믹: 함정 몬스터 소환
        for (let k = 0; k < 6; k++) {
            spawnAnomalyEnemy('red', e.x + (Math.random() - 0.5) * 30, e.y + (Math.random() - 0.5) * 30, Math.random() * Math.PI * 2, 250);
        }
    } else if (e.type === 'alarm_box') {
        // 알람: 화면 내 모든 적 약화
        alarmTimer = 8.0;
        for (let p = 0; p < 50; p++) particles.push({ x: (Math.random() * canvas.width), y: (Math.random() * canvas.height), vx: 0, vy: 0, life: 0.5, size: 2, color: '#ffff00', type: 'sparkle' });
    } else if (e.type === 'toxic_box') {
        // 독가스: 지속 데미지 Zone
        for (let p = 0; p < 100; p++) {
            let angle = Math.random() * Math.PI * 2;
            let speed = Math.random() * 150;
            particles.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 5.0, size: 6, color: 'rgba(50, 205, 50, 0.5)', type: 'sparkle' });
        }
        enemies.forEach(other => {
            if (other !== e && !other.dead && !other.type.includes('boss')) {
                let dist = Math.hypot(other.x - e.x, other.y - e.y);
                if (dist < 300) {
                    let actualDmg = Math.min(other.hp, 20);
                    other.hp -= 20;
                    qaTotalDamage += actualDmg;
                    if (other.hp <= 0) killEnemy(other);
                }
            }
        });
    } else if (e.type === 'auto_weapon_core') {
        // [FIX] 스페셜 박스로 등장한 코어를 부수면 실제 아이템을 드랍
        dropItems.push({ x: e.x, y: e.y, vx: 0, vy: 0, type: 'auto_weapon_core', value: 1, radius: 10, life: 60.0 });
        for (let p = 0; p < 20; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 100, life: 1.0, size: 5, color: '#00ffaa', type: 'sparkle' });
    } else if (e.type === 'magnet_item') {
        // [FIX] 스페셜 박스로 등장한 마그넷을 부수면 실제 아이템을 드랍
        dropItems.push({ x: e.x, y: e.y, vx: 0, vy: 0, type: 'magnet_item', value: 1, radius: 10, life: 60.0 });
        for (let p = 0; p < 20; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 100, life: 1.0, size: 5, color: '#00ffff', type: 'sparkle' });
    } // end box effects



    if (!isPassiveEntity(e)) {
        score++;
        killsInWave++;
        // addXP(1); // Deleted: Direct XP removed

        // [NEW] Economy Skill Probability Calculations
        const xpLuck = (getSkillLevel('ScholarLuck1') * 0.01) + (getSkillLevel('ScholarLuck2') * 0.02);

        // Normal Enemy XP Crystal Drop
        let xpDropCount = 1;
        if (Math.random() < xpLuck) xpDropCount++;

        for (let i = 0; i < xpDropCount; i++) {
            let xpAngle = Math.random() * Math.PI * 2;
            let xpSpeed = 100 + Math.random() * 200;
            dropItems.push({
                x: e.x, y: e.y,
                vx: Math.cos(xpAngle) * xpSpeed,
                vy: Math.sin(xpAngle) * xpSpeed,
                type: 'xp', value: 1, radius: 7, life: 15.0
            });
        }
    }

    const goldLuck = (getSkillLevel('LuckyMining1') * 0.01) + (getSkillLevel('LuckyMining2') * 0.02);

    // 적이 죽으면 1원씩 재화를 떨어뜨립니다
    if (e.type !== 'mineral_node' && e.type !== 'golden_goblin') {
        let goldDropCount = 1;
        if (Math.random() < goldLuck) goldDropCount++;

        for (let i = 0; i < goldDropCount; i++) {
            let angle = Math.random() * Math.PI * 2;
            let speed = 100 + Math.random() * 150;
            dropItems.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, type: 'gold', value: 1, radius: 7, life: 15.0 });
        }

        // Jewel Box Drop (2% chance, starting from wave 11)
        if (wave >= 11 && Math.random() < 0.02 + (wave >= 25 ? 0.01 : 0)) {
            let jAngle = Math.random() * Math.PI * 2;
            let jSpeed = 80 + Math.random() * 100;
            dropItems.push({ x: e.x, y: e.y, vx: Math.cos(jAngle) * jSpeed, vy: Math.sin(jAngle) * jSpeed, type: 'jewel_box', value: 1, radius: 10, life: 30.0 });
        }

        // [NEW] Magnet Item Drop (1.5% chance)
        if (Math.random() < 0.015) {
            let mAngle = Math.random() * Math.PI * 2;
            let mSpeed = 100 + Math.random() * 120;
            dropItems.push({ x: e.x, y: e.y, vx: Math.cos(mAngle) * mSpeed, vy: Math.sin(mAngle) * mSpeed, type: 'magnet_item', value: 1, radius: 12, life: 60.0 });
        }
    }

    // Wave Clear Condition (Mine/Boss mode don't end via killsInWave)
    let effectiveMaxKills = Math.max(1, maxKillsInWave - getSkillLevel('WinCondReduction'));
    if (!isTestMode && !currentMode.startsWith('boss_') && currentMode !== 'mine' && killsInWave >= effectiveMaxKills) {
        showWaveClear();
    }
} // end killEnemy

function triggerMeteoriteEvent(e) {
    if (e.dead) return;

    e.triggerCooldown = performance.now() + 8000; // Reset cool down
    e.hitFlash = performance.now();

    // Spawn success particles
    for (let p = 0; p < 20; p++) {
        particles.push({
            x: e.x, y: e.y, vx: (Math.random() - 0.5) * 400, vy: (Math.random() - 0.5) * 400,
            life: 1.5, size: 4, color: '#ffffff', type: 'sparkle'
        });
    }

    if (e.type === 'meteorite_nova') {
        for (let k = 0; k < 20; k++) {
            let a = (Math.PI * 2 / 20) * k;
            bullets.push({ attackPower: 1 + getSkillLevel('BulletAP'), x: e.x, y: e.y, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, radius: 8, damage: 20, active: true, color: '#ff00ff', isFragment: true });
        }
        // 운석 본체도 폭발하면서 파괴됨
        e.dead = true;
        for (let p = 0; p < 15; p++) {
            particles.push({
                x: e.x, y: e.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200,
                life: 0.8, size: 8, color: '#ff00ff', type: 'flash'
            });
        }
    } else if (e.type === 'meteorite_blackhole') {
        enemies.push({ type: 'blackhole_effect', x: e.x, y: e.y, hp: 10000, maxHp: 10000, radius: 0, lifeTimer: performance.now() + 4000, vx: 0, vy: 0 });
        portals.push({ x: e.x, y: e.y, life: 1.0, radius: 60, maxRadius: 350, color: '#8a2be2', persistent: true });
    } else if (e.type === 'meteorite_treasure') {
        score += 2000;
        // addXP(500); // Changed to crystal drop
        for (let k = 0; k < 10; k++) {
            let angle = Math.random() * Math.PI * 2;
            let speed = 100 + Math.random() * 200;
            dropItems.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, type: 'xp', value: 50, radius: 10, life: 30.0 });
        }
        for (let p = 0; p < 40; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 500, vy: (Math.random() - 0.5) * 500, life: 2.0, size: 5, color: '#ffd700', type: 'sparkle' });
    }
}

function triggerExplosion(x, y, radius, damage, color) {
    // Visuals
    particles.push({ x: x, y: y, vx: 0, vy: 0, life: 0.8, size: radius, color: color, type: 'flash' });
    for (let p = 0; p < 15; p++) {
        let a = Math.random() * Math.PI * 2;
        let v = Math.random() * radius * 2;
        particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6, size: 4, color: color, type: 'sparkle' });
    }
    // Damage enemies
    enemies.forEach(e => {
        if (!e.dead && e.type !== 'mineral_node' && e.type !== 'laser_tick_dummy') {
            let dist = Math.hypot(e.x - x, e.y - y);
            if (dist < radius + e.radius) {
                let actualDmg = Math.min(e.hp, damage);
                e.hp -= damage;
                qaTotalDamage += actualDmg;
                e.hitFlash = performance.now();
                if (e.hp <= 0) killEnemy(e);
            }
        }
    });
}

function triggerChainLightning(startX, startY, damage, maxBounces, bounceRange, color) {
    let currentX = startX;
    let currentY = startY;
    let hitEnemies = new Set();
    let bounces = 0;
    let firstTarget = null;

    while (bounces < maxBounces) {
        let bestTarget = null;
        let bestDist = bounceRange;

        enemies.forEach(e => {
            if (!e.dead && !hitEnemies.has(e) && e.type !== 'mineral_node' && e.type !== 'laser_tick_dummy') {
                let dist = Math.hypot(e.x - currentX, e.y - currentY);
                if (dist < bestDist) {
                    bestDist = dist;
                    bestTarget = e;
                }
            }
        });

        if (!bestTarget) break; // no more targets

        if (bounces === 0) firstTarget = bestTarget;

        particles.push({
            x: currentX, y: currentY,
            targetX: bestTarget.x, targetY: bestTarget.y,
            vx: 0, vy: 0, life: 0.3, size: 0, color: color, type: 'lightning_line'
        });

        let actualDmg = Math.min(bestTarget.hp, damage);
        bestTarget.hp -= damage;
        qaTotalDamage += actualDmg;
        bestTarget.hitFlash = performance.now();
        if (bestTarget.hp <= 0) killEnemy(bestTarget);

        hitEnemies.add(bestTarget);
        currentX = bestTarget.x;
        currentY = bestTarget.y;
        bounces++;
    }

    return firstTarget;
}

// --- Mouse Drag/Pan & Charge Attack Events ---
window.addEventListener('mousedown', e => {
    // Check if the click is inside the skill tree viewport and we're currently showing the skill panel
    if (!skillPanel.classList.contains('hidden')) {
        // Prevent panning if we clicked on a UI button (e.g. Back, Add SP, etc inside the menu) or QA panel
        // For simplicity, we just enable it generally since the viewport covers most of the area.
        const targetClassList = e.target.classList;
        if (!e.target.closest('#qa-container') && !targetClassList.contains('skill-panel-btn') && !targetClassList.contains('neon-button') && !targetClassList.contains('skill-node')) {
            isPanning = true;
            startPanX = e.clientX - skillTreeX;
            startPanY = e.clientY - skillTreeY;
            skillViewport.style.cursor = 'grabbing';
        }
    } else if (!weaponSkillPanel.classList.contains('hidden')) {
        // 무기 스킬트리 패널일 때도 드래그 팬 지원
        const targetClassList = e.target.classList;
        if (!targetClassList.contains('skill-panel-btn') && !targetClassList.contains('neon-button') && !targetClassList.contains('skill-node')) {
            isPanning = true;
            startPanX = e.clientX - skillTreeX;
            startPanY = e.clientY - skillTreeY;
            weaponSkillViewport.style.cursor = 'grabbing';
        }
    } else if (gameState === 'playing') {
        if (isManualWeaponInputDisabled()) return; // Observation map/dimension combat is auto-fire only
        const coords = screenToGameCoords(e.clientX, e.clientY);
        gameMouseX = coords.x;
        gameMouseY = coords.y;

        // Check if within logical canvas bounds (approximate via rect still needed for 'click inside canvas' detection)
        const rect = canvas.getBoundingClientRect();
        if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {

            // TEST MODE: CLICK TO KILL
            if (isTestMode) {
                let clickedEnemy = false;
                for (let i = 0; i < enemies.length; i++) {
                    let enemy = enemies[i];
                    if (enemy.dead) continue;
                    let dist = Math.hypot(enemy.x - gameMouseX, enemy.y - gameMouseY);
                    if (dist <= enemy.radius * 1.5) { // generous hitbox
                        if (enemy.type.startsWith('meteorite_')) {
                            triggerMeteoriteEvent(enemy);
                        } else {
                            // 일반 몬스터는 즉시 처치
                            killEnemy(enemy);
                        }
                        clickedEnemy = true;
                        break; // Kill only one per click
                    }
                }
                if (clickedEnemy) return; // if we clicked an enemy, don't shoot weapon
            }

            if (WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].onMouseDown) {
                WEAPONS[equippedWeapon].onMouseDown(e);
            }
        }
    }
});

window.addEventListener('mouseup', (e) => {
    isPanning = false;
    skillViewport.style.cursor = 'grab';
    weaponSkillViewport.style.cursor = 'grab';
    if (isManualWeaponInputDisabled()) return; // Prevent manual release in auto-fire modes

    if (gameState === 'playing') {
        if (WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].onMouseUp) {
            let chargeDuration = performance.now() - chargeStartTime;
            let angleToMouse = Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x);
            let count = getBulletCount();
            WEAPONS[equippedWeapon].onMouseUp(e, angleToMouse, count, chargeDuration);
        }
    }
});

// 스킬 트리 마우스 휠 (Alt 키 + 휠) 줌 인/아웃 설정
skillViewport.addEventListener('wheel', (e) => {
    // Alt 키가 켜져 있고 스킬 패널이 열려 있을 때만
    if (e.altKey && !skillPanel.classList.contains('hidden')) {
        e.preventDefault(); // 기본 스크롤 방지
        const zoomIntensity = 0.1;
        const wheel = e.deltaY < 0 ? 1 : -1;

        let zoomFactor = Math.exp(wheel * zoomIntensity);
        let newScale = skillTreeScale * zoomFactor;

        // 최소 0.3, 최대 3.0 배율로 제한
        newScale = Math.max(0.3, Math.min(newScale, 3.0));

        // 마우스 커서 위치를 기준으로 확대/축소하기 위한 오프셋 보정
        const rect = skillViewport.getBoundingClientRect();
        const mouseXOffset = e.clientX - rect.left;
        const mouseYOffset = e.clientY - rect.top;

        // 현재 마우스가 가리키고 있는 skillTreeContent 내부의 좌표 계산
        const targetX = (mouseXOffset - skillTreeX) / skillTreeScale;
        const targetY = (mouseYOffset - skillTreeY) / skillTreeScale;

        // 스케일 업데이트
        skillTreeScale = newScale;

        // 줌 적용 후 원래 마우스가 가리키던 곳이 그대로 현재 마우스 커서 밑에 오도록 보정
        skillTreeX = mouseXOffset - (targetX * skillTreeScale);
        skillTreeY = mouseYOffset - (targetY * skillTreeScale);

        updateSkillTreeTransform();
    }
}, { passive: false });

// 무기 스킬트리 마우스 휠 (Alt 키 + 휠) 줌 인/아웃 설정
weaponSkillViewport.addEventListener('wheel', (e) => {
    // Alt 키가 켜져 있고 무기 스킬트리 패널이 열려 있을 때만
    if (e.altKey && !weaponSkillPanel.classList.contains('hidden')) {
        e.preventDefault(); // 기본 스크롤 방지
        const zoomIntensity = 0.1;
        const wheel = e.deltaY < 0 ? 1 : -1;

        let zoomFactor = Math.exp(wheel * zoomIntensity);
        let newScale = skillTreeScale * zoomFactor;

        // 최소 0.3, 최대 3.0 배율로 제한
        newScale = Math.max(0.3, Math.min(newScale, 3.0));

        // 마우스 커서 위치를 기준으로 확대/축소하기 위한 오프셋 보정
        const rect = weaponSkillViewport.getBoundingClientRect();
        const mouseXOffset = e.clientX - rect.left;
        const mouseYOffset = e.clientY - rect.top;

        // 현재 마우스가 가리키고 있는 weapon-skill-tree-content 내부의 좌표 계산
        const targetX = (mouseXOffset - skillTreeX) / skillTreeScale;
        const targetY = (mouseYOffset - skillTreeY) / skillTreeScale;

        // 스케일 업데이트
        skillTreeScale = newScale;

        // 줌 적용 후 원래 마우스가 가리키던 곳이 그대로 현재 마우스 커서 밑에 오도록 보정
        skillTreeX = mouseXOffset - (targetX * skillTreeScale);
        skillTreeY = mouseYOffset - (targetY * skillTreeScale);

        updateSkillTreeTransform();
    }
}, { passive: false });


// --- UI Navigation ---
function showLobby() {
    gameState = 'lobby';
    currentMode = 'normal'; // Reset mode
    isAttackMode = false;   // Reset auto-attack
    observatoryTarget = null;
    observatoryLogs = [];

    // --- Weapon Restoration ---
    if (typeof window._globalEquippedWeapon !== 'undefined') {
        equippedWeapon = window._globalEquippedWeapon;
        localStorage.setItem('nodebuster_equipped_weapon', equippedWeapon);
        delete window._globalEquippedWeapon;
    }

    if (startPanel) startPanel.classList.remove('hidden');
    if (skillPanel) skillPanel.classList.add('hidden');
    if (btnObsItems) btnObsItems.classList.add('hidden');
    if (btnObsTowerInfo) btnObsTowerInfo.classList.add('hidden');
    if (obsUpgradePanel) obsUpgradePanel.classList.add('hidden');
    if (obsTowerPanel) obsTowerPanel.classList.add('hidden');
    if (gameOverPanel) gameOverPanel.classList.add('hidden');
    if (ingameHud) ingameHud.classList.add('hidden');
    closeGameInventory();
    if (hud) hud.classList.remove('hidden');
    if (mineHud) mineHud.classList.add('hidden');
    const bossHud = document.getElementById('boss-hud');
    if (bossHud) bossHud.classList.add('hidden');
    updateHUD();
    updateUILocks();
}

// --- DANGER GAUGE UTILITY ---
function isPassiveEntity(e) {
    if (!e || !e.type) return false;
    const type = e.type;
    return (
        type === 'laser_tick_dummy' ||
        type === 'blackhole_effect' ||
        type.includes('_box') ||
        type === 'box' ||
        type === 'mineral_node' ||
        type === 'meteorite_mineral' ||
        type === 'ticking_vault' ||
        type === 'scavenger_box' ||
        type === 'auto_weapon_core' ||
        type === 'magnet_item'
    );
}

function getDangerCount() {
    let n = 0;
    for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.dead) continue;
        if (isPassiveEntity(e)) continue;
        n++;
    }
    return n + towerDangerPenalty;
}


function updateGaugesUI() {
    let winLvl = getSkillLevel('WinCondReduction');
    let effectiveMaxKills = Math.max(1, maxKillsInWave - winLvl);

    let fillRatioWave = Math.min(1, killsInWave / effectiveMaxKills);
    if (waveFill) waveFill.style.width = (fillRatioWave * 100) + '%';
    if (waveTextGauge) waveTextGauge.textContent = `${killsInWave} / ${effectiveMaxKills}`;

    let hpLvl = getSkillLevel('HPUp');
    let maxEnemies = 5 + (hpLvl * 3); // 0:5, 1:8, 2:11, ...
    let currentDanger = getDangerCount();
    let fillRatio = Math.min(1, currentDanger / maxEnemies);

    // Update continuous HP gauge
    if (dangerFill) dangerFill.style.width = (fillRatio * 100) + '%';
    if (dangerText) dangerText.textContent = `${currentDanger} / ${maxEnemies}`;

    // Apply warning effect if over 80%
    if (fillRatio >= 0.8) {
        if (dangerGauge) dangerGauge.classList.add('danger-warning');
    } else {
        if (dangerGauge) dangerGauge.classList.remove('danger-warning');
    }

}

function showItemInventory() {
    skillPanel.classList.add('hidden');
    document.getElementById('item-panel').classList.remove('hidden');
    updateWeaponInventoryUI();
    updateMaterialInventoryUI();
}

function updateMaterialInventoryUI() {
    const grid = document.getElementById('material-grid');
    if (!grid) return;
    grid.innerHTML = '';

    // playerMaterials is a global object: { circuit_board: 5, ... }
    for (const [id, count] of Object.entries(playerMaterials || {})) {
        if (count <= 0) continue;
        const info = (materialConfig && materialConfig[id]) || { name: id, icon: '📦', color: '#fff', description: '' };
        
        const card = document.createElement('div');
        card.style.cssText = `background:rgba(255,255,255,0.05); border:1px solid ${info.color}44; border-radius:6px; padding:8px; display:flex; align-items:center; gap:10px;`;
        card.innerHTML = `
            <span style="font-size:24px;">${info.icon}</span>
            <div style="flex:1;">
                <div style="font-size:12px; color:${info.color}; font-weight:bold;">${info.name}</div>
                <div style="font-size:10px; color:#aaa; margin-top:2px;">수량: ${count}</div>
            </div>
        `;
        card.title = info.description;
        grid.appendChild(card);
    }

    if (grid.innerHTML === '') {
        grid.innerHTML = '<div style="color:#666; font-size:12px; grid-column:1/-1; text-align:center; padding:20px;">획득한 재료가 없습니다.</div>';
    }
}

document.getElementById('btn-to-inventory').addEventListener('click', showItemInventory);

function updateWeaponInventoryUI() {
    const slots = document.querySelectorAll('.item-slot');
    slots.forEach(slot => {
        const weaponId = slot.getAttribute('data-id');
        const isUnlocked = unlockedItems.includes(weaponId);

        if (isUnlocked) {
            slot.style.display = 'flex';
            slot.classList.remove('locked-item');
            slot.style.cursor = 'pointer';
        } else {
            slot.style.display = 'none';
            slot.classList.add('locked-item');
            slot.style.cursor = 'not-allowed';

            // Add unlock condition to title/tooltip
            const cond = UNLOCK_CONDITIONS[weaponId];
            if (cond) {
                slot.title = `LOCKED: ${cond.name} (Requires Wave ${cond.value})`;
            }
        }
    });
}

function showWaveClear() {
    gameState = 'victory';

    // 웨이브 종료 시 필드에 남아있는 특수상자 및 적들 제거
    // 특히 사용자가 보고한 특수상자가 필드에 계속 남아있는 문제를 해결합니다.
    enemies = enemies.filter(e => !BOX_THEMES[e.originalType] && e.type !== 'box');
    // 모든 적을 제거하고 싶다면 단순히 enemies = []; 를 사용할 수도 있지만,
    // 우선 특수상자 위주로 제거하여 안전하게 처리합니다. 
    // 만약 웨이브 클리어 시 모든 적이 사라지길 원한다면 아래 주석을 해제할 수 있습니다.
    // enemies = []; 

    let winLvl = getSkillLevel('WinCondReduction');
    let effectiveMaxKills = Math.max(1, maxKillsInWave - winLvl);
    killsInWave = effectiveMaxKills;
    updateGaugesUI();
    if (currentMode === 'observatory' && currentObservationNodeId) {
        completeObservationNode(currentObservationNodeId);
        waveClearTitle.textContent = `OBSERVATION NODE CLEAR`;
    } else {
        waveClearTitle.textContent = `WAVE ${wave} CLEAR`;
    }
    waveClearTitle.style.color = '#00ffff';

    // Update Achievements
    maxWaveReached = Math.max(maxWaveReached, wave);
    totalKills += killsInWave;
    const newItems = checkUnlockConditions();
    localStorage.setItem('nodebuster_saved_wave', wave + 1); // 다음 웨이브부터 시작하도록 저장
    saveProgress();

    // Update wave rewards summary (Terminal Style)
    if (waveXpValEl) waveXpValEl.textContent = `+${waveXPGain}`;
    if (waveGoldValEl) waveGoldValEl.textContent = `+${waveGoldGain}`;

    // Add Unlock Notification if any
    const unlockInfo = document.getElementById('wave-unlock-info') || createUnlockInfo();
    if (newItems.length > 0) {
        unlockInfo.innerHTML = `<div style="color:#ffcc00; margin-top:10px; font-size:0.8rem; animation:pulse 1s infinite;">
            🔓 NEW CONTENT AVAILABLE:<br>${newItems.join('<br>')}
        </div>`;
    } else {
        unlockInfo.innerHTML = '';
    }

    // Reset legacy manual displays if any, just show the panel
    waveClearPanel.classList.remove('hidden');
}

function createUnlockInfo() {
    const parent = document.querySelector('#wave-clear-panel');
    const div = document.createElement('div');
    div.id = 'wave-unlock-info';
    parent.insertBefore(div, parent.querySelector('.terminal-buttons'));
    return div;
}



function nextWave() {
    wave++;
    waveText.textContent = `WAVE: ${wave}`;
    localStorage.setItem('nodebuster_saved_wave', wave); // 진행한 웨이브 저장


    waveClearPanel.classList.add('hidden');
    waveGoldGain = 0; // Reset reward counters for the new wave
    waveXPGain = 0;
    resetDynamicState();


    // 황금 고블린 스폰 규칙 적용 (일반 웨이브)
    goldenGoblinSpawnedThisWave = false;
    let goblinHuntLvl = getSkillLevel('GoblinHunt');
    if (wave === 2) {
        goldenGoblinEligible = true; // 2웨이브 확정
    } else if (wave >= 3) {
        goldenGoblinEligible = Math.random() < (0.3 + goblinHuntLvl * 0.03); // 기본 30% + 레벨당 3%
    } else {
        goldenGoblinEligible = false;
    }

    // Explicitly set scale to current base instead of resetting to 1.0
    targetScale = currentBaseScale;
    virtualWidth = Math.floor(baseWidth / targetScale);
    virtualHeight = Math.floor(baseHeight / targetScale);
    updateGaugesUI(); // UI에 즉시 0% 반영

    // Auto expansion every 10 waves starting from 20 (10 is boss special)

    // dt 폭증 방지: 일시정지(victory) 상태를 해제하기 전 마지막 시간을 현재로 초기화
    lastTime = performance.now();
    gameState = 'playing';
}


function showSkillTree() {
    gameState = 'lobby';
    // 혹시 남아있는 흔들림 완전 제거
    cameraShakeTime = 0;
    cameraShakeIntensity = 0;
    if (canvas) canvas.style.transform = '';
    startPanel.classList.add('hidden');
    document.getElementById('item-panel').classList.add('hidden');
    skillPanel.classList.remove('hidden');

    // 리스너 최초 1회만 연결
    if (!skillPanel.getAttribute('data-listeners-attached')) {
        initSkillTreeListeners();
        skillPanel.setAttribute('data-listeners-attached', '1');
    }

    skillTreeScale = 1;
    const vWidth = skillViewport.clientWidth || 1100;
    const vHeight = skillViewport.clientHeight || 800;
    skillTreeX = vWidth / 2 - 1500;
    skillTreeY = vHeight / 2 - 1500;
    updateSkillTreeTransform();
    refreshSkillNodes();
}

function showWeaponSkillTree() {
    gameState = 'lobby';
    document.getElementById('item-panel').classList.add('hidden');
    weaponSkillPanel.classList.remove('hidden');
    skillTreeScale = 0.6;  // 초기 축소 레벨 설정 (전체 스킬트리 한눈에 보기)

    const vWidth = weaponSkillViewport.clientWidth || 1100;
    const vHeight = weaponSkillViewport.clientHeight || 800;

    skillTreeX = vWidth / 2 - 1100 * 0.6; // center around weapon socket (1100, 1500) with scale
    skillTreeY = vHeight / 2 - 1500 * 0.6;
    updateSkillTreeTransform();
    refreshSkillNodes();
}

function hideWeaponSkillTree() {
    weaponSkillPanel.classList.add('hidden');
    document.getElementById('item-panel').classList.remove('hidden');
}

function showItemInventory() {
    skillPanel.classList.add('hidden');
    document.getElementById('item-panel').classList.remove('hidden');
}

btnStart.addEventListener('click', () => {
    if (playerLevel >= 10) {
        openObservationMap();
    } else {
        currentObservationNodeId = 'start';
        startGame('observatory');
    }
});
if (btnObservatory) {
    btnObservatory.addEventListener('click', openObservationMap);
}

btnMine.addEventListener('click', () => {
    if (playerMineTime < 30) {
        alert("⏱️ 30초 이상의 광산 저장 시간이 필요합니다! (일반 모드에서 시계를 모으세요)");
        return;
    }
    // Consume time: Spend up to 180s
    let spendTime = Math.min(180, playerMineTime);
    playerMineTime -= spendTime;
    mineTimeLeft = spendTime;
    saveProgress();
    renderMineLevelSelector();
    startGame('mine');
});
btnTestMap.addEventListener('click', () => startGame('test'));
btnSkillTree.addEventListener('click', showSkillTree);
if (btnObservationMapBack) btnObservationMapBack.addEventListener('click', () => {
    if (observationMapPanel) observationMapPanel.classList.add('hidden');
    showLobby();
});
if (observationMapNodesEl) observationMapNodesEl.addEventListener('click', (event) => {
    const nodeButton = event.target.closest('[data-node-id]');
    if (!nodeButton) return;
    handleObservationNode(nodeButton.dataset.nodeId);
});

if (btnWeaponSkillTree) btnWeaponSkillTree.addEventListener('click', showWeaponSkillTree);
if (btnItemSkills) btnItemSkills.addEventListener('click', showWeaponSkillTree);
if (btnWeaponSkillBack) btnWeaponSkillBack.addEventListener('click', hideWeaponSkillTree);
if (btnWeaponSkillToGame) btnWeaponSkillToGame.addEventListener('click', () => {
    hideWeaponSkillTree();
    startPanel.classList.remove('hidden');
    document.getElementById('item-panel').classList.add('hidden');
    startGame('observatory');
});
btnShop.addEventListener('click', openShop);
btnFacility.addEventListener('click', openFacility);
btnFacilityBack.addEventListener('click', closeFacility);
btnBack.addEventListener('click', () => { showLobby(); renderMineLevelSelector(); });
const btnSkillToGame = document.getElementById('btn-skill-to-game');
btnSkillToGame.addEventListener('click', () => {
    skillPanel.classList.add('hidden');
    if (gameState === 'victory' || gameState === 'mineResult') {
        // 만약 웨이브 클리어 도중에 들어온 거라면 바로 다음 단계로
        if (gameState === 'victory') nextWave();
        else { showLobby(); renderMineLevelSelector(); }
    } else {
        // 로비나 기타 상황에서는 로비로 갔다가 바로 게임 시작 버튼을 누른 효과
        showLobby();
        startGame('observatory');
    }
});
btnShopBack.addEventListener('click', closeShop);
document.getElementById('btn-mine-lobby').addEventListener('click', () => {
    document.getElementById('mine-result-panel').classList.add('hidden');
    gameState = 'lobby';
    showLobby();
});
btnNextWave.addEventListener('click', () => {
    if (currentMode === 'observatory') {
        waveClearPanel.classList.add('hidden');
        openObservationMap();
        return;
    }
    nextWave();
});
btnClearHome.addEventListener('click', () => { waveClearPanel.classList.add('hidden'); openObservationMap(); });
btnOverHome.addEventListener('click', () => { gameOverPanel.classList.add('hidden'); showSkillTree(); });
btnRestart.addEventListener('click', () => { gameOverPanel.classList.add('hidden'); startGame('observatory'); });

// Game Clear Panel buttons
const btnClearToHome = document.getElementById('btn-clear-to-home');
const btnClearRestart = document.getElementById('btn-clear-restart');
if (btnClearToHome) btnClearToHome.addEventListener('click', () => {
    document.getElementById('game-clear-panel').classList.add('hidden');
    openObservationMap();
});
if (btnClearRestart) btnClearRestart.addEventListener('click', () => {
    document.getElementById('game-clear-panel').classList.add('hidden');
    startGame('observatory');
});
btnIngameBack.addEventListener('click', () => {
    gameState = 'lobby';
    showLobby();
});

// New Inventory Button Listeners
document.getElementById('btn-to-inventory').addEventListener('click', showItemInventory);
document.getElementById('btn-inv-back').addEventListener('click', showSkillTree);

// 무기 교체(인벤토리) 버튼에 클릭 이벤트를 추가하여 무기 스킬 패널을 닫고 인벤토리 패널을 열도록 함.
const btnWpnToInventory = document.getElementById('btn-wpn-to-inventory');
if (btnWpnToInventory) btnWpnToInventory.addEventListener('click', () => {
    weaponSkillPanel.classList.add('hidden');
    document.getElementById('item-panel').classList.remove('hidden');
});

// --- Shop System Logic ---
function openShop() {
    startPanel.classList.add('hidden');
    shopPanel.classList.remove('hidden');
    // Wait for balance data to finish loading before rendering shop items
        loadBalanceData().then(() => {
            renderShopItems();
        });
}

function closeShop() {
    shopPanel.classList.add('hidden');
    startPanel.classList.remove('hidden');
    updateUILocks();
}

// --- Facility System Logic ---
function openFacility() {
    startPanel.classList.add('hidden');
    facilityPanel.classList.remove('hidden');
    isFacilityMode = true;
    updateFacilityGridUI();
}

function closeFacility() {
    facilityPanel.classList.add('hidden');
    startPanel.classList.remove('hidden');
    isFacilityMode = false;
    facilityModal.classList.add('hidden');
    updateUILocks();
}

function initializeFacilityGridDOM() {
    if (!facilityGrid || !facilityState || !facilityState.sectors) return;
    facilityGrid.innerHTML = '';
    facilityState.sectors.forEach(sector => {
        const card = document.createElement('div');
        card.id = `sector-card-${sector.id}`;
        card.className = `sector-card ${sector.status === 'destroyed' ? 'destroyed' : ''}`;
        card.onclick = () => openSectorModal(sector.id);

        card.innerHTML = `
            <div class="sector-header">
                <span class="sector-name">SECTOR 0${sector.id + 1}</span>
                <span id="sector-status-tag-${sector.id}" class="sector-status-tag ${sector.status === 'active' ? 'status-active' : 'status-destroyed'}">
                    ${sector.status.toUpperCase()}
                </span>
            </div>
            <div class="sector-mini-sim" id="sector-sim-${sector.id}">
                <div class="mini-turret" id="sector-turret-icon-${sector.id}">🗼</div>
            </div>
            <div class="sector-stats">
                <div style="display:flex; justify-content:space-between;">
                    <span id="sector-lv-text-${sector.id}">Lv.${sector.level}</span>
                    <span id="sector-income-text-${sector.id}">${sector.status === 'active' ? sector.incomeRate + ' G/s' : '0 G/s'}</span>
                </div>
                <div class="sector-hp-bar">
                    <div id="sector-hp-fill-${sector.id}" class="sector-hp-fill" style="width: 100%"></div>
                </div>
            </div>
        `;
        facilityGrid.appendChild(card);
    });
}

function updateFacilityGridUI() {
    if (facilityGrid.children.length === 0) {
        initializeFacilityGridDOM();
    }

    let totalIncome = 0;
    facilityState.sectors.forEach(sector => {
        if (sector.status === 'active') totalIncome += sector.incomeRate;

        const card = document.getElementById(`sector-card-${sector.id}`);
        if (!card) return;

        card.className = `sector-card ${sector.status === 'destroyed' ? 'destroyed' : ''}`;

        const tag = document.getElementById(`sector-status-tag-${sector.id}`);
        if (tag) {
            tag.className = `sector-status-tag ${sector.status === 'active' ? 'status-active' : 'status-destroyed'}`;
            tag.textContent = sector.status.toUpperCase();
        }

        const lvEl = document.getElementById(`sector-lv-text-${sector.id}`);
        if (lvEl) lvEl.textContent = `Lv.${sector.level}`;

        const incEl = document.getElementById(`sector-income-text-${sector.id}`);
        if (incEl) incEl.textContent = sector.status === 'active' ? `${sector.incomeRate} G/s` : '0 G/s';

        const hpPercent = (sector.health / sector.maxHealth) * 100;
        const hpFill = document.getElementById(`sector-hp-fill-${sector.id}`);
        if (hpFill) hpFill.style.width = `${hpPercent}%`;
    });

    facilityTotalIncomeEl.textContent = totalIncome;
}

function openSectorModal(id) {
    facilityModalSectorId = id;
    const sector = facilityState.sectors[id];

    document.getElementById('sector-modal-title').textContent = `SECTOR 0${id + 1}`;

    const statusEl = document.getElementById('sector-modal-status');
    statusEl.innerHTML = `Status: <span style="color: ${sector.status === 'active' ? '#00ff88' : '#ff4455'}">${sector.status.toUpperCase()}</span>`;

    document.getElementById('sector-turret-lv').textContent = sector.level;
    document.getElementById('sector-health').textContent = `${Math.floor(sector.health)} / ${sector.maxHealth}`;
    document.getElementById('sector-income').textContent = `${sector.incomeRate} G/sec`;

    const repairBtn = document.getElementById('btn-sector-repair');
    const upgradeBtn = document.getElementById('btn-sector-upgrade');

    if (sector.health >= sector.maxHealth) {
        repairBtn.disabled = true;
        repairBtn.textContent = 'MAX HEALTH';
        repairBtn.style.opacity = '0.5';
    } else {
        repairBtn.disabled = false;
        repairBtn.textContent = `REPAIR (${sector.repairCost} G)`;
        repairBtn.style.opacity = '1';
    }

    upgradeBtn.textContent = `UPGRADE (${sector.upgradeCost} G)`;

    facilityModal.classList.remove('hidden');
}

// Attach Modal Listeners
document.getElementById('btn-sector-close').addEventListener('click', () => {
    facilityModal.classList.add('hidden');
});

document.getElementById('btn-sector-repair').addEventListener('click', () => {
    if (facilityModalSectorId === null) return;
    const sector = facilityState.sectors[facilityModalSectorId];

    if (sector.health < sector.maxHealth && playerGold >= sector.repairCost) {
        playerGold -= sector.repairCost;
        sector.health = sector.maxHealth;
        sector.status = 'active';
        sector.repairCost = Math.floor(sector.repairCost * 1.5); // Increase cost next time

        saveProgress();
        updateFacilityGridUI();
        openSectorModal(facilityModalSectorId);
        updateIngameLevelUI();
    }
});

document.getElementById('btn-sector-upgrade').addEventListener('click', () => {
    if (facilityModalSectorId === null) return;
    const sector = facilityState.sectors[facilityModalSectorId];

    if (playerGold >= sector.upgradeCost) {
        playerGold -= sector.upgradeCost;
        sector.level++;
        sector.maxHealth += 50;
        sector.health += 50;
        sector.incomeRate += 5;
        sector.upgradeCost = Math.floor(sector.upgradeCost * 1.8);
        sector.status = 'active'; // Also acts as a revive if it was destroyed

        saveProgress();
        updateFacilityGridUI();
        openSectorModal(facilityModalSectorId);
        updateIngameLevelUI();
    }
});
function renderShopItems() {
    shopGoldDisplay.textContent = playerGold;
    shopShardsDisplay.textContent = playerEternityShards;
    shopItemsContainer.innerHTML = '';

    for (let key in SHOP_ITEMS) {
        if (!SHOP_ITEMS.hasOwnProperty(key)) continue;

        let item = SHOP_ITEMS[key];

        // Hide item from shop if player level is lower than the required level
        if (item.requiredLevel !== undefined && playerLevel < Number(item.requiredLevel)) {
            continue;
        }

        // Handle unlock visibility
        if (item.unlockId) {
            const cond = UNLOCK_CONDITIONS[item.unlockId];
            if (cond && maxWaveReached < cond.value && !unlockedItems.includes(item.unlockId)) {
                // Show as locked or hide? Let's show as Silhouette/Locked to tease player
                let card = document.createElement('div');
                card.className = `shop-item locked`;
                card.innerHTML = `
                    <div class="shop-item-icon" style="filter: brightness(0);">?</div>
                    <div class="shop-item-name">Locked Weapon</div>
                    <div class="shop-item-desc">Reach Wave ${cond.value} to reveal.</div>
                `;
                shopItemsContainer.appendChild(card);
                continue;
            }
        }

        let currentLevel = shopUpgrades[key] || 0;
        let isPurchasedWeapon = item.unlockId && unlockedItems.includes(item.unlockId);
        let isMaxed = (!item.isConsumable && currentLevel >= item.maxLevel) || isPurchasedWeapon;

        let price = Math.floor(item.basePrice * Math.pow(item.multiplier, currentLevel));
        let canAfford = false;

        if (item.currency === 'gold') canAfford = playerGold >= price;
        else if (item.currency === 'shards') canAfford = playerEternityShards >= price;


        let card = document.createElement('div');
        card.className = `shop-item ${isMaxed ? 'maxed' : (canAfford ? '' : 'disabled')}`;

        let icon = item.currency === 'gold' ? '💰' : '✦';
        let buyBtnHtml = '';
        if (isMaxed) {
            buyBtnHtml = `<div class="shop-item-maxed">OWNED / MAX</div>`;
        } else {
            let btnClass = `shop-buy-btn ${item.currency === 'shards' ? 'shard-price' : ''}`;
            buyBtnHtml = `<button class="${btnClass}" onclick="buyShopItem('${key}')" ${!canAfford ? 'disabled' : ''}>
                <span>${icon}</span> <span>${price}</span>
            </button>`;
        }

        card.innerHTML = `
            <div class="shop-item-icon">${item.icon}</div>
            <div class="shop-item-name">${item.name}</div>
            <div class="shop-item-level">${item.unlockId ? 'Weapon' : 'Level: ' + currentLevel + ' / ' + item.maxLevel}</div>
            <div class="shop-item-desc">${item.desc}</div>
            ${buyBtnHtml}
        `;

        shopItemsContainer.appendChild(card);
    }

}

function buyShopItem(key) {
    let item = SHOP_ITEMS[key];
    if (!item) return;

    let currentLevel = shopUpgrades[key] || 0;
    if (!item.isConsumable && currentLevel >= item.maxLevel) return;

    let price = Math.floor(item.basePrice * Math.pow(item.multiplier, currentLevel));
    let success = false;

    if (item.currency === 'gold') {
        if (playerGold >= price) {
            playerGold -= price;
            updateGoldHUD();
            success = true;
        }
    } else if (item.currency === 'shards') {
        if (playerEternityShards >= price) {
            playerEternityShards -= price;
            success = true;
        }

    }

    if (success) {
        if (item.unlockId) {
            // Weapon purchase
            if (!unlockedItems.includes(item.unlockId)) {
                unlockedItems.push(item.unlockId);
                console.log(`[Shop] Purchased weapon: ${item.name}`);
            }
        } else if (item.isConsumable) {
            if (item.onApply) item.onApply();
        } else {
            shopUpgrades[key] = currentLevel + 1;
        }
        saveProgress();
        renderShopItems();
        updateIngameLevelUI();
        updateWeaponInventoryUI(); // Refresh inventory silhouette
        updateLifeCoinUI(); // Update life coin display
    }

}

function openJewelBox(manualOpen = false) {
    // Determine Jewel Rarity and Type first (Wait to show in UI)
    const typeKeys = Object.keys(JEWEL_TYPES);
    const type = typeKeys[Math.floor(Math.random() * typeKeys.length)];

    // Weighted rarity
    const rand = Math.random() * 100;
    let rarity = 'normal';
    if (rand < 2) rarity = 'legendary';            // 2%
    else if (rand < 7) rarity = 'epic';            // 5%
    else if (rand < 17) rarity = 'rare';           // 10%
    else if (rand < 42) rarity = 'magic';          // 25%
    else rarity = 'normal';                        // 58%

    const jewel = {
        id: 'jewel_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        type: type,
        rarity: rarity,
        level: 1
    };

    playerJewels.push(jewel);
    saveProgress();

    // Only trigger full animation if manual or IN THE LOBBY
    const ingameHud = document.getElementById('ingame-hud');
    if (manualOpen || (ingameHud && ingameHud.classList.contains('hidden'))) {
        playBoxOpeningAnimation(jewel);
    } else {
        // Silent add with immediate visual feedback
        const rarityInfo = JEWEL_RARITIES[jewel.rarity];
        const typeInfo = JEWEL_TYPES[jewel.type];

        // Show a "floating text" party for the reward
        particles.push({
            x: tower.x, y: tower.y - 50, vx: 0, vy: -50, life: 1.5, size: 14,
            color: rarityInfo.color, type: 'goldtext',
            text: `[${rarityInfo.name} ${typeInfo.name}] GET!`
        });

        for (let i = 0; i < 15; i++) {
            particles.push({
                x: tower.x, y: tower.y, vx: (Math.random() - 0.5) * 150, vy: (Math.random() - 0.5) * 150,
                life: 1.0, size: 4, color: rarityInfo.color, type: 'sparkle'
            });
        }

        // Sync UI
        renderJewelInventory();
        refreshSkillNodes();
    }
}

function playBoxOpeningAnimation(jewel) {
    const overlay = document.getElementById('jewel-opening-overlay');
    const boxContainer = document.getElementById('opening-box-container');
    const box = document.getElementById('opening-box');
    const light = document.getElementById('opening-light');
    const resultContainer = document.getElementById('opening-result-container');

    if (!overlay) return;

    // Reset visibility and start shaking
    overlay.classList.remove('hidden');
    boxContainer.classList.remove('hidden');
    resultContainer.classList.add('hidden');
    box.classList.add('shaking');
    light.classList.remove('active');

    const rarityInfo = JEWEL_RARITIES[jewel.rarity];
    const typeInfo = JEWEL_TYPES[jewel.type];

    // Step 2: Start glow after 1s
    setTimeout(() => {
        light.classList.add('active');
        light.style.background = `radial-gradient(circle, ${rarityInfo.color} 0%, transparent 70%)`;
        light.style.boxShadow = `0 0 100px ${rarityInfo.color}`;
    }, 1000);

    // Step 3: Burst and Reveal after 2.5s total
    setTimeout(() => {
        boxContainer.classList.add('hidden');
        resultContainer.classList.remove('hidden');

        const iconEl = document.getElementById('result-jewel-icon');
        const nameEl = document.getElementById('result-jewel-name');
        const descEl = document.getElementById('result-jewel-desc');

        iconEl.innerHTML = typeInfo.icon;
        iconEl.style.color = rarityInfo.color;
        nameEl.textContent = `${rarityInfo.name} ${typeInfo.name}`;
        nameEl.style.color = rarityInfo.color;
        descEl.textContent = `${typeInfo.desc} (Bonus x${rarityInfo.multiplier})`;

        // Sync UI
        renderJewelInventory();
        refreshSkillNodes();
    }, 2500);

    // Close on click anywhere
    const closeHandler = () => {
        overlay.classList.add('hidden');
        box.classList.remove('shaking');
        overlay.removeEventListener('click', closeHandler);
    };
    overlay.addEventListener('click', closeHandler);
}



// --- QA Debug ---
const qaBtn = document.getElementById('btn-qa-toggle');
const qaContainer = document.getElementById('qa-container');
const qaPanel = document.getElementById('qa-panel');

let isDraggingQA = false;
let qaStartX, qaStartY, qaInitialLeft, qaInitialTop;

qaBtn.addEventListener('mousedown', (e) => {
    e.stopPropagation();
    isDraggingQA = false;
    qaStartX = e.clientX;
    qaStartY = e.clientY;
    const rect = qaContainer.getBoundingClientRect();
    qaInitialLeft = rect.left;
    qaInitialTop = rect.top;

    const onMouseMove = (moveEvent) => {
        const dx = moveEvent.clientX - qaStartX;
        const dy = moveEvent.clientY - qaStartY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
            isDraggingQA = true;
            qaContainer.style.left = (qaInitialLeft + dx) + 'px';
            qaContainer.style.top = (qaInitialTop + dy) + 'px';
            qaContainer.style.right = 'auto';
            qaContainer.style.bottom = 'auto';
        }
    };

    const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        if (!isDraggingQA) {
            qaPanel.classList.toggle('hidden');
        }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
});

document.getElementById('qa-wave-clear').addEventListener('click', () => {
    if (gameState === 'playing') {
        let winLvl = getSkillLevel('WinCondReduction');
        let effectiveMaxKills = Math.max(1, maxKillsInWave - winLvl);
        killsInWave = effectiveMaxKills;
        showWaveClear();
    }
});

document.getElementById('qa-kill-all').addEventListener('click', () => {
    if (gameState === 'playing') {
        enemies.forEach(e => { e.dead = true; });
        enemies = [];
    }
});

document.getElementById('qa-add-xp').addEventListener('click', () => {
    addXP(100);
    updateHUD();
});

document.getElementById('qa-add-score').addEventListener('click', () => {
    if (gameState === 'playing') {
        score += 1000;
        // scoreText.textContent = `Score: ${score}`; // HUD Removed
    }
});

document.getElementById('btn-add-sp').addEventListener('click', () => {
    playerSp += 100;
    saveProgress();
    updateSkillUI();
    updateIngameLevelUI();
});

document.getElementById('btn-qa-add-gold').addEventListener('click', () => {
    playerGold += 1000000;
    qaTotalGold += 1000000;
    saveProgress();
    updateIngameLevelUI();
    if (document.getElementById('shop-gold-display')) {
        document.getElementById('shop-gold-display').textContent = playerGold;
    }
});

document.getElementById('qa-add-mine-key').addEventListener('click', () => {
    playerMineTime += 30;
    saveProgress();
    spawnFloat("MINE KEY +30s", tower.x, tower.y - 60, "#ffd700");
});

// ── QA: 드랍 박스 강제 생성 ─────────────────────────────────────────
(function () {
    const rarities = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
    rarities.forEach(rarity => {
        const btn = document.getElementById(`qa-box-${rarity}`);
        if (!btn) return;
        btn.addEventListener('click', () => {
            // 게임 중이 아니면 무시
            if (gameState !== 'playing') return;
            const cfg = LOOT_BOX_RARITIES[rarity];
            const gold = cfg.goldMin + Math.floor(Math.random() * (cfg.goldMax - cfg.goldMin + 1));
            const xp   = cfg.xpMin  + Math.floor(Math.random() * (cfg.xpMax  - cfg.xpMin  + 1));
            // 타워 주변 랜덤 위치에 스폰
            const angle = Math.random() * Math.PI * 2;
            const dist  = 80 + Math.random() * 120;
            const sx = tower.x + Math.cos(angle) * dist;
            const sy = tower.y + Math.sin(angle) * dist;
            dropItems.push({
                type: 'loot_box', rarity,
                x: sx, y: sy,
                vx: (Math.random() - 0.5) * 60,
                vy: (Math.random() - 0.5) * 60,
                radius: 12, life: 12, maxLife: 12,
                goldReward: gold, xpReward: xp,
                pulseT: 0, collected: false,
            });
        });
    });
})();

// QA: 조합 재료 세트 지급
document.getElementById('qa-give-materials')?.addEventListener('click', () => {
    addGameInventoryItem('scrap_metal', 20);
    addGameInventoryItem('crystal_shard', 10);
    addGameInventoryItem('void_essence', 5);
    addGameInventoryItem('refined_alloy', 3);
    addGameInventoryItem('resonance_crystal', 2);
    // 조합 패널이 열려있으면 갱신
    if (currentInvTab === 'crafting') {
        const activeCat = document.querySelector('.craft-cat-btn.active')?.dataset.cat || 'all';
        renderCraftingPanel(activeCat);
    }
});

// Map Scale QA Buttons
const updateGameScale = (newScale) => {
    currentBaseScale = newScale;
    targetScale = newScale;
    virtualWidth = Math.floor(baseWidth / targetScale);
    virtualHeight = Math.floor(baseHeight / targetScale);
    console.log(`[QA] Scale changed to: ${newScale}`);
};

document.getElementById('qa-scale-05').addEventListener('click', () => updateGameScale(0.5));
document.getElementById('qa-scale-10').addEventListener('click', () => updateGameScale(1.0));
document.getElementById('qa-scale-03').addEventListener('click', () => updateGameScale(0.3));

// QA 탭 전환 로직
document.getElementById('qa-tab-general').addEventListener('click', () => {
    document.getElementById('qa-content-general').style.display = 'flex';
    document.getElementById('qa-content-monster').style.display = 'none';
    document.getElementById('qa-tab-general').style.background = 'rgba(255,153,0,0.2)';
    document.getElementById('qa-tab-general').style.borderColor = '#ff9900';
    document.getElementById('qa-tab-monster').style.background = '';
    document.getElementById('qa-tab-monster').style.borderColor = '';
});

// --- QA 통계 탭 전환 및 업데이트 로직 ---
document.getElementById('qa-tab-stats').addEventListener('click', () => {
    document.getElementById('qa-content-general').style.display = 'none';
    document.getElementById('qa-content-monster').style.display = 'none';
    document.getElementById('qa-content-stats').style.display = 'flex';

    // 버튼 스타일 업데이트
    document.getElementById('qa-tab-stats').style.background = 'rgba(255,153,0,0.2)';
    document.getElementById('qa-tab-stats').style.borderColor = '#ff9900';
    document.getElementById('qa-tab-general').style.background = '';
    document.getElementById('qa-tab-general').style.borderColor = '';
    document.getElementById('qa-tab-monster').style.background = '';
    document.getElementById('qa-tab-monster').style.borderColor = '';

    updateQAStatsUI();
});

function updateQAStatsUI() {
    // 소수점 유실 방지 및 가독성을 위한 포맷팅
    const formatNum = (num) => {
        if (num >= 1000000) return (num / 1000000).toFixed(2) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return Math.floor(num).toLocaleString();
    };

    const formatTime = (secs) => {
        let h = Math.floor(secs / 3600);
        let m = Math.floor((secs % 3600) / 60);
        let s = Math.floor(secs % 60);
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    // QA 패널 내부 업데이트
    const dDmg = document.getElementById('qa-detail-dmg');
    const dGold = document.getElementById('qa-detail-gold');
    const dTime = document.getElementById('qa-detail-time');
    if (dDmg) dDmg.textContent = formatNum(qaTotalDamage);
    if (dGold) dGold.textContent = formatNum(qaTotalGold);
    if (dTime) dTime.textContent = formatTime(qaTotalPlayTime);

    // 하단 실시간 HUD 업데이트
    const hTime = document.getElementById('qa-hud-time');
    const hDmg = document.getElementById('qa-hud-dmg');
    const hGold = document.getElementById('qa-hud-gold');
    if (hTime) hTime.textContent = formatTime(qaTotalPlayTime).slice(3); // 분:초만 표시
    if (hDmg) hDmg.textContent = formatNum(qaTotalDamage);
    if (hGold) hGold.textContent = formatNum(qaTotalGold);
}

// --- QA 리셋 기능 추가 ---
document.getElementById('qa-reset-factory').addEventListener('click', () => {
    if (confirm("팩토리 진행도를 완전히 초기화하시겠습니까? (레벨 0)")) {
        facilityState.sectors = facilityState.sectors.map((s, i) => ({
            id: i,
            status: 'locked',
            health: 100,
            maxHealth: 100,
            level: 0,
            incomeRate: 10,
            repairCost: 500,
            upgradeCost: 1000
        }));
        saveProgress();
        if (isFacilityMode) renderFacility();
        alert("팩토리 초기화 완료!");
    }
});

document.getElementById('qa-hard-reset').addEventListener('click', () => {
    if (confirm("⚠️ 전체 데이터를 초기화하시겠습니까?\n이 작업은 되돌릴 수 없습니다.")) {
        isResetting = true;
        localStorage.clear();
        alert("데이터가 초기화되었습니다. 페이지를 새로고침합니다.");
        location.reload();
    }
});
document.getElementById('qa-tab-monster').addEventListener('click', () => {
    document.getElementById('qa-content-general').style.display = 'none';
    document.getElementById('qa-content-monster').style.display = 'flex';
    document.getElementById('qa-tab-monster').style.background = 'rgba(255,153,0,0.2)';
    document.getElementById('qa-tab-monster').style.borderColor = '#ff9900';
    document.getElementById('qa-tab-general').style.background = '';
    document.getElementById('qa-tab-general').style.borderColor = '';
});

// QA 몬스터 개별 버튼 소환
function qaSpawnMonster(type) {
    if (gameState !== 'playing') return;


    let x, y;
    let offset = 30;

    if (type === 'explosive_box' || type === 'vault_box' || type === 'emp_box' || type === 'repair_box' || type === 'gravity_box' || type === 'freezing_box' || type === 'boost_box' || type === 'ether_box' || type === 'satellite_box' || type === 'mimic_box' || type === 'alarm_box' || type === 'toxic_box' || type === 'mineral_node' || type === 'auto_weapon_core' || type === 'magnet_item') {
        // 고정형 구조물은 맵 안쪽 무작위 위치에 생성 (중심부 60% 영역 내)
        x = canvas.width * (0.2 + Math.random() * 0.6);
        y = canvas.height * (0.2 + Math.random() * 0.6);
    } else {
        // 일반 이동 몬스터는 맵 밖에서 생성
        let side = Math.floor(Math.random() * 4);
        if (side === 0) { x = Math.random() * canvas.width; y = -offset; }
        else if (side === 1) { x = canvas.width + offset; y = Math.random() * canvas.height; }
        else if (side === 2) { x = Math.random() * canvas.width; y = canvas.height + offset; }
        else { x = -offset; y = Math.random() * canvas.height; }
    }

    let speed = 100 + Math.random() * 50;
    let angleToCenter = Math.atan2(tower.y - y, tower.x - x);
    angleToCenter += (Math.random() - 0.5) * 0.5;

    spawnAnomalyEnemy(type, x, y, angleToCenter, speed, null);
    console.log(`[QA] Enemy spawned: ${type} at ${Math.round(x)}, ${Math.round(y)}`);
}

document.querySelectorAll('.qa-monster-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        qaSpawnMonster(btn.getAttribute('data-type'));
    });
});

document.getElementById('qa-wave-jump').addEventListener('click', () => {
    // 109번 라인에서 날아간 코드를 복구
    const targetWave = parseInt(document.getElementById('qa-wave-input').value, 10);
    if (isNaN(targetWave) || targetWave < 1) return;

    wave = targetWave;
    localStorage.setItem('nodebuster_saved_wave', wave); // 진행한 웨이브 저장
    waveText.textContent = `WAVE: ${wave}`;

    // 화면에 있는 모든 적 파괴 및 로직 초기화 
    bullets = [];
    enemies = [];
    particles = [];
    customWalls = [];
    portals = [];
    killsInWave = 0;
    towerDangerPenalty = 0;

    // 현재 화면 정리 후 웨이브 바로 속개
    gameState = 'playing';
    waveClearPanel.classList.add('hidden');
    lastTime = performance.now();
    updateGaugesUI();

    console.log(`[QA] Jumped to wave ${wave}`);
});

document.getElementById('qa-reset-level').addEventListener('click', () => {
    playerLevel = 1;
    playerXP = 0;

    // UI 업데이트
    updateHUD();
    updateIngameLevelUI();
});

document.getElementById('btn-reset-skills').addEventListener('click', () => {
    if (confirm("Reset skills?")) {
        weaponSkills = { 'global': [] }; // Reset to basic state
        spentSP = 0;
        saveProgress();
        refreshSkillNodes();
        updateHUD();
        // UI 갱신 (스킬트리 화면의 SP 수치 동기화)
        const spLabel = document.getElementById('skill-tree-sp');
        if (spLabel) spLabel.textContent = `SP: ${getAvailableSP()}`;
    }
});

document.getElementById('btn-add-sp').addEventListener('click', () => {
    // 레벨을 올려 SP를 100 추가 (치트 기능)
    playerLevel += 100;
    saveProgress();
    refreshSkillNodes();
    updateHUD();
    const spLabel = document.getElementById('skill-tree-sp');
    if (spLabel) spLabel.textContent = `SP: ${getAvailableSP()}`;
});

// --- Static Skill Tree System ---
// 노드는 01_index.html에 정적으로 정의됨. 동적 주입 없음.
// 리스너는 showSkillTree() 첫 호출 시 한 번만 연결.
function initSkillTreeListeners() {
    document.querySelectorAll('#skill-tree-content .skill-node').forEach(node => {
        attachSkillNodeListeners(node);
    });
}

function attachSkillNodeListeners(node) {
    node.addEventListener('click', () => {
        const id = node.getAttribute('data-id');
        if (!id || id === 'WeaponSocket' || id === 'Core') return;

        const currentLevel = getSkillLevel(id);
        const maxLevel = parseInt(node.getAttribute('data-max-level')) || 1;
        if (currentLevel >= maxLevel) return;

        const cost = getCurrentSkillCost(id, currentLevel, parseInt(node.getAttribute('data-cost')));
        const req = node.getAttribute('data-req');
        const reqLevel = parseInt(node.getAttribute('data-req-level')) || 0;
        const weaponType = node.getAttribute('data-weapon');

        const isWeaponSkill = weaponType !== 'global';
        const currentCurrency = isWeaponSkill ? playerGold : getAvailableSP();

        let isReqMet = !req || hasSkill(req);
        if (req && reqLevel > 0) {
            isReqMet = getSkillLevel(req) >= reqLevel;
        }

        if (currentCurrency >= cost && isReqMet) {
            let group = isWeaponSkill ? (equippedWeapon || 'global') : 'global';
            if (!weaponSkills) weaponSkills = {};
            if (!weaponSkills[group]) weaponSkills[group] = [];
            weaponSkills[group].push(id);
            showSkillUpEffect(node);

            if (isWeaponSkill) { playerGold -= cost; updateGoldHUD(); }
            else spentSP += cost;

            saveProgress();
            refreshSkillNodes();
            updateHUD();
        }
    });

    node.addEventListener('mouseenter', e => {
        const id = node.getAttribute('data-id');
        const name = node.getAttribute('data-name') || id;
        const desc = node.getAttribute('data-desc') || '';
        const icon = node.getAttribute('data-icon') || '?';
        const currentLevel = getSkillLevel(id);
        const maxLevel = parseInt(node.getAttribute('data-max-level')) || 1;
        const cost = getCurrentSkillCost(id, currentLevel, parseInt(node.getAttribute('data-cost')) || 1);

        document.getElementById('sk-tip-icon').textContent = icon;
        document.getElementById('sk-tip-name').textContent = name;
        document.getElementById('sk-tip-desc').textContent = desc;
        document.getElementById('sk-tip-level').textContent = `Lv. ${currentLevel} / ${maxLevel}` + (currentLevel >= maxLevel ? ' ✔' : '');

        const weaponType = node.getAttribute('data-weapon');
        const isWeaponSkill = weaponType !== 'global';
        const currentCurrency = isWeaponSkill ? playerGold : getAvailableSP();
        const canAfford = currentCurrency >= cost;

        const costBar = document.getElementById('sk-tip-cost-bar');
        const costLabel = document.getElementById('sk-tip-cost-label');
        const costIcon = document.querySelector('.sk-tip-cost-icon');
        const ratio = Math.min(1, currentCurrency / cost) * 100;

        if (costBar) {
            costBar.style.width = ratio + '%';
            costBar.style.background = canAfford ? '#33cc33' : '#cc3333';
        }
        if (costLabel) costLabel.textContent = `${currentCurrency} / ${cost}`;
        if (costIcon) {
            costIcon.textContent = '▲';
            costIcon.style.color = canAfford ? '#ffcc00' : '#ff4455';
        }

        // mouseenter에서 즉시 커서 위치로 배치 (mousemove 기다리지 않음)
        const tt = skillTooltip;
        let ix = e.clientX + 2;
        let iy = e.clientY + 2;
        if (ix + 240 > window.innerWidth) ix = e.clientX - 242;
        if (iy + tt.offsetHeight > window.innerHeight) iy = e.clientY - tt.offsetHeight - 2;
        tt.style.left = ix + 'px';
        tt.style.top  = iy + 'px';

        // 애니메이션 강제 재시작
        tt.classList.add('hidden');
        void tt.offsetWidth;
        tt.classList.remove('hidden');
    });

    node.addEventListener('mouseleave', () => {
        skillTooltip.classList.add('hidden');
    });

    node.addEventListener('mousemove', e => {
        const tt = skillTooltip;
        let x = e.clientX + 2;
        let y = e.clientY + 2;
        if (x + 240 > window.innerWidth) x = e.clientX - 242;
        if (y + tt.offsetHeight > window.innerHeight) y = e.clientY - tt.offsetHeight - 2;
        tt.style.left = x + 'px';
        tt.style.top = y + 'px';
    });

    // Support Jewel Drag/Drop if it's a socket
    if (node.classList.contains('socket')) {
        initJewelSocketListeners(node);
    }
}

// Separate helper for jewel listeners to keep things clean
function initJewelSocketListeners(socket) {
    const handleDrag = (e) => {
        e.preventDefault();
        e.stopPropagation();
        socket.style.boxShadow = '0 0 25px #00ffff';
        socket.style.borderColor = '#fff';
    };
    socket.addEventListener('dragover', handleDrag);
    socket.addEventListener('dragenter', handleDrag);
    socket.addEventListener('dragleave', () => {
        const socketId = socket.getAttribute('data-id');
        const jewelId = socketedJewels[socketId];
        if (!jewelId) {
            socket.style.boxShadow = '';
            socket.style.borderColor = '';
        } else {
            const jewel = playerJewels.find(j => j.id === jewelId);
            if (jewel) socket.style.borderColor = JEWEL_RARITIES[jewel.rarity].color;
        }
    });
    socket.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        socket.style.boxShadow = '';
        const jewelId = e.dataTransfer.getData('jewelId') || selectedJewelId;
        const socketId = socket.getAttribute('data-id');
        if (jewelId) {
            attachJewel(jewelId, socketId);
            selectedJewelId = null;
        }
    });
    socket.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const socketId = socket.getAttribute('data-id');
        if (selectedJewelId) {
            attachJewel(selectedJewelId, socketId);
            selectedJewelId = null;
        } else if (socketedJewels[socketId]) {
            socketedJewels[socketId] = null;
            saveProgress();
            refreshSkillNodes();
            renderJewelInventory();
        }
    };
}

function showSkillUpEffect(node) {
    const arrow = document.createElement('div');
    arrow.className = 'skill-up-indicator';
    node.appendChild(arrow);
    // Clean up after animation ends
    arrow.addEventListener('animationend', () => arrow.remove());
}

function refreshSkillNodes() {
    // 글로벌 스킬트리 노드만 갱신 (정적 HTML 기반, 동적 주입 없음)
    document.querySelectorAll('#skill-tree-content .skill-node').forEach(node => {
        const id = node.getAttribute('data-id');

        // 선행 조건 레벨 미달 시 숨김
        const req = node.getAttribute('data-req');
        const reqLevel = parseInt(node.getAttribute('data-req-level')) || 0;
        if (req && reqLevel > 0 && getSkillLevel(req) < reqLevel) {
            node.style.display = 'none';
            return;
        }

        // 좌표 배치 + 표시
        node.style.display = 'flex';
        node.style.left = node.getAttribute('data-x') + 'px';
        node.style.top  = node.getAttribute('data-y') + 'px';

        // 아이콘 + 레벨 뱃지 + 상태 클래스
        updateSkillNodeVisuals(node, id);
    });

    drawSkillConnections();
}

function refreshWeaponSocketUI() {
    const icons = [document.getElementById('socket-icon'), document.getElementById('weapon-socket-icon')];
    const names = [document.getElementById('socket-name'), document.getElementById('weapon-socket-name')];
    
    // Check if at least one exists
    if (!icons[0] && !icons[1]) return;

    if (equippedWeapon && WEAPONS[equippedWeapon]) {
        let e = {
            'chargingBow': '🏹', 'autoBlaster': '🔫', 'testBlaster': '⚡',
            'dualBow': '🏹', 'dualBowToggle': '🏹', 'plasmaGrenade': '💣',
            'teslaArc': '⚡', 'meteorStrike': '☄️', 'flickRevolver': '🎯',
            'dualTrigger': '🎯', 'dualTriggerToggle': '🎯'
        }[equippedWeapon] || '⚔️';
        
        icons.forEach(ic => {
            if (ic) {
                ic.textContent = e;
                ic.style.opacity = '1';
                ic.style.filter = 'none';
            }
        });
        const socketNode = document.getElementById('node-WeaponSocket');
        if (socketNode) socketNode.setAttribute('data-icon', e);
        names.forEach(na => {
            if (na) na.textContent = WEAPONS[equippedWeapon].name.toUpperCase();
        });
    } else {
        icons.forEach(ic => {
            if (ic) {
                ic.textContent = '?';
                ic.style.opacity = '0.5';
                ic.style.filter = 'grayscale(100%)';
            }
        });
        names.forEach(na => {
            if (na) na.textContent = 'NO WEAPON';
        });
    }
}

function updateSkillNodeVisuals(node, id) {
    const icon = node.getAttribute('data-icon') || '?';
    const maxLevel = parseInt(node.getAttribute('data-max-level')) || 1;
    const currentLevel = getSkillLevel(id);

    if (id === 'WeaponSocket') {
        const iconElem = node.querySelector('.socket-icon');
        const nameElem = node.querySelector('.socket-name');
        if (iconElem) iconElem.textContent = icon;
        if (nameElem) {
            nameElem.textContent = (equippedWeapon && WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].name)
                ? WEAPONS[equippedWeapon].name.toUpperCase()
                : 'WEAPON';
        }
        node.style.borderColor = '';
        node.style.boxShadow  = '';
        node.style.opacity    = '';
        node.classList.remove('unlocked', 'available', 'locked');
        node.classList.add('unlocked');
        return;
    }

    // Core 루트 노드 — #node-Core CSS로 스타일 제어, 상태 클래스 불필요
    if (id === 'Core') {
        node.classList.remove('unlocked', 'available', 'locked');
        node.style.borderColor = '';
        node.style.boxShadow  = '';
        node.style.opacity    = '';
        return;
    }

    let nodeInner = `<span style="pointer-events:none;">${icon}</span>`;
    const badgeBase = "position:absolute;bottom:1px;right:2px;font-size:9px;font-weight:bold;font-family:'Orbitron',sans-serif;pointer-events:none;letter-spacing:0;line-height:1;";

    if (maxLevel > 1) {
        if (currentLevel >= maxLevel) {
            nodeInner += `<div style="${badgeBase}color:#33ee33;text-shadow:0 0 4px #00cc00;">MAX</div>`;
        } else if (currentLevel > 0) {
            nodeInner += `<div style="${badgeBase}color:#ffcc00;text-shadow:0 0 4px #aa7700;">${currentLevel}/${maxLevel}</div>`;
        } else {
            nodeInner += `<div style="${badgeBase}color:#666;"> 0/${maxLevel}</div>`;
        }
    } else {
        if (currentLevel > 0) {
            node.classList.add('mastered');
            nodeInner += `<div style="${badgeBase}color:#33ee33;text-shadow:0 0 4px #00cc00;">✔</div>`;
        } else {
            node.classList.remove('mastered');
        }
    }

    // Jewel Socket Rendering
    if (node.classList.contains('socket')) {
        const jewelId = socketedJewels[id]; // data-id
        if (jewelId) {
            const jewel = playerJewels.find(j => j.id === jewelId);
            if (jewel) {
                nodeInner = jewel.icon;
                node.style.borderColor = JEWEL_RARITIES[jewel.rarity].color;
                node.style.boxShadow = `0 0 15px ${JEWEL_RARITIES[jewel.rarity].color}`;
            }
        } else {
            node.style.borderColor = '';
            node.style.boxShadow = '';
        }
    }

    node.innerHTML = nodeInner;

    // Node state: CSS 클래스 방식 (unlocked / available / locked)
    node.classList.remove('unlocked', 'available', 'locked');
    node.style.borderColor = '';
    node.style.boxShadow  = '';
    node.style.opacity    = '';

    let req = node.getAttribute('data-req');
    if (req === 'WeaponSocket') req = 'Core';
    const reqLevel = parseInt(node.getAttribute('data-req-level')) || 0;

    if (currentLevel > 0) {
        node.classList.add('unlocked');
    } else {
        let isReqMet = !req || hasSkill(req);
        if (req === 'Core') isReqMet = true;
        if (req && reqLevel > 0) isReqMet = getSkillLevel(req) >= reqLevel;
        node.classList.add(isReqMet ? 'available' : 'locked');
    }
}

function updateHUD() {
    if (hudLevel) hudLevel.textContent = `LEVEL ${playerLevel.toString().padStart(2, '0')}`;
    if (hudXp) hudXp.textContent = `XP: ${playerXP} / ${getRequiredXP(playerLevel)}`;
    if (hudSp) hudSp.textContent = `SP: ${getAvailableSP()}`;
    // 스킬 트리 스탯 패널 갱신
    const sp = getAvailableSP();
    const statValSp = document.getElementById('stat-val-sp');
    if (statValSp) statValSp.textContent = sp;
    const statValGold = document.getElementById('stat-val-gold');
    if (statValGold) statValGold.textContent = playerGold;
    // 공격력 바 (TowerAtkUp 레벨 기반)
    const statValHp = document.getElementById('stat-val-hp');
    const statBarHp = document.getElementById('stat-bar-hp');
    const atkLvl = getSkillLevel('TowerAtkUp');
    if (statValHp) statValHp.textContent = `+${Math.round(atkLvl * 10)}%`;
    if (statBarHp) statBarHp.style.width = Math.min(100, (atkLvl / 10) * 100) + '%';
    // SP 바 (사용한 SP 기반)
    const statValMp = document.getElementById('stat-val-mp');
    const statBarMp = document.getElementById('stat-bar-mp');
    if (statValMp) statValMp.textContent = spentSP;
    if (statBarMp) statBarMp.style.width = Math.min(100, (spentSP / Math.max(1, spentSP + sp)) * 100) + '%';

    // 영겁의 파편 업데이트
    if (hudShards) {
        hudShards.textContent = `✦ ${playerEternityShards || 0}`;
    }
    if (hudCores) {
        hudCores.textContent = `💎 ${playerCores || 0}`;
    }

    // --- Available Mine Time UI Update ---
    const mineTimeDisplay = document.getElementById('mine-time-display');
    if (mineTimeDisplay) {
        // Show after the feature is unlocked (Level 3)
        if (playerLevel >= 3) {
            mineTimeDisplay.style.display = 'block';
            let mins = Math.floor(playerMineTime / 60);
            let secs = playerMineTime % 60;
            mineTimeDisplay.textContent = `⏱️ ${mins}:${secs.toString().padStart(2, '0')}`;

            // Highlight button state based on entry requirements (30s)
            const btnMine = document.getElementById('btn-mine');
            if (btnMine) {
                if (playerMineTime < 30) {
                    btnMine.style.opacity = '0.5';
                    btnMine.style.cursor = 'not-allowed';
                    btnMine.title = "At least 30s required!";
                } else {
                    btnMine.style.opacity = '1';
                    btnMine.style.cursor = 'pointer';
                    btnMine.title = "Enter Core Mine";
                }
            }
        } else {
            mineTimeDisplay.style.display = 'none';
        }
    }
    updateObservatoryTowerHUD();
}

function updateSkillTreeTransform() {
    if (skillContent) skillContent.style.transform = `translate(${skillTreeX}px, ${skillTreeY}px) scale(${skillTreeScale})`;
    if (weaponSkillContent) weaponSkillContent.style.transform = `translate(${skillTreeX}px, ${skillTreeY}px) scale(${skillTreeScale})`;
}


/**
 * Loads balance data from monster_balance.json if it exists.
 * This overrides the hardcoded constants above.
 */
async function loadBalanceData() {
    // --- MONSTER BALANCE LOADING ---
    // JSON 파일이 존재하면 하드코딩된 기본값보다 우선 적용됩니다.
    try {
        console.log('[Balance] Fetching 03_monster_balance.json...');
        const response = await fetch('03_monster_balance.json?t=' + Date.now());
        if (!response.ok) throw new Error('monster_balance HTTP ' + response.status);
        const data = await response.json();
        console.log('[Balance] 03_monster_balance.json parsed OK. Keys:', Object.keys(data).join(', '));
        
        // Mark ready as soon as we have a valid response
        window._balanceReady = true;

        // 1. Sync Monster Stats
        if (data.monsterStats) {
            const statKeys = Object.keys(data.monsterStats);
            Object.keys(data.monsterStats).forEach(id => {
                if (MONSTER_STATS[id]) {
                    Object.assign(MONSTER_STATS[id], data.monsterStats[id]);
                } else {
                    MONSTER_STATS[id] = data.monsterStats[id];
                }
            });
            console.log(`[Balance] Monster stats synced: ${statKeys.length} types`);
        }

        // 2. Sync Wave Data
        if (data.waveData && Array.isArray(data.waveData)) {
            WAVE_DATA.length = 0;
            data.waveData.forEach(wd => {
                WAVE_DATA.push({
                    w: wd.wave,
                    interval: wd.interval * 1000,
                    isBoss: wd.isBoss,
                    rewards: wd.rewards,
                    pools: Object.entries(wd.monsters).map(([type, pct]) => ({ type, p: pct / 100 }))
                });
            });
            console.log(`[Balance] Wave data synced: ${WAVE_DATA.length} waves. Wave1 interval=${WAVE_DATA[0]?.interval}ms`);
        }

        // 3. Sync Box Config (방어적 처리)
        if (data.boxConfig) {
            if (data.boxConfig.default) {
                Object.assign(SPECIAL_BOX_CONFIG.default, data.boxConfig.default);
            }
            if (data.boxConfig.waveOverrides) {
                for (let wNum in data.boxConfig.waveOverrides) {
                    SPECIAL_BOX_CONFIG.waveOverrides[wNum] = data.boxConfig.waveOverrides[wNum];
                }
            }
            
            if (data.waveData) {
                data.waveData.forEach(wd => {
                    if (wd.rewards && (wd.rewards.boxChance || wd.rewards.boxInterval || wd.rewards.boxWeights)) {
                        if (!SPECIAL_BOX_CONFIG.waveOverrides[wd.wave]) {
                            SPECIAL_BOX_CONFIG.waveOverrides[wd.wave] = {};
                        }
                        const ov = SPECIAL_BOX_CONFIG.waveOverrides[wd.wave];
                        if (wd.rewards.boxChance) ov.spawnChance = wd.rewards.boxChance;
                        if (wd.rewards.boxInterval) ov.spawnInterval = wd.rewards.boxInterval * SPECIAL_BOX_CONFIG.default.spawnInterval;
                        if (wd.rewards.boxWeights) ov.weights = wd.rewards.boxWeights;
                    }
                });
            }
        }

        // 4. Sync Planet Data
        if (data.planets) {
            PLANET_DATA = data.planets;
            console.log('[Balance] Planets loaded:', Object.keys(PLANET_DATA).join(', '));
        }

        console.log('[Balance] ✅ Monster balance fully loaded.');
    } catch (err) {
        console.warn('[Balance] ❌ Failed to load 03_monster_balance.json:', err.message);
        // Ensure flag is set even on failure to avoid UI hang, although data might be stale
        window._balanceReady = true; 
    }

    // --- WEAPON & SHOP BALANCE LOADING ---
    try {
        const response = await fetch('03_weapon_balance.json?t=' + Date.now());
        const data = await response.json();
        
        if (data.shopItems) {
            shopConfig = data.shopItems;
            
            // 모든 상점 아이템의 기존 키 목록 (대소문자 무시 검색용)
            const existingKeys = Object.keys(SHOP_ITEMS);

            for (let jsonKey in data.shopItems) {
                // 대소문자 구분 없이 일치하는 기존 키 찾기
                let targetKey = existingKeys.find(k => k.toLowerCase() === jsonKey.toLowerCase()) || jsonKey;
                
                if (SHOP_ITEMS[targetKey]) {
                    // Merge individual fields, keeping functions intact
                    const jsonItem = data.shopItems[jsonKey];
                    for (let field in jsonItem) {
                        if (field === 'onApply') continue;
                        let val = jsonItem[field];
                        if (['basePrice', 'maxLevel', 'requiredLevel', 'multiplier'].includes(field)) {
                            val = Number(val) || 0;
                        }
                        SHOP_ITEMS[targetKey][field] = val;
                    }
                } else {
                    // New item from JSON that doesn't exist in hardcoded list
                    SHOP_ITEMS[jsonKey] = data.shopItems[jsonKey];
                }
            }
        }
        if (data.unlockConditions) {
            const existingUnlockKeys = Object.keys(UNLOCK_CONDITIONS);
            for (let jsonKey in data.unlockConditions) {
                let targetKey = existingUnlockKeys.find(k => k.toLowerCase() === jsonKey.toLowerCase()) || jsonKey;
                UNLOCK_CONDITIONS[targetKey] = data.unlockConditions[jsonKey];
            }
        }
        if (data.materials) {
            materialConfig = data.materials;
        }
        if (data.skills) {
            // Apply skill changes to DOM nodes (cost, max-level)
            Object.entries(data.skills).forEach(([id, skill]) => {
                const node = document.getElementById(`node-${id}`);
                if (node) {
                    if (skill.baseCost !== undefined) node.setAttribute('data-cost', skill.baseCost);
                    if (skill.maxLevel !== undefined) node.setAttribute('data-max-level', skill.maxLevel);
                    // Update name if needed
                    node.setAttribute('data-name', skill.name);
                }
            });
        }
        if (data.monsterDrops) {
            monsterDropConfig = data.monsterDrops;
        }
        console.log('[Balance] Weapon & Shop configuration loaded.');
    } catch (err) {
        console.warn('[Balance] Failed to load weapon_shop_balance.json:', err);
    }
}

function drawSkillConnections() {
    if (skillSvg) skillSvg.innerHTML = '';
    if (typeof weaponSkillSvg !== 'undefined' && weaponSkillSvg) weaponSkillSvg.innerHTML = '';

    document.querySelectorAll('.skill-node').forEach(node => {
        if (node.style.display === 'none') return; // 안보이는 노드는 선 안그림

        let reqId = node.getAttribute('data-req');
        const weaponType = node.getAttribute('data-weapon');
        if (weaponType && weaponType !== 'global' && weaponType !== equippedWeapon) return;

        if (reqId) {
            // [FIX] Gracefully handle cases where developer accidentally wrote data-req="node-..."
            if (reqId.startsWith('node-')) {
                reqId = reqId.substring(5);
            }

            let parent = null;
            if (node.parentElement) {
                parent = node.parentElement.querySelector(`.skill-node[data-id="${reqId}"]`);
            }
            if (!parent) {
                parent = document.getElementById(`node-${reqId}`);
            }

            // [FIX] Robust Parent Lookup:
            if (!parent || parent.style.display === 'none') {
                const visibleParent = Array.from(document.querySelectorAll('.skill-node')).find(p =>
                    p.getAttribute('data-id') === reqId && p.style.display !== 'none' && p.parentElement === node.parentElement
                );
                if (visibleParent) parent = visibleParent;
            }

            if (parent && parent.style.display !== 'none') {
                const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                line.setAttribute('x1', node.getAttribute('data-x'));
                line.setAttribute('y1', node.getAttribute('data-y'));
                line.setAttribute('x2', parent.getAttribute('data-x'));
                line.setAttribute('y2', parent.getAttribute('data-y'));

                let isReqMet = false;
                if (reqId === 'WeaponSocket' || reqId === 'Core') isReqMet = true; // 소켓 및 코어 선은 항상 활성화 가능
                else isReqMet = hasSkill(reqId);

                if (isReqMet) line.classList.add('active');
                
                const containerId = node.parentElement ? node.parentElement.id : null;
                if (containerId === 'weapon-skill-tree-content' && typeof weaponSkillSvg !== 'undefined' && weaponSkillSvg) {
                    weaponSkillSvg.appendChild(line);
                } else if (skillSvg) {
                    skillSvg.appendChild(line);
                }
            }
        }
    });
}

let PLANET_DATA = {};
let currentPlanet = localStorage.getItem('nodebuster_current_planet') || 'terra';

const WAVE_DATA = [
    { w: 1, interval: 3000, pools: [{ type: 'red_t1', p: 1.0 }] },
    { w: 2, interval: 3000, pools: [{ type: 'red_t1', p: 0.70 }, { type: 'tanker', p: 0.30 }] },
    { w: 3, interval: 3000, pools: [{ type: 'red_t1', p: 0.60 }, { type: 'tanker', p: 0.30 }, { type: 'golden_goblin', p: 0.02 }, { type: 'bomber1', p: 0.08 }] },
    { w: 4, interval: 3000, pools: [{ type: 'red_t1', p: 0.45 }, { type: 'red_t2', p: 0.20 }, { type: 'tanker', p: 0.30 }, { type: 'golden_goblin', p: 0.05 }] },
    { w: 5, interval: 3000, pools: [{ type: 'red_t1', p: 0.30 }, { type: 'red_t2', p: 0.40 }, { type: 'tanker', p: 0.20 }, { type: 'golden_goblin', p: 0.10 }] },
    { w: 6, interval: 2800, pools: [{ type: 'red_t2', p: 0.35 }, { type: 'red_t3', p: 0.20 }, { type: 'tanker', p: 0.15 }, { type: 'blinker', p: 0.10 }, { type: 'zigzagger', p: 0.10 }, { type: 'golden_goblin', p: 0.10 }] },
    { w: 7, interval: 2400, pools: [{ type: 'red_t2', p: 0.20 }, { type: 'red_t3', p: 0.30 }, { type: 'tanker', p: 0.10 }, { type: 'splitter', p: 0.10 }, { type: 'phantom', p: 0.10 }, { type: 'golden_goblin', p: 0.20 }] },
    { w: 8, interval: 2000, pools: [{ type: 'red_t2', p: 0.10 }, { type: 'red_t3', p: 0.40 }, { type: 'tanker', p: 0.10 }, { type: 'summoner', p: 0.10 }, { type: 'chameleon', p: 0.10 }, { type: 'magnetizer', p: 0.10 }, { type: 'golden_goblin', p: 0.10 }] },
    { w: 9, interval: 1700, pools: [{ type: 'red_t3', p: 0.45 }, { type: 'red_t4', p: 0.15 }, { type: 'tanker', p: 0.20 }, { type: 'bomber1', p: 0.05 }, { type: 'scavenger', p: 0.05 }, { type: 'golden_goblin', p: 0.10 }] },
    { w: 10, interval: 1400, pools: [{ type: 'red_t3', p: 0.30 }, { type: 'red_t4', p: 0.20 }, { type: 'tanker', p: 0.20 }, { type: 'golden_goblin', p: 0.30 }] },
    { w: 15, interval: 1000, pools: [{ type: 'red_t4', p: 0.40 }, { type: 'tanker', p: 0.20 }, { type: 'ghost_summoner', p: 0.10 }, { type: 'golden_goblin', p: 0.30 }] },
    { w: 20, interval: 800, pools: [{ type: 'red_t4', p: 0.50 }, { type: 'tanker', p: 0.20 }, { type: 'scavenger', p: 0.10 }, { type: 'golden_goblin', p: 0.20 }] },
];

// --- ENEMY SPAWNER FACTORY ---
function spawnAnomalyEnemy(type, x, y, angleToCenter, baseSpeed, poolConfig = null) {
    let hp = 1, maxHp = 1, radius = 35, speed = baseSpeed;
    let actualType = type;

    // Special Tiered Enemy Handling (Apply fallbacks as base)
    if (type.startsWith('red_t')) {
        actualType = 'red';
        let t = parseInt(type.replace('red_t', ''));
        if (t === 1) { hp = 1; maxHp = 1; radius = 35; }
        else if (t === 2) { hp = 2; maxHp = 2; radius = 38; speed = baseSpeed * 0.9; }
        else if (t === 3) { hp = 3; maxHp = 3; radius = 42; speed = baseSpeed * 0.8; }
        else if (t === 4) { hp = 4; maxHp = 4; radius = 46; speed = baseSpeed * 0.7; }
    }
    else if (type.startsWith('bomber')) actualType = 'bomber';
    else if (type.startsWith('incubator_t')) actualType = 'incubator';
    else if (type.startsWith('meteorite_')) actualType = type;
    else if (type === 'summon_minion') actualType = 'red';

    // --- New Centralized Stat Handling (JSON Overrides Base/Fallbacks) ---
    const stats = MONSTER_STATS[type];
    if (stats) {
        if (stats.hp !== undefined) hp = stats.hp;
        else if (poolConfig && poolConfig.hp !== undefined) hp = poolConfig.hp;

        if (stats.maxHp !== undefined) maxHp = stats.maxHp;
        else if (poolConfig && poolConfig.maxHp !== undefined) maxHp = poolConfig.maxHp;

        if (stats.radius !== undefined) radius = stats.radius;
        else if (poolConfig && poolConfig.radius !== undefined) radius = poolConfig.radius;

        if (stats.speed !== undefined) speed = stats.speed; 
        else if (stats.speedMult !== undefined) speed = baseSpeed * stats.speedMult;
    } else if (poolConfig) {
        // Fallback for Pool Config overrides if JSON stats don't exist
        hp = poolConfig.hp || hp;
        maxHp = poolConfig.maxHp || maxHp;
        radius = poolConfig.radius || radius;
    }


    let vx = Math.cos(angleToCenter) * speed;
    let vy = Math.sin(angleToCenter) * speed;

    // Special Box / Static Node Handling: These should not move
    if (BOX_THEMES[type] || type === 'box' || type === 'mineral_node') {
        vx = 0; vy = 0;
    }

    let enemy = {
        x: x, y: y,
        vx: vx,
        vy: vy,
        hp: hp,
        maxHp: maxHp,
        radius: radius,
        type: actualType,
        originalType: type,
        baseSpeed: speed,
        angleToCenter: angleToCenter,
        color: stats ? stats.color : undefined,
        outlineColor: stats ? stats.outlineColor : undefined,
        label: stats ? stats.label : undefined
    };

    // Anomaly specific state variables initialization
    if (actualType === 'blinker') enemy.blinkTimer = performance.now() + 2000 + Math.random() * 1000;
    if (actualType === 'tanker' && currentMode !== 'mine') enemy.hasShield = true;
    if (actualType === 'summoner') { enemy.summonTimer = performance.now() + 3000; enemy.orbitAngle = angleToCenter; }
    if (actualType === 'ghost_summoner') {
        enemy.summonTimer = performance.now() + 3000;
        enemy.orbitAngle = angleToCenter;
        enemy.orbitRadius = 450;
        enemy.ownedGhosts = []; // Track its minions
    }
    if (actualType === 'shadow_ghost') {
        enemy.isGhost = true;
    }
    if (actualType === 'zigzagger') { enemy.zigzagBaseAngle = angleToCenter; enemy.zigzagTime = 0; }
    if (actualType === 'parasite') { enemy.targetFound = false; enemy.targetEnemy = null; }
    if (actualType === 'phantom') { enemy.phantomTimer = performance.now(); enemy.isPhantom = true; }
    if (actualType === 'magnetizer') enemy.magnetRadius = 250;

    // Node Variants Initialization
    if (type === 'purple_t1') enemy.hasShield = true;
    if (type === 'green_t1') { enemy.regenRate = 0.25; enemy.lastRegen = 0; }
    if (type === 'yellow_t1') { enemy.isDashing = false; }
    if (actualType === 'bomber') {
        enemy.bomberStartTime = performance.now();
        enemy.bomberDuration = 7000; // 7s fuse
        enemy.isTrembling = false;
        enemy.vxOriginal = enemy.vx;
        enemy.vyOriginal = enemy.vy;
        let bMatch = type.match(/^bomber(\d+)$/);
        enemy.bomberLevel = bMatch ? parseInt(bMatch[1]) : 1;
    }
    if (actualType === 'incubator') {
        enemy.incubateStartTime = performance.now();
        enemy.incubateDuration = 10000; // 10 seconds fixed
        enemy.isTrembling = false;
        enemy.vxOriginal = enemy.vx;
        enemy.vyOriginal = enemy.vy;
    }
    if (actualType.startsWith('meteorite_')) {
        enemy.rotation = Math.random() * Math.PI * 2;
        enemy.rotationSpeed = (Math.random() < 0.5 ? 1 : -1) * (0.2 + Math.random() * 0.5); // slow rotation
        enemy.gapAngle = Math.PI / 9; // 20 degrees gap
        enemy.triggerCooldown = 0; // Next allowed trigger time
    }
    if (actualType === 'mineral_node') {
        enemy.lastMinedHp = hp; // Track damage taken to trigger spawns
        enemy.hitFlash = 0;
    }
    if (actualType === 'scavenger') {
        enemy.scavengerTier = Math.max(0, Math.min(18, wave - 3));
        enemy.scavengerStacks = 0;
        enemy.color = '#8b6914';
        enemy.outlineColor = '#eecc44';
    }

    // Special Box Lifetime Initialization
    if (BOX_THEMES[type]) {
        enemy.spawnTime = performance.now();
        enemy.lifetime = 5000; // 5 seconds
    }

    enemies.push(enemy);
}

// --- Text Particles Helper ---
function spawnFloat(text, x, y, color = '#ffd700', size = 18) {
    if (typeof particles === 'undefined' || !particles) return;
    particles.push({
        x: x, y: y - 10,
        vx: 0, vy: -80,
        life: 1.2, size: size,
        color: color,
        type: 'goldtext',
        text: text
    });
}
function createFloatingText(text, x, y, color, size) {
    spawnFloat(text, x, y, color, size);
}



// Tower Setup with Shop Upgrades
function createTower() {
    let hpLvl = getSkillLevel('HPUp');

    // Apply Shop Upgrade: Titanium Hull (+20 Max HP per level)
    let shopHpBonus = (shopUpgrades.maxHpUp || 0) * 20;

    let obsHpBonus = (currentMode === 'observatory') ? getObsHpBonus() : 0;
    targetMaxHp = 10 + (hpLvl * 50) + shopHpBonus + obsHpBonus;

    tower = {
        x: canvas.width / 2,
        y: canvas.height / 2,
        radius: 15,
        hp: targetMaxHp,
        maxHp: targetMaxHp,
        fireTimer: 0,
        maxFireTimer: getFireRate(),
        pulse: 1.0,
        energy: 0,
        regenTimer: 0, // For Nanobot Swarm
        autoWeaponSlots: [null, null], // New
        pulseFireTimer: 0, // New
        hitFlash: 0 // Visual hit effect
    };

    updateAutoWeaponHUD();

    if (WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].onEquip) {
        WEAPONS[equippedWeapon].onEquip();
    }
}

function getCurrentWaveConfig() {
    // Mine Mode Specific Endless Scaling
    if (currentMode === 'mine') {
        const lvCfg = MINE_LEVELS[selectedMineLevel] || MINE_LEVELS[1];
        // Accelerate in last 60 seconds
        let currentInterval = mineTimeLeft < 60
            ? Math.max(1000, lvCfg.spawnInterval - 800)
            : lvCfg.spawnInterval;

        const pools = [
            {
                type: 'mine_guardian', p: lvCfg.guardianProb,
                hp: 1, maxHp: Math.round(3 * lvCfg.guardianHpMult),
                radius: 40, speedMult: lvCfg.guardianSpeedMult
            },
            {
                type: 'mineral_node', p: lvCfg.nodeProb,
                hp: 10, maxHp: 10, radius: 60,
                lastMinedHp: 10
            }
        ];
        // Add special enemy if unlocked
        if (lvCfg.specialEnemy) {
            pools.push({ ...lvCfg.specialEnemy });
        }
        return { w: selectedMineLevel, interval: currentInterval, pools };
    }

    let best = WAVE_DATA[0];
    for (let d of WAVE_DATA) {
        if (wave >= d.w) best = d;
    }
    return best;
}

// --- GAME LOGIC ---
let gameState = 'lobby';
let score = 0;
let wave = 1;
let lastTime = 0;
let nextSpawnTime = 0;
let killsInWave = 0;
let maxKillsInWave = 10; // 웨이브 클리어 요구 킬 수 (밸런싱용 변수)
let spawnInterval = 5000;
let towerDangerPenalty = 0;
let tower = {
    x: 0,
    y: 0,
    radius: 30,
    hp: 100,
    maxHp: 100,
    shield: 0,
    maxShield: 0,
    shieldRegenLock: 0,
    pulse: 1.0,
    fireTimer: 0,
    maxFireTimer: 800,
    regenTimer: 0,
    autoWeaponSlots: [null, null], // Added missing slots
    xp: 0,
    maxXp: 50,
    level: 1,
    isRepairing: false,
    repairTimer: 0,
    repairDuration: 0,
    repairLockHp: 0
};
try {
    const savedTowerState = JSON.parse(localStorage.getItem('nodebuster_obs_tower_state') || '{}');
    tower.xp = Math.max(0, parseInt(savedTowerState.xp) || 0);
    tower.level = Math.max(1, parseInt(savedTowerState.level) || 1);
    tower.maxXp = Math.max(1, parseInt(savedTowerState.maxXp) || getObservatoryTowerRequiredXP(tower.level));
} catch (e) {
    tower.xp = 0;
    tower.level = 1;
    tower.maxXp = getObservatoryTowerRequiredXP(1);
}
let ultimateCharge = 0;
let ultimateReady = false;
let cameraShakeTime = 0;
let cameraShakeIntensity = 0;
function triggerCameraShake(durationMs, intensity) {
    cameraShakeTime = durationMs;
    cameraShakeIntensity = intensity;
}

let bullets = [];
let particles = [];
let dropItems = []; // 마우스로 비벼서 먹는 골드/XP 드랍 아이템
let customWalls = [];
let portals = [];
let isAttackMode = false;
let observatoryTarget = null; // Track target for observatory mode
let observatoryLogs = []; // System logs for observatory mode

// --- Dimensional Observatory Upgrade System ---
const OBS_UPGRADES_CONFIG = {
    'pivotSpeed': { name: '추적 모터 강화', icon: '⚙️', desc: '타겟 전환 속도가 증가합니다.', basePrice: 5, multiplier: 2.0, maxLevel: 10 },
    'fireRate': { name: '공급 장치 과부하', icon: '🔋', desc: '자동 사격 속도가 증가합니다.', basePrice: 10, multiplier: 2.2, maxLevel: 5 },
    'fragmentLuck': { name: '차원 스캐너', icon: '📡', desc: '차원 파편 획득 확률이 증가합니다.', basePrice: 15, multiplier: 2.5, maxLevel: 5 },
    'autoRepair': { name: '나노 수리봇', icon: '🛠️', desc: '지속적으로 체력을 회복합니다.', basePrice: 20, multiplier: 3.0, maxLevel: 5 }
};

let observatoryUpgrades = JSON.parse(localStorage.getItem('nodebuster_obs_upgrades')) || {
    pivotSpeed: 0,
    fireRate: 0,
    fragmentLuck: 0,
    autoRepair: 0
};

// --- Dimensional Observatory Tower Skills/Stats System ---
const OBS_TOWER_SKILLS_DATA = [
    { id: 'T_HP', name: '강화 장갑', icon: '🛡️', desc: '타워의 최대 체력을 대폭 증가시킵니다. (+50 HP)', cost: 10, maxLevel: 5 },
    { id: 'T_ATK', name: '코어 출력 증폭', icon: '🔥', desc: '모든 무기의 데미지가 증가합니다. (+15%)', cost: 15, maxLevel: 5 },
    { id: 'T_SPEED', name: '탄환 가속', icon: '🚀', desc: '탄환의 비행 속도가 증가합니다. (+20%)', cost: 12, maxLevel: 5 },
    { id: 'T_CRIT', name: '정밀 보정', icon: '🎯', desc: '치명타 확률이 증가합니다. (+5%)', cost: 20, maxLevel: 5 },
    { id: 'T_FIRE', name: '연사 최적화', icon: '⚡', desc: '공격 속도가 증가합니다. (+10%)', cost: 18, maxLevel: 5 },
    { id: 'T_REGEN', name: '자가 복구 장치', icon: '🛠️', desc: '피해를 입지 않을 때 체력을 빠르게 회복합니다.', cost: 25, maxLevel: 3 }
];

let obsTowerSkills = JSON.parse(localStorage.getItem('nodebuster_obs_tower_skills')) || {
    T_HP: 0, T_ATK: 0, T_SPEED: 0, T_CRIT: 0, T_REGEN: 0, T_FIRE: 0
};

// --- Observatory Weapon Enhancement State ---
let obsWeaponLevels = JSON.parse(localStorage.getItem('nodebuster_obs_weapon_levels') || '{}');
let obsWeaponGrades = JSON.parse(localStorage.getItem('nodebuster_obs_weapon_grades') || '{}');
let obsWeaponSockets = JSON.parse(localStorage.getItem('nodebuster_obs_weapon_sockets') || '{}');

const OBS_GRADE_ORDER = ['D', 'C', 'B', 'A'];
const OBS_GRADE_EVOLUTION_COST = { C: 10, B: 25, A: 50 };
const OBS_GRADE_B_BRANCHES = {
    arcNode: [
        { id: 'stormArc', name: '스톰 아크', desc: '연쇄 횟수 4회, 연쇄 반경 +30%, 피해 감쇠 -15%로 완화. 물량 특화.' },
        { id: 'focusArc', name: '포커스 아크', desc: '연쇄 제거. 단일 대상에 3타 즉발 연속 타격. 마지막 타격 2배 피해. 단일 특화.' }
    ]
};
const OBS_SOCKET_NODES = [
    { id: 'elasticEnergy',   name: '탄성 에너지',   desc: '발사 간격 -10%',                               cost: 5,  effect: { fireIntervalMult: 0.9 } },
    { id: 'precisionAim',    name: '정밀 조준',     desc: '사거리 +60',                                   cost: 5,  effect: { rangeBonus: 60 } },
    { id: 'chargeCircuit',   name: '충전 회로',     desc: '치명타 확률 +5%',                               cost: 8,  effect: { critBonus: 0.05 } },
    { id: 'overvoltage',     name: '과전압',        desc: '공격력 +12%',                                  cost: 8,  effect: { atkMult: 1.12 } },
    { id: 'chainAmplifier',  name: '연쇄 증폭기',   desc: '연쇄 반경 +40 (아크 노드 전용 효율 2배)',          cost: 10, effect: { chainRadius: 40 } },
    { id: 'energyAbsorb',    name: '에너지 흡수',   desc: '적 처치 시 타워 HP 1 회복',                       cost: 10, effect: { lifeSteal: 1 } },
    { id: 'resonanceWave',   name: '공진 파동',     desc: '감전 상태 적에게 주는 피해 +20%',                  cost: 12, effect: { slowedDmgBonus: 0.2 } },
    { id: 'emergencyPower',  name: '비상 전원',     desc: '타워 HP 30% 이하 시 발사 간격 -20%',               cost: 15, effect: { lowHpFireMult: 0.8 } }
];

function formatTowerItemStatLine(stats) {
    const labels = {
        repairTimeReduce: 'Repair -',
        shieldHpAdd: 'Shield +',
        shieldRegen: 'Shield Regen +',
        maxHpAdd: 'HP +',
        regenAdd: 'Regen +',
        rangeMult: 'Range +',
        damageMult: 'Damage +',
        attackSpeedMult: 'Fire +',
        goldMult: 'Gold +'
    };
    return Object.entries(stats || {})
        .map(([key, value]) => {
            const label = labels[key] || key;
            if (key === 'repairTimeReduce' || key === 'rangeMult' || key === 'damageMult' || key === 'attackSpeedMult' || key === 'goldMult') {
                return `${label}${Math.round(value * 100)}%`;
            }
            return `${label}${Number(value).toFixed(0)}`;
        })
        .join(' / ');
}

function getObsWeaponLevel(weaponId) {
    return obsWeaponLevels[weaponId] || 1;
}

function getObsWeaponGrade(weaponId) {
    return obsWeaponGrades[weaponId] || 'D';
}

function getObsWeaponBranch(weaponId) {
    return obsWeaponGrades[weaponId + '_branch'] || null;
}

function getObsWeaponSocketList(weaponId) {
    return obsWeaponSockets[weaponId] || [];
}

function getObsWeaponSocketEffect(weaponId) {
    const sockets = getObsWeaponSocketList(weaponId);
    const eff = { fireIntervalMult: 1, rangeBonus: 0, critBonus: 0, atkMult: 1, chainRadius: 0, lifeSteal: 0, slowedDmgBonus: 0, lowHpFireMult: 1 };
    sockets.forEach(nodeId => {
        const node = OBS_SOCKET_NODES.find(n => n.id === nodeId);
        if (!node) return;
        const e = node.effect;
        if (e.fireIntervalMult) eff.fireIntervalMult *= e.fireIntervalMult;
        if (e.rangeBonus)       eff.rangeBonus += e.rangeBonus;
        if (e.critBonus)        eff.critBonus += e.critBonus;
        if (e.atkMult)          eff.atkMult *= e.atkMult;
        if (e.chainRadius)      eff.chainRadius += e.chainRadius;
        if (e.lifeSteal)        eff.lifeSteal += e.lifeSteal;
        if (e.slowedDmgBonus)   eff.slowedDmgBonus += e.slowedDmgBonus;
        if (e.lowHpFireMult)    eff.lowHpFireMult = Math.min(eff.lowHpFireMult, e.lowHpFireMult);
    });
    return eff;
}

function getObsWeaponLevelAtkMult(weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    return Math.pow(1.05, lv - 1);
}

function getObsWeaponLevelFireMult(weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    if (lv < 6) return 1;
    return Math.pow(0.98, lv - 5);
}

function getObsWeaponLevelCritBonus(weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    if (lv < 11) return 0;
    return (lv - 10) * 0.01;
}

function getObsWeaponLevelRangeBonus(weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    if (lv < 16) return 0;
    return (lv - 15) * 5;
}

function getObsWeaponLevelUpCost(weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    if (lv >= 20) return null;
    return Math.round(200 * lv * Math.pow(1.3, lv - 1));
}

function saveObsEnhancement() {
    localStorage.setItem('nodebuster_obs_weapon_levels', JSON.stringify(obsWeaponLevels));
    localStorage.setItem('nodebuster_obs_weapon_grades', JSON.stringify(obsWeaponGrades));
    localStorage.setItem('nodebuster_obs_weapon_sockets', JSON.stringify(obsWeaponSockets));
}

function refreshCurrencyDisplays() {
    updateGoldHUD();
    const shopGold = document.getElementById('shop-gold-display');
    if (shopGold) shopGold.textContent = playerGold;
    if (obsShardCountLabel) obsShardCountLabel.textContent = `✦ ${playerEternityShards}`;
    const coreEl = document.getElementById('core-count');
    if (coreEl) coreEl.textContent = playerCores;
}

let obsEquippedWeapon = localStorage.getItem('nodebuster_obs_weapon') || 'coreRayMk1';
if (!OBSERVATORY_COMPATIBLE_WEAPONS.includes(obsEquippedWeapon)) {
    obsEquippedWeapon = 'coreRayMk1';
    localStorage.setItem('nodebuster_obs_weapon', obsEquippedWeapon);
}

function getActiveTowerWeaponId() {
    if (currentMode === 'observatory') return obsEquippedWeapon;
    return isDimensionMode ? equippedDimensionWeapon : equippedWeapon;
}

// --- DOM for Observatory Upgrades (Restored) ---
const btnObsItems = document.getElementById('btn-obs-items');
const obsUpgradePanel = document.getElementById('obs-upgrade-panel');
const btnCloseObsUpgrades = document.getElementById('btn-close-obs-upgrades');
const obsUpgradeList = document.getElementById('obs-upgrade-list');
const obsShardCountLabel = document.getElementById('obs-shard-count');

if (btnObsItems) btnObsItems.addEventListener('click', () => {
    const willOpen = obsUpgradePanel.classList.contains('hidden');
    obsUpgradePanel.classList.toggle('hidden');
    if (willOpen) renderObsUpgrades();
});

if (btnCloseObsUpgrades) btnCloseObsUpgrades.addEventListener('click', () => {
    obsUpgradePanel.classList.add('hidden');
});

// --- 스킬트리 효과 합산 헬퍼 ---
function getSkillTreeEffect(type) {
    let total = 0;
    const skills = SKILL_TREE_DATA['global'] || [];
    for (const s of skills) {
        if (s.effect && s.effect.type === type) {
            total += getSkillLevel(s.id) * s.effect.value;
        }
    }
    return total;
}

// --- Stat Multipliers for Observatory ---
function getObsAtkMult() {
    if (currentMode !== 'observatory') return 1.0;
    const level = obsTowerSkills.T_ATK || 0;
    return 1.0 + (level * 0.15) + getSkillTreeEffect('atkMult');
}

function getObsSpeedMult() {
    if (currentMode !== 'observatory') return 1.0;
    const level = obsTowerSkills.T_SPEED || 0;
    return 1.0 + (level * 0.1); // +10% per level
}

function getObsFireMult() {
    if (currentMode !== 'observatory') return 1.0;
    const level = obsTowerSkills.T_FIRE || 0;
    // Reduces fire interval by 10% per level
    return Math.pow(0.9, level);
}

function getObsHpBonus() {
    if (currentMode !== 'observatory') return 0;
    const level = obsTowerSkills.T_HP || 0;
    return level * 50;
}

function checkObsCrit() {
    if (currentMode !== 'observatory') return { isCrit: false, mult: 1.0 };
    const level = obsTowerSkills.T_CRIT || 0;
    const chance = (level * 0.05) + getSkillTreeEffect('critBonus');
    if (Math.random() < chance) {
        return { isCrit: true, mult: 2.0 }; // 2x damage
    }
    return { isCrit: false, mult: 1.0 };
}
const btnObsTowerInfo = document.getElementById('btn-obs-tower-info');
const obsTowerPanel = document.getElementById('obs-tower-panel');
const btnCloseObsTower = document.getElementById('btn-close-obs-tower');
const obsTowerTabContent = document.getElementById('obs-tower-tab-content');
const obsTabs = document.querySelectorAll('.obs-tab');

let currentObsTab = 'status';

if (btnObsTowerInfo) btnObsTowerInfo.addEventListener('click', () => {
    const willOpen = obsTowerPanel.classList.contains('hidden');
    obsTowerPanel.classList.toggle('hidden');
    if (willOpen) renderObsTowerTab(currentObsTab);
});

if (btnCloseObsTower) btnCloseObsTower.addEventListener('click', () => {
    obsTowerPanel.classList.add('hidden');
});

if (obsTabs) obsTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        obsTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentObsTab = tab.dataset.tab;
        renderObsTowerTab(currentObsTab);
    });
});

function renderObsTowerTab(tab) {
    if (!obsTowerTabContent) return;
    obsTowerTabContent.innerHTML = '';
    
    if (tab === 'status') {
        const statsHtml = `
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:15px;">
                <div style="background:rgba(255,255,255,0.05); padding:15px; border-radius:8px;">
                    <div style="color:#aaa; font-size:0.7rem; margin-bottom:5px;">MAX HP</div>
                    <div style="color:#00ffff; font-size:1.2rem; font-weight:bold;">${tower.maxHp}</div>
                </div>
                <div style="background:rgba(255,255,255,0.05); padding:15px; border-radius:8px;">
                    <div style="color:#aaa; font-size:0.7rem; margin-bottom:5px;">SHIELD</div>
                    <div style="color:#66ddff; font-size:1.2rem; font-weight:bold;">${Math.ceil(tower.shield || 0)} / ${tower.maxShield || 0}</div>
                </div>
                <div style="background:rgba(255,255,255,0.05); padding:15px; border-radius:8px;">
                    <div style="color:#aaa; font-size:0.7rem; margin-bottom:5px;">CURRENT WEAPON</div>
                    <div style="color:#ffd700; font-size:0.9rem; font-weight:bold;">${WEAPONS[obsEquippedWeapon]?.name || 'N/A'}</div>
                </div>
                <div style="background:rgba(255,255,255,0.05); padding:15px; border-radius:8px;">
                    <div style="color:#aaa; font-size:0.7rem; margin-bottom:5px;">FIRE RATE</div>
                    <div style="color:#00ffff; font-size:1.2rem; font-weight:bold;">${(1000 / getObservatoryWeaponFireInterval(obsEquippedWeapon)).toFixed(2)} /s</div>
                </div>
                <div style="background:rgba(255,255,255,0.05); padding:15px; border-radius:8px;">
                    <div style="color:#aaa; font-size:0.7rem; margin-bottom:5px;">TOWER LEVEL</div>
                    <div style="color:#00ffff; font-size:1.2rem; font-weight:bold;">LV.${tower.level}</div>
                </div>
                <div style="background:rgba(255,255,255,0.05); padding:15px; border-radius:8px;">
                    <div style="color:#aaa; font-size:0.7rem; margin-bottom:5px;">REPAIR TIME</div>
                    <div style="color:#ffcc66; font-size:1.2rem; font-weight:bold;">${getObservatoryRepairDuration().toFixed(1)}s</div>
                </div>
                <div style="background:rgba(255,255,255,0.05); padding:15px; border-radius:8px;">
                    <div style="color:#aaa; font-size:0.7rem; margin-bottom:5px;">SYSTEM STATE</div>
                    <div style="color:${tower.isRepairing ? '#ff9966' : '#8dffcc'}; font-size:0.95rem; font-weight:bold;">${tower.isRepairing ? 'REPAIRING' : 'ONLINE'}</div>
                </div>
            </div>
            <div style="margin-top:15px; background:rgba(255,255,255,0.05); padding:15px; border-radius:8px;">
                <div style="display:flex; justify-content:space-between; gap:10px; margin-bottom:8px;">
                    <span style="color:#aaa; font-size:0.7rem;">TOWER XP</span>
                    <span style="color:#bdfdff; font-size:0.75rem;">${tower.xp} / ${tower.maxXp}</span>
                </div>
                <div style="height:10px; border:1px solid rgba(0,255,255,0.25); background:rgba(3,12,20,0.9);">
                    <div style="height:100%; width:${Math.min(100, (tower.xp / Math.max(1, tower.maxXp)) * 100)}%; background:linear-gradient(90deg, #00c8ff, #00ffe1); box-shadow:0 0 12px rgba(0,255,255,0.45);"></div>
                </div>
            </div>
            <div style="margin-top:20px; color:#666; font-size:0.75rem; font-style:italic;">
                * Stats are modified by global skills and observatory-specific upgrades.
            </div>
        `;
        obsTowerTabContent.innerHTML = statsHtml;
        
    } else if (tab === 'inventory') {
        const invWrapper = document.createElement('div');
        invWrapper.style.padding = '10px';

        // --- 1. Equipped Slots ---
        const slotsTitle = document.createElement('div');
        slotsTitle.className = 'inventory-section-title';
        slotsTitle.textContent = '장착 중인 컴포넌트';
        invWrapper.appendChild(slotsTitle);

        const slotsContainer = document.createElement('div');
        slotsContainer.className = 'obs-tower-slots';
        
        TOWER_ITEM_SLOTS.forEach(slotType => {
            const slotBox = document.createElement('div');
            const equippedItem = equippedTowerItems[slotType];
            slotBox.className = `tower-slot-box ${equippedItem ? 'equipped' : ''}`;
            
            const label = document.createElement('div');
            label.className = 'tower-slot-label';
            label.textContent = slotType.toUpperCase();
            slotBox.appendChild(label);

            if (equippedItem) {
                const gradeInfo = TOWER_ITEM_GRADES[equippedItem.grade] || TOWER_ITEM_GRADES.normal;
                slotBox.innerHTML += `
                    <div style="font-size:1.5rem;">⚙️</div>
                    <div style="font-size:0.7rem; font-weight:bold; color:${gradeInfo.color};">${equippedItem.name}</div>
                    <div style="font-size:0.55rem; color:#aaa; margin-top:3px;">(클릭하여 해제)</div>
                `;
                slotBox.addEventListener('click', () => {
                    equippedTowerItems[slotType] = null;
                    saveProgress();
                    updateTowerStats(); // Recalculate stats
                    renderObsTowerTab('inventory');
                });
            } else {
                slotBox.innerHTML += `<div style="font-size:0.6rem; color:#555;">비어 있음</div>`;
            }
            slotsContainer.appendChild(slotBox);
        });
        invWrapper.appendChild(slotsContainer);

        // --- 2. Tower Inventory ---
        const invTitle = document.createElement('div');
        invTitle.className = 'inventory-section-title';
        invTitle.textContent = '타워 인벤토리';
        invWrapper.appendChild(invTitle);

        const invGrid = document.createElement('div');
        invGrid.className = 'obs-inv-grid';
        
        towerInventory.forEach((item, idx) => {
            const itemEl = document.createElement('div');
            const isEquipped = Object.values(equippedTowerItems).some(eq => eq && eq.id === item.id);
            if (isEquipped) return; // Don't show equipped items in inventory grid

            const gradeInfo = TOWER_ITEM_GRADES[item.grade] || TOWER_ITEM_GRADES.normal;
            itemEl.className = 'obs-inv-item';
            itemEl.innerHTML = `
                <div style="font-size:1.5rem; margin-bottom:8px;">📦</div>
                <div style="font-size:0.7rem; font-weight:bold; color:${gradeInfo.color};">${item.name}</div>
                <div style="font-size:0.6rem; color:#888; margin-top:5px;">${item.slot.toUpperCase()}</div>
                <div style="font-size:0.55rem; color:#7fb8c9; margin-top:6px;">${formatTowerItemStatLine(item.stats)}</div>
            `;
            itemEl.addEventListener('click', () => {
                equippedTowerItems[item.slot] = item;
                saveProgress();
                updateTowerStats(); // Recalculate stats
                renderObsTowerTab('inventory');
            });
            invGrid.appendChild(itemEl);
        });
        invWrapper.appendChild(invGrid);

        // --- 3. Weapon Selection (Legacy/Existing) ---
        const weaponTitle = document.createElement('div');
        weaponTitle.className = 'inventory-section-title';
        weaponTitle.style.marginTop = '20px';
        weaponTitle.textContent = '무기 시스템';
        invWrapper.appendChild(weaponTitle);

        const weaponGrid = document.createElement('div');
        weaponGrid.className = 'obs-inv-grid';
        
        OBSERVATORY_COMPATIBLE_WEAPONS.forEach(weaponId => {
            if (!WEAPONS[weaponId]) return;
            const item = document.createElement('div');
            const isEquipped = obsEquippedWeapon === weaponId;
            item.className = `obs-inv-item ${isEquipped ? 'equipped' : ''}`;
            item.innerHTML = `
                <div style="font-size:1.5rem; margin-bottom:8px;">📡</div>
                <div style="font-size:0.75rem; font-weight:bold; color:${isEquipped ? '#ffd700' : '#00ffff'};">${WEAPONS[weaponId].name}</div>
                <div style="font-size:0.58rem; color:#8ffcff; margin-top:4px;">OBS COMPATIBLE</div>
                ${isEquipped ? '<div style="font-size:0.6rem; color:#ffd700; margin-top:5px;">EQUIPPED</div>' : ''}
            `;
            item.addEventListener('click', () => {
                obsEquippedWeapon = weaponId;
                localStorage.setItem('nodebuster_obs_weapon', weaponId);
                if (WEAPONS[weaponId] && WEAPONS[weaponId].onEquip) WEAPONS[weaponId].onEquip();
                renderObsTowerTab('inventory');
                addObservatoryLog(`WEAPON SWAPPED: ${WEAPONS[weaponId].name}`);
            });
            weaponGrid.appendChild(item);
        });
        invWrapper.appendChild(weaponGrid);
        
        obsTowerTabContent.appendChild(invWrapper);
        
    } else if (tab === 'skills') {
        obsShardCountLabel.textContent = `✦ ${playerEternityShards}`; // Update shard count display
        
        OBS_TOWER_SKILLS_DATA.forEach(skill => {
            const curLvl = obsTowerSkills[skill.id] || 0;
            const isMax = curLvl >= skill.maxLevel;
            const price = skill.cost + (curLvl * 10);
            const canBuy = !isMax && playerEternityShards >= price;
            
            const card = document.createElement('div');
            card.className = 'obs-skill-card';
            card.innerHTML = `
                <div style="flex:1;">
                    <div style="display:flex; align-items:center; gap:8px;">
                        <span style="font-size:1.2rem;">${skill.icon}</span>
                        <span style="color:#00ffff; font-weight:bold; font-size:0.9rem;">${skill.name}</span>
                        <span style="font-size:0.7rem; color:#aaa;">Lv.${curLvl}/${skill.maxLevel}</span>
                    </div>
                    <div style="font-size:0.7rem; color:#888; margin-top:5px;">${skill.desc}</div>
                </div>
                <button class="neon-button ${canBuy ? 'active' : 'disabled'}" 
                    style="padding:6px 12px; font-size:0.75rem; border-color:${canBuy ? '#00ffff' : '#444'}; color:${canBuy ? '#00ffff' : '#666'};"
                    ${canBuy ? '' : 'disabled'}>
                    ${isMax ? 'MAX' : `UP (✦ ${price})`}
                </button>
            `;
            
            if (canBuy) {
                card.querySelector('button').addEventListener('click', () => {
                    playerEternityShards -= price;
                    obsTowerSkills[skill.id]++;
                    localStorage.setItem('nodebuster_shards', playerEternityShards);
                    localStorage.setItem('nodebuster_obs_tower_skills', JSON.stringify(obsTowerSkills));
                    
                    // Apply immediate effect for HP upgrade
                    if (skill.id === 'T_HP') {
                        tower.maxHp += 50;
                        tower.hp += 50;
                    }
                    
                    updateHUD();
                    renderObsTowerTab('skills');
                    addObservatoryLog(`SKILL ENHANCED: ${skill.name} LV.${obsTowerSkills[skill.id]}`);
                });
            }
            obsTowerTabContent.appendChild(card);
        });
    } else if (tab === 'enhance') {
        renderObsEnhanceTab(obsTowerTabContent);
    }
}

function renderObsEnhanceTab(container) {
    container.innerHTML = '';
    const weaponId = obsEquippedWeapon;
    const weapon = WEAPONS[weaponId];
    if (!weapon || !weapon.isObservatoryCompatible) {
        container.innerHTML = '<div style="color:#aaa;padding:20px;text-align:center;">관측소 호환 무기를 장착하세요.</div>';
        return;
    }
    const subTabBar = document.createElement('div');
    subTabBar.style.cssText = 'display:flex;gap:6px;margin-bottom:14px;';
    const subTabs = ['level', 'grade', 'socket'];
    const subTabLabels = { level: 'Lv강화', grade: '등급진화', socket: '소켓' };
    let currentSubTab = 'level';
    const subContent = document.createElement('div');
    function renderSubContent() {
        subContent.innerHTML = '';
        if (currentSubTab === 'level')  renderLevelTab(subContent, weaponId);
        if (currentSubTab === 'grade')  renderGradeTab(subContent, weaponId);
        if (currentSubTab === 'socket') renderSocketTab(subContent, weaponId);
    }
    subTabs.forEach(t => {
        const btn = document.createElement('button');
        btn.textContent = subTabLabels[t];
        btn.style.cssText = `flex:1;padding:6px;background:${t==='level'?'#1a3a5a':'rgba(255,255,255,0.05)'};color:#00ffff;border:1px solid rgba(0,255,255,0.3);border-radius:4px;cursor:pointer;font-size:0.75rem;`;
        btn.addEventListener('click', () => {
            currentSubTab = t;
            subTabBar.querySelectorAll('button').forEach((b, i) => {
                b.style.background = subTabs[i] === t ? '#1a3a5a' : 'rgba(255,255,255,0.05)';
            });
            renderSubContent();
        });
        subTabBar.appendChild(btn);
    });
    container.appendChild(subTabBar);
    container.appendChild(subContent);
    renderSubContent();
}

function renderLevelTab(container, weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    const cost = getObsWeaponLevelUpCost(weaponId);
    const isMax = lv >= 20;
    const canAfford = cost !== null && playerGold >= cost;
    const atkBonus = Math.round((getObsWeaponLevelAtkMult(weaponId) - 1) * 100);
    const fireBonus = Math.round((1 - getObsWeaponLevelFireMult(weaponId)) * 100);
    const critBonus = Math.round(getObsWeaponLevelCritBonus(weaponId) * 100);
    const rangeBonus = getObsWeaponLevelRangeBonus(weaponId);
    const milestones = [5, 10, 15, 20];
    const milestoneDesc = { 5: '전용 패시브 해금', 10: '등급 진화 해금', 15: '소켓 슬롯 +1', 20: '전 스탯 +15%' };
    container.innerHTML = `
        <div style="background:rgba(0,255,255,0.05);border:1px solid rgba(0,255,255,0.2);border-radius:8px;padding:14px;margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="color:#00ffff;font-weight:bold;">레벨 강화</span>
                <span style="color:#ffd700;font-size:1.1rem;font-weight:bold;">Lv. ${lv} / 20</span>
            </div>
            <div style="margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:0.72rem;color:#aaa;">
                <div>공격력: <span style="color:#8ffcff;">+${atkBonus}%</span></div>
                <div>발사간격: <span style="color:#8ffcff;">${fireBonus > 0 ? '-'+fireBonus+'%' : '없음'}</span></div>
                <div>치명타: <span style="color:#8ffcff;">${critBonus > 0 ? '+'+critBonus+'%' : '없음'}</span></div>
                <div>사거리: <span style="color:#8ffcff;">${rangeBonus > 0 ? '+'+rangeBonus : '없음'}</span></div>
            </div>
        </div>
        <div style="text-align:center;margin-bottom:12px;">
            ${isMax
                ? '<div style="color:#ffd700;font-size:0.9rem;padding:12px;">✦ 최대 레벨 달성</div>'
                : `<div style="color:#aaa;font-size:0.75rem;margin-bottom:8px;">다음 강화: <span style="color:#ffd700;">💰 ${cost?.toLocaleString()} G</span></div>
                   <button id="btn-obs-level-up" style="padding:10px 28px;background:${canAfford?'#1a4a2a':'rgba(255,255,255,0.05)'};color:${canAfford?'#00ff88':'#666'};border:1px solid ${canAfford?'rgba(0,255,136,0.5)':'rgba(255,255,255,0.1)'};border-radius:6px;cursor:${canAfford?'pointer':'default'};font-size:0.9rem;">강화하기</button>`
            }
        </div>
        ${milestones.map(m => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;margin-top:4px;background:rgba(255,255,255,0.03);border-radius:4px;border-left:3px solid ${lv>=m?'#ffd700':'#333'};">
                <span style="font-size:0.7rem;color:${lv>=m?'#ffd700':'#666'};">Lv.${m}</span>
                <span style="font-size:0.68rem;color:${lv>=m?'#aaa':'#444'};">${milestoneDesc[m]}</span>
            </div>
        `).join('')}
    `;
    const btnUp = container.querySelector('#btn-obs-level-up');
    if (btnUp && canAfford) {
        btnUp.addEventListener('click', () => {
            playerGold -= cost;
            refreshCurrencyDisplays();
            obsWeaponLevels[weaponId] = lv + 1;
            saveObsEnhancement();
            addObservatoryLog(`${WEAPONS[weaponId].name} Lv.${lv+1} 강화`);
            renderLevelTab(container, weaponId);
        });
    }
}

function renderGradeTab(container, weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    const grade = getObsWeaponGrade(weaponId);
    const branch = getObsWeaponBranch(weaponId);
    const gradeIdx = OBS_GRADE_ORDER.indexOf(grade);
    const nextGrade = OBS_GRADE_ORDER[gradeIdx + 1] || null;
    const unlocked = lv >= 10;
    const cost = nextGrade ? OBS_GRADE_EVOLUTION_COST[nextGrade] : null;
    const canAfford = cost !== null && playerEternityShards >= cost;
    const gradeColors = { D: '#aaa', C: '#00ffcc', B: '#bf7fff', A: '#ffd700' };
    const gradeDescs = {
        C: '감전 지속 1.0초 / 치명타 시 연쇄에도 치명타 전파',
        B: '⚠️ 영구 분기 선택 — 변경 불가',
        A: branch === 'stormArc' ? '감전 적 사망 시 소형 방전 / 감전 1.5초' : '3타 후 과부하 타격 (3배 피해)'
    };
    container.innerHTML = `
        <div style="text-align:center;padding:10px;">
            <div style="font-size:2rem;color:${gradeColors[grade]};font-weight:bold;">[${grade}]</div>
            ${branch ? `<div style="font-size:0.72rem;color:#bf7fff;margin-top:4px;">분기: ${OBS_GRADE_B_BRANCHES[weaponId]?.find(b=>b.id===branch)?.name||branch}</div>` : ''}
        </div>
        ${!unlocked ? '<div style="color:#888;text-align:center;font-size:0.75rem;padding:12px;">등급 진화는 Lv.10 이상 필요합니다.</div>' : ''}
        ${unlocked && !nextGrade ? '<div style="color:#ffd700;text-align:center;padding:12px;">✦ 최고 등급 달성</div>' : ''}
        ${unlocked && nextGrade ? `
            <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(191,127,255,0.3);border-radius:8px;padding:12px;margin-top:10px;">
                <div style="color:#bf7fff;font-size:0.8rem;font-weight:bold;margin-bottom:6px;">다음: [${nextGrade}]</div>
                <div style="font-size:0.7rem;color:#aaa;margin-bottom:10px;">${gradeDescs[nextGrade]||''}</div>
                <div style="text-align:center;">
                    <div style="color:#aaa;font-size:0.72rem;margin-bottom:8px;">✦ ${cost} 파편</div>
                    <button id="btn-obs-grade-up" style="padding:9px 24px;background:${canAfford?'#2a1a4a':'rgba(255,255,255,0.05)'};color:${canAfford?'#bf7fff':'#666'};border:1px solid ${canAfford?'rgba(191,127,255,0.5)':'rgba(255,255,255,0.1)'};border-radius:6px;cursor:${canAfford?'pointer':'default'};font-size:0.85rem;">
                        ${nextGrade==='B'&&!branch?'분기 선택 후 진화':'등급 진화'}
                    </button>
                </div>
            </div>
        ` : ''}
    `;
    const btnGrade = container.querySelector('#btn-obs-grade-up');
    if (btnGrade && unlocked && canAfford && nextGrade) {
        btnGrade.addEventListener('click', () => {
            if (nextGrade === 'B' && !branch) {
                showBranchModal(weaponId, () => renderGradeTab(container, weaponId));
                return;
            }
            playerEternityShards -= cost;
            refreshCurrencyDisplays();
            obsWeaponGrades[weaponId] = nextGrade;
            saveObsEnhancement();
            addObservatoryLog(`${WEAPONS[weaponId].name} [${nextGrade}] 진화`);
            renderGradeTab(container, weaponId);
        });
    }
}

function showBranchModal(weaponId, onClose) {
    const branches = OBS_GRADE_B_BRANCHES[weaponId];
    if (!branches) return;
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.8);z-index:9999;display:flex;align-items:center;justify-content:center;';
    overlay.innerHTML = `
        <div style="background:#0a1a2a;border:2px solid rgba(191,127,255,0.6);border-radius:12px;padding:24px;max-width:420px;width:90%;font-family:monospace;">
            <div style="color:#bf7fff;font-size:1rem;font-weight:bold;margin-bottom:6px;">⚠️ 영구 분기 선택</div>
            <div style="color:#888;font-size:0.72rem;margin-bottom:16px;">선택 후 변경할 수 없습니다.</div>
            ${branches.map(b=>`
                <div class="branch-option" data-id="${b.id}" style="background:rgba(255,255,255,0.04);border:1px solid rgba(191,127,255,0.25);border-radius:8px;padding:12px;margin-bottom:10px;cursor:pointer;">
                    <div style="color:#bf7fff;font-weight:bold;font-size:0.85rem;margin-bottom:5px;">${b.name}</div>
                    <div style="color:#aaa;font-size:0.7rem;">${b.desc}</div>
                </div>
            `).join('')}
            <button id="btn-branch-cancel" style="margin-top:10px;width:100%;padding:8px;background:rgba(255,255,255,0.05);color:#888;border:1px solid rgba(255,255,255,0.15);border-radius:6px;cursor:pointer;font-size:0.8rem;">취소</button>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelectorAll('.branch-option').forEach(el => {
        el.addEventListener('click', () => {
            const branchId = el.dataset.id;
            const c = OBS_GRADE_EVOLUTION_COST['B'];
            playerEternityShards -= c;
            refreshCurrencyDisplays();
            obsWeaponGrades[weaponId] = 'B';
            obsWeaponGrades[weaponId + '_branch'] = branchId;
            saveObsEnhancement();
            addObservatoryLog(`분기: ${branches.find(b=>b.id===branchId)?.name}`);
            document.body.removeChild(overlay);
            onClose();
        });
    });
    overlay.querySelector('#btn-branch-cancel').addEventListener('click', () => {
        document.body.removeChild(overlay);
    });
}

function renderSocketTab(container, weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    const maxSlots = lv >= 15 ? 3 : 2;
    const equipped = getObsWeaponSocketList(weaponId);
    container.innerHTML = '';
    const slotSection = document.createElement('div');
    slotSection.style.cssText = 'display:flex;gap:8px;margin-bottom:14px;justify-content:center;';
    for (let i = 0; i < 3; i++) {
        const slot = document.createElement('div');
        const isLocked = i >= maxSlots;
        const nodeId = equipped[i] || null;
        const node = OBS_SOCKET_NODES.find(n => n.id === nodeId);
        slot.style.cssText = `width:80px;height:80px;border:2px solid ${isLocked?'#333':nodeId?'rgba(191,127,255,0.6)':'rgba(0,255,255,0.3)'};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:${isLocked?'rgba(0,0,0,0.2)':nodeId?'rgba(60,0,80,0.4)':'rgba(0,0,0,0.2)'};cursor:${!isLocked&&nodeId?'pointer':'default'};`;
        if (isLocked) {
            slot.innerHTML = '<div style="color:#444;font-size:0.65rem;text-align:center;">잠금<br>Lv.15</div>';
        } else if (node) {
            slot.innerHTML = `<div style="color:#bf7fff;font-size:0.65rem;font-weight:bold;text-align:center;padding:4px;">${node.name}</div><div style="font-size:0.55rem;color:#888;margin-top:2px;">클릭 해제(🔷3)</div>`;
            slot.addEventListener('click', () => {
                if (playerCores < 3) return;
                playerCores -= 3;
                refreshCurrencyDisplays();
                const newEq = [...equipped]; newEq.splice(i, 1);
                obsWeaponSockets[weaponId] = newEq;
                saveObsEnhancement();
                addObservatoryLog(`소켓 제거: ${node.name}`);
                renderSocketTab(container, weaponId);
            });
        } else {
            slot.innerHTML = '<div style="color:#444;font-size:0.65rem;">빈 슬롯</div>';
        }
        slotSection.appendChild(slot);
    }
    container.appendChild(slotSection);
    const title = document.createElement('div');
    title.style.cssText = 'color:#aaa;font-size:0.7rem;margin-bottom:8px;';
    title.textContent = '소켓 노드 — 클릭하여 장착';
    container.appendChild(title);
    OBS_SOCKET_NODES.forEach(node => {
        const isEquipped = equipped.includes(node.id);
        const isFull = equipped.length >= maxSlots;
        const canEquip = !isEquipped && !isFull && playerCores >= node.cost;
        const row = document.createElement('div');
        row.style.cssText = `display:flex;justify-content:space-between;align-items:center;padding:8px 10px;margin-bottom:6px;background:${isEquipped?'rgba(60,0,80,0.4)':'rgba(255,255,255,0.03)'};border:1px solid ${isEquipped?'rgba(191,127,255,0.4)':'rgba(255,255,255,0.08)'};border-radius:6px;`;
        row.innerHTML = `
            <div style="flex:1;">
                <div style="color:${isEquipped?'#bf7fff':'#ccc'};font-size:0.75rem;font-weight:bold;">${node.name}</div>
                <div style="color:#888;font-size:0.65rem;margin-top:2px;">${node.desc}</div>
            </div>
            <div style="margin-left:10px;">
                ${isEquipped
                    ? `<button class="sock-remove" data-id="${node.id}" style="padding:4px 10px;font-size:0.65rem;background:rgba(255,0,0,0.1);color:${playerCores>=3?'#ff8888':'#555'};border:1px solid ${playerCores>=3?'rgba(255,100,100,0.4)':'rgba(255,255,255,0.1)'};border-radius:4px;cursor:${playerCores>=3?'pointer':'default'};">제거(🔷3)</button>`
                    : `<button class="sock-equip" data-id="${node.id}" style="padding:4px 10px;font-size:0.65rem;background:${canEquip?'rgba(0,80,40,0.4)':'rgba(255,255,255,0.03)'};color:${canEquip?'#00ff88':'#555'};border:1px solid ${canEquip?'rgba(0,255,136,0.3)':'rgba(255,255,255,0.08)'};border-radius:4px;cursor:${canEquip?'pointer':'default'};">장착(🔷${node.cost})</button>`
                }
            </div>
        `;
        container.appendChild(row);
    });
    container.querySelectorAll('.sock-equip').forEach(btn => {
        btn.addEventListener('click', () => {
            const nodeId = btn.dataset.id;
            const node = OBS_SOCKET_NODES.find(n => n.id === nodeId);
            const cur = getObsWeaponSocketList(weaponId);
            if (cur.length >= maxSlots || cur.includes(nodeId) || playerCores < node.cost) return;
            playerCores -= node.cost;
            refreshCurrencyDisplays();
            obsWeaponSockets[weaponId] = [...cur, nodeId];
            saveObsEnhancement();
            addObservatoryLog(`소켓 장착: ${node.name}`);
            renderSocketTab(container, weaponId);
        });
    });
    container.querySelectorAll('.sock-remove').forEach(btn => {
        btn.addEventListener('click', () => {
            const nodeId = btn.dataset.id;
            if (playerCores < 3) return;
            playerCores -= 3;
            refreshCurrencyDisplays();
            const cur = getObsWeaponSocketList(weaponId);
            obsWeaponSockets[weaponId] = cur.filter(id => id !== nodeId);
            saveObsEnhancement();
            addObservatoryLog(`소켓 제거: ${OBS_SOCKET_NODES.find(n=>n.id===nodeId)?.name}`);
            renderSocketTab(container, weaponId);
        });
    });
}

function renderObsUpgrades() {
    if (!obsUpgradeList) return;
    obsUpgradeList.innerHTML = '';
    
    obsShardCountLabel.textContent = `✦ ${playerEternityShards}`;

    for (const [id, cfg] of Object.entries(OBS_UPGRADES_CONFIG)) {
        const curLevel = observatoryUpgrades[id] || 0;
        const isMax = curLevel >= cfg.maxLevel;
        const price = Math.floor(cfg.basePrice * Math.pow(cfg.multiplier, curLevel));
        
        const item = document.createElement('div');
        item.className = 'obs-upgrade-item';
        item.style.cssText = `
            background: rgba(204,102,255,0.05);
            border: 1px solid rgba(204,102,255,0.2);
            border-radius: 6px;
            padding: 10px;
            display: flex;
            flex-direction: column;
            gap: 5px;
        `;
        
        const canBuy = !isMax && playerEternityShards >= price;
        
        item.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="color:#cc66ff; font-weight:bold; font-size:0.9rem;">${cfg.icon} ${cfg.name}</span>
                <span style="font-size:0.75rem; color:#aaa;">Lv.${curLevel}/${cfg.maxLevel}</span>
            </div>
            <div style="font-size:0.7rem; color:#888; line-height:1.2;">${cfg.desc}</div>
            <button class="neon-button ${canBuy ? 'active' : 'disabled'}" 
                style="margin-top:5px; padding:4px; font-size:0.7rem; border-color:${canBuy ? '#cc66ff' : '#444'}; color:${canBuy ? '#cc66ff' : '#666'};"
                ${canBuy ? '' : 'disabled'}>
                ${isMax ? 'MAX' : `구매 (✦ ${price})`}
            </button>
        `;
        
        const btn = item.querySelector('button');
        if (canBuy) {
            btn.addEventListener('click', () => buyObsUpgrade(id, price));
        }
        
        obsUpgradeList.appendChild(item);
    }
}

function buyObsUpgrade(id, price) {
    if (playerEternityShards < price) return;
    
    playerEternityShards -= price;
    observatoryUpgrades[id]++;
    localStorage.setItem('nodebuster_shards', playerEternityShards);
    localStorage.setItem('nodebuster_obs_upgrades', JSON.stringify(observatoryUpgrades));
    
    updateHUD();
    renderObsUpgrades();
    addObservatoryLog(`UPGRADED: ${OBS_UPGRADES_CONFIG[id].name} LV.${observatoryUpgrades[id]}`);

    // Feedback effect
    particles.push({ 
        x: virtualWidth/2, y: virtualHeight/2, 
        vx: 0, vy: -50, life: 1.0, size: 20, 
        color: '#cc66ff', type: 'goldtext', text: 'DIMENSION ENHANCED!' 
    });
}

function addObservatoryLog(text) {
    observatoryLogs.unshift({ text, life: 3.0 });
    if (observatoryLogs.length > 5) observatoryLogs.pop();
}

function findNearestEnemy() {
    let nearest = null;
    let minDist = Infinity;
    enemies.forEach(e => {
        if (e.dead) return;
        let d = Math.hypot(e.x - tower.x, e.y - tower.y);
        if (d < minDist) {
            minDist = d;
            nearest = e;
        }
    });
    return nearest;
}


window.addEventListener('keydown', e => {
    if (gameState === 'playing') {
        const placeWall = (type, color) => {
            if (!hasSkill(type)) return;
            if (customWalls.length >= 5) customWalls.shift();
            customWalls.push({ x: gameMouseX - 50, y: gameMouseY - 10, width: 100, height: 20, type: type, color: color });
        };
        if (e.key === '5') placeWall('AmpWall', '#00ffff');
        else if (e.key === '6') placeWall('RefractWall', '#ff00ff');
        else if (e.key === '7') placeWall('SludgeWall', '#00ff00');
        else if (e.key === '1' && !isManualWeaponInputDisabled()) isAttackMode = !isAttackMode;
    }
});

window.addEventListener('mousedown', e => {
    if (gameState === 'playing' && !isManualWeaponInputDisabled() && ultimateReady && e.button === 0) {
        // Prevent normal charge if ultimate is fired
        isCharging = false;
        for (let i = 0; i < 10; i++) {
            let angle = (Math.PI * 2 / 10) * i;
            bullets.push({ attackPower: 1 + getSkillLevel('BulletAP'), x: tower.x, y: tower.y, vx: Math.cos(angle) * 800, vy: Math.sin(angle) * 800, radius: 15 });
        }
        ultimateCharge = 0; ultimateReady = false;
    }
});

// --- STATE RESET UTILITY ---
function resetDynamicState() {
    isCharging = false;
    currentChargeRatio = 0;
    chargeStartTime = 0;
    boostTimer = 0;
    alarmTimer = 0;
    towerSatellites = [];
    bullets = [];
    enemies = [];
    particles = [];
    dropItems = [];
    customWalls = [];
    portals = [];
    ultimateCharge = 0;
    ultimateReady = false;
    cameraShakeTime = 0;
    cameraShakeIntensity = 0;
    killsInWave = 0;
    towerDangerPenalty = 0;


    // Reset Camera/Map Scaling
    gameScale = 1.0;
    targetScale = 1.0;
    virtualWidth = baseWidth;
    virtualHeight = baseHeight;
    if (mapBoundary) {
        mapBoundary.isActive = false;
        mapBoundary.hp = mapBoundary.maxHp;
    }

    // Reset tower-specific timers and temporary flags
    if (tower) {
        tower.pulse = 1.0;
        tower.regenTimer = 0;
        tower.bowDelayedShot = null;
        tower.quickBowDelayedShot = null;
    }

    // Reset internal state for all weapons (recoil, charge flags, ammo, etc.)
    for (let key in WEAPONS) {
        if (WEAPONS[key].onEquip) {
            WEAPONS[key].onEquip();
        }
    }

    // Reset canvas transform in case of pending shake (positioning is CSS / #game-viewport)
    canvas.style.transform = '';
}

function startGame(mode = 'normal') {
    // Ensure balance data is loaded before starting game
    if (!window._balanceReady) {
        console.log('[Game] Waiting for balance data to load...');
        loadBalanceData().then(() => {
            console.log('[Game] Balance data loaded, starting game...');
            startGame(mode);
        });
        return;
    }

    currentMode = mode;
    isTestMode = (mode === 'test'); // test 맵 전용(마우스 클릭 즉사 기능 활성화)
    if (startPanel) startPanel.classList.add('hidden');
    if (hud) hud.classList.add('hidden');
    if (gameOverPanel) gameOverPanel.classList.add('hidden');
    if (waveClearPanel) waveClearPanel.classList.add('hidden');
    if (ingameHud) ingameHud.classList.remove('hidden');
    updateGoldHUD(); // 골드 HUD 즉시 표시

    // Ensure mode-specific HUDs are hidden first
    if (mineHud) mineHud.classList.add('hidden');
    const bossHud = document.getElementById('boss-hud');
    if (bossHud) bossHud.classList.add('hidden');

    // Reset wave reward trackers
    waveGoldGain = 0;
    waveXPGain = 0;

    // Mode specific UI overrides
    // First: always restore all normal-mode HUD elements
    // document.getElementById('score-text').style.display = ''; // HUD Removed
    document.getElementById('gold-text').style.display = '';
    document.getElementById('ingame-level-panel').style.display = '';
    document.getElementById('gauges-hud').style.display = '';
    document.getElementById('obs-tower-xp-hud').style.display = 'none';
    document.getElementById('obs-tower-xp-hud').classList.add('hidden');
    document.getElementById('wave-gauge-wrapper').style.display = 'flex';
    document.getElementById('danger-gauge-wrapper').style.display = 'flex';
    document.getElementById('wave-gauge').style.display = 'flex';
    document.getElementById('danger-gauge').style.display = 'flex';

    if (currentMode === 'test') {
        waveText.textContent = `WAVE: TEST MAP (2x Size)`;
        document.getElementById('wave-gauge').style.display = 'none'; // hide wave progression in test
    }
    if (currentMode === 'mine') {
        waveText.textContent = '';
        // 광산 모드 전용 HUD 숨기기 (기존 맵 요소)
        // document.getElementById('score-text').style.display = 'none'; // HUD Removed
        document.getElementById('gold-text').style.display = 'none';
        document.getElementById('ingame-level-panel').style.display = 'none';
        document.getElementById('gauges-hud').style.display = 'none';
        document.getElementById('obs-tower-xp-hud').style.display = 'none';
        document.getElementById('obs-tower-xp-hud').classList.add('hidden');
        // Show and reset mine HUD
        mineHud.classList.remove('hidden');
        mineTimeLeft = MINE_DURATION;
        mineGold = 0; mineShards = 0; mineNodeCount = 0;
        if (mineCountdownEl) mineCountdownEl.textContent = '0:30';
        if (mineGoldEl) mineGoldEl.textContent = '0';
        if (mineShardsEl) mineShardsEl.textContent = '0';
        if (mineNodesEl) mineNodesEl.textContent = '0';
    } else if (currentMode === 'observatory') {
        waveText.textContent = `DIMENSIONAL OBSERVATORY`;
        document.getElementById('wave-gauge-wrapper').style.display = 'none';
        document.getElementById('danger-gauge-wrapper').style.display = 'none';
        document.getElementById('wave-gauge').style.display = 'none';
        document.getElementById('danger-gauge').style.display = 'none';
        document.getElementById('obs-tower-xp-hud').style.display = 'block';
        document.getElementById('obs-tower-xp-hud').classList.remove('hidden');
        wave = 1;
        // Toggle Observatory Specific UI
        if (btnObsItems) btnObsItems.classList.remove('hidden');
        if (btnObsTowerInfo) btnObsTowerInfo.classList.remove('hidden');
        gameScale = 0.8;
        targetScale = 0.8;
        updateObservatoryTowerHUD();
    } else {
        document.getElementById('obs-tower-xp-hud').classList.add('hidden');
        if (btnObsItems) btnObsItems.classList.add('hidden');
        if (btnObsTowerInfo) btnObsTowerInfo.classList.add('hidden');
        if (obsUpgradePanel) obsUpgradePanel.classList.add('hidden');
        if (obsTowerPanel) obsTowerPanel.classList.add('hidden');
        document.getElementById('wave-gauge').style.display = 'flex';
        // 일반 모드 시작일 때는 저장된 웨이브 정보를 로드
        wave = parseInt(localStorage.getItem('nodebuster_saved_wave')) || 1;
        waveText.textContent = `Wave: ${wave}`;
    }

    resetDynamicState();
    if (currentMode !== 'normal') wave = 1; // 일반 모드가 아닐 경우 wave는 1 초기화 보장

    mineShakeTimer = 10.0; // Start with 10s until first shake

    updateGaugesUI(); // UI 강제 초기화 (빈 게이지 상태)

    // Mode Specific Setup
    if (currentMode === 'mine') {
        // Guarantee a core mineral node at the very start so the player can start extracting immediately
        setTimeout(() => {
            spawnAnomalyEnemy('mineral_node', tower.x, tower.y - 200, Math.PI / 2, 0);
        }, 500);
    }

    // scoreText.textContent = `Score: ${score}`; // HUD Removed
    updateGoldHUD();

    // Wave start updates manually since some modes override
    if (currentMode === 'normal') updateIngameLevelUI();
    if (currentMode === 'observatory') updateObservatoryTowerHUD();

    tower.x = canvas.width / 2; tower.y = canvas.height / 2;
    
    updateTowerStats(); // Initial stat calculation
    tower.hp = tower.maxHp; // Refill HP at start
    tower.shield = tower.maxShield;
    tower.shieldRegenLock = 0;
    tower.isRepairing = false;
    tower.repairTimer = 0;
    tower.repairDuration = 0;
    tower.repairLockHp = 0;
    tower.fireTimer = 0;
    lastTime = performance.now(); // dt 폭증 방지
    nextSpawnTime = lastTime;
    gameState = 'playing'; lastTime = performance.now();
    render(); // Clear any previous frame residue
}

function gameOver(reason) {
    gameState = 'gameOver';
    // 흔들림 즉시 초기화 — gameOver 이후 cameraShakeTime이 감소되지 않으므로 직접 0으로 설정
    cameraShakeTime = 0;
    cameraShakeIntensity = 0;
    canvas.style.transform = '';
    try { if (finalXpValEl) finalXpValEl.textContent = score; } catch (e) { }

    // Set panel text based on defeat reason
    const titleEl = document.getElementById('game-over-title');
    const subtitleEl = document.getElementById('game-over-subtitle');
    const isNodeDefeat = reason && reason.toLowerCase().includes('node');
    if (titleEl) titleEl.textContent = isNodeDefeat ? 'NODE BREACH DETECTED' : 'SESSION TERMINATED';
    if (subtitleEl) subtitleEl.textContent = isNodeDefeat
        ? 'status code 403: critical node saturation limit exceeded'
        : 'status code 401: health reached zero';

    if (waveClearPanel) waveClearPanel.classList.add('hidden');
    if (gameOverPanel) gameOverPanel.classList.remove('hidden');
    if (ingameHud) ingameHud.classList.add('hidden');
    closeGameInventory();
}

// ── Game Clear (Wave 10 boss defeated) ────────────────────────────
function showGameClear() {
    gameState = 'gameClear';

    // Hide HUDs
    if (waveClearPanel) waveClearPanel.classList.add('hidden');
    if (ingameHud) ingameHud.classList.add('hidden');
    closeGameInventory();
    const bossHud = document.getElementById('boss-hud');
    if (bossHud) bossHud.classList.add('hidden');

    // Bonus rewards for clearing wave 10
    const bonusXp = 100;
    const bonusGold = 1000;
    const bonusShards = 20;
    playerXP += bonusXp;
    playerGold += bonusGold;
    playerEternityShards += bonusShards;
    saveProgress();
    updateHUD();

    // Update panel reward text
    const xpEl = document.getElementById('clear-xp-val');
    const goldEl = document.getElementById('clear-gold-val');
    const shardsEl = document.getElementById('clear-shards-val');
    if (xpEl) xpEl.textContent = `+${bonusXp}`;
    if (goldEl) goldEl.textContent = `+${bonusGold}`;
    if (shardsEl) shardsEl.textContent = `+${bonusShards}`;

    // Show clear panel
    const clearPanel = document.getElementById('game-clear-panel');
    if (clearPanel) clearPanel.classList.remove('hidden');

    // Cinematic particles
    createMapMessage("MISSION COMPLETE");
    triggerCameraShake(1500, 10);
    for (let i = 0; i < 60; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.random() * 300;
        particles.push({
            x: tower.x + Math.cos(angle) * dist,
            y: tower.y + Math.sin(angle) * dist,
            vx: (Math.random() - 0.5) * 300,
            vy: (Math.random() - 0.5) * 300,
            life: 1.5, size: 8,
            color: ['#00ffaa', '#00ffff', '#ff00ff', '#ffd700'][Math.floor(Math.random() * 4)],
            type: 'sparkle'
        });
    }
}

// ── Mine Session End ─────────────────────────────────────────────
function endMineSession() {
    if (gameState !== 'playing' || currentMode !== 'mine') return;
    gameState = 'mineResult';

    ingameHud.classList.add('hidden');
    closeGameInventory();
    if (mineHud) mineHud.classList.add('hidden');

    const lvCfg = MINE_LEVELS[selectedMineLevel] || MINE_LEVELS[1];
    const earnedGold = Math.round(mineGold * lvCfg.goldMult);
    const earnedShards = Math.round(mineShards * lvCfg.shardMult);

    playerGold += earnedGold;
    qaTotalGold += earnedGold;
    playerEternityShards += earnedShards;
    localStorage.setItem('nodebuster_shards', playerEternityShards);

    // Mine XP
    const xpEarned = Math.round((mineNodeCount * 100 + earnedGold * 0.01) * lvCfg.mineXpMult);
    mineXP += xpEarned;
    localStorage.setItem('nodebuster_mine_xp', mineXP);

    // Level-up check
    let leveledUp = false;
    for (let lv = mineLevel + 1; lv <= 5; lv++) {
        if (mineXP >= MINE_XP_THRESHOLDS[lv]) { mineLevel = lv; leveledUp = true; } else break;
    }
    localStorage.setItem('nodebuster_mine_level', mineLevel);
    saveProgress();

    // Show result panel
    const resultPanel = document.getElementById('mine-result-panel');
    const rewardGoldEl = document.getElementById('mine-reward-gold');
    const rewardShardsEl = document.getElementById('mine-reward-shards');
    const rewardDescEl = document.getElementById('mine-result-desc');
    if (rewardGoldEl) rewardGoldEl.textContent = `+${earnedGold}`;
    if (rewardShardsEl) rewardShardsEl.textContent = `+${earnedShards}`;
    if (rewardDescEl) rewardDescEl.textContent = leveledUp
        ? `🎉 MINE LEVEL UP! Lv.${mineLevel} 달성!`
        : `노드 ${mineNodeCount}개 채굴 · Mine XP +${xpEarned}`;
    if (resultPanel) resultPanel.classList.remove('hidden');
}

// --- Facility Core Logic ---
function calculateOfflineFacilityIncome() {
    const now = Date.now();
    const elapsedSeconds = Math.floor((now - facilityLastSaveTime) / 1000);

    if (elapsedSeconds > 0) {
        let totalOfflineEarned = 0;
        let hpLossPerSec = 1; // Arbitrary 1 HP loss per second

        facilityState.sectors.forEach(sector => {
            if (sector.status === 'active') {
                // If the sector was active, calculate how much time it stayed active before being destroyed
                let timeActive = elapsedSeconds;
                if (sector.health - (hpLossPerSec * elapsedSeconds) <= 0) {
                    timeActive = sector.health / hpLossPerSec;
                    sector.health = 0;
                    sector.status = 'destroyed';
                } else {
                    sector.health -= hpLossPerSec * elapsedSeconds;
                }

                totalOfflineEarned += Math.floor(timeActive * sector.incomeRate);
            }
        });

        if (totalOfflineEarned > 0) {
            playerGold += totalOfflineEarned;
            qaTotalGold += totalOfflineEarned;
            console.log(`[Facility] Offline earnings: +${totalOfflineEarned} G`);
            // Optional: push notification or UI alert for offline earnings
        }
    }
    facilityLastSaveTime = now;
    saveProgress();
}

// Call once on startup
setTimeout(() => calculateOfflineFacilityIncome(), 1500);

function updateFacility(dt) {
    // Facility always ticks regardless of game state
    // (allows simulation to run in lobby / facility mode)

    // Save state check every 5 seconds
    if (Date.now() - facilityLastSaveTime > 5000) {
        facilityLastSaveTime = Date.now();
        saveProgress();
    }

    let goldEarnedThisFrame = 0;
    let uiNeedsUpdate = false;
    let simNeedsDOMUpdate = false;

    facilityState.sectors.forEach(sector => {
        // Initialize volatile combat state if missing
        if (!sector.enemies) sector.enemies = [];
        if (!sector.bullets) sector.bullets = [];
        if (sector.cooldown === undefined) sector.cooldown = 0;

        if (sector.status === 'active') {
            // Earn gold
            let incomeThisFrame = sector.incomeRate * dt;
            sector.fractionalGold = (sector.fractionalGold || 0) + incomeThisFrame;
            if (sector.fractionalGold >= 1) {
                let toAdd = Math.floor(sector.fractionalGold);
                playerGold += toAdd;
                qaTotalGold += toAdd;
                goldEarnedThisFrame += toAdd;
                sector.fractionalGold -= toAdd;
            }

            // SIMULATION LOGIC: Enemy Spawning with tiered rewards
            if (Math.random() < dt * 0.3) {
                let angle = Math.random() * Math.PI * 2;
                let mob = spawnRandomMob();
                sector.enemies.push({
                    id: Math.random().toString(36).substr(2, 9),
                    x: Math.cos(angle) * 80,
                    y: Math.sin(angle) * 35,
                    vx: -Math.cos(angle) * mob.speed,
                    vy: -Math.sin(angle) * mob.speed,
                    icon: mob.icon,
                    gold: mob.gold,
                    tier: mob.tier,
                    label: mob.label
                });
                simNeedsDOMUpdate = true;
            }

            // Move Enemies
            for (let i = sector.enemies.length - 1; i >= 0; i--) {
                let e = sector.enemies[i];
                e.x += e.vx * dt;
                e.y += e.vy * dt;

                // If reached center
                if (Math.hypot(e.x, e.y) < 10) {
                    sector.health -= 5; // Deal chunks of damage
                    sector.enemies.splice(i, 1);
                    simNeedsDOMUpdate = true;
                    uiNeedsUpdate = true;

                    // Turret shake visually
                    sector.hitFlash = 0.2;
                }
            }

            // Turret Firing Logic (Slow, heavy hit)
            if (sector.cooldown > 0) {
                sector.cooldown -= dt;
            } else if (sector.enemies.length > 0) {
                // Find nearest enemy
                let target = sector.enemies[0];
                let minDist = Math.hypot(target.x, target.y);
                for (let i = 1; i < sector.enemies.length; i++) {
                    let d = Math.hypot(sector.enemies[i].x, sector.enemies[i].y);
                    if (d < minDist) {
                        minDist = d;
                        target = sector.enemies[i];
                    }
                }

                // Fire!
                // Attack speed becomes slightly faster with levels: base 4.0s, -0.1s per level (limit to 1.0s)
                sector.cooldown = Math.max(1.0, 4.0 - (sector.level * 0.1));

                let angle = Math.atan2(target.y, target.x);
                sector.bullets.push({
                    attackPower: 1 + getSkillLevel('BulletAP'),
                    id: Math.random().toString(36).substr(2, 9),
                    x: 0, y: 0,
                    vx: Math.cos(angle) * 150,
                    vy: Math.sin(angle) * 150,
                    targetAngle: angle,
                    targetId: target.id
                });

                // Turret recoil visual
                sector.turretAngle = angle;
                sector.recoil = 0.2;
                simNeedsDOMUpdate = true;
            }

            // Move Bullets
            for (let i = sector.bullets.length - 1; i >= 0; i--) {
                let b = sector.bullets[i];
                b.x += b.vx * dt;
                b.y += b.vy * dt;

                let hitTargetIndex = sector.enemies.findIndex(e => e.id === b.targetId);
                let hitTarget = sector.enemies[hitTargetIndex];

                // Check if hit
                if (hitTarget && Math.hypot(b.x - hitTarget.x, b.y - hitTarget.y) < 10) {
                    // Grant gold reward from this specific monster kill!
                    let reward = hitTarget.gold || 1;
                    playerGold += reward;
                    qaTotalGold += reward;
                    goldEarnedThisFrame += reward;

                    // Destroy enemy
                    sector.enemies.splice(hitTargetIndex, 1);
                    sector.bullets.splice(i, 1);
                    simNeedsDOMUpdate = true;

                    // Trigger visual explosion in DOM
                    if (isFacilityMode) {
                        createVisualImpact(sector.id, hitTarget.x, hitTarget.y, hitTarget.gold, hitTarget.tier);
                    }
                } else if (Math.hypot(b.x, b.y) > 100) {
                    // Missed / out of bounds
                    sector.bullets.splice(i, 1);
                }
            }

            // Check destruction
            if (sector.health <= 0) {
                sector.health = 0;
                sector.status = 'destroyed';
                sector.enemies = []; // wipe
                sector.bullets = [];
                uiNeedsUpdate = true;
                simNeedsDOMUpdate = true;
            }

            // Decay visuals
            if (sector.hitFlash > 0) sector.hitFlash -= dt;
            if (sector.recoil > 0) sector.recoil -= dt;

            // Background ambient update
            if (isFacilityMode && Math.random() < 0.05) {
                uiNeedsUpdate = true; // refresh HP bars occasionally
            }
        }
    });

    if (goldEarnedThisFrame > 0 && isFacilityMode) {
        updateGoldHUD();
    }

    if (uiNeedsUpdate && isFacilityMode) {
        updateFacilityGridUI();
        if (facilityModalSectorId !== null && !facilityModal.classList.contains('hidden')) {
            openSectorModal(facilityModalSectorId); // Refresh modal stats
        }
    }

    // Smooth DOM animation updates (only 60fps translation, no innerHTML wipes)
    if (simNeedsDOMUpdate && isFacilityMode) {
        syncFacilitySimDOM();
    }
}

function syncFacilitySimDOM() {
    facilityState.sectors.forEach(sector => {
        const simContainer = document.getElementById(`sector-sim-${sector.id}`);
        if (!simContainer) return;

        // Update Turret
        const turretIcon = document.getElementById(`sector-turret-icon-${sector.id}`);
        if (turretIcon) {
            let trf = '';
            if (sector.recoil > 0) {
                trf += `scale(1.2) translateY(-2px) `;
            }
            if (sector.hitFlash > 0) {
                trf += `translate(${Math.random() * 4 - 2}px, ${Math.random() * 4 - 2}px) `;
                turretIcon.style.color = '#ff4455';
            } else {
                turretIcon.style.color = '';
            }
            turretIcon.style.transform = trf;
        }

        // We will sync DOM enemies and bullets using a simple object pool or direct matching
        // To avoid memory leaks, use ID matching.

        let existingTypes = ['enemy', 'bullet'];
        existingTypes.forEach(type => {
            let activeIds = new Set(sector[type + 's'] ? sector[type + 's'].map(e => e.id) : []);

            // Remove DOM elements not in active array
            let domNodes = simContainer.querySelectorAll(`.sim-${type}`);
            domNodes.forEach(node => {
                let id = node.getAttribute('data-id');
                if (!activeIds.has(id)) {
                    node.remove();
                }
            });

            // Update or Create DOM elements
            if (sector[type + 's']) {
                sector[type + 's'].forEach(ent => {
                    let node = simContainer.querySelector(`.sim-${type}[data-id="${ent.id}"]`);
                    if (!node) {
                        node = document.createElement('div');
                        node.className = `sim-${type}`;
                        node.setAttribute('data-id', ent.id);
                        if (type === 'enemy') {
                            node.innerHTML = ent.icon;
                        }
                        simContainer.appendChild(node);
                    }

                    if (type === 'bullet') {
                        // Rotation + Position
                        node.style.left = `calc(50% + ${ent.x}px)`;
                        node.style.top = `calc(50% + ${ent.y}px)`;
                        node.style.transform = `translate(-50%, -50%) rotate(${ent.targetAngle + Math.PI / 2}rad)`;
                    } else {
                        // Position only
                        node.style.left = `calc(50% + ${ent.x}px)`;
                        node.style.top = `calc(50% + ${ent.y}px)`;
                    }
                });
            }
        });
    });
}

// --- Monster Tiered Reward System ---
// 등급: COMMON(회색), UNCOMMON(초록), RARE(파랑), EPIC(보라), LEGENDARY(금)
const FACILITY_MOB_TABLE = [
    // COMMON: 40% 확률, 보상 1~5G, 빠름
    { tier: 'common', label: 'COMMON', weight: 40, gold: () => Math.ceil(Math.random() * 5), speed: 18, icons: ['🐛', '🐜', '🪲'] },
    // UNCOMMON: 30% 확률, 보상 6~15G
    { tier: 'uncommon', label: 'UNCOMMON', weight: 30, gold: () => 6 + Math.floor(Math.random() * 10), speed: 14, icons: ['👾', '🕷️', '🦂'] },
    // RARE: 18% 확률, 보상 16~35G
    { tier: 'rare', label: 'RARE', weight: 18, gold: () => 16 + Math.floor(Math.random() * 20), speed: 12, icons: ['🤖', '👺', '🐉'] },
    // EPIC: 9% 확률, 보상 36~70G
    { tier: 'epic', label: 'EPIC', weight: 9, gold: () => 36 + Math.floor(Math.random() * 35), speed: 10, icons: ['💀', '🦇', '🐲'] },
    // LEGENDARY: 3% 확률, 보상 71~100G - 잭팟!
    { tier: 'legendary', label: 'LEGENDARY', weight: 3, gold: () => 71 + Math.floor(Math.random() * 30), speed: 8, icons: ['🌟', '👑', '🔱'] },
];

const MOB_TIER_COLORS = {
    common: '#aaaaaa',
    uncommon: '#00ff88',
    rare: '#4499ff',
    epic: '#cc44ff',
    legendary: '#ffd700'
};

function spawnRandomMob() {
    // Weighted random
    let totalWeight = FACILITY_MOB_TABLE.reduce((s, m) => s + m.weight, 0);
    let roll = Math.random() * totalWeight;
    let cumulative = 0;
    let chosen = FACILITY_MOB_TABLE[0];
    for (let mob of FACILITY_MOB_TABLE) {
        cumulative += mob.weight;
        if (roll < cumulative) { chosen = mob; break; }
    }
    return {
        tier: chosen.tier,
        label: chosen.label,
        icon: chosen.icons[Math.floor(Math.random() * chosen.icons.length)],
        gold: chosen.gold(),
        speed: chosen.speed
    };
}

function createVisualImpact(sectorId, x, y, gold, tier) {
    const simContainer = document.getElementById(`sector-sim-${sectorId}`);
    if (!simContainer) return;

    const imp = document.createElement('div');
    imp.className = 'sim-impact';
    imp.innerHTML = '💥';
    imp.style.left = `calc(50% + ${x}px)`;
    imp.style.top = `calc(50% + ${y}px)`;
    simContainer.appendChild(imp);
    setTimeout(() => { if (simContainer.contains(imp)) imp.remove(); }, 400);

    // Gold reward popup
    if (gold > 0) {
        const color = MOB_TIER_COLORS[tier] || '#ffd700';
        const popup = document.createElement('div');
        popup.className = 'sim-gold-popup';
        popup.textContent = `+${gold}G`;
        popup.style.left = `calc(50% + ${x}px)`;
        popup.style.top = `calc(50% + ${y}px)`;
        popup.style.color = color;
        if (tier === 'legendary') {
            popup.style.fontSize = '16px';
            popup.style.fontWeight = 'bold';
            popup.style.textShadow = `0 0 8px ${color}`;
        }
        simContainer.appendChild(popup);
        setTimeout(() => { if (simContainer.contains(popup)) popup.remove(); }, 1200);

        // Jackpot effect for EPIC or LEGENDARY
        if (tier === 'epic' || tier === 'legendary') {
            showJackpotEffect(sectorId, gold, tier, color);
        }
    }
}

function showJackpotEffect(sectorId, gold, tier, color) {
    // Flash the sector card border
    const card = document.getElementById(`sector-card-${sectorId}`);
    if (card) {
        card.classList.add('jackpot-flash');
        card.style.setProperty('--jackpot-color', color);
        setTimeout(() => card.classList.remove('jackpot-flash'), 800);
    }

    // If LEGENDARY - full screen flash
    if (tier === 'legendary') {
        const flash = document.createElement('div');
        flash.id = 'jackpot-overlay';
        flash.innerHTML = `
            <div class="jackpot-inner">
                <div class="jackpot-stars">⭐⭐⭐</div>
                <div class="jackpot-text">JACKPOT!</div>
                <div class="jackpot-gold">+${gold} GOLD</div>
                <div class="jackpot-sub">LEGENDARY KILL</div>
            </div>
        `;
        document.body.appendChild(flash);
        setTimeout(() => { if (document.body.contains(flash)) flash.remove(); }, 1800);
    }
}

function findNearestEnemy(x, y, maxRange = 1000) {
    let closestDist = maxRange;
    let target = null;
    enemies.forEach(e => {
        if (!e.dead && !isPassiveEntity(e)) {
            let d = Math.hypot(e.x - x, e.y - y);
            if (d < closestDist) {
                closestDist = d;
                target = e;
            }
        }
    });
    return target;
}

function findChainTargets(origin, radius, count, exclude) {
    const result = [];
    const excluded = new Set(exclude);
    const candidates = enemies.filter(e =>
        !e.dead && !isPassiveEntity(e) && !excluded.has(e) &&
        Math.hypot(e.x - origin.x, e.y - origin.y) <= radius
    );
    candidates.sort((a, b) =>
        Math.hypot(a.x - origin.x, a.y - origin.y) -
        Math.hypot(b.x - origin.x, b.y - origin.y)
    );
    for (let i = 0; i < Math.min(count, candidates.length); i++) {
        result.push(candidates[i]);
        excluded.add(candidates[i]);
    }
    return result;
}

function applyArcNodeSlow(enemy) {
    if (!enemy || enemy.dead) return;
    const grade = getObsWeaponGrade('arcNode');
    const duration = (grade === 'C' || grade === 'B' || grade === 'A') ? 1.0 : 0.5;
    enemy.slowTimer = duration;
    enemy.slowFactor = 0.8;
}

function applyDamageToEnemy(enemy, dmg, opts) {
    if (!enemy || enemy.dead) return;
    const wasAlive = !enemy.dead;
    enemy.hp -= dmg;

    // ── 피격 모션 ───────────────────────────────────────────────
    if (wasAlive && dmg > 0) {
        enemy.hitFlash  = performance.now();   // 흰색 플래시
        enemy.hitScale  = 1.28;                // 순간 확대 → 수축
        // 피격 스파크 파티클
        const sparks = Math.min(5, 2 + Math.floor(dmg));
        for (let i = 0; i < sparks; i++) {
            const a = Math.random() * Math.PI * 2;
            const spd = 70 + Math.random() * 90;
            particles.push({
                x: enemy.x + Math.cos(a) * enemy.radius * 0.6,
                y: enemy.y + Math.sin(a) * enemy.radius * 0.6,
                vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
                life: 0.28 + Math.random() * 0.15,
                size: 2 + Math.random() * 2.5,
                color: '#ffffff',
                type: 'sparkle'
            });
        }
    }
    // ────────────────────────────────────────────────────────────

    if (enemy.hp <= 0 && wasAlive) {
        enemy.dead = true;
        // Grade A Storm Arc death discharge
        if (enemy._onDeathProc === 'arcDischarge') {
            enemies.forEach(nearby => {
                if (!nearby.dead && nearby !== enemy && Math.hypot(nearby.x - enemy.x, nearby.y - enemy.y) < 120) {
                    nearby.hp -= 1;
                    applyArcNodeSlow(nearby);
                    if (nearby.hp <= 0) nearby.dead = true;
                }
            });
        }
        if (opts && opts.lifeSteal) {
            tower.hp = Math.min(tower.maxHp, tower.hp + opts.lifeSteal);
        }
    }
}



const AUTO_WEAPON_CLASSES = {
    'autocannon': {
        name: 'Heavy Autocannon',
        color: '#ffcc00',
        update: function (dt, tower) {
            this.timer = (this.timer || 0) + dt;
            if (this.timer >= 0.15) {
                this.timer = 0;
                let target = findNearestEnemy(tower.x, tower.y, 450);
                if (target) {
                    let angle = Math.atan2(target.y - tower.y, target.x - tower.x);
                    bullets.push({
                        attackPower: 1 + getSkillLevel('BulletAP'),
                        x: tower.x, y: tower.y,
                        vx: Math.cos(angle) * 700, vy: Math.sin(angle) * 700,
                        radius: 3, color: '#ffcc00', damage: 3, life: 1.2
                    });
                }
            }
        }
    },
    'seeker': {
        name: 'Seeker Swarm',
        color: '#00ffaa',
        update: function (dt, tower) {
            this.timer = (this.timer || 0) + dt;
            if (this.timer >= 0.8) {
                this.timer = 0;
                for (let i = 0; i < 3; i++) {
                    let angle = (performance.now() / 100) + (i * Math.PI * 2 / 3);
                    bullets.push({
                        attackPower: 1 + getSkillLevel('BulletAP'),
                        x: tower.x, y: tower.y,
                        vx: Math.cos(angle) * 300, vy: Math.sin(angle) * 300,
                        radius: 3, color: '#00ffaa', damage: 8, life: 2.5,
                        homing: true, turnSpeed: 0.1
                    });
                }
            }
        }
    },
    'plasma': {
        name: 'Plasma Discharger',
        color: '#ff00ff',
        update: function (dt, tower) {
            this.timer = (this.timer || 0) + dt;
            if (this.timer >= 1.2) {
                this.timer = 0;
                let target = findNearestEnemy(tower.x, tower.y, 350);
                if (target) {
                    particles.push({
                        x: target.x, y: target.y,
                        vx: 0, vy: 0, life: 0.5, size: 60, color: 'rgba(255, 0, 255, 0.3)', type: 'flash'
                    });
                    enemies.forEach(en => {
                        if (Math.hypot(en.x - target.x, en.y - target.y) < 80) {
                            en.hp -= 20;
                            en.hitFlash = performance.now();
                            if (en.hp <= 0) killEnemy(en);
                        }
                    });
                }
            }
        }
    },
    'vortex': {
        name: 'Vortex Blaster',
        color: '#8a2be2',
        update: function (dt, tower) {
            this.timer = (this.timer || 0) + dt;
            if (this.timer >= 2.0) {
                this.timer = 0;
                let target = findNearestEnemy(tower.x, tower.y, 400);
                if (target) {
                    enemies.push({
                        x: target.x, y: target.y, vx: 0, vy: 0, hp: 999999, radius: 1,
                        type: 'blackhole_effect', color: 'rgba(138, 43, 226, 0.5)',
                        life: 3.0, pullRadius: 150, damage: 2
                    });
                }
            }
        }
    }
};

function updateAutoWeapons(dt) {
    if (hasSkill('PulseAutomation')) {
        if (equippedWeapon !== 'pulseRepeater') {
            WEAPONS['pulseRepeater'].onUpdate(dt, 0);
        }
    }
    tower.autoWeaponSlots.forEach(item => {
        if (item && AUTO_WEAPON_CLASSES[item.type]) {
            AUTO_WEAPON_CLASSES[item.type].update.call(item, dt, tower);
        }
    });
}

function updateAutoWeaponHUD() {
    tower.autoWeaponSlots.forEach((slot, i) => {
        const el = document.getElementById(`hud-auto-${i}`);
        if (el) {
            if (slot) {
                const config = AUTO_WEAPON_CLASSES[slot.type];
                el.innerHTML = config.name.charAt(0);
                el.style.borderColor = config.color;
                el.style.color = config.color;
                el.style.borderStyle = 'solid';
                el.title = config.name;
            } else {
                el.innerHTML = '';
                el.style.borderColor = '#555';
                el.style.borderStyle = 'dashed';
            }
        }
    });
}

function renderAutoWeapons(ctx) {
    tower.autoWeaponSlots.forEach((slot, i) => {
        if (slot) {
            const config = AUTO_WEAPON_CLASSES[slot.type];
            const orbitDist = 60;
            const t = performance.now() / 1000;
            const angle = t + (i * Math.PI);
            const ox = tower.x + (tower.recoilOffsetX || 0) + Math.cos(angle) * orbitDist;
            const oy = tower.y + (tower.recoilOffsetY || 0) + Math.sin(angle) * orbitDist;
            ctx.fillStyle = config.color;
            ctx.shadowBlur = 10;
            ctx.shadowColor = config.color;
            ctx.beginPath();
            ctx.rect(ox - 5, oy - 5, 10, 10);
            ctx.fill();
            let target = findNearestEnemy(ox, oy, 400);
            let aimAngle = target ? Math.atan2(target.y - oy, target.x - ox) : angle;
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(ox + Math.cos(aimAngle) * 12, oy + Math.sin(aimAngle) * 12);
            ctx.stroke();
            ctx.shadowBlur = 0;
        }
    });
}

function gameLoop(timestamp) {
    try {
        let dt = (timestamp - lastTime) / 1000;
        if (dt > 0.1) dt = 0.1;
        lastTime = timestamp;

        // [ADVANCED] Time Freeze logic for cinematic impact
        if (timeFreezeTimer > 0) {
            timeFreezeTimer -= dt;
            if (globalMagnetTimer > 0) globalMagnetTimer -= dt; // Tick magnet timer
            render(); // Still render but skip all updates
            requestAnimationFrame(gameLoop);
            return;
        }

        if (globalMagnetTimer > 0) globalMagnetTimer -= dt; // Tick magnet timer in normal update too

        // Smooth scale transition
        const scaleDiff = targetScale - gameScale;
        if (Math.abs(scaleDiff) > 0.001) {
            gameScale += scaleDiff * dt * 5.0;
        } else {
            gameScale = targetScale;
        }
        // Safety Guard: gameScale should never be zero or NaN to avoid division by zero in coordinate math
        if (isNaN(gameScale) || gameScale < 0.1) gameScale = 1.0;

        // QA Timer
        if (gameState === 'playing' || gameState === 'wave_clear') {
            qaTotalPlayTime += dt;
            if (Math.random() < 0.05) updateQAStatsUI(); // Throttle UI updates
        }
        // Facility simulation runs at all times (lobby, facility view, gameplay)
        if (isFacilityMode || gameState !== 'playing') {
            updateFacility(dt);
        }

        if (gameState !== 'playing') {
            render();
            return;
        }

        updateFacility(dt); // Also during gameplay (runs in background)
        updateGaugesUI(); // Update danger gauge + check defeat condition every frame

        if (cameraShakeTime > 0) {
            cameraShakeTime -= dt * 1000;
        }

        if (mapBoundary) mapBoundary.update(dt);

        // ... (existing update logic continues below)

        // Mine Time Attack Countdown
        if (currentMode === 'mine') {
            mineTimeLeft -= dt;
            const clampedTime = Math.max(0, mineTimeLeft);
            const mins = Math.floor(clampedTime / 60);
            const secs = Math.floor(clampedTime % 60);
            if (mineCountdownEl) {
                mineCountdownEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
                // Flash red in last 30 seconds
                mineCountdownEl.style.color = clampedTime <= 30 ? (Math.floor(performance.now() / 400) % 2 === 0 ? '#ff3333' : '#ff9900') : '#ffaa00';
            }
            if (mineTimeLeft <= 0) {
                endMineSession();
                return;
            }
        }

        // --- Special Box Status Updates ---
        if (boostTimer > 0) boostTimer -= dt;
        if (alarmTimer > 0) alarmTimer -= dt;

        if (towerSatellites.length > 0) {
            let timeOffset = performance.now() / 500;
            for (let i = towerSatellites.length - 1; i >= 0; i--) {
                let s = towerSatellites[i];
                s.life -= dt;
                if (s.life <= 0) {
                    towerSatellites.splice(i, 1);
                    continue;
                }
                let currentAngle = s.angle + timeOffset;
                let sx = tower.x + Math.cos(currentAngle) * 80;
                let sy = tower.y + Math.sin(currentAngle) * 80;

                // Collision with enemies
                for (let other of enemies) {
                    if (!other.dead && other.type !== 'laser_tick_dummy' && other.type !== 'blackhole_effect') {
                        let dist = Math.hypot(other.x - sx, other.y - sy);
                        if (dist < other.radius + 10) {
                            let actualDmg = Math.min(other.hp, 20);
                            other.hp -= 20; // Strong hit
                            qaTotalDamage += actualDmg;
                            if (other.hp <= 0) killEnemy(other);
                            // Particle effect
                            for (let p = 0; p < 5; p++) particles.push({ x: sx, y: sy, vx: (Math.random() - 0.5) * 150, vy: (Math.random() - 0.5) * 150, life: 0.5, size: 2, color: s.color, type: 'sparkle' });
                            towerSatellites.splice(i, 1); // Consume satellite
                            break;
                        }
                    }
                }
            }
        }

        // Shop Upgrade: Nanobot Swarm Healing
        // Shop Upgrade: Nanobot Swarm Healing + Tower Item Regen
        let regenLvl = shopUpgrades.passiveRegen || 0;
        const tStats = getEquippedItemStats();
        let finalRegen = regenLvl + tStats.regenAdd;

        if (finalRegen > 0 && tower.hp < tower.maxHp && !tower.isRepairing) {
            tower.regenTimer += dt;
            if (tower.regenTimer >= 5.0) { // Every 5 seconds
                tower.regenTimer = 0;
                tower.hp = Math.min(tower.maxHp, tower.hp + finalRegen);

                // Tiny green heal particles
                for (let i = 0; i < 3; i++) {
                    particles.push({
                        x: tower.x + (Math.random() - 0.5) * 30,
                        y: tower.y + (Math.random() - 0.5) * 30,
                        vx: 0, vy: -20,
                        life: 0.5, size: 2, color: '#00ff00', type: 'sparkle'
                    });
                }
            }
        }

        let distToMouse = Math.hypot(gameMouseX - tower.x, gameMouseY - tower.y);
        isHovering = distToMouse < 60;

        // Observatory auto-targeting must happen before weapon update so auto-fire starts immediately.
        if (currentMode === 'observatory') {
            if (tower.isRepairing) {
                tower.repairTimer = Math.max(0, tower.repairTimer - dt);
                if (tower.repairTimer <= 0) {
                    finishObservatoryRepair();
                } else {
                    observatoryTarget = null;
                    isAttackMode = false;
                    updateObservatoryTowerHUD();
                }
            } else {
                if (tower.maxShield > 0) {
                    tower.shieldRegenLock = Math.max(0, (tower.shieldRegenLock || 0) - dt);
                    const shieldRegen = Math.max(0, getEquippedItemStats().shieldRegen || 0);
                    if (shieldRegen > 0 && tower.shieldRegenLock <= 0 && tower.shield < tower.maxShield) {
                        tower.shield = Math.min(tower.maxShield, tower.shield + shieldRegen * dt);
                    }
                }
                isAttackMode = false;

                const repairLvl = observatoryUpgrades.autoRepair || 0;
                const skillRegenBoost = 1 + getSkillTreeEffect('regenMult');
                if (repairLvl > 0) {
                    if (typeof this._repairAccum === 'undefined') this._repairAccum = 0;
                    this._repairAccum += dt * (repairLvl * 0.5 * skillRegenBoost);
                    if (this._repairAccum >= 1) {
                        const heal = Math.floor(this._repairAccum);
                        tower.hp = Math.min(tower.maxHp, tower.hp + heal);
                        this._repairAccum -= heal;
                    }
                }

                const regenLvlObs = obsTowerSkills.T_REGEN || 0;
                if (regenLvlObs > 0) {
                    if (typeof this._obsRegenAccum === 'undefined') this._obsRegenAccum = 0;
                    this._obsRegenAccum += dt * (regenLvlObs * 0.25 * skillRegenBoost);
                    if (this._obsRegenAccum >= 1) {
                        const heal = Math.floor(this._obsRegenAccum);
                        tower.hp = Math.min(tower.maxHp, tower.hp + heal);
                        this._obsRegenAccum -= heal;
                    }
                }

                const obsWeapon = WEAPONS[obsEquippedWeapon];
                const searchRange = obsWeapon?.obsRange || 500;
                const target = findNearestEnemy(tower.x, tower.y, searchRange);

                if (target) {
                    if (!observatoryTarget || observatoryTarget !== target) {
                        addObservatoryLog("NEW TARGET ACQUIRED");
                    }

                    const pivotLvl = observatoryUpgrades.pivotSpeed || 0;
                    const trackingWeight = 0.1 + (pivotLvl * 0.15);
                    gameMouseX += (target.x - gameMouseX) * trackingWeight;
                    gameMouseY += (target.y - gameMouseY) * trackingWeight;
                    observatoryTarget = target;
                    isAttackMode = true;
                } else {
                    observatoryTarget = null;
                    isAttackMode = false;
                }
            }
            updateObservatoryTowerHUD();
        }


        if (isHovering && hasSkill('Ultimate1')) {
            if (!ultimateReady) {
                ultimateCharge += dt * 33;
                if (ultimateCharge >= 100) { ultimateCharge = 100; ultimateReady = true; }
            }
        } else { ultimateCharge = 0; ultimateReady = false; }

        // --- Dimension Mode Auto-Firing Logic ---
        if (isDimensionMode) {
            const tStats = getEquippedItemStats();
            let searchRange = 800 * (1 + tStats.rangeMult);
            let target = findNearestEnemy(tower.x, tower.y, searchRange);
            
            if (target) {
                dimensionAimedAngle = Math.atan2(target.y - tower.y, target.x - tower.x);
                let wp = WEAPONS[equippedDimensionWeapon];
                if (wp) {
                    if (equippedDimensionWeapon === 'chargingBow') {
                        // Special Handling for Charging Bow
                        if (!isCharging) {
                            wp.onMouseDown(); // Start charge
                        } else {
                            let chargeLvl = getSkillLevel('BowCharge');
                            let reqChargeTime = (3000 - (chargeLvl * 500)) / 1000;
                            let currentCharge = (performance.now() - chargeStartTime) / 1000;
                            if (currentCharge >= reqChargeTime) {
                                // Release at full charge
                                wp.onMouseUp(null, dimensionAimedAngle, 1, currentCharge);
                            }
                        }
                    } else {
                        // Standard Weapons
                        if (tower.fireTimer <= 0) {
                            if (wp.onMouseDown) wp.onMouseDown();
                            if (wp.onMouseUp) wp.onMouseUp();
                            tower.fireTimer = tower.maxFireTimer;
                        }
                    }
                    // Update current weapon state
                    if (wp.onUpdate) wp.onUpdate(dt, dimensionAimedAngle, 1);
                }
            } else {
                // No target - stop charging if necessary
                if (isCharging) isCharging = false;
            }
        } else if (currentMode !== 'observatory') {
            // Normal Mode - Update current weapon
            let wp = WEAPONS[equippedWeapon];
            if (wp && wp.onUpdate) {
                let angleToMouse = Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x);
                wp.onUpdate(dt, angleToMouse, 1);
            }
        }

        // Auto-Battler Logic in Mine Mode
        if (currentMode === 'mine') {
            isAttackMode = true; // Always fire
            mineShakeTimer -= dt;
            if (mineShakeTimer <= 0) {
                triggerCameraShake(1000, 15); // 1.0s shake, 15px intensity
                mineShakeTimer = 10.0; // Every 10 seconds
            }

            let closestDist = Infinity;
            let target = null;
            enemies.forEach(e => {
                if (!e.dead && e.type !== 'laser_tick_dummy' && e.type !== 'blackhole_effect') {
                    let d = Math.hypot(e.x - tower.x, e.y - tower.y);
                    if (d < closestDist) { closestDist = d; target = e; }
                }
            });
            if (target) {
                // Use separate aim variables - DO NOT overwrite gameMouseX/Y (needed for player gold pickup)
                tower.mineAimX = target.x;
                tower.mineAimY = target.y;
            } else {
                tower.mineAimX = tower.x;
                tower.mineAimY = tower.y - 100;
            }
        }

        // Global Auto-Weapon Update
        if (currentMode !== 'observatory') {
            updateAutoWeapons(dt);
        }

        // Weapon Update Logic
        if (!isDimensionMode) {
            const activeWeaponId = getActiveTowerWeaponId();
            const canUpdateWeapon = !(currentMode === 'observatory' && tower.isRepairing);
            if (canUpdateWeapon && WEAPONS[activeWeaponId] && WEAPONS[activeWeaponId].onUpdate) {
                let count = currentMode === 'observatory' ? 1 : getBulletCount();
                let aimX = (currentMode === 'mine' && tower.mineAimX !== undefined) ? tower.mineAimX : gameMouseX;
                let aimY = (currentMode === 'mine' && tower.mineAimY !== undefined) ? tower.mineAimY : gameMouseY;
                let angleToMouse = Math.atan2(aimY - tower.y, aimX - tower.x);
                WEAPONS[activeWeaponId].onUpdate(dt, angleToMouse, count);
            }
        }

        // Smoothly return pulse and hitFlash to 1.0 / 0
        tower.pulse += (1.0 - tower.pulse) * 10 * dt;
        if (tower.hitFlash > 0) tower.hitFlash -= dt * 5;

        // Check if Anchor is alive to slow down bullets globally
        let hasAnchor = enemies.some(e => e.type === 'anchor' && !e.dead);
        let speedMult = hasAnchor ? 0.3 : 1.0; // 속도가 30%로 강제 감속됨

        bullets.forEach((b, i) => {
            // --- Gravity Pull Logic ---
            if (b.active !== false) {
                enemies.forEach(e => {
                    if (false) { // Gravitron removed
                        let dx = e.x - b.x;
                        let dy = e.y - b.y;
                        let dist = Math.hypot(dx, dy);
                        if (dist < e.gravityRadius) {
                            let force = (1.0 - (dist / e.gravityRadius)) * 600 * dt; // 흡인력
                            b.vx += (dx / dist) * force;
                            b.vy += (dy / dist) * force;

                            if (dist < e.orbitRadius + 5) {
                                let bSpeed = Math.hypot(b.vx, b.vy);
                                let isPiercing = false;

                                // 듀얼 보우의 풀차징은 관통하지만, '궁극기'는 속도와 공격력만 높고 관통하지 않음
                                if (b.isDualBowBullet && b.isUltimate) isPiercing = false;
                                else if (b.isDualBowBullet && b.isFullyCharged) isPiercing = true;
                                else if (bSpeed >= 400) isPiercing = true;

                                // 관통 능력이 없는 부실한 탄환은 포획됨
                                if (!isPiercing) {
                                    e.satellites.push({
                                        angle: Math.atan2(b.y - e.y, b.x - e.x) - (performance.now() / 500),
                                        color: b.color || '#00ffff',
                                        isDualBowBullet: b.isDualBowBullet // 버그 수정: 탄환 타입 보존
                                    });
                                    b.active = false;
                                    b.life = 0;
                                }
                            }
                        }
                    }
                });


                // Map Boundary Collision
                if (mapBoundary && mapBoundary.isActive && b.active !== false) {
                    const bw = virtualWidth / 2;
                    const bh = virtualHeight / 2;
                    const dx = Math.abs(b.x - tower.x);
                    const dy = Math.abs(b.y - tower.y);

                    if (dx >= bw || dy >= bh) {
                        if (mapBoundary && mapBoundary.isActive) {
                            mapBoundary.onHit(b.damage, b.x, b.y);
                        }

                        if (b.isChakram && b.bounces > 0) {
                            b.bounces--;
                            // Redirect to nearest enemy on bounce
                            let target = findNearestEnemy(b.x, b.y, 1000);
                            if (target) {
                                let angle = Math.atan2(target.y - b.y, target.x - b.x);
                                let speed = Math.hypot(b.vx, b.vy);
                                b.vx = Math.cos(angle) * speed;
                                b.vy = Math.sin(angle) * speed;
                            } else {
                                // Standard bounce if no enemies
                                if (dx >= bw) b.vx *= -1;
                                if (dy >= bh) b.vy *= -1;
                            }
                            // Snap back inside bounds to prevent stickiness
                            if (b.x > tower.x + bw) b.x = tower.x + bw - 5;
                            if (b.x < tower.x - bw) b.x = tower.x - bw + 5;
                            if (b.y > tower.y + bh) b.y = tower.y + bh - 5;
                            if (b.y < tower.y - bh) b.y = tower.y - bh + 5;
                        } else {
                            b.vx = -b.vx * 0.5;
                            b.vy = -b.vy * 0.5;
                            b.life *= 0.5;
                            b.bounces = (b.bounces || 0) + 1;

                            // Always deactivate if it bounces too much or damage is small
                            if (b.damage < 10 || b.bounces > 3) {
                                b.active = false;
                                b.life = 0;
                            }
                        }
                    }
                }
            }

            if (b.trail) {
                b.trail.push({ x: b.x, y: b.y });
                if (b.trail.length > 20) b.trail.shift();
            }

            b.x += b.vx * dt * speedMult;
            b.y += b.vy * dt * speedMult;

            if (b.isChakram) {
                b.rotation += dt * 15; // Fast spin
            }

            if (b.isPlasmaGrenade || b.isMeteorStrike) {
                // ... (keep existing logic)
                b.traveledDist += Math.hypot(b.vx * dt * speedMult, b.vy * dt * speedMult);
                let distToTarget = Math.hypot(b.x - b.targetX, b.y - b.targetY);
                if (b.traveledDist >= b.startDist || distToTarget < (10 + speedMult * 10)) { // Reached target distance
                    b.active = false;
                    triggerExplosion(b.targetX, b.targetY, b.explosionRadius, b.damage, b.color);

                    // SKILL PROCS
                    if (b.isPlasmaGrenade && !b.isCluster && getSkillLevel('PlasmaCluster') > 0) {
                        for (let c = 0; c < 3; c++) {
                            let a = (Math.PI * 2 / 3) * c;
                            let d = 50; // offset
                            bullets.push({
                                attackPower: 1 + getSkillLevel('BulletAP'),
                                x: b.targetX, y: b.targetY,
                                vx: Math.cos(a) * 200, vy: Math.sin(a) * 200,
                                radius: 4, damage: b.damage * 0.5, color: '#ffbbaa',
                                isPlasmaGrenade: true, isCluster: true,
                                targetX: b.targetX + Math.cos(a) * d, targetY: b.targetY + Math.sin(a) * d,
                                startDist: d, traveledDist: 0,
                                explosionRadius: b.explosionRadius * 0.5
                            });
                        }
                    }

                    if (b.isMeteorStrike && !b.isShower && getSkillLevel('MeteorShower') > 0) {
                        for (let c = 0; c < 3; c++) {
                            let tx = b.targetX + (Math.random() - 0.5) * 150;
                            let ty = b.targetY + (Math.random() - 0.5) * 150;
                            let sx = tx + (Math.random() - 0.5) * 50;
                            let sy = ty - 400;
                            let a = Math.atan2(ty - sy, tx - sx);
                            let spd = Math.hypot(b.vx, b.vy) * 0.8; // slightly slower
                            bullets.push({
                                attackPower: 1 + getSkillLevel('BulletAP'),
                                x: sx, y: sy,
                                vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
                                radius: 6, damage: b.damage * 0.3, color: '#ffcc00',
                                isMeteorStrike: true, isShower: true,
                                targetX: tx, targetY: ty,
                                startDist: Math.hypot(tx - sx, ty - sy), traveledDist: 0,
                                explosionRadius: b.explosionRadius * 0.5
                            });
                        }
                    }
                }
                return; // Skip bounce/normal collision logic
            }

            // [HOMING LOGIC] Apply steering to homing bullets
            if (b.isHoming && b.active !== false) {
                let closestEnemy = null;
                let minDist = 800 / currentBaseScale; // Search range
                enemies.forEach(en => {
                    if (!en.dead && en.type !== 'laser_tick_dummy') {
                        let d = Math.hypot(en.x - b.x, en.y - b.y);
                        if (d < minDist) { minDist = d; closestEnemy = en; }
                    }
                });

                if (closestEnemy) {
                    let targetAngle = Math.atan2(closestEnemy.y - b.y, closestEnemy.x - b.x);
                    let currentSpeed = Math.hypot(b.vx, b.vy);
                    // Gradually steer towards enemy
                    b.vx += Math.cos(targetAngle) * currentSpeed * b.homingPower * 10 * dt;
                    b.vy += Math.sin(targetAngle) * currentSpeed * b.homingPower * 10 * dt;

                    // Accelerate
                    if (currentSpeed < b.maxSpeed) {
                        let newSpeed = currentSpeed + (b.accel || 100) * dt;
                        let angle = Math.atan2(b.vy, b.vx);
                        b.vx = Math.cos(angle) * newSpeed;
                        b.vy = Math.sin(angle) * newSpeed;
                    }
                }
            }

            customWalls.forEach(w => {
                if (b.x + b.radius > w.x && b.x - b.radius < w.x + w.width && b.y + b.radius > w.y && b.y - b.radius < w.y + w.height) {
                    if (w.type === 'AmpWall') { b.vx *= 1.1; b.vy *= 1.1; b.isZenithReflected = true; }
                    else if (w.type === 'RefractWall') { b.isZenithReflected = true; /* Logic simplified for rollback */ }
                    else {
                        // Check which edge is closest to determine 4-way reflection direction
                        let dLeft = (b.x + b.radius) - w.x;
                        let dRight = (w.x + w.width) - (b.x - b.radius);
                        let dTop = (b.y + b.radius) - w.y;
                        let dBottom = (w.y + w.height) - (b.y - b.radius);

                        let minD = Math.min(dLeft, dRight, dTop, dBottom);

                        // 반사하며 벽 밖으로 밀어내어 벽 안에 파묻히는 현상(터널링) 완벽 방지
                        if (minD === dLeft) { b.vx = -Math.abs(b.vx); b.x = w.x - b.radius; }
                        else if (minD === dRight) { b.vx = Math.abs(b.vx); b.x = w.x + w.width + b.radius; }
                        else if (minD === dTop) { b.vy = -Math.abs(b.vy); b.y = w.y - b.radius; }
                        else if (minD === dBottom) { b.vy = Math.abs(b.vy); b.y = w.y + w.height + b.radius; }

                        b.isZenithReflected = true; // 일반 벽에 튕겨도 인정

                        // --- Accelerating Ricochet Skill Logic ---
                        const accelLvl = getSkillLevel('AccelRicochet');
                        if (accelLvl > 0) {
                            let factor = 1 + (accelLvl * 0.05);
                            b.vx *= factor; b.vy *= factor;
                            let spd = Math.hypot(b.vx, b.vy);
                            if (spd > 2000) { let r = 2000 / spd; b.vx *= r; b.vy *= r; }
                            particles.push({
                                x: b.x, y: b.y, vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50,
                                life: 0.4, size: 6, color: '#ffcc00', type: 'flash'
                            });
                        }
                    }
                }
            });

            // Bounce off map boundaries (calculated based on virtual view width/height)
            let hw = virtualWidth / 2;
            let hh = virtualHeight / 2;
            let minX = (canvas.width / 2) - hw;
            let maxX = (canvas.width / 2) + hw;
            let minY = (canvas.height / 2) - hh;
            let maxY = (canvas.height / 2) + hh;

            if (b.x < minX && b.vx < 0) { b.x = minX; b.vx *= -1; applyAccel(b); }
            else if (b.x > maxX && b.vx > 0) { b.x = maxX; b.vx *= -1; applyAccel(b); }
            if (b.y < minY && b.vy < 0) { b.y = minY; b.vy *= -1; applyAccel(b); }
            else if (b.y > maxY && b.vy > 0) { b.y = maxY; b.vy *= -1; applyAccel(b); }

            function applyAccel(bullet) {
                const accelLvl = getSkillLevel('AccelRicochet');
                if (accelLvl > 0) {
                    let factor = 1 + (accelLvl * 0.05);
                    bullet.vx *= factor; bullet.vy *= factor;
                    let spd = Math.hypot(bullet.vx, bullet.vy);
                    if (spd > 2000) { let r = 2000 / spd; bullet.vx *= r; bullet.vy *= r; }
                    particles.push({
                        x: bullet.x, y: bullet.y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
                        life: 0.3, size: 4, color: '#ffcc00', type: 'flash'
                    });
                }
            }
        });

        if (gameState === 'playing' && timestamp > nextSpawnTime && !isTestMode) {
            let config = getCurrentWaveConfig();

            let side = Math.floor(Math.random() * 4);
            let x, y;
            let offset = 50;

            // Spawn relative to virtual view boundaries
            const hw = virtualWidth / 2;
            const hh = virtualHeight / 2;
            const cx = canvas.width / 2;
            const cy = canvas.height / 2;

            if (side === 0) { // Top
                x = (cx - hw) + Math.random() * virtualWidth;
                y = (cy - hh) - offset;
            }
            else if (side === 1) { // Right
                x = (cx + hw) + offset;
                y = (cy - hh) + Math.random() * virtualHeight;
            }
            else if (side === 2) { // Bottom
                x = (cx - hw) + Math.random() * virtualWidth;
                y = (cy + hh) + offset;
            }
            else { // Left
                x = (cx - hw) - offset;
                y = (cy - hh) + Math.random() * virtualHeight;
            }

            let speed = 100 + Math.random() * 50; // Speed stays mostly identical
            let angleToCenter = Math.atan2(tower.y - y, tower.x - x);

            // 추가: 정직하게 중앙으로만 오지 않고 약간의 궤도 변수(약 ±30도) 부여
            angleToCenter += (Math.random() - 0.5) * 1.0;

            // Add Portal Effect
            portals.push({
                x: x, y: y,
                life: 1.0,
                radius: 40, maxRadius: 60,
                color: wave >= 3 ? '#ff00ff' : '#00ffff',
                persistent: wave >= 3 // Wave 3 portals stay longer
            });

            // Determine enemy type based on probability
            let r = Math.random();
            let cumulative = 0;
            let selectedEnemy = config.pools[0];

            // 황금 고블린 우선 순위 스폰 (웨이브당 최대 1마리 보장 로직)
            let goblinSpawnChance = 0.15 + (getSkillLevel('GoblinHunt') * 0.02); // 기본 15% + 레벨당 2%
            if (goldenGoblinEligible && !goldenGoblinSpawnedThisWave && Math.random() < goblinSpawnChance) {
                selectedEnemy = { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15 }; // 기본값
                goldenGoblinSpawnedThisWave = true;
            } else {
                // Apply Shop Upgrade: Quantum Scanner (Increase Mineral Node chance)
                let shardBonusRate = (shopUpgrades.shardDropRate || 0) * 0.05; // 5% flat chance increase per level

                for (let pool of config.pools) {
                    let currentPoolChance = pool.p;
                    if (pool.type === 'mineral_node') {
                        currentPoolChance += shardBonusRate;
                    }
                    cumulative += currentPoolChance;
                    if (r <= cumulative) {
                        selectedEnemy = pool;
                        break;
                    }
                }

                // [FIX] Ensure golden_goblin respects the "once per wave" rule even if selected from pool
                if (selectedEnemy.type === 'golden_goblin') {
                    if (goldenGoblinSpawnedThisWave) {
                        // Fallback to basic enemy if already spawned
                        selectedEnemy = config.pools.find(p => p.type.startsWith('red')) || config.pools[0];
                    } else {
                        goldenGoblinSpawnedThisWave = true;
                    }
                }
            }

            // Call factory mechanism
            if (currentMode === 'mine') {
                spawnMineEnemy(selectedEnemy.type, x, y, selectedEnemy);
            } else {
                spawnAnomalyEnemy(selectedEnemy.type, x, y, angleToCenter, speed, selectedEnemy);
            }

            console.log(`Enemy spawned at: ${Math.round(x)}, ${Math.round(y)}, type: ${selectedEnemy.type}`);

            let intervalModifier = getSkillLevel('SpawnInterval') * 100; // 0.1s (100ms) per level
            nextSpawnTime = timestamp + config.interval + intervalModifier;

            // Game Over Condition: Dynamic Max Enemies based on HPUp skill (same rules as updateGaugesUI)
        }




        // Remove expired special boxes
        enemies = enemies.filter(e => {
            if (BOX_THEMES[e.originalType] && e.spawnTime && e.lifetime) {
                const elapsed = performance.now() - e.spawnTime;
                return elapsed < e.lifetime;
            }
            return true;
        });

        enemies.forEach((e, i) => {
            // 죽음 모션 중인 적: 타이머만 감소, AI/이동 스킵
            if (e.dead) { if (e.deathAnimTime > 0) e.deathAnimTime -= dt; return; }
            // -- Status Effects --
            if (e.stunTime > 0) { e.stunTime -= dt; return; }

            // --- Variant Behaviors ---
            if (e.originalType === 'green_t1' && !e.dead && e.hp < e.maxHp) {
                e.hp = Math.min(e.maxHp, e.hp + dt * 0.2); // Regenerates 1 HP every 5 seconds
            }
            if (e.originalType === 'yellow_t1' && !e.dead) {
                const distToTower = Math.hypot(e.x - tower.x, e.y - tower.y);
                if (distToTower < 350) {
                    if (!e.isDashing) {
                        e.isDashing = true;
                        e.baseSpeed *= 2.5; // Large speed boost when close
                    }
                } else {
                    if (e.isDashing) {
                        e.isDashing = false;
                        e.baseSpeed /= 2.5;
                    }
                }
                // Recalculate velocity based on new speed
                e.vx = Math.cos(e.angleToCenter) * e.baseSpeed;
                e.vy = Math.sin(e.angleToCenter) * e.baseSpeed;
            }

            // --- Ticking Opportunity Handler ---
            if (e.isTicking && !e.dead) {
                e.lifeTimer -= dt;
                if (e.lifeTimer <= 0) {
                    // FAILURE: Release Monsters
                    e.dead = true;
                    e.active = false;
                    triggerExplosion(e.x, e.y, 80, 0, '#cc3300'); // No dmg to tower, purely visual

                    // Spawn 6 Red Nodes
                    for (let k = 0; k < 6; k++) {
                        let a = Math.random() * Math.PI * 2;
                        let dist = 15;
                        spawnAnomalyEnemy('red_t1', e.x + Math.cos(a) * dist, e.y + Math.sin(a) * dist, a, 120);
                    }
                    spawnFloat("RELEASE ALERT: NODES BREACHED!", e.x, e.y, "#ff4400");
                    return; // Mark as done for this frame
                }
            }
            if (e.slowTime > 0) {
                e.slowTime -= dt;
                // Reduce speed to 30% during slow
                e.vx *= 0.3; e.vy *= 0.3;
            }

            if (e.type === 'golden_goblin') {
                // 예측 불가능하게 이리저리 튐 (빈도와 속도 절반으로)
                if (Math.random() < 0.01) {
                    let angle = Math.random() * Math.PI * 2;
                    let speed = 100 + Math.random() * 75;
                    e.vx = Math.cos(angle) * speed;
                    e.vy = Math.sin(angle) * speed;
                }
                // 이동 궤적을 따라 반짝이는 파티클 생성
                if (Math.random() < 0.4) {
                    particles.push({
                        x: e.x + (Math.random() - 0.5) * 15,
                        y: e.y + (Math.random() - 0.5) * 15,
                        vx: e.vx * 0.05,
                        vy: e.vy * 0.05,
                        life: 0.3 + Math.random() * 0.4,
                        size: 1 + Math.random() * 2,
                        color: '#ffffaa',
                        type: 'sparkle'
                    });
                }
            }
            else if (e.type === 'scavenger') {
                e.vx = Math.cos(e.angleToCenter) * e.baseSpeed;
                e.vy = Math.sin(e.angleToCenter) * e.baseSpeed;
            }
            // Anomaly specific logic
            if (e.type === 'blinker') {
                if (performance.now() > e.blinkTimer) {
                    e.x += e.vx * 1.5; e.y += e.vy * 1.5; // Blink forward
                    e.blinkTimer = performance.now() + 2000 + Math.random() * 1000;
                    for (let p = 0; p < 5; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 100, life: 0.5, size: 2, color: '#a89f91', type: 'sparkle' });
                }
            }
            else if (e.type === 'summoner') {
                e.orbitAngle += (e.baseSpeed / 150) * dt;
                let distToCenter = Math.hypot(e.x - tower.x, e.y - tower.y);
                if (distToCenter > 250) {
                    e.vx = Math.cos(e.angleToCenter) * e.baseSpeed;
                    e.vy = Math.sin(e.angleToCenter) * e.baseSpeed;
                } else {
                    e.vx = Math.cos(e.orbitAngle + Math.PI / 2) * e.baseSpeed * 0.5;
                    e.vy = Math.sin(e.orbitAngle + Math.PI / 2) * e.baseSpeed * 0.5;
                }
                if (performance.now() > e.summonTimer) {
                    e.summonTimer = performance.now() + 4000;
                    spawnAnomalyEnemy('summon_minion', e.x, e.y, e.angleToCenter, Math.max(50, e.baseSpeed * 0.8));
                    spawnAnomalyEnemy('summon_minion', e.x, e.y, e.angleToCenter + 0.5, Math.max(50, e.baseSpeed * 0.8));
                }
            }
            else if (e.type === 'ghost_summoner') {
                // Orbit at 450px
                e.orbitAngle += (e.baseSpeed / 200) * dt;
                let targetX = tower.x + Math.cos(e.orbitAngle) * e.orbitRadius;
                let targetY = tower.y + Math.sin(e.orbitAngle) * e.orbitRadius;

                // Smoothly move towards orbit position
                e.vx = (targetX - e.x) * 2;
                e.vy = (targetY - e.y) * 2;

                if (performance.now() > e.summonTimer) {
                    e.summonTimer = performance.now() + 3000;
                    // Summon 3 shadow ghosts
                    for (let k = 0; k < 3; k++) {
                        let ang = e.orbitAngle + (k - 1) * 0.3;
                        spawnAnomalyEnemy('shadow_ghost', e.x, e.y, Math.atan2(tower.y - e.y, tower.x - e.x), 250);
                        // The last spawned enemy is the ghost. Let's find it.
                        let ghost = enemies[enemies.length - 1];
                        ghost.master = e;
                        e.ownedGhosts.push(ghost);
                    }
                    // Summoning effect
                    particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.6, size: 80, type: 'flash', color: 'rgba(147, 112, 219, 0.4)' });
                }
            }
            else if (e.type === 'shadow_ghost') {
                // Wavy movement towards tower
                e.zigzagTime = (e.zigzagTime || 0) + dt * 10;
                let baseAngle = Math.atan2(tower.y - e.y, tower.x - e.x);
                let wavyAngle = baseAngle + Math.sin(e.zigzagTime) * 0.5;
                e.vx = Math.cos(wavyAngle) * e.baseSpeed;
                e.vy = Math.sin(wavyAngle) * e.baseSpeed;
            }
            else if (e.type === 'zigzagger') {
                e.zigzagTime += dt * 3;
                let offsetAngle = e.zigzagBaseAngle + Math.sin(e.zigzagTime) * 1.2;
                e.vx = Math.cos(offsetAngle) * e.baseSpeed;
                e.vy = Math.sin(offsetAngle) * e.baseSpeed;
            }
            else if (e.type === 'phantom') {
                if (performance.now() > e.phantomTimer + (e.isPhantom ? 2000 : 1500)) {
                    e.isPhantom = !e.isPhantom;
                    e.phantomTimer = performance.now();
                }
            }
            else if (e.type === 'parasite') {
                if (!e.targetEnemy || e.targetEnemy.dead) {
                    let best = null, bestHp = -1;
                    for (let other of enemies) {
                        if (other !== e && other.type !== 'parasite' && !other.dead && other.maxHp >= 2) {
                            if (other.maxHp > bestHp) { bestHp = other.maxHp; best = other; }
                        }
                    }
                    e.targetEnemy = best;
                }
                if (e.targetEnemy) {
                    let distToTarget = Math.hypot(e.targetEnemy.x - e.x, e.targetEnemy.y - e.y);
                    if (distToTarget > 30) {
                        let angleToTarget = Math.atan2(e.targetEnemy.y - e.y, e.targetEnemy.x - e.x);
                        e.vx = Math.cos(angleToTarget) * e.baseSpeed;
                        e.vy = Math.sin(angleToTarget) * e.baseSpeed;
                    } else {
                        e.x = e.targetEnemy.x + 15; e.y = e.targetEnemy.y + 15;
                        e.vx = 0; e.vy = 0; // Stick to target
                        if (Math.random() < 0.02 && e.targetEnemy.hp < e.targetEnemy.maxHp && e.targetEnemy.maxHp < 5) {
                            e.targetEnemy.hp++; // Heal target slightly
                            particles.push({ x: e.x, y: e.y, vx: 0, vy: -20, life: 1, size: 3, color: '#32cd32', type: 'sparkle' });
                        }
                    }
                } else {
                    e.vx = Math.cos(e.angleToCenter) * e.baseSpeed;
                    e.vy = Math.sin(e.angleToCenter) * e.baseSpeed;
                }
            }
            else if (e.type === 'bomber') {
                let elapsed = performance.now() - e.bomberStartTime;
                if (elapsed > e.bomberDuration) {
                    e.dead = true;
                    e.hp = 0;
                    // 붐버 레벨에 따라 붉은 몬스터 생성 (붐버1은 3마리, 붐버10은 12마리)
                    let spawnCount = (e.bomberLevel || 1) + 2;
                    for (let k = 0; k < spawnCount; k++) {
                        spawnAnomalyEnemy('red', e.x + (Math.random() - 0.5) * 20, e.y + (Math.random() - 0.5) * 20, Math.random() * Math.PI * 2, 100 + Math.random() * 50);
                    }
                    for (let p = 0; p < 30; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, life: 1.0, size: 4, color: '#ff4500', type: 'sparkle' });
                    // 폭발 이펙트 플래시 추가
                    particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.5, size: e.radius * 4, type: 'flash', color: '#ff4500' });
                } else if (elapsed > e.bomberDuration - 2000) {
                    // 자폭 2초 전: 제자리 정지 및 부르르 떨기
                    e.isTrembling = true;
                    e.vx = 0; e.vy = 0;
                    e.x += (Math.random() - 0.5) * 8;
                    e.y += (Math.random() - 0.5) * 8;
                } else {
                    e.vx = e.vxOriginal;
                    e.vy = e.vyOriginal;
                }
            }
            else if (e.type === 'incubator') {
                let elapsed = performance.now() - e.incubateStartTime;
                if (elapsed > e.incubateDuration) {
                    e.dead = true;
                    e.hp = 0;
                    let spawnCount = e.maxHp * 2 + 1; // 1->3, 2->5, 3->7
                    for (let k = 0; k < spawnCount; k++) {
                        spawnAnomalyEnemy('little_splitter', e.x + (Math.random() - 0.5) * 20, e.y + (Math.random() - 0.5) * 20, e.angleToCenter + (Math.random() - 0.5) * Math.PI, 150 + Math.random() * 50);
                    }
                    for (let p = 0; p < 20; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, life: 1.0, size: 3, color: '#a0522d', type: 'sparkle' });
                } else if (elapsed > e.incubateDuration - 1000) {
                    // Last 1 second: tremble
                    e.isTrembling = true;
                    e.vx = 0; e.vy = 0;
                    e.x += (Math.random() - 0.5) * 5;
                    e.y += (Math.random() - 0.5) * 5;
                } else {
                    e.vx = e.vxOriginal;
                    e.vy = e.vyOriginal;
                }
            }
            else if (e.type.startsWith('meteorite_')) {
                e.rotation += Math.min(e.rotationSpeed * dt, 0.1); // Slow rotation constraint
                e.x += e.vx * dt;
                e.y += e.vy * dt;
                // Additional constraint to stay somewhat inside bounds eventually
                let distToCenter = Math.hypot(e.x - tower.x, e.y - tower.y);
                if (distToCenter > canvas.width * 1.5) { e.dead = true; } // Cleanup if too far
            }
            else if (e.type === 'blackhole_effect') {
                if (performance.now() > e.lifeTimer) {
                    e.dead = true;
                } else {
                    // Suck in nearby enemies
                    enemies.forEach(other => {
                        if (other !== e && !other.type.includes('meteorite') && !other.dead && other.type !== 'blackhole_effect') {
                            let dist = Math.hypot(other.x - e.x, other.y - e.y);
                            if (dist < 350 && dist > 5) {
                                let pullPower = 300 * dt;
                                let angle = Math.atan2(e.y - other.y, e.x - other.x);
                                other.x += Math.cos(angle) * pullPower;
                                other.y += Math.sin(angle) * pullPower;
                            }
                        }
                    });
                }
                return; // Skip normal wandering/bouncing
            }
            else if (e.type.startsWith('gravitron')) {
                // 위성 탄환(satellites) 충돌 및 데미지 로직 (T1, T3 공통)
                if (e.satellites && e.satellites.length > 0) {
                    let timeOffset = performance.now() / 500;
                    // 배열을 뒤에서부터 순회하여 splice 안전하게 처리
                    for (let i = e.satellites.length - 1; i >= 0; i--) {
                        let s = e.satellites[i];
                        let currentAngle = s.angle + timeOffset;
                        let sx = e.x + Math.cos(currentAngle) * e.orbitRadius;
                        let sy = e.y + Math.sin(currentAngle) * e.orbitRadius;

                        // 다른 모든 적과 충돌 체크
                        for (let other of enemies) {
                            // 자신(gravitron)이 아니고, 죽지 않았으며, 특정 효과 더미가 아닌 적만 대상
                            if (other !== e && !other.dead && other.type !== 'laser_tick_dummy' && other.type !== 'blackhole_effect') {
                                let dist = Math.hypot(other.x - sx, other.y - sy);
                                // 적의 히트박스(radius)와 위성 탄환의 판정 거리(약 10px) 합
                                if (dist < other.radius + 10) {
                                    // 데미지 입힘 (T1~T3 붉은 적 등에게 유효하도록 1~2 데미지)
                                    let damage = other.type === 'red' && other.maxHp < 5 ? 1 : 10;
                                    other.hp -= damage;
                                    if (other.hp <= 0) killEnemy(other);

                                    // 충돌 파티클 효과
                                    for (let p = 0; p < 8; p++) {
                                        particles.push({
                                            x: sx, y: sy,
                                            vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200,
                                            life: 0.6, size: 3, color: s.color, type: 'sparkle'
                                        });
                                    }
                                    // 화면 흔들림 효과 살짝 추가
                                    triggerCameraShake(200, 3);

                                    // 탄환 소모
                                    e.satellites.splice(i, 1);
                                    break; // 해당 위성은 소멸했으므로 다음 위성으로
                                }
                            }
                        }
                    }
                }
            }
            else if (e.type === 'boss_krawl') {
                if (e.state === 'orbit') {
                    e.orbitAngle += e.orbitSpeed * dt;
                    e.x = tower.x + Math.cos(e.orbitAngle) * e.orbitRadius;
                    e.y = tower.y + Math.sin(e.orbitAngle) * e.orbitRadius;

                    e.mineTimer -= dt;
                    if (e.mineTimer <= 0) {
                        e.mineTimer = 2.0;
                        enemies.push({
                            type: 'mine', x: e.x, y: e.y, vx: 0, vy: 0, hp: 5, maxHp: 5, radius: 15,
                            mineTimer: 3.0 // 3 seconds before explosion
                        });
                    }

                    if (e.hp < e.maxHp * 0.5 && !e.laserPhaseTriggered) {
                        e.laserPhaseTriggered = true;
                        e.state = 'laser_charge';
                        e.stateTimer = 3.0; // Charge for 3 seconds
                        // Play warning
                        triggerCameraShake(3000, 35); // Violent shake for omega laser
                        waveClearTitle.textContent = "KRAWL: OMEGA LASER INITIATED!";
                        waveClearTitle.style.color = '#ff0000';
                        waveClearPanel.classList.remove('hidden');
                        setTimeout(() => { if (gameState === 'playing') waveClearPanel.classList.add('hidden'); }, 2000);
                    }
                } else if (e.state === 'laser_charge') {
                    e.stateTimer -= dt;
                    e.x += (Math.random() - 0.5) * 6; // strong shake
                    e.y += (Math.random() - 0.5) * 6;
                    if (e.stateTimer <= 0) {
                        e.state = 'laser_firing';
                        e.stateTimer = 5.0; // Fire for 5 seconds
                    }
                } else if (e.state === 'laser_firing') {
                    e.stateTimer -= dt;
                    let angle = Math.atan2(tower.y - e.y, tower.x - e.x);
                    let distToTower = Math.hypot(tower.x - e.x, tower.y - e.y);

                    let hitWall = null;
                    let hitDist = distToTower;

                    // Simple Raycast for Wall / RefractWall
                    for (let w of customWalls) {
                        for (let d = 0; d < distToTower; d += 15) {
                            let px = e.x + Math.cos(angle) * d;
                            let py = e.y + Math.sin(angle) * d;
                            if (px > w.x && px < w.x + w.width && py > w.y && py < w.y + w.height) {
                                if (w.type === 'Wall' || w.type === 'RefractWall') {
                                    hitWall = w;
                                    hitDist = d;
                                    break;
                                }
                            }
                        }
                        if (hitWall) break;
                    }

                    e.laserLine = { x2: e.x + Math.cos(angle) * hitDist, y2: e.y + Math.sin(angle) * hitDist };

                    if (hitWall) {
                        // Stun the boss
                        e.state = 'stunned';
                        e.stateTimer = 6.0; // 6s stun window
                        e.laserLine = null;
                        // Heavy visual effect for successful stun
                        for (let p = 0; p < 40; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 600, vy: (Math.random() - 0.5) * 600, life: 1.5, size: 4, color: '#00ffff', type: 'sparkle' });
                        particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 1.0, size: 150, color: '#00ffff', type: 'flash' });
                    } else {
                        // Damage tower continuously 
                        // To do this simply, we will decrease playerGold or spawn invisible enemies that tick danger
                        if (Math.random() < 0.2) enemies.push({ type: 'laser_tick_dummy', x: -100, y: -100, hp: 1, maxHp: 1, radius: 0, timer: 0.1 });
                    }

                    if (e.state === 'laser_firing' && e.stateTimer <= 0) {
                        e.state = 'orbit';
                        e.laserLine = null;
                    }
                } else if (e.state === 'stunned') {
                    e.stateTimer -= dt;
                    e.laserLine = null;
                    if (e.stateTimer <= 0) {
                        e.state = 'orbit';
                        e.laserPhaseTriggered = false; // Allows re-trigger if he stays under 50%
                    }
                }
                // NO return here, let it pass to collision block
            }
            else if (e.type === 'boss_mother_hive') {
                if (e.state === 'summoning') {
                    // 천천히 타워를 향해 접근
                    let angle = Math.atan2(tower.y - e.y, tower.x - e.x);
                    e.x += Math.cos(angle) * e.baseSpeed * dt;
                    e.y += Math.sin(angle) * e.baseSpeed * dt;

                    e.summonTimer -= dt;
                    if (e.summonTimer <= 0) {
                        e.summonTimer = 3.0; // 3초마다 잡몹 소환
                        let types = ['red', 'bomber', 'parasite'];
                        let t = types[Math.floor(Math.random() * types.length)];
                        let a = angle + (Math.random() > 0.5 ? 1.5 : -1.5); // 옆구리에서 스폰
                        spawnAnomalyEnemy(t, e.x + Math.cos(a) * 50, e.y + Math.sin(a) * 50, angle, 120);
                    }

                    // 필드 위 모든 잡몹 수 체크 (자신과 광선 등 제외)
                    let minionCount = enemies.filter(m => !m.dead && !m.type.startsWith('boss') && m.type !== 'mine' && m.type !== 'laser_tick_dummy' && m.type !== 'blackhole_effect').length;
                    if (minionCount > 10) {
                        e.state = 'sucking';
                        e.stateTimer = 5.0; // 5초간 블랙홀 흡입기 가동
                        e.minionsEaten = 0;
                        waveClearTitle.textContent = "MOTHER HIVE IS DEVOURING!";
                        waveClearTitle.style.color = '#ff00ff';
                        waveClearPanel.classList.remove('hidden');
                        setTimeout(() => waveClearPanel.classList.add('hidden'), 2000);
                    }
                } else if (e.state === 'sucking') {
                    e.stateTimer -= dt;
                    // 빨아들이기: 모든 minion을 자신에게로 당김. 닿으면 제거하고 스택.
                    enemies.forEach(m => {
                        if (!m.dead && !m.type.startsWith('boss') && m.type !== 'mine' && m.type !== 'laser_tick_dummy' && m.type !== 'blackhole_effect') {
                            let dist = Math.hypot(e.x - m.x, e.y - m.y);
                            if (dist < e.radius) {
                                m.dead = true;
                                e.minionsEaten++;
                                for (let p = 0; p < 10; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, life: 0.8, size: 3, color: '#9370db', type: 'sparkle' });
                            } else {
                                let angle = Math.atan2(e.y - m.y, e.x - m.x);
                                m.x += Math.cos(angle) * 400 * dt; // 강하게 당김
                                m.y += Math.sin(angle) * 400 * dt;
                            }
                        }
                    });

                    if (e.stateTimer <= 0) {
                        e.state = 'nova_firing';
                        e.stateTimer = 2.0;
                    }
                } else if (e.state === 'nova_firing') {
                    e.stateTimer -= dt;
                    // 초당 일정량의 스택을 샷으로 변환
                    if (e.minionsEaten > 0 && Math.random() < 0.3) {
                        e.minionsEaten--;
                        // 타워를 향해 무작위 확산 탄막 3발 쏘기
                        let angleToTower = Math.atan2(tower.y - e.y, tower.x - e.x);
                        for (let i = 0; i < 3; i++) {
                            let a = angleToTower + (Math.random() - 0.5) * 1.5;
                            spawnAnomalyEnemy('summon_minion', e.x, e.y, a, 300);
                        }
                    }
                    if (e.stateTimer <= 0 || e.minionsEaten <= 0) {
                        e.state = 'summoning';
                        e.minionsEaten = 0;
                    }
                }
                // NO return here
            }
            else if (e.type === 'boss_zenith') {
                if (e.state === 'blinking') {
                    e.stateTimer -= dt;
                    if (e.stateTimer <= 0) {
                        e.stateTimer = 3.0 + Math.random() * 2.0;
                        // 블링크 이펙트 (안료 흩뿌림)
                        for (let p = 0; p < 30; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, life: 1.0, size: 4, color: '#4682b4', type: 'sparkle' });
                        // 순간이동
                        let angle = Math.random() * Math.PI * 2;
                        let dist = 150 + Math.random() * 200;
                        e.x = tower.x + Math.cos(angle) * dist;
                        e.y = tower.y + Math.sin(angle) * dist;
                        // 도착 이펙트
                        for (let p = 0; p < 30; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, life: 1.0, size: 4, color: '#00ffff', type: 'sparkle' });
                    }
                }
                // 전역 탄환 감속 효과 (Anchor 패시브와 유사) - 총알 반복문에서 처리할 수도 있고, 게임 루프 상위에서 할 수도 있음.
                // 여기서는 패시브 실드 깜빡임 연출 시간
                e.shieldPulse += dt;

                // NO return here
            }
            else if (e.type === 'boss_labyrinth') {
                e.rotation += e.rotationSpeed * dt;

                e.nullifierTimer -= dt;
                if (e.nullifierTimer <= 0) {
                    e.nullifierTimer = 15.0; // Every 15s

                    waveClearTitle.textContent = "WALL PURGE PROTOCOL!";
                    waveClearTitle.style.color = '#ff0000';
                    document.querySelector('#wave-clear-panel h2').style.display = 'none';
                    document.querySelector('#wave-clear-panel .panel-buttons').style.display = 'none';
                    waveClearPanel.classList.remove('hidden');
                    setTimeout(() => { if (gameState === 'playing') waveClearPanel.classList.add('hidden'); }, 2000);

                    // Destroy all custom walls
                    customWalls.forEach(w => {
                        for (let p = 0; p < 15; p++) particles.push({ x: w.x + Math.random() * w.width, y: w.y + Math.random() * w.height, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, life: 1.0, size: 5, color: '#ff0000', type: 'sparkle' });
                    });
                    customWalls = [];
                }

                e.pulseTimer -= dt;
                if (e.pulseTimer <= 0 && e.subCoresList.some(sc => sc.active)) {
                    e.pulseTimer = 5.0;
                    // Local entrance: (0, 180). Convert to global:
                    let cos = Math.cos(e.rotation);
                    let sin = Math.sin(e.rotation);
                    let ex = e.x - 180 * sin;
                    let ey = e.y + 180 * cos;

                    spawnAnomalyEnemy('bomber', ex, ey, e.rotation + Math.PI / 2, 100);
                }
            }
            else if (e.type === 'laser_tick_dummy') {
                e.timer -= dt;
                if (e.timer <= 0) e.dead = true;
                return;
            }
            else if (e.type === 'mine') {
                e.mineTimer -= dt;
                if (e.mineTimer <= 0) {
                    e.dead = true;
                    // Explodes into 8 tiny bullets
                    for (let i = 0; i < 12; i++) {
                        let a = (Math.PI * 2 / 12) * i;
                        spawnAnomalyEnemy('summon_minion', e.x, e.y, a, 100);
                    }
                    for (let p = 0; p < 20; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, life: 0.8, size: 4, color: '#ff4455', type: 'sparkle' });
                    particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.5, size: 70, color: '#ffaa00', type: 'flash' });
                }
                // NO return here so it can be destroyed by bullets
            }

            // hitScale 감쇠 (피격 순간 1.28 → 1.0, dt 기반)
            if (e.hitScale > 1) e.hitScale = Math.max(1, e.hitScale - dt * 7);

            // Base movement
            if (e.slowTimer > 0) {
                e.slowTimer -= dt;
                const sf = e.slowFactor ?? 1;
                e.x += e.vx * dt * sf;
                e.y += e.vy * dt * sf;
            } else {
                e.x += e.vx * dt;
                e.y += e.vy * dt;
            }

            // --- Tower Collision Danger Mechanic ---
            // If not a boss and not a specific harmless effect, check collision with tower
            if (!e.dead && !e.type.startsWith('boss') && e.type !== 'laser_tick_dummy' && e.type !== 'blackhole_effect' && e.type !== 'meteorite_mineral') {
                let distToTower = Math.hypot(e.x - tower.x, e.y - tower.y);
                const collisionRadius = tower.radius + (e.radius || 15);

                if (distToTower < collisionRadius) {
                    if (!e.collidedWithTower) {
                        if (currentMode === 'observatory') {
                            const collisionDamage = Math.max(8, Math.round((e.maxHp || 1) * 0.9));
                            let remainingDamage = collisionDamage;
                            if ((tower.shield || 0) > 0) {
                                const absorbed = Math.min(tower.shield, remainingDamage);
                                tower.shield = Math.max(0, tower.shield - absorbed);
                                remainingDamage -= absorbed;
                                tower.shieldRegenLock = 3.5;
                                createFloatingText(tower.x, tower.y - 58, `-${absorbed} SHIELD`, "#66ddff");
                            }
                            if (remainingDamage > 0) {
                                tower.hp = Math.max(0, tower.hp - remainingDamage);
                                createFloatingText(tower.x, tower.y - 40, `-${remainingDamage} HP`, "#ff8844");
                            }
                            if (tower.hp <= 0 && !tower.isRepairing) {
                                if (hasSkill('EmergencyRepair')) {
                                    startObservatoryRepair();
                                } else {
                                    gameOver('status code 401: health reached zero');
                                }
                            }
                            updateObservatoryTowerHUD();
                        } else {
                            towerDangerPenalty++;
                        }
                        e.collidedWithTower = true;

                        // Trigger Tower Hit Effect
                        tower.hitFlash = 1.0;
                        tower.pulse = 1.3;
                        if (currentMode !== 'observatory') {
                            createFloatingText(tower.x, tower.y - 40, "DANGER +1", "#ff4444");
                        }
                        triggerCameraShake(300, 10);

                        // Hit particles
                        for (let p = 0; p < 15; p++) {
                            particles.push({
                                x: e.x, y: e.y,
                                vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300,
                                life: 0.6, size: 4, color: '#ff3300', type: 'sparkle'
                            });
                        }
                    }
                } else {
                    // Reset flag when monster leaves the tower area
                    e.collidedWithTower = false;
                }
            }

            // Bounce off map boundaries
            let hw = virtualWidth / 2;
            let hh = virtualHeight / 2;
            let minX = (canvas.width / 2) - hw;
            let maxX = (canvas.width / 2) + hw;
            let minY = (canvas.height / 2) - hh;
            let maxY = (canvas.height / 2) + hh;

            if (e.x < minX && e.vx < 0) e.vx *= -1;
            if (e.x > maxX && e.vx > 0) e.vx *= -1;
            if (e.y < minY && e.vy < 0) e.vy *= -1;
            if (e.y > maxY && e.vy > 0) e.vy *= -1;

            bullets.forEach((b, j) => {
                let dist = Math.hypot(e.x - b.x, e.y - b.y);
                let hitRadius = e.hasShield ? e.radius + 5 : e.radius; // Shield is rendered slightly larger
                if (e.type === 'boss_labyrinth') hitRadius = 300; // Big bound box early-out radius

                if (b.active !== false && dist < hitRadius + b.radius) {
                    // One-time Shield Logic (Buffer Node): Bounces bullet once then breaks
                    if (e.hasShield && e.type !== 'tanker' && !e.type.startsWith('boss_')) {
                        // Calculate reflection angle
                        let normalAngle = Math.atan2(b.y - e.y, b.x - e.x);
                        let speed = Math.hypot(b.vx, b.vy);
                        let moveAngle = Math.atan2(b.vy, b.vx);
                        let reflectAngle = 2 * normalAngle - moveAngle - Math.PI;

                        // Bounce the bullet
                        b.vx = Math.cos(reflectAngle) * speed;
                        b.vy = Math.sin(reflectAngle) * speed;

                        // Push bullet out to avoid overlapping
                        let overlap = (e.radius + b.radius) - dist + 5;
                        b.x += Math.cos(normalAngle) * overlap;
                        b.y += Math.sin(normalAngle) * overlap;

                        // Set reflection timer to prevent immediate re-collision
                        b.reflectedTimer = performance.now() + 500;

                        e.hasShield = false; // Shield used up
                        triggerExplosion(b.x, b.y, 40, 0, '#cc00ff');
                        spawnFloat("SHIELD DEPLETED", e.x, e.y, "#8a2be2");
                        return;
                    }

                    // Chakram Multi-hit (Saw) and Pierce logic
                    if (b.isChakram) {
                        let now = performance.now();
                        let cooldown = b.hitCooldowns ? b.hitCooldowns.get(e.id) : 0;
                        if (!cooldown || now > cooldown) {
                            // Apply damage
                            let dmg = b.damage || 1;
                            let actualDmg = Math.min(e.hp, dmg);
                            e.hp -= dmg;
                            qaTotalDamage += actualDmg;
                            e.hitFlash = now;

                            // Particles
                            for (let p = 0; p < 3; p++) particles.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 100, life: 0.3, size: 2, color: '#ff5500', type: 'sparkle' });

                            // Set cooldown for this enemy (once every 150ms)
                            if (!b.hitCooldowns) b.hitCooldowns = new Map();
                            b.hitCooldowns.set(e.id, now + 150);

                            // Pierce logic: decrement pierce on first contact with a new enemy
                            if (!b.hitEnemies) b.hitEnemies = new Set();
                            if (!b.hitEnemies.has(e.id)) {
                                b.hitEnemies.add(e.id);
                                b.pierce--;
                                if (b.pierce <= 0 && b.bounces <= 0) {
                                    b.active = false;
                                    return;
                                }
                            }

                            if (e.hp <= 0) {
                                killEnemy(e);
                                return;
                            }
                        }
                        return; // Chakram handles its own logic
                    }

                    // 자신이 태어났을 때 이미 타격했던 부모 몬스터는 분열 파편이 무시합니다 (다단히트 방지)
                    if (b.ignoredEnemies && b.ignoredEnemies.has(e)) return;

                    // Boss Labyrinth Collision Logic
                    if (e.type === 'boss_labyrinth') {
                        // 1. Transform bullet to Boss's Local Space (reverse rotation)
                        let dx = b.x - e.x;
                        let dy = b.y - e.y;
                        let cos = Math.cos(-e.rotation);
                        let sin = Math.sin(-e.rotation);
                        let lx = dx * cos - dy * sin;
                        let ly = dx * sin + dy * cos;
                        let lvx = b.vx * cos - b.vy * sin;
                        let lvy = b.vx * sin + b.vy * cos;

                        let hitWall = false, hitSubCore = null;
                        let hasActiveSubcores = e.subCoresList.some(sc => sc.active);
                        let activeWalls = e.localWalls.concat(hasActiveSubcores ? e.shieldWalls : []);

                        // 2. Local Wall Check
                        for (let w of activeWalls) {
                            let testX = lx;
                            let testY = ly;

                            if (lx < w.x) testX = w.x;
                            else if (lx > w.x + w.w) testX = w.x + w.w;
                            if (ly < w.y) testY = w.y;
                            else if (ly > w.y + w.h) testY = w.y + w.h;

                            let distX = lx - testX;
                            let distY = ly - testY;

                            if (Math.hypot(distX, distY) <= b.radius) {
                                hitWall = true;
                                // Bounce using AABB resolution in local space
                                let dLeft = (lx + b.radius) - w.x;
                                let dRight = (w.x + w.w) - (lx - b.radius);
                                let dTop = (ly + b.radius) - w.y;
                                let dBottom = (w.y + w.h) - (ly - b.radius);

                                let minD = Math.min(dLeft, dRight, dTop, dBottom);
                                if (minD === dLeft) { lvx = -Math.abs(lvx); lx = w.x - b.radius; }
                                else if (minD === dRight) { lvx = Math.abs(lvx); lx = w.x + w.w + b.radius; }
                                else if (minD === dTop) { lvy = -Math.abs(lvy); ly = w.y - b.radius; }
                                else if (minD === dBottom) { lvy = Math.abs(lvy); ly = w.y + w.h + b.radius; }
                                break;
                            }
                        }

                        // 3. Resolve Hit
                        if (hitWall) {
                            let cos2 = Math.cos(e.rotation);
                            let sin2 = Math.sin(e.rotation);
                            b.vx = lvx * cos2 - lvy * sin2;
                            b.vy = lvx * sin2 + lvy * cos2;
                            b.x = e.x + (lx * cos2 - ly * sin2);
                            b.y = e.y + (lx * sin2 + ly * cos2);

                            for (let p = 0; p < 3; p++) particles.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 100, life: 0.3, size: 2, color: '#ffd700', type: 'sparkle' });
                            return; // Done
                        }

                        // 4. Sub-cores Check
                        for (let sc of e.subCoresList) {
                            if (sc.active && Math.hypot(lx - sc.x, ly - sc.y) < sc.radius + b.radius) hitSubCore = sc;
                        }

                        if (hitSubCore) {
                            let actualDmg = Math.min(hitSubCore.hp, (b.damage || 1));
                            hitSubCore.hp -= (b.damage || 1);
                            qaTotalDamage += actualDmg;
                            b.active = false;
                            if (hitSubCore.hp <= 0) {
                                hitSubCore.active = false;
                                e.hitFlash = performance.now();
                                for (let k = 0; k < 8; k++) spawnAnomalyEnemy('summon_minion', e.x, e.y, Math.random() * Math.PI * 2, 100);
                            }
                            for (let p = 0; p < 10; p++) particles.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, life: 0.5, size: 3, color: '#00ffff', type: 'sparkle' });
                            return;
                        }

                        // 5. Main Core check
                        if (!hasActiveSubcores && Math.hypot(lx, ly) < e.radius + b.radius) {
                            let actualDmg = Math.min(e.hp, (b.damage || 1));
                            e.hp -= (b.damage || 1);
                            qaTotalDamage += actualDmg;
                            b.active = false;
                            e.hitFlash = performance.now();
                            for (let p = 0; p < 10; p++) particles.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, life: 0.5, size: 4, color: '#ff4455', type: 'sparkle' });
                            if (e.hp <= 0) killEnemy(e);
                            return;
                        }

                        return; // Normal general checks explicitly skipped bounds here!
                    }

                    // Elite Monster (T4), Tanker, Meteorite Reflection Logic
                    let hitArmor = false;

                    if (e.type.startsWith('meteorite_')) {
                        if (performance.now() < e.triggerCooldown) {
                            hitArmor = true; // Still rotating/cooling down, shield is 360 basically
                        } else {
                            let hitAngle = Math.atan2(b.y - e.y, b.x - e.x);
                            let diff = hitAngle - e.rotation;
                            diff = Math.atan2(Math.sin(diff), Math.cos(diff));

                            // Check if bullet entered the narrow gap
                            if (Math.abs(diff) > e.gapAngle) {
                                hitArmor = true; // Hit outer shell
                            } else {
                                // Penetrated the gap! Did it reach the core space?
                                if (dist < e.radius * 0.45) { // Hit core!
                                    e.triggerCooldown = performance.now() + 8000; // 8 seconds cooldown per jackpot
                                    b.active = false; // Bullet consumed
                                    e.hitFlash = performance.now();

                                    // Spawn success particles
                                    for (let p = 0; p < 20; p++) {
                                        particles.push({
                                            x: e.x, y: e.y, vx: (Math.random() - 0.5) * 400, vy: (Math.random() - 0.5) * 400,
                                            life: 1.5, size: 4, color: '#ffffff', type: 'sparkle'
                                        });
                                    }

                                    if (e.type === 'meteorite_nova') {
                                        for (let k = 0; k < 20; k++) {
                                            let a = (Math.PI * 2 / 20) * k;
                                            bullets.push({ attackPower: 1 + getSkillLevel('BulletAP'), x: e.x, y: e.y, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, radius: 8, damage: Math.max(5, b.damage * 2), active: true, color: '#ff00ff', isFragment: true });
                                        }
                                        // 총알 피격 시에도 운석 본체 삭제 및 폭발 효과
                                        e.dead = true;
                                        for (let p = 0; p < 15; p++) {
                                            particles.push({
                                                x: e.x, y: e.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200,
                                                life: 0.8, size: 8, color: '#ff00ff', type: 'flash'
                                            });
                                        }
                                    } else if (e.type === 'meteorite_blackhole') {
                                        // Spawns a persistent blackhole effect dummy enemy
                                        enemies.push({ type: 'blackhole_effect', x: e.x, y: e.y, hp: 10000, maxHp: 10000, radius: 0, lifeTimer: performance.now() + 4000, vx: 0, vy: 0 });
                                        // Add portal visual
                                        portals.push({ x: e.x, y: e.y, life: 1.0, radius: 60, maxRadius: 350, color: '#8a2be2', persistent: true });
                                    } else if (e.type === 'meteorite_treasure') {
                                        // 잭팟: 사방으로 돈(점수)과 경험치 재화가 50개 폭포처럼 쏟아짐
                                        for (let k = 0; k < 50; k++) {
                                            let angle = Math.random() * Math.PI * 2;
                                            let speed = 150 + Math.random() * 400; // 넓고 무작위하게 퍼짐
                                            let isXp = Math.random() < 0.2; // 20% 확률로 큰 경험치 덩어리
                                            dropItems.push({
                                                x: e.x, y: e.y,
                                                vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                                                type: isXp ? 'xp' : 'gold',
                                                value: isXp ? 50 : 200,
                                                radius: isXp ? 8 : 6,
                                                life: 15.0 // 15초 유지 후 사라짐
                                            });
                                        }
                                        e.dead = true;
                                        for (let p = 0; p < 40; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 500, vy: (Math.random() - 0.5) * 500, life: 2.0, size: 5, color: '#ffd700', type: 'sparkle' });
                                    } else if (e.type === 'meteorite_mineral') {
                                        let goldGain = 2000 + Math.floor(Math.random() * 2000);
                                        let shardGain = 10 + Math.floor(Math.random() * 20);
                                        if (currentMode === 'mine') {
                                            mineGold += goldGain;
                                            mineShards += shardGain;
                                            mineNodeCount++;
                                            if (mineGoldEl) mineGoldEl.textContent = mineGold;
                                            if (mineShardsEl) mineShardsEl.textContent = mineShards;
                                            if (mineNodesEl) mineNodesEl.textContent = mineNodeCount;
                                        }
                                        e.dead = true;
                                        for (let p = 0; p < 40; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 500, vy: (Math.random() - 0.5) * 500, life: 2.0, size: 5, color: '#ffd700', type: 'sparkle' });
                                    }
                                }
                                // Completely ignore normal hit/bounce checks as the bullet travels through gap or hits core
                                return;
                            }
                        }
                    }
                    else if (e.hasShield) { // Tanker front shield logic
                        b.passedShields = b.passedShields || new Set();
                        let recentlyReflected = b.reflectedTimer && performance.now() < b.reflectedTimer;
                        if (!b.passedShields.has(e) && !recentlyReflected) {
                            if (dist < e.radius - 20) { // core penetrated
                                b.passedShields.add(e);
                            } else {
                                let hitAngle = Math.atan2(b.y - e.y, b.x - e.x);
                                let angleToCenter = Math.atan2(tower.y - e.y, tower.x - e.x);
                                let diff = hitAngle - angleToCenter;
                                diff = Math.atan2(Math.sin(diff), Math.cos(diff));

                                // 정확한 총알의 부피각도를 반영
                                let bulletAng = Math.asin(Math.min(1, b.radius / Math.max(1, dist))) * 0.5;

                                if (Math.abs(diff) <= Math.PI / 3 + bulletAng) {
                                    hitArmor = true;
                                }
                            }
                        }
                    }
                    else if (e.maxHp >= 5 && e.hp > 0 && e.type === 'red') {
                        b.passedShields = b.passedShields || new Set();

                        // 방패에 막 튕긴 총알은 0.15초 동안 다시 장갑에 부딪히지 않음 (터널링, 다단히트 완벽 방지)
                        let recentlyReflected = b.reflectedTimer && performance.now() < b.reflectedTimer;

                        if (!b.passedShields.has(e) && !recentlyReflected) {
                            // 총알이 무사히 장갑 두께(Outer Shell)를 25px 이상 뚫고 뱃속 깊은 빈 공간(허공)으로 들어온 상태라면
                            // 더 이상 외부 장갑의 회전이나 뒷면 각도에 간섭받지 않고 프리패스로 코어로 직진하도록 권한(passedShields)을 즉시 부여합니다!
                            if (dist < e.radius - 25) {
                                b.passedShields.add(e);
                            } else {
                                let hitAngle = Math.atan2(b.y - e.y, b.x - e.x);

                                if (b.isUltimate && !(b.isDualBowBullet) && !e.type.startsWith('boss_')) {
                                    // 다른 무기 궁극기는 관통 유지, 듀얼 보우 궁극기는 여기서 b.active = false로 처리됨
                                    if (!b.ignoredEnemies) b.ignoredEnemies = new Set();
                                    b.ignoredEnemies.add(e);
                                } else {
                                    b.active = false;
                                }

                                let totalArcs = e.maxHp;
                                let arcSpan = (Math.PI * 2) / totalArcs;
                                let gapAngle = totalArcs > 1 ? arcSpan * 0.6 : 0;
                                let solidAngle = arcSpan - gapAngle; // 실제 장갑이 있는 비중 길이

                                // 수정: e.vx에 따른 역회전 연산 제거 (vx가 0에 가까우면 부호가 무작위로 바뀌며 장갑이 덜덜거림=터널링 발생 원인)
                                let rot = (e.radius * 2.5) + (timestamp / 1500);

                                for (let k = 0; k < e.maxHp; k++) {
                                    // 각 장갑 조각의 정확한 '중앙 각도' (수정: 시작점이 아니라 조각의 중앙점)
                                    let pieceCenter = rot + k * arcSpan + (arcSpan / 2);

                                    // hitAngle과 장갑 조각 중앙 각도의 차이 구하기 (-PI ~ PI 범위로 정규화)
                                    let diff = hitAngle - pieceCenter;
                                    diff = Math.atan2(Math.sin(diff), Math.cos(diff));

                                    // 이 차이의 절대값이 장갑 절반 길이(solidAngle / 2) + 약간의 총알 오차 이내면 충돌
                                    let bulletAng = Math.asin(Math.min(1, b.radius / Math.max(1, dist))) * 0.5;

                                    if (Math.abs(diff) <= (solidAngle / 2) + bulletAng) {
                                        hitArmor = true;
                                        break;
                                    }
                                }

                                // (주의) 이전 버전에 있던 치명적인 버그인 if (!hitArmor) b.passedShields.add(e); 삭제 완료
                                // 밖에서 잠깐 틈새를 봤다고 통과했다고 속단하지 않고, 완전히 안으로 파고들어갔을 때만(dist < e.radius - 25) 인정함!
                            }
                        }
                    }

                    if (hitArmor) {
                        // 원래의 직관적인 '반사(Bounce)' 로직으로 복구하되 다단 히트를 막습니다.
                        let normalAngle = Math.atan2(b.y - e.y, b.x - e.x);
                        let speed = Math.hypot(b.vx, b.vy);
                        let moveAngle = Math.atan2(b.vy, b.vx);

                        let reflectAngle = 2 * normalAngle - moveAngle - Math.PI;

                        b.vx = Math.cos(reflectAngle) * speed;
                        b.vy = Math.sin(reflectAngle) * speed;

                        // Push bullet exactly outside the surface curve to prevent getting stuck
                        let overlap = (e.radius + b.radius) - dist + 10;
                        if (overlap > 0) {
                            b.x += Math.cos(normalAngle) * overlap;
                            b.y += Math.sin(normalAngle) * overlap;
                        }

                        // 0.5초 동안 장갑판(Armor) 체크를 생략하게 해서, 덜덜거리며 여러 번 튕기는 버그 완벽 차단!
                        b.reflectedTimer = performance.now() + 500;

                        // 마찰 불꽃 이펙트
                        for (let p = 0; p < 4; p++) {
                            particles.push({
                                x: b.x - Math.cos(normalAngle) * b.radius, y: b.y - Math.sin(normalAngle) * b.radius,
                                vx: (Math.random() - 0.5) * 150, vy: (Math.random() - 0.5) * 150,
                                life: 0.4, size: 2, color: '#9e9e9e', type: 'sparkle'
                            });
                        }

                        return; // Skip damage logic
                    }

                    // If not hit armor, make sure it hits the CORE before damage
                    let coreRadius = e.radius; // 기본 히트박스는 몹의 고유 반지름(디자인)과 동일하게 설정합니다.

                    // 단, 장갑이 깎여나가는 기본 빨강 몹(red)에 한해서만 체력에 비례한 히트박스 축소를 적용합니다.
                    if (e.type === 'red') {
                        let currentVisualRadius = e.maxHp >= 5 ? e.radius : e.radius - ((e.maxHp - e.hp) * 6);
                        coreRadius = (e.maxHp >= 5) ? Math.max(10, e.radius - 28) : currentVisualRadius;
                    }

                    if (dist < coreRadius + b.radius) {
                        // 제니스 보스 직사 투사체 면역 기믹
                        if (e.type === 'boss_zenith' && !b.isZenithReflected) {
                            b.active = false;
                            // 튕겨나가는 작은 불꽃 하나 연출
                            particles.push({ x: b.x, y: b.y, vx: -b.vx * 0.5, vy: -b.vy * 0.5, life: 0.5, size: 3, color: '#00ffff', type: 'sparkle' });
                            return; // 스킵해서 체력을 깎지 않음
                        }

                        // Base Hit Registration
                        if (!hitArmor) {
                            let dmg = b.damage || 1;
                            let baseAtk = b.attackPower || 1;

                            // --- Observatory Multipliers ---
                            if (currentMode === 'observatory') {
                                const atkMult = getObsAtkMult();
                                const crit = checkObsCrit();
                                dmg *= (atkMult * crit.mult);
                                baseAtk *= (atkMult * crit.mult);

                                if (crit.isCrit) {
                                    spawnFloat("CRIT!", e.x, e.y, "#00ffff");
                                }
                            }

                            if (alarmTimer > 0) dmg *= 1.5; // Alarm effect: 50% more damage
                            let hpReduced = false;
                            if (((e.type === 'red' && e.maxHp < 5) || e.type === 'explosive_box' || e.type === 'vault_box' || e.type.endsWith('_box')) && alarmTimer <= 0) {
                                dmg = baseAtk; // 테두리가 있는 T1~T3 붉은 몬스터 및 구조물은 탄환의 공격력만큼 감소
                                if (e.maxHp > 1 && e.hp > baseAtk) { // 껍질이 남아 있을 때 (즉사하지 않을 때) 파편 15개 연출 추가
                                    hpReduced = true;
                                }
                            }
                            let actualDmg = Math.min(e.hp, dmg);
                            e.hp -= dmg;
                            qaTotalDamage += actualDmg;

                            if (b.isUltimate && !(b.isDualBowBullet) && !(b.isDualTriggerBullet) && !e.type.startsWith('boss_')) {
                                // 다른 무기 궁극기는 관통 유지, 듀얼 보우 및 듀얼 트리거 궁극기는 여기서 b.active = false로 처리됨
                                if (!b.ignoredEnemies) b.ignoredEnemies = new Set();
                                b.ignoredEnemies.add(e);
                            } else {
                                b.active = false;
                            }

                            if (hpReduced) {
                                for (let p = 0; p < 15; p++) {
                                    let angle = Math.random() * Math.PI * 2;
                                    let speed = 100 + Math.random() * 250;
                                    particles.push({
                                        x: e.x, y: e.y,
                                        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                                        life: 1.0,  // 사망 연출과 동일한 지속시간
                                        size: 2 + Math.random() * 4, // 사망 연출과 동일한 사이즈 (기존 3에서 4로 변경)
                                        color: e.color || ((e.type === 'red' || e.type === 'tanker' || e.type === 'bomber') ? '#ff003c' : '#fff'),
                                        angle: angle,
                                        rotSpeed: (Math.random() - 0.5) * 10
                                    });
                                }
                            }

                            // Split Shot implementation for global skill
                            let splitShotLevel = getSkillLevel('SplitShot');
                            if (splitShotLevel > 0 && !b.isFragment) {
                                let baseAngle = Math.atan2(b.vy, b.vx);
                                let spread = Math.PI / 4; // 45 degrees
                                let speed = Math.hypot(b.vx, b.vy) * 0.8;

                                bullets.push({
                                    attackPower: 1 + getSkillLevel('BulletAP'),
                                    x: b.x, y: b.y,
                                    vx: Math.cos(baseAngle + spread) * speed,
                                    vy: Math.sin(baseAngle + spread) * speed,
                                    radius: b.radius, // 데미지(크기) 원본과 동일하게
                                    damage: dmg,
                                    isFragment: true, // 파편은 다시 분열하지 않음
                                    passedShields: b.passedShields ? new Set(b.passedShields) : new Set(), // 파편도 부모가 통과한 장갑 위상 그대로 상속
                                    ignoredEnemies: new Set([e]) // 자기가 태어난 몬스터는 다단히트하지 않고 관통
                                });
                                bullets.push({
                                    attackPower: 1 + getSkillLevel('BulletAP'),
                                    x: b.x, y: b.y,
                                    vx: Math.cos(baseAngle - spread) * speed,
                                    vy: Math.sin(baseAngle - spread) * speed,
                                    radius: b.radius,
                                    damage: dmg,
                                    isFragment: true,
                                    passedShields: b.passedShields ? new Set(b.passedShields) : new Set(),
                                    ignoredEnemies: new Set([e])
                                });
                            }
                        }

                        if (e.hp <= 0) {
                            killEnemy(e);
                        } else if (e.type === 'mineral_node') {
                            // [NEW] Drop 1 Gold per hit as requested
                            const goldLuck = (getSkillLevel('LuckyMining1') * 0.01) + (getSkillLevel('LuckyMining2') * 0.02);
                            let dropCount = 1;
                            if (Math.random() < goldLuck) dropCount++;

                            for (let i = 0; i < dropCount; i++) {
                                let dropAngle = Math.random() * Math.PI * 2;
                                let dropSpeed = 120 + Math.random() * 180;
                                dropItems.push({
                                    x: e.x, y: e.y,
                                    vx: Math.cos(dropAngle) * dropSpeed,
                                    vy: Math.sin(dropAngle) * dropSpeed,
                                    type: 'gold', value: 1, radius: 7, life: 40.0
                                });
                            }

                            // Visual feedback for hitting the ore
                            e.hitFlash = performance.now();
                            triggerCameraShake(150, 5);

                            // Original mechanism: Spawn minion every 5 damage
                            if (e.lastMinedHp - e.hp >= 5) {
                                e.lastMinedHp = e.hp;
                                let spawnAngle = Math.random() * Math.PI * 2;
                                spawnAnomalyEnemy('summon_minion', e.x, e.y, spawnAngle, 100);
                            }
                        }
                    }
                } // Close if (dist < coreRadius + b.radius)
            });
        });

        // Final cleanup of dead objects
        bullets = bullets.filter(b => b.active !== false);
        enemies = enemies.filter(e => !e.dead || e.deathAnimTime > 0);
        // Update particles
        particles.forEach(p => {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            // Apply friction
            p.vx *= 0.98;
            p.vy *= 0.98;
            p.life -= dt * (p.type === 'flash' ? 3.0 : 1.2);
            if (p.angle !== undefined) p.angle += p.rotSpeed * dt;
        });
        particles = particles.filter(p => p.life > 0);

        // Update Drop Items
        dropItems.forEach(item => {
            item.x += item.vx * dt;
            item.y += item.vy * dt;
            // Friction to slow them down smoothly
            item.vx *= 0.95;
            item.vy *= 0.95;
            item.life -= dt;
            // 랜덤 박스 펄스 타이머
            if (item.type === 'loot_box') item.pulseT = (item.pulseT || 0) + dt;

            // Bounce off map boundaries
            let hw = virtualWidth / 2;
            let hh = virtualHeight / 2;
            let minX = (canvas.width / 2) - hw;
            let maxX = (canvas.width / 2) + hw;
            let minY = (canvas.height / 2) - hh;
            let maxY = (canvas.height / 2) + hh;

            if (item.x < minX && item.vx < 0) item.vx *= -1;
            if (item.x > maxX && item.vx > 0) item.vx *= -1;
            if (item.y < minY && item.vy < 0) item.vy *= -1;
            if (item.y > maxY && item.vy > 0) item.vy *= -1;

            // [OPTIMIZATION] Scale pickup radius based on game zoom
            if (!item.collected) {
                let baseRadius = (currentMode === 'mine' ? 120 : 60);
                let pickupRadius = baseRadius / Math.sqrt(gameScale);

                let distToMouse = Math.hypot(item.x - gameMouseX, item.y - gameMouseY);
                let distToTower = Math.hypot(item.x - tower.x, item.y - tower.y);

                // [NEW] Global Magnet Power-up Effect
                if (globalMagnetTimer > 0) {
                    // Extremely strong vacuum pulling to tower
                    let angle = Math.atan2(tower.y - item.y, tower.x - item.x);
                    let force = 4000; // Stronger pull
                    item.vx += Math.cos(angle) * force * dt;
                    item.vy += Math.sin(angle) * force * dt;
                }

                // Collection Check (Mouse OR Tower if Magnet active)
                const isVacuuming = (globalMagnetTimer > 0);
                const towerPickupRange = currentMode === 'mine' ? 120 : 80;

                if (distToMouse < pickupRadius || (isVacuuming && distToTower < towerPickupRange) || (currentMode === 'mine' && distToTower < 120)) {
                    // 수집 이펙트 및 스코어 증가
                    item.collected = true;
                    if (item.type === 'gold') {
                        playerGold += item.value;
                        qaTotalGold += item.value;
                        waveGoldGain += item.value; // Track gold for wave summary
                        updateGoldHUD();
                        // In mine mode: the manually collected gold also adds to the mine session counter
                        if (currentMode === 'mine') {
                            mineGold += item.value;
                            if (mineGoldEl) mineGoldEl.textContent = mineGold;
                        }
                        saveProgress();
                        // 광산 모드: 돈 먹는 화려한 코인 이펩트
                        if (currentMode === 'mine') {
                            // 황금 코인들이 어러 방향으로 툴어오르는 팬 클러스
                            for (let c = 0; c < 8; c++) {
                                let ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9; // mostly upward
                                let spd = 120 + Math.random() * 200;
                                particles.push({ x: item.x, y: item.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0.8, size: 5 + Math.random() * 4, color: c % 2 === 0 ? '#ffd700' : '#ffaa00', type: 'coin' });
                            }
                            // 반짝이는 괈드 링 플래시
                            particles.push({ x: item.x, y: item.y, vx: 0, vy: 0, life: 0.4, size: 40, color: '#ffd700', type: 'flash' });
                            // +금액 텍스트 파티클 (type: 'goldtext')
                            particles.push({ x: item.x, y: item.y - 10, vx: 0, vy: -80, life: 1.0, size: 14, color: '#ffd700', type: 'goldtext', text: `+${item.value}` });
                        } else {
                            // 일반 모드는 간단한 파티클
                            particles.push({ x: item.x, y: item.y, vx: 0, vy: -50, life: 0.5, size: 3, color: '#ffd700', type: 'sparkle' });
                            // 획득 시 만족도를 위해 +금액 텍스트 추가
                            particles.push({ x: item.x, y: item.y - 10, vx: 0, vy: -80, life: 1.0, size: 14, color: '#ffd700', type: 'goldtext', text: `+${item.value}` });
                        }
                    } else if (item.type === 'auto_weapon_core') {
                        item.collected = true;
                        let freeSlotIdx = tower.autoWeaponSlots.indexOf(null);
                        const types = Object.keys(AUTO_WEAPON_CLASSES);
                        const randomType = types[Math.floor(Math.random() * types.length)];

                        if (freeSlotIdx !== -1) {
                            tower.autoWeaponSlots[freeSlotIdx] = { type: randomType, timer: 0 };
                        } else {
                            let replaceIdx = Math.floor(Math.random() * 2);
                            tower.autoWeaponSlots[replaceIdx] = { type: randomType, timer: 0 };
                        }
                        updateAutoWeaponHUD();
                        tower.pulse = 1.2;
                        triggerCameraShake(100, 5);
                    } else if (item.type === 'magnet_item') {
                        // [NEW] Activate Global Magnet Vacuum
                        globalMagnetTimer = 10.0; // 10 seconds of glory
                        particles.push({ x: item.x, y: item.y, vx: 0, vy: 0, life: 1.0, size: 200, color: '#00ffff', type: 'flash' });
                        // Big text indicator
                        particles.push({ x: item.x, y: item.y - 30, vx: 0, vy: -120, life: 2.0, size: 24, color: '#00ffff', type: 'goldtext', text: '🧲 MAGNET ACTIVE! 🧲' });
                        for (let i = 0; i < 20; i++) {
                            let a = Math.random() * Math.PI * 2;
                            let s = 200 + Math.random() * 300;
                            particles.push({ x: item.x, y: item.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.8, size: 5, color: '#00ffff', type: 'sparkle' });
                        }
                    } else if (item.type === 'xp') {
                        addXP(item.value);
                        particles.push({ x: item.x, y: item.y, vx: 0, vy: -50, life: 0.5, size: 4, color: '#00ffff', type: 'sparkle' });
                    } else if (item.type === 'eternity_shard') {
                        playerEternityShards = (typeof playerEternityShards !== 'undefined' ? playerEternityShards : 0) + item.value;
                        updateHUD(); // Update the HUD to show new shard count

                        // Add pulse effect
                        if (hudShards) {
                            hudShards.classList.remove('shard-pulse');
                            void hudShards.offsetWidth; // Force reflow
                            hudShards.classList.add('shard-pulse');
                        }

                        saveProgress();
                        // 보라색 영롱한 조각 이펙트
                        for (let i = 0; i < 3; i++) particles.push({ x: item.x, y: item.y, vx: (Math.random() - 0.5) * 100, vy: -50 - Math.random() * 50, life: 0.8, size: 5, color: '#e066ff', type: 'sparkle' });
                    } else if (item.type === 'jewel_box') {
                        openJewelBox();
                        for (let i = 0; i < 20; i++) particles.push({ x: item.x, y: item.y, vx: (Math.random() - 0.5) * 150, vy: (Math.random() - 0.5) * 150, life: 1.0, size: 6, color: '#ff00ff', type: 'sparkle' });
                    } else if (item.type === 'loot_box') {
                        // 상자를 인벤토리에 추가 (개봉은 인벤토리에서)
                        const invItemId = 'loot_box_' + item.rarity;
                        const cfg2 = LOOT_BOX_RARITIES[item.rarity] || LOOT_BOX_RARITIES.common;
                        const added = addGameInventoryItem(invItemId, 1);
                        const col2 = cfg2.glow;
                        // 수집 파티클
                        for (let i = 0; i < 10; i++) {
                            const a = Math.random() * Math.PI * 2;
                            particles.push({ x: item.x, y: item.y, vx: Math.cos(a) * (80 + Math.random() * 120), vy: Math.sin(a) * (80 + Math.random() * 120), life: 0.6, size: 3 + Math.random() * 3, color: col2, type: 'sparkle' });
                        }
                        particles.push({ x: item.x, y: item.y - 12, vx: 0, vy: -65, life: 1.1,
                            size: 12, color: col2, type: 'goldtext',
                            text: added ? `📦 ${cfg2.label} 획득!` : `📦 인벤 가득!` });
                    } else if (item.type === 'mine_timer') {
                        if (currentMode === 'mine') {
                            mineTimeLeft += item.value;
                            // Visual feedback
                            particles.push({ x: item.x, y: item.y - 20, vx: 0, vy: -100, life: 1.2, size: 16, color: '#00ff00', type: 'goldtext', text: `+${item.value} SEC!` });
                            // Flash the countdown UI
                            if (mineCountdownEl) {
                                mineCountdownEl.style.color = '#00ff00';
                                setTimeout(() => { if (mineCountdownEl) mineCountdownEl.style.color = '#ffaa00'; }, 300);
                            }
                        } else {
                            playerMineTime += item.value;
                            particles.push({ x: item.x, y: item.y - 20, vx: 0, vy: -100, life: 1.2, size: 16, color: '#ffd700', type: 'goldtext', text: `MINE KEY GET!` });
                        }
                        for (let i = 0; i < 15; i++) {
                            let a = Math.random() * Math.PI * 2;
                            let s = 100 + Math.random() * 150;
                            particles.push({ x: item.x, y: item.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.8, size: 4, color: currentMode === 'mine' ? '#00ff00' : '#8a2be2', type: 'sparkle' });
                        }
                        updateHUD();
                    } else if (item.type === 'material') {
                        const mid = item.materialId;
                        playerMaterials[mid] = (playerMaterials[mid] || 0) + item.value;
                        saveProgress();
                        // Visual feedback
                        particles.push({ x: item.x, y: item.y - 20, vx: 0, vy: -100, life: 1.2, size: 14, color: item.color, type: 'goldtext', text: `+1 ${item.label}` });
                        for (let i = 0; i < 10; i++) {
                            particles.push({ x: item.x, y: item.y, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, life: 0.5, size: 3, color: item.color, type: 'sparkle' });
                        }
                    }
                }
            }
        });
        dropItems = dropItems.filter(item => item.life > 0 && !item.collected);

        // === MINE MODE: Enemies chase and steal dropped gold coins ===
        if (currentMode === 'mine') {
            dropItems.forEach(item => {
                if (item.collected || item.type !== 'gold') return;
                // Tag gold as 'fleeable' so enemies can target it without a ref loop
                enemies.forEach(e => {
                    if (e.dead || e.type === 'mineral_node') return;
                    let distToGold = Math.hypot(e.x - item.x, e.y - item.y);
                    // Within chase range: 220px - move toward gold
                    if (distToGold < 220 && !item.collected) {
                        let steerAngle = Math.atan2(item.y - e.y, item.x - e.x);
                        let steerSpeed = 80;
                        e.vx = Math.cos(steerAngle) * steerSpeed;
                        e.vy = Math.sin(steerAngle) * steerSpeed;
                    }
                    // Within steal range: 20px - eat the gold!
                    if (distToGold < 20 && !item.collected) {
                        item.collected = true;
                        const stolenAmt = item.value || 0;
                        // Subtract from mine session accumulator
                        if (currentMode === 'mine') {
                            mineGold = Math.max(0, mineGold - stolenAmt);
                            if (mineGoldEl) mineGoldEl.textContent = mineGold;
                        }
                        // Red x-mark flash to show theft
                        for (let p = 0; p < 8; p++) particles.push({ x: item.x, y: item.y, vx: (Math.random() - 0.5) * 150, vy: (Math.random() - 0.5) * 150, life: 0.7, size: 4, color: '#ff3333', type: 'sparkle' });
                        particles.push({ x: item.x, y: item.y + 10, vx: 0, vy: -80, life: 0.9, size: 5, color: '#ff4444', type: 'sparkle' });
                    }
                });
            });
            // Re-filter after potential enemy collection
            dropItems = dropItems.filter(item => item.life > 0 && !item.collected);

            // === SPECIAL ENEMY AI (mine mode) ===
            const _lvCfg = MINE_LEVELS[selectedMineLevel] || MINE_LEVELS[1];
            const _stealR = _lvCfg.stealRadius || 0;
            enemies.forEach(e => {
                if (e.dead) return;
                // Gold Thief: hunts gold coins at stealRadius, eat within 18px
                if (e.type === 'gold_thief') {
                    let nearest = null, ndist = Infinity;
                    dropItems.forEach(it => { if (!it.collected && it.type === 'gold') { let d = Math.hypot(e.x - it.x, e.y - it.y); if (d < ndist) { ndist = d; nearest = it; } } });
                    if (nearest && ndist < _stealR) {
                        let a = Math.atan2(nearest.y - e.y, nearest.x - e.x);
                        e.vx = Math.cos(a) * 160; e.vy = Math.sin(a) * 160;
                    }
                    if (nearest && ndist < 18 && !nearest.collected) {
                        nearest.collected = true;
                        mineGold = Math.max(0, mineGold - (nearest.value || 0));
                        if (mineGoldEl) mineGoldEl.textContent = mineGold;
                        for (let p = 0; p < 5; p++) particles.push({ x: nearest.x, y: nearest.y, vx: (Math.random() - 0.5) * 100, vy: -80 - Math.random() * 60, life: 0.6, size: 4, color: '#ff2200', type: 'sparkle' });
                    }
                }
                // Rush Guardian: speed burst below 30% HP
                if (e.type === 'rush_guardian') {
                    if (e.hp < e.maxHp * 0.3 && !e._rushing) {
                        e._rushing = true;
                        let a = Math.atan2(tower.y - e.y, tower.x - e.x);
                        e.vx = Math.cos(a) * 350; e.vy = Math.sin(a) * 350;
                        for (let p = 0; p < 6; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, life: 0.5, size: 5, color: '#ff4400', type: 'sparkle' });
                    }
                }
            });
            dropItems = dropItems.filter(item => item.life > 0 && !item.collected);
        }

        // Update Portals
        portals.forEach(p => {
            if (p.persistent) {
                p.life -= dt * 0.2; // Slow decay for persistent portals
            } else {
                p.life -= dt * 1.5; // Fast decay for normal spawns
            }
            p.radius = p.maxRadius * (1 - p.life * 0.5);
        });
        portals = portals.filter(p => p.life > 0);

        if (gameState === 'playing') {
            updateGaugesUI();

            // Observatory Mode Logic: Auto-target nearest enemy
            if (false && currentMode === 'observatory') {
                isAttackMode = false;

                // --- Auto Repair Upgrade ---
                const repairLvl = observatoryUpgrades.autoRepair || 0;
                if (repairLvl > 0) {
                    if (typeof this._repairAccum === 'undefined') this._repairAccum = 0;
                    this._repairAccum += dt * (repairLvl * 0.5); // 0.5 HP per level per second
                    if (this._repairAccum >= 1) {
                        const heal = Math.floor(this._repairAccum);
                        tower.hp = Math.min(tower.maxHp, tower.hp + heal);
                        this._repairAccum -= heal;
                    }
                }

                const target = findNearestEnemy();

                // --- Observatory Tower Regen Skill ---
                const regenLvl = obsTowerSkills.T_REGEN || 0;
                if (regenLvl > 0) {
                    if (typeof this._obsRegenAccum === 'undefined') this._obsRegenAccum = 0;
                    // Heal approx 0.2 HP per level per second
                    this._obsRegenAccum += dt * (regenLvl * 0.2);
                    if (this._obsRegenAccum >= 1) {
                        const heal = Math.floor(this._obsRegenAccum);
                        tower.hp = Math.min(tower.maxHp, tower.hp + heal);
                        this._obsRegenAccum -= heal;
                    }
                }
                if (target) {
                    if (!observatoryTarget || observatoryTarget !== target) {
                        addObservatoryLog("NEW TARGET ACQUIRED");
                    }
                    
                    // --- Pivot Speed (Smooth Tracking) ---
                    const pivotLvl = observatoryUpgrades.pivotSpeed || 0;
                    const trackingWeight = 0.1 + (pivotLvl * 0.15); // Base 10% + 15% per level
                    gameMouseX += (target.x - gameMouseX) * trackingWeight;
                    gameMouseY += (target.y - gameMouseY) * trackingWeight;
                    
                    observatoryTarget = target;
                } else {
                    isAttackMode = false; // Stop firing if no target
                }
            } else if (currentMode === 'normal' || currentMode === 'test' || currentMode === 'mine') {
                // In normal modes, isAttackMode is toggled by player
                // No forced target selection
            }
        }
        render();

        // Draw Observatory System Logs (Above UI layer)
        if (currentMode === 'observatory') {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.font = '12px Orbitron';
            observatoryLogs.forEach((log, i) => {
                ctx.fillStyle = `rgba(204, 102, 255, ${log.life / 3.0})`;
                ctx.fillText(`[SYSTEM] ${log.text}`, 20, 100 + i * 20);
            });

            // "OBSERVATION ACTIVE" main indicator
            ctx.fillStyle = '#cc66ff';
            ctx.font = 'bold 14px Orbitron';
            ctx.fillText("● OBSERVATION ACTIVE", 20, 70);
            ctx.strokeStyle = '#cc66ff';
            ctx.lineWidth = 1;
            ctx.strokeRect(15, 55, 200, 25);
        }

        // Update Observatory Logs
        if (currentMode === 'observatory') {
            observatoryLogs.forEach(log => log.life -= dt);
            observatoryLogs = observatoryLogs.filter(log => log.life > 0);
        }
    } catch (e) {
        console.error("Game Loop Error:", e);
    } finally {
        requestAnimationFrame(gameLoop);
    }
}

function render() {
    // Force Identity Transform at start of every frame to prevent drift from past unclosed saves
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    try {
        if (cameraShakeTime > 0 && gameState === 'playing') {
            let sx = (Math.random() - 0.5) * cameraShakeIntensity;
            let sy = (Math.random() - 0.5) * cameraShakeIntensity;
            canvas.style.transform = `translate(${sx}px, ${sy}px)`;
        } else {
            canvas.style.transform = '';
        }

        if (currentMode === 'mine') {
            const mineLvCfg = MINE_LEVELS[selectedMineLevel] || MINE_LEVELS[1];
            ctx.fillStyle = mineLvCfg.bg;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        } else if (currentMode === 'observatory') {
            ctx.fillStyle = '#0a0510'; // Deep obsidian purple
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        if (gameState === 'lobby') return;

        ctx.save();
        const safeScale = Math.max(0.1, gameScale || 1.0);
        if (currentMode === 'observatory') {
            // Smooth zoom for observatory mode
            targetScale = 0.8; 
            gameScale += (targetScale - gameScale) * 0.05;
        }

        ctx.translate(tower.x, tower.y);
        ctx.scale(safeScale, safeScale);
        ctx.translate(-tower.x, -tower.y);


        // Draw Playing Area Grid
        let hw = virtualWidth / 2;
        let hh = virtualHeight / 2;
        let minX = canvas.width / 2 - hw;
        let maxX = canvas.width / 2 + hw;
        let minY = canvas.height / 2 - hh;
        let maxY = canvas.height / 2 + hh;

        const gridStyle = currentMode === 'mine'
            ? (MINE_LEVELS[selectedMineLevel] || MINE_LEVELS[1]).grid
            : (currentMode === 'observatory' ? 'rgba(200, 100, 255, 0.15)' : 'rgba(0, 255, 255, 0.1)');
        ctx.strokeStyle = gridStyle;
        ctx.lineWidth = 1;
        for (let x = minX; x <= maxX + 1; x += 50) { ctx.beginPath(); ctx.moveTo(x, minY); ctx.lineTo(x, maxY); ctx.stroke(); }
        for (let y = minY; y <= maxY + 1; y += 50) { ctx.beginPath(); ctx.moveTo(minX, y); ctx.lineTo(maxX, y); ctx.stroke(); }

        // Draw Map Border (튕기는 부분 테두리)
        ctx.strokeStyle = currentMode === 'mine' ? 'rgba(255,255,255,0.4)' : (currentMode === 'observatory' ? '#cc66ff' : '#00ffff');
        ctx.lineWidth = 4;
        ctx.strokeRect(minX, minY, virtualWidth, virtualHeight);

        if (mapBoundary) mapBoundary.draw(ctx);

        // Observatory Target Marker
        if (currentMode === 'observatory' && observatoryTarget && !observatoryTarget.dead) {
            ctx.strokeStyle = '#cc66ff';
            ctx.lineWidth = 2;
            let time = performance.now() * 0.01;
            let s = 10 + Math.sin(time) * 5;
            ctx.beginPath();
            ctx.moveTo(observatoryTarget.x - s, observatoryTarget.y - s);
            ctx.lineTo(observatoryTarget.x - s + 10, observatoryTarget.y - s);
            ctx.moveTo(observatoryTarget.x - s, observatoryTarget.y - s);
            ctx.lineTo(observatoryTarget.x - s, observatoryTarget.y - s + 10);
            
            ctx.moveTo(observatoryTarget.x + s, observatoryTarget.y - s);
            ctx.lineTo(observatoryTarget.x + s - 10, observatoryTarget.y - s);
            ctx.moveTo(observatoryTarget.x + s, observatoryTarget.y - s);
            ctx.lineTo(observatoryTarget.x + s, observatoryTarget.y - s + 10);

            ctx.moveTo(observatoryTarget.x - s, observatoryTarget.y + s);
            ctx.lineTo(observatoryTarget.x - s + 10, observatoryTarget.y + s);
            ctx.moveTo(observatoryTarget.x - s, observatoryTarget.y + s);
            ctx.lineTo(observatoryTarget.x - s, observatoryTarget.y + s - 10);

            ctx.moveTo(observatoryTarget.x + s, observatoryTarget.y + s);
            ctx.lineTo(observatoryTarget.x + s - 10, observatoryTarget.y + s);
            ctx.moveTo(observatoryTarget.x + s, observatoryTarget.y + s);
            ctx.lineTo(observatoryTarget.x + s, observatoryTarget.y + s - 10);
            ctx.stroke();
        }

        // Tower Base
        ctx.strokeStyle = '#0ff';
        ctx.lineWidth = 3;

        if (tower.isRepairing) {
            ctx.strokeStyle = '#ffb347';
        }

        // Change base color to match full charge
        if (isCharging && currentChargeRatio >= 1 && equippedWeapon === 'chargingBow') {
            ctx.strokeStyle = '#ffcc00';
        }

        let baseRx = WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].recoilOffsetX ? WEAPONS[equippedWeapon].recoilOffsetX : 0;
        let baseRy = WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].recoilOffsetY ? WEAPONS[equippedWeapon].recoilOffsetY : 0;

        // Add shake to base tower rendering as well if fully charged
        if (isCharging && currentChargeRatio >= 1 && equippedWeapon === 'chargingBow') {
            baseRx += (Math.random() - 0.5) * 6;
            baseRy += (Math.random() - 0.5) * 6;
        }

        ctx.beginPath(); ctx.arc(tower.x + baseRx, tower.y + baseRy, tower.radius * tower.pulse, 0, Math.PI * 2); ctx.stroke();

        if ((tower.maxShield || 0) > 0) {
            const shieldRatio = Math.max(0, Math.min(1, (tower.shield || 0) / Math.max(1, tower.maxShield || 1)));
            if (shieldRatio > 0) {
                ctx.save();
                ctx.strokeStyle = `rgba(102, 221, 255, ${0.35 + shieldRatio * 0.45})`;
                ctx.shadowBlur = 16;
                ctx.shadowColor = '#66ddff';
                ctx.lineWidth = 2.5 + shieldRatio;
                ctx.beginPath();
                ctx.arc(tower.x + baseRx, tower.y + baseRy, tower.radius + 6 + Math.sin(performance.now() / 240) * 1.5, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        }

        if (tower.isRepairing) {
            const repairProgress = tower.repairDuration > 0
                ? Math.max(0, Math.min(1, 1 - (tower.repairTimer / tower.repairDuration)))
                : 0;
            const repairPulse = 0.75 + Math.sin(performance.now() / 180) * 0.08;
            const repairAngle = performance.now() / 500;

            ctx.save();

            ctx.beginPath();
            ctx.arc(tower.x + baseRx, tower.y + baseRy, tower.radius * 0.72 * repairPulse, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 180, 90, ${0.18 + repairProgress * 0.25})`;
            ctx.fill();

            ctx.strokeStyle = 'rgba(255, 184, 71, 0.9)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(tower.x + baseRx, tower.y + baseRy, tower.radius + 8, repairAngle, repairAngle + Math.PI * 1.2);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 230, 140, 0.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(tower.x + baseRx, tower.y + baseRy, tower.radius + 15, -repairAngle * 1.3, -repairAngle * 1.3 + Math.PI * 0.9);
            ctx.stroke();

            for (let i = 0; i < 3; i++) {
                const a = repairAngle * (i % 2 === 0 ? 1 : -1) + (i * (Math.PI * 2 / 3));
                const px = tower.x + baseRx + Math.cos(a) * (tower.radius + 12);
                const py = tower.y + baseRy + Math.sin(a) * (tower.radius + 12);
                ctx.beginPath();
                ctx.arc(px, py, 3 + repairProgress * 1.5, 0, Math.PI * 2);
                ctx.fillStyle = i === 1 ? '#fff1a6' : '#ff9f43';
                ctx.fill();
            }

            ctx.font = 'bold 11px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffcc66';
            ctx.fillText('REPAIR', tower.x + baseRx, tower.y + baseRy - tower.radius - 22);

            ctx.restore();
        }

        // Tower Hit Visual Flash
        if (tower.hitFlash > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(tower.x + baseRx, tower.y + baseRy, tower.radius * (1.0 + (1.0 - tower.hitFlash) * 1.5), 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255, 50, 50, ${tower.hitFlash})`;
            ctx.lineWidth = 4 * tower.hitFlash;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(tower.x + baseRx, tower.y + baseRy, tower.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${tower.hitFlash * 0.4})`;
            ctx.fill();
            ctx.restore();
        }

        // Render Tower Satellites
        if (towerSatellites.length > 0) {
            let t = performance.now();
            towerSatellites.forEach(s => {
                let angle = s.angle + t / 500;
                let sx = tower.x + Math.cos(angle) * 80;
                let sy = tower.y + Math.sin(angle) * 80;
                ctx.fillStyle = s.color;
                ctx.shadowBlur = 10;
                ctx.shadowColor = s.color;
                ctx.beginPath();
                ctx.arc(sx, sy, 5, 0, Math.PI * 2);
                ctx.fill();
                ctx.shadowBlur = 0;
            });
        }

        // Buff Visual Feedback
        if (boostTimer > 0) {
            ctx.strokeStyle = `rgba(255, 69, 0, ${0.3 + Math.sin(performance.now() / 100) * 0.2})`;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(tower.x, tower.y, tower.radius + 15, 0, Math.PI * 2);
            ctx.stroke();
        }
        if (alarmTimer > 0) {
            ctx.strokeStyle = `rgba(255, 255, 0, ${0.3 + Math.sin(performance.now() / 150) * 0.2})`;
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.arc(tower.x, tower.y, canvas.width * 0.8, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Weapon-specific Rendering
        const activeWpId = getActiveTowerWeaponId();
        if (WEAPONS[activeWpId] && WEAPONS[activeWpId].onRender) {
            let angle = isDimensionMode ? dimensionAimedAngle : Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x);
            WEAPONS[activeWpId].onRender(ctx, angle);
        }

        // Auto-Weapon Rendering
        renderAutoWeapons(ctx);



        // Portals
        portals.forEach(p => {
            ctx.save();
            ctx.strokeStyle = p.color;

            // 두께를 반으로 줄이고, 약간 흐릿하게(blur) 빛나도록 설정
            ctx.lineWidth = 2;
            ctx.globalAlpha = p.life * 0.7; // 투명도도 살짝 낮춰서 은은하게
            ctx.shadowBlur = 10;
            ctx.shadowColor = p.color;

            // Outer ring
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.stroke();

            // Inner vortex effect
            ctx.lineWidth = 1;
            ctx.setLineDash([10, 5]);
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius * 0.6, performance.now() / 200, performance.now() / 200 + Math.PI * 1.5);
            ctx.stroke();

            ctx.restore();
        });

        // Bullets & Enemies
        bullets.forEach(b => {
            // Bullet Color (색상 고정)
            let bulletColor = b.color || '#0ff';
            ctx.fillStyle = bulletColor;

            // 초고속 투사체 시각 효과 (기존 원형 앞에 잔상 추가)
            if (b.isHighSpeed) {
                ctx.save();
                ctx.shadowBlur = 15;
                ctx.shadowColor = bulletColor;
                ctx.strokeStyle = bulletColor;
                ctx.lineWidth = b.radius * 0.8;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(b.x, b.y);
                ctx.lineTo(b.x - b.vx * 0.04, b.y - b.vy * 0.04); // 속도에 비례한 짧은 잔상
                ctx.stroke();
                ctx.restore();
            }

            ctx.beginPath();

            let drawY = b.y;
            if (b.isParabolic && b.startDist > 0) {
                let progress = b.traveledDist / b.startDist;
                let height = b.startDist * 0.35; // Proportional arc height
                drawY -= 4 * height * progress * (1 - progress);
            }

            if (b.isChakram) {
                ctx.save();
                ctx.translate(b.x, drawY);
                ctx.rotate(b.rotation);

                // Draw a spinning saw blade
                ctx.strokeStyle = '#ff5500';
                ctx.lineWidth = 3;
                ctx.shadowBlur = 10;
                ctx.shadowColor = '#f50';

                // Outer ring
                ctx.beginPath();
                ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
                ctx.stroke();

                // Jagged blades
                ctx.fillStyle = '#ffaa33';
                for (let k = 0; k < 6; k++) {
                    ctx.rotate(Math.PI / 3);
                    ctx.beginPath();
                    ctx.moveTo(b.radius - 5, -5);
                    ctx.lineTo(b.radius + 10, 0);
                    ctx.lineTo(b.radius - 5, 5);
                    ctx.fill();
                }

                ctx.restore();
                return; // Skip standard circle rendering
            }

            if (b.trail && b.trail.length > 1) {
                ctx.save();
                ctx.beginPath();
                ctx.strokeStyle = bulletColor;
                ctx.lineWidth = b.radius * 0.5;
                ctx.globalAlpha = 0.3;
                ctx.moveTo(b.trail[0].x, b.trail[0].y);
                for (let k = 1; k < b.trail.length; k++) {
                    ctx.lineTo(b.trail[k].x, b.trail[k].y);
                }
                ctx.stroke();
                ctx.restore();
            }

            ctx.arc(b.x, drawY, b.radius, 0, Math.PI * 2);
            ctx.fill();

            if (b.isParabolic) {
                ctx.fillStyle = 'rgba(0,0,0,0.4)';
                ctx.beginPath();
                ctx.ellipse(b.x, b.y, b.radius * 1.2, b.radius * 0.5, 0, 0, Math.PI * 2);
                ctx.fill();
            }
        });

        // Glowing Hollow Enemies (Fixed: No shadowBlur to avoid invisibility)
        enemies.forEach(e => {
            ctx.save();

            // ── 죽음 모션 (아크 파편 4개, 0.3초) ──────────────────────────
            if (e.dead) {
                if (e.deathAnimTime > 0) {
                    const dur = 0.30;
                    const progress = 1 - e.deathAnimTime / dur;          // 0→1
                    const r = (e.deathInitR || e.radius) * (1 + progress * 0.7); // 1x→1.7x
                    const alpha = Math.max(0, 1 - progress) * 0.8;       // 1→0
                    const segCount = 4;
                    const segArc = (Math.PI * 2 / segCount) * 0.55;      // ~60° 세그먼트
                    const rot = progress * 0.9;                           // 미세 회전
                    ctx.globalAlpha = alpha;
                    ctx.strokeStyle = e.outlineColor || e.color || '#ff4444';
                    ctx.lineWidth = 2.5;
                    for (let i = 0; i < segCount; i++) {
                        const sa = (Math.PI * 2 / segCount) * i + rot;
                        ctx.beginPath();
                        ctx.arc(e.x, e.y, r, sa, sa + segArc);
                        ctx.stroke();
                    }
                }
                ctx.restore();
                return;
            }
            // ── End 죽음 모션 ──────────────────────────────────────────────

            // ── Custom Mine Enemy Rendering ──────────────────────────────
            if (e.isMineEnemy && !e.dead) {
                const isFlashing = e.hitFlash && (performance.now() - e.hitFlash < 100);
                const t = performance.now();
                const hpRatio = Math.max(0, e.hp / e.maxHp);

                ctx.shadowBlur = 18;
                ctx.shadowColor = isFlashing ? '#ffffff' : (e.outlineColor || '#ff9900');

                // Type-specific shape
                if (e.type === 'mine_guardian') {
                    // 두꺼운 오렌지 원형 + 내부 십자 무늬
                    ctx.strokeStyle = isFlashing ? '#fff' : e.outlineColor;
                    ctx.fillStyle = isFlashing ? '#fff8' : e.color + '99';
                    ctx.lineWidth = 5;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    // 십자 장식
                    ctx.strokeStyle = (e.outlineColor || '#ff9900') + 'aa';
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.moveTo(e.x - e.radius * 0.6, e.y); ctx.lineTo(e.x + e.radius * 0.6, e.y); ctx.stroke();
                    ctx.beginPath(); ctx.moveTo(e.x, e.y - e.radius * 0.6); ctx.lineTo(e.x, e.y + e.radius * 0.6); ctx.stroke();
                    // 외곽 회전 링
                    ctx.strokeStyle = e.outlineColor + '66';
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 7 + Math.sin(t / 300) * 3, 0, Math.PI * 2); ctx.stroke();

                } else if (e.type === 'gold_thief') {
                    // 날씬한 마름모 - 빠르고 작음
                    ctx.strokeStyle = isFlashing ? '#fff' : e.outlineColor;
                    ctx.fillStyle = isFlashing ? '#fff8' : e.color + 'cc';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(e.x, e.y - e.radius * 1.4);
                    ctx.lineTo(e.x + e.radius * 0.8, e.y);
                    ctx.lineTo(e.x, e.y + e.radius * 1.4);
                    ctx.lineTo(e.x - e.radius * 0.8, e.y);
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                    // 반짝이는 훔침 이펙트
                    if (Math.random() < 0.3) {
                        ctx.strokeStyle = '#ffd70088';
                        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 5 + Math.random() * 8, 0, Math.PI * 2); ctx.stroke();
                    }

                } else if (e.type === 'thief_guardian') {
                    // 청록색 반원 방패 (앞 방향 절반만)
                    ctx.strokeStyle = isFlashing ? '#fff' : e.outlineColor;
                    ctx.fillStyle = isFlashing ? '#fff8' : e.color + 'aa';
                    ctx.lineWidth = 4;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    // 안쪽 골드색 아이콘 (금화 추적 상태 표시)
                    const iconC = e._switchedToGold ? '#ffd700' : e.outlineColor;
                    ctx.strokeStyle = iconC;
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * 0.45, 0, Math.PI * 2); ctx.stroke();

                } else if (e.type === 'rush_guardian') {
                    // 붉은 삼각형, HP↓마다 더 밝아짐
                    const brightness = e._rushing ? 1.4 : 1.0;
                    ctx.strokeStyle = isFlashing ? '#fff' : e.outlineColor;
                    ctx.fillStyle = isFlashing ? '#fff8' : e.color + (e._rushing ? 'ff' : '99');
                    ctx.lineWidth = 4 + (e._rushing ? 3 : 0);
                    const angle = Math.atan2(tower.y - e.y, tower.x - e.x);
                    ctx.beginPath();
                    ctx.moveTo(e.x + Math.cos(angle) * e.radius * 1.3, e.y + Math.sin(angle) * e.radius * 1.3);
                    ctx.lineTo(e.x + Math.cos(angle + 2.4) * e.radius, e.y + Math.sin(angle + 2.4) * e.radius);
                    ctx.lineTo(e.x + Math.cos(angle - 2.4) * e.radius, e.y + Math.sin(angle - 2.4) * e.radius);
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                    // 돌격 중 화염 이펙트
                    if (e._rushing && Math.random() < 0.5) {
                        for (let p = 0; p < 2; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, life: 0.3, size: 4, color: '#ff6600', type: 'sparkle' });
                    }

                } else if (e.type === 'splitter_guardian') {
                    // 진보라 육각형 + 분열 기호
                    ctx.strokeStyle = isFlashing ? '#fff' : e.outlineColor;
                    ctx.fillStyle = isFlashing ? '#fff8' : e.color + 'cc';
                    ctx.lineWidth = 5;
                    ctx.beginPath();
                    for (let i = 0; i < 6; i++) {
                        const a = (Math.PI / 3) * i + t / 2000;
                        const px = e.x + Math.cos(a) * e.radius, py = e.y + Math.sin(a) * e.radius;
                        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
                    }
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                    // 분열 × 기호
                    ctx.strokeStyle = '#aa33ffcc';
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.moveTo(e.x - 10, e.y - 10); ctx.lineTo(e.x + 10, e.y + 10); ctx.stroke();
                    ctx.beginPath(); ctx.moveTo(e.x + 10, e.y - 10); ctx.lineTo(e.x - 10, e.y + 10); ctx.stroke();
                }

                // HP Bar (아래쪽)
                const barScale = 1 / Math.pow(gameScale, 0.5);
                const barW = (e.radius * 2) * barScale, barH = 5 * barScale;
                const barX = e.x - (barW / 2), barY = e.y + e.radius + 8;
                ctx.shadowBlur = 0;
                ctx.fillStyle = '#333'; ctx.fillRect(barX, barY, barW, barH);
                ctx.fillStyle = hpRatio > 0.5 ? '#00ff88' : hpRatio > 0.25 ? '#ffaa00' : '#ff3333';
                ctx.fillRect(barX, barY, barW * hpRatio, barH);
                // Label
                ctx.fillStyle = '#ffffffcc';
                let labelSize = 9 * barScale;
                ctx.font = `${Math.round(labelSize)}px Orbitron,monospace`;
                ctx.textAlign = 'center';
                ctx.fillText(e.label || e.type, e.x, e.y + e.radius + (24 * barScale));

                ctx.restore();
                return; // 커스텀 렌더링 완료, 기본 루프 건너뜀
            }
            // ── End Custom Mine Enemy Rendering ──────────────────────────

            if (e.type === 'golden_goblin') {
                ctx.strokeStyle = '#ffd700'; // Gold
                ctx.fillStyle = 'rgba(255, 215, 0, 0.4)';

                // Fast manual glow
                ctx.strokeStyle = 'rgba(255, 215, 0, 0.2)';
                ctx.lineWidth = 10;
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.stroke();

                ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.fill();
            } else {
                let isFlashing = e.hitFlash && (performance.now() - e.hitFlash < 100);

                if (e.type === 'splitter' || e.type === 'little_splitter') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#ffb6c1';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(255, 182, 193, 0.4)';
                    ctx.lineWidth = 3;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    // Draw 2 dividing nucleus cores making up the slime
                    ctx.fillStyle = '#ff69b4';
                    ctx.beginPath(); ctx.arc(e.x - e.radius * 0.3, e.y, e.radius * 0.3, 0, Math.PI * 2); ctx.fill();
                    ctx.beginPath(); ctx.arc(e.x + e.radius * 0.3, e.y, e.radius * 0.3, 0, Math.PI * 2); ctx.fill();
                } else if (e.type === 'blinker') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#a89f91';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(168, 159, 145, 0.4)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(e.x, e.y - e.radius); ctx.lineTo(e.x + e.radius, e.y); ctx.lineTo(e.x, e.y + e.radius); ctx.lineTo(e.x - e.radius, e.y);
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                } else if (e.type === 'tanker') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#4169e1';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(65, 105, 225, 0.4)';
                    ctx.lineWidth = 3;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    // Draw Front Shield Curve
                    let angleToCenter = Math.atan2(tower.y - e.y, tower.x - e.x);
                    ctx.strokeStyle = '#00ffff'; ctx.lineWidth = 6;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 5, angleToCenter - Math.PI / 3, angleToCenter + Math.PI / 3); ctx.stroke();
                    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 5, angleToCenter - Math.PI / 3, angleToCenter + Math.PI / 3); ctx.stroke();
                } else if (e.type === 'summoner' || e.type === 'summon_minion') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#9370db';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(147, 112, 219, 0.4)';
                    ctx.lineWidth = e.type === 'summon_minion' ? 2 : 4;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    if (e.type === 'summoner') { // pulsing aura
                        ctx.strokeStyle = '#dda0dd'; ctx.lineWidth = 1;
                        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + Math.sin(performance.now() / 200) * 10, 0, Math.PI * 2); ctx.stroke();
                    }
                } else if (e.type === 'ghost_summoner' || e.type === 'shadow_ghost') {
                    const isGhost = e.type === 'shadow_ghost';
                    const alpha = isGhost ? 0.4 : 0.7;
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#9370db';
                    ctx.fillStyle = isFlashing ? '#ffffff' : `rgba(147, 112, 219, ${alpha})`;
                    ctx.lineWidth = isGhost ? 2 : 5;
                    const pulse = isGhost ? 1 : (1 + Math.sin(performance.now() / 150) * 0.1);
                    ctx.beginPath();
                    ctx.arc(e.x, e.y, e.radius * pulse, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    if (Math.random() < 0.2) {
                        particles.push({
                            x: e.x + (Math.random() - 0.5) * e.radius, y: e.y + (Math.random() - 0.5) * e.radius,
                            vx: -e.vx * 0.2, vy: -e.vy * 0.2,
                            life: 0.5, size: 2 + Math.random() * 2, color: '#9370db', type: 'sparkle'
                        });
                    }
                } else if (e.type === 'scavenger') {
                    const tier = typeof e.scavengerTier === 'number' ? e.scavengerTier : 0;
                    const st = Math.min(12, e.scavengerStacks || 0);
                    const pulse = 1 + Math.sin(performance.now() / 280) * 0.06;
                    ctx.strokeStyle = isFlashing ? '#ffffff' : (e.outlineColor || '#eecc44');
                    ctx.fillStyle = isFlashing ? '#ffffff' : (e.color || '#8b6914');
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.ellipse(e.x, e.y, e.radius * 1.1 * pulse, e.radius * 0.85 * pulse, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = '#ffd700aa';
                    ctx.beginPath();
                    ctx.arc(e.x + e.radius * 0.35, e.y - e.radius * 0.15, e.radius * 0.22, 0, Math.PI * 2);
                    ctx.fill();
                    const dotN = Math.min(5, 1 + Math.floor(tier / 4));
                    for (let i = 0; i < dotN; i++) {
                        const ang = -Math.PI * 0.65 + (i / Math.max(1, dotN - 1)) * Math.PI * 0.5;
                        ctx.fillStyle = i < Math.min(dotN, st) ? '#00ffaa' : '#444';
                        ctx.beginPath();
                        ctx.arc(e.x + Math.cos(ang) * e.radius * 0.55, e.y + Math.sin(ang) * e.radius * 0.45, 2.2, 0, Math.PI * 2);
                        ctx.fill();
                    }
                } else if (e.type === 'zigzagger') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#00fa9a';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(0, 250, 154, 0.4)';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    let pts = 5;
                    for (let i = 0; i < pts * 2; i++) {
                        let r = (i % 2 === 0) ? e.radius : e.radius * 0.5;
                        let a = (Math.PI * 2 / (pts * 2)) * i + (performance.now() / 500);
                        if (i === 0) ctx.moveTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r);
                        else ctx.lineTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r);
                    }
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                } else if (e.type === 'parasite') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#32cd32';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(50, 205, 50, 0.4)';
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    // Draw healing cross
                    ctx.beginPath(); ctx.moveTo(e.x - 8, e.y); ctx.lineTo(e.x + 8, e.y); ctx.stroke();
                    ctx.beginPath(); ctx.moveTo(e.x, e.y - 8); ctx.lineTo(e.x, e.y + 8); ctx.stroke();
                } else if (e.type === 'phantom') {
                    let alpha = e.isPhantom ? 0.1 : 0.6;
                    ctx.strokeStyle = isFlashing ? '#ffffff' : `rgba(220, 220, 220, ${alpha + 0.3})`;
                    ctx.fillStyle = isFlashing ? '#ffffff' : `rgba(220, 220, 220, ${alpha})`;
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    if (e.isPhantom) {
                        ctx.shadowBlur = 10; ctx.shadowColor = '#dcdcdc';
                        ctx.stroke(); ctx.shadowBlur = 0;
                    }
                } else if (e.type === 'magnetizer') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#4682b4';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(70, 130, 180, 0.4)';
                    ctx.lineWidth = 4;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    // Magnetic field force line around
                    ctx.strokeStyle = `rgba(70, 130, 180, ${0.1 + Math.abs(Math.sin(performance.now() / 300)) * 0.2})`;
                    ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(0, e.magnetRadius || 250), 0, Math.PI * 2); ctx.stroke();
                } else if (e.type === 'bomber') {
                    let extraPulse = e.isTrembling ? performance.now() / 50 : performance.now() / 100;
                    let blinkRate = Math.abs(Math.sin(extraPulse));
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#ff4500';
                    ctx.fillStyle = isFlashing ? '#ffffff' : `rgba(255, ${69 + (e.isTrembling ? 100 * blinkRate : 0)}, ${e.isTrembling ? 100 * blinkRate : 0}, 0.4)`;
                    ctx.lineWidth = 3 + (e.isTrembling ? Math.random() * 4 : 0);
                    if (e.isTrembling) { ctx.shadowBlur = 20 * blinkRate; ctx.shadowColor = '#ff4500'; }
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    ctx.fillStyle = `rgba(255, 255, 0, ${blinkRate})`;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * (0.5 + (e.isTrembling ? blinkRate * 0.2 : 0)), 0, Math.PI * 2); ctx.fill();
                    ctx.shadowBlur = 0;
                    let spawnCount = (e.bomberLevel || 1) + 2;
                    let innerRadius = e.radius * 0.75;
                    ctx.fillStyle = '#ff0000';
                    for (let i = 0; i < spawnCount; i++) {
                        let a = (Math.PI * 2 / spawnCount) * i + (performance.now() / 1500);
                        ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * innerRadius, e.y + Math.sin(a) * innerRadius, 2.5, 0, Math.PI * 2); ctx.fill();
                    }
                } else if (e.type === 'chameleon') {
                    let minDist = Math.hypot(tower.x - e.x, tower.y - e.y);
                    for (let b of bullets) { let d = Math.hypot(b.x - e.x, b.y - e.y); if (d < minDist) minDist = d; }
                    for (let p of particles) { let d = Math.hypot(p.x - e.x, p.y - e.y); if (d < minDist) minDist = d; }
                    let visibility = isFlashing ? 1.0 : Math.max(0, 1.0 - (minDist / 120));
                    if (visibility > 0.05 || isFlashing) {
                        ctx.strokeStyle = `rgba(255, 255, 255, ${visibility})`;
                        ctx.fillStyle = `rgba(180, 255, 255, ${visibility * 0.4})`;
                        ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    }
                } else if (e.type === 'anchor') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#4a4a4a';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(74, 74, 74, 0.4)';
                    ctx.lineWidth = 4;
                    ctx.beginPath(); ctx.rect(e.x - e.radius, e.y - e.radius, e.radius * 2, e.radius * 2);
                    ctx.moveTo(e.x - e.radius, e.y - e.radius); ctx.lineTo(e.x + e.radius, e.y + e.radius);
                    ctx.moveTo(e.x + e.radius, e.y - e.radius); ctx.lineTo(e.x - e.radius, e.y + e.radius);
                    ctx.fill(); ctx.stroke();
                    let waveRadius = (performance.now() % 1500) / 1500;
                    ctx.strokeStyle = `rgba(150, 150, 150, ${1.0 - waveRadius})`;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 30 + (waveRadius * 150), 0, Math.PI * 2); ctx.stroke();
                } else if (e.type === 'incubator') {
                    let pulse = Math.abs(Math.sin(performance.now() / 200));
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#a0522d';
                    ctx.fillStyle = isFlashing ? '#ffffff' : `rgba(160, 82, 45, ${0.4 + (e.isTrembling ? 0.4 : 0)})`;
                    ctx.lineWidth = 3 + (e.isTrembling ? Math.random() * 3 : 0);
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    ctx.fillStyle = '#ff8c00';
                    for (let k = 0; k < e.maxHp; k++) {
                        let a = (Math.PI * 2 / e.maxHp) * k + (performance.now() / 1000);
                        let distX = e.radius * 0.5 * (e.isTrembling ? 1.2 : 1);
                        ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * distX, e.y + Math.sin(a) * distX, 6 + pulse * 2 + (e.isTrembling ? Math.random() * 2 : 0), 0, Math.PI * 2); ctx.fill();
                    }
                } else if (e.type === 'mineral_node') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#ffaa00';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(255, 150, 0, 0.5)';
                    ctx.lineWidth = 4;
                    ctx.beginPath();
                    for (let i = 0; i < 6; i++) {
                        let a = (Math.PI * 2 / 6) * i;
                        let r = i % 2 === 0 ? e.radius : e.radius * 0.7;
                        if (i === 0) ctx.moveTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r);
                        else ctx.lineTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r);
                    }
                    ctx.closePath(); ctx.fill(); ctx.stroke();

                    // [NEW] 5-Segment HP Bar for Mineral Node
                    const barWidth = e.radius * 2;
                    const barHeight = 8;
                    const barX = e.x - barWidth / 2;
                    const barY = e.y + e.radius + 15;
                    const segments = 5;
                    const segGap = 3;
                    const segWidth = (barWidth - (segGap * (segments - 1))) / segments;

                    ctx.fillStyle = 'rgba(0,0,0,0.5)';
                    for (let i = 0; i < segments; i++) {
                        ctx.fillRect(barX + i * (segWidth + segGap), barY, segWidth, barHeight);
                    }

                    let hpRatio = Math.max(0, e.hp / e.maxHp);
                    let filledSegments = Math.ceil(hpRatio * segments);
                    ctx.fillStyle = hpRatio > 0.4 ? '#ffaa00' : '#ff4400';
                    for (let i = 0; i < filledSegments; i++) {
                        ctx.fillRect(barX + i * (segWidth + segGap), barY, segWidth, barHeight);
                    }

                    let hpRatioDraw = Math.max(0, e.hp / e.maxHp);
                    ctx.fillStyle = `rgba(255, 220, 50, ${0.5 + Math.sin(performance.now() / 300) * 0.2})`;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * 0.5 * hpRatio, 0, Math.PI * 2); ctx.fill();
                    if (isFlashing) {
                        for (let p = 0; p < 3; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, life: 0.5, size: 3, color: '#ffd700', type: 'sparkle' });
                    }
                } else if (e.type.startsWith('meteorite_')) {
                    let isOnCooldown = performance.now() < e.triggerCooldown;
                    let color = e.type === 'meteorite_nova' ? '#ff00ff' : e.type === 'meteorite_blackhole' ? '#8a2be2' : '#ffd700';
                    ctx.fillStyle = isFlashing ? '#ffffff' : color;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * 0.45, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = isOnCooldown ? '#555555' : color;
                    ctx.lineWidth = 10; ctx.lineCap = 'round';
                    let startAngle = e.rotation + e.gapAngle;
                    let endAngle = e.rotation + (Math.PI * 2) - e.gapAngle;
                    ctx.beginPath();
                    if (isOnCooldown) ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
                    else ctx.arc(e.x, e.y, e.radius, startAngle, endAngle);
                    ctx.stroke();
                    if (!isOnCooldown) {
                        ctx.strokeStyle = `rgba(${e.type === 'meteorite_nova' ? '255,0,255' : e.type === 'meteorite_blackhole' ? '138,43,226' : '255,215,0'}, ${0.2 + Math.abs(Math.sin(performance.now() / 200)) * 0.2})`;
                        ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 15, 0, Math.PI * 2); ctx.stroke();
                    }
                } else if (e.type === 'boss_krawl') {
                    let isStunned = e.state === 'stunned';
                    ctx.strokeStyle = isFlashing ? '#ffffff' : (isStunned ? '#00ffff' : '#ff4455');
                    ctx.fillStyle = isFlashing ? '#ffffff' : (isStunned ? 'rgba(0, 255, 255, 0.4)' : 'rgba(255, 68, 85, 0.7)');
                    ctx.lineWidth = isStunned ? 2 : 6;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    if (!isStunned) {
                        ctx.strokeStyle = '#ffa07a'; ctx.lineWidth = 2;
                        let angleSpeed = performance.now() / 500;
                        ctx.beginPath(); ctx.ellipse(e.x, e.y, e.radius * 1.5, e.radius * 0.5, angleSpeed, 0, Math.PI * 2); ctx.stroke();
                        ctx.beginPath(); ctx.ellipse(e.x, e.y, e.radius * 1.5, e.radius * 0.5, -angleSpeed, 0, Math.PI * 2); ctx.stroke();
                    }
                    if (e.state === 'laser_charge') {
                        let pulse = Math.abs(Math.sin(performance.now() / 50)) * 50;
                        ctx.fillStyle = `rgba(255, 0, 0, 0.5)`;
                        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + pulse, 0, Math.PI * 2); ctx.fill();
                        ctx.strokeStyle = 'rgba(255, 0, 0, 0.3)'; ctx.lineWidth = 5;
                        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(tower.x, tower.y); ctx.stroke();
                    }
                    if (e.state === 'laser_firing' && e.laserLine) {
                        let shake = Math.random() * 6 - 3;
                        ctx.strokeStyle = '#ff0000'; ctx.lineWidth = 15 + Math.random() * 5;
                        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.laserLine.x2 + shake, e.laserLine.y2 + shake); ctx.stroke();
                        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
                        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.laserLine.x2 + shake, e.laserLine.y2 + shake); ctx.stroke();
                        ctx.fillStyle = '#ffaa00'; ctx.beginPath(); ctx.arc(e.laserLine.x2, e.laserLine.y2, 30 + Math.random() * 20, 0, Math.PI * 2); ctx.fill();
                    }
                    if (isStunned) {
                        ctx.fillStyle = '#00ffff'; ctx.font = "bold 20px 'Orbitron'"; ctx.textAlign = "center";
                        ctx.fillText("STUNNED!", e.x, e.y - e.radius - 15);
                    }
                } else if (e.type === 'boss_mother_hive') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#9370db';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(147, 112, 219, 0.4)';
                    ctx.lineWidth = 5;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    ctx.fillStyle = '#32cd32';
                    for (let k = 0; k < 6; k++) {
                        let a = (Math.PI * 2 / 6) * k + (performance.now() / 1500);
                        let distP = e.radius * 0.5;
                        ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * distP, e.y + Math.sin(a) * distP, 12 + Math.sin(performance.now() / 200) * 3, 0, Math.PI * 2); ctx.fill();
                    }
                    if (e.state === 'sucking') {
                        ctx.strokeStyle = 'rgba(255, 0, 255, 0.3)'; ctx.lineWidth = 8;
                        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 30 + (Math.random() * 10), 0, Math.PI * 2); ctx.stroke();
                    }
                    if (e.state === 'nova_firing') {
                        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.setLineDash([10, 5]);
                        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 40, performance.now() / 100, performance.now() / 100 + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
                    }
                    ctx.fillStyle = '#ff00ff'; ctx.font = "bold 16px 'Orbitron'"; ctx.textAlign = "center";
                    ctx.fillText(`M. EATEN: ${e.minionsEaten}`, e.x, e.y - e.radius - 15);
                } else if (e.type === 'boss_zenith') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#4682b4';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(70, 130, 180, 0.6)';
                    ctx.lineWidth = 4;
                    ctx.beginPath(); ctx.moveTo(e.x, e.y - e.radius); ctx.lineTo(e.x + e.radius, e.y); ctx.lineTo(e.x, e.y + e.radius); ctx.lineTo(e.x - e.radius, e.y); ctx.closePath(); ctx.fill(); ctx.stroke();
                    ctx.fillStyle = '#00ffff'; ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * 0.3, 0, Math.PI * 2); ctx.fill();
                    if (e.hasShield) {
                        let pulseRadius = Math.abs(Math.sin(e.shieldPulse * 3)) * 5;
                        ctx.strokeStyle = 'rgba(0, 255, 255, 0.8)'; ctx.lineWidth = 3;
                        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 15 + pulseRadius, 0, Math.PI * 2); ctx.stroke();
                        ctx.fillStyle = 'rgba(0, 255, 255, 0.2)'; ctx.fill();
                    }
                } else if (e.type === 'boss_labyrinth') {
                    let subFlashing = e.hitFlash && (performance.now() - e.hitFlash < 100);
                    let hasActiveSubcores = e.subCoresList.some(sc => sc.active);
                    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.rotation);
                    ctx.fillStyle = subFlashing ? '#ffffff' : 'rgba(20,20,30,0.95)';
                    ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 4;
                    for (let w of e.localWalls) { ctx.fillRect(w.x, w.y, w.w, w.h); ctx.strokeRect(w.x, w.y, w.w, w.h); }
                    if (hasActiveSubcores) {
                        ctx.fillStyle = 'rgba(255, 0, 0, 0.2)'; ctx.strokeStyle = '#ff0000'; ctx.lineWidth = 3;
                        for (let w of e.shieldWalls) {
                            ctx.fillRect(w.x, w.y, w.w, w.h);
                            ctx.save(); ctx.beginPath(); ctx.rect(w.x, w.y, w.w, w.h); ctx.clip();
                            ctx.strokeStyle = 'rgba(255, 0, 0, 0.5)'; ctx.lineWidth = 2;
                            for (let i = -w.w - w.h; i < w.w + w.h; i += 10) { ctx.beginPath(); ctx.moveTo(w.x + i, w.y); ctx.lineTo(w.x + i + w.h, w.y + w.h); ctx.stroke(); }
                            ctx.restore(); ctx.strokeRect(w.x, w.y, w.w, w.h);
                        }
                    }
                    for (let sc of e.subCoresList) {
                        if (!sc.active) {
                            ctx.fillStyle = 'rgba(50,50,50,0.5)'; ctx.strokeStyle = '#333';
                            ctx.beginPath(); ctx.arc(sc.x, sc.y, sc.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                            continue;
                        }
                        ctx.fillStyle = '#00ffff'; ctx.strokeStyle = '#0088ff'; ctx.lineWidth = 2;
                        ctx.beginPath(); ctx.arc(sc.x, sc.y, sc.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                        let pulseS = Math.sin(performance.now() / 200) * 5;
                        ctx.strokeStyle = `rgba(0, 255, 255, ${0.5 + Math.sin(performance.now() / 100) * 0.2})`;
                        ctx.beginPath(); ctx.arc(sc.x, sc.y, sc.radius + 5 + pulseS, 0, Math.PI * 2); ctx.stroke();
                    }
                    ctx.fillStyle = subFlashing ? '#ffffff' : '#ff4455'; ctx.strokeStyle = '#cc0000'; ctx.lineWidth = 3;
                    ctx.beginPath(); ctx.arc(0, 0, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    ctx.fillStyle = '#ffaa00'; let coreAngle = performance.now() / 500;
                    ctx.beginPath(); ctx.arc(Math.cos(coreAngle) * 10, Math.sin(coreAngle) * 10, e.radius / 2, 0, Math.PI * 2); ctx.fill();
                    ctx.restore();
                } else if (e.type === 'mine') {
                    let isFlashing = e.hitFlash && (performance.now() - e.hitFlash < 100);
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#ffaa00';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(255, 170, 0, 0.6)';
                    ctx.lineWidth = 3;
                    let blink = Math.abs(Math.sin(performance.now() / (e.mineTimer > 1.0 ? 200 : 50)));
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + (blink * 5), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    ctx.fillStyle = '#ff0000'; ctx.beginPath(); ctx.arc(e.x, e.y, 5, 0, Math.PI * 2); ctx.fill();
                } else if (e.type === 'laser_tick_dummy' || e.type === 'blackhole_effect') {
                    ctx.restore();
                    return; // Do not render dummy types
                } else if (BOX_THEMES[e.type]) {
                    const theme = BOX_THEMES[e.type];
                    let isFlashing = e.hitFlash && (performance.now() - e.hitFlash < 100);

                    // Calculate lifetime opacity: normal until last 2 seconds, then blink
                    let opacity = 1.0;
                    if (e.spawnTime && e.lifetime) {
                        const elapsed = performance.now() - e.spawnTime;
                        const remaining = e.lifetime - elapsed;
                        if (remaining <= 2000) { // Last 2 seconds
                            const blinkInterval = 120;
                            const blinkPhase = Math.floor((2000 - remaining) / blinkInterval) % 2;
                            opacity = blinkPhase === 0 ? 1.0 : 0.25;
                        }
                    }

                    // Box background with opacity
                    ctx.save();
                    ctx.globalAlpha = opacity;
                    ctx.fillStyle = isFlashing ? '#ffffff' : theme.color + '44';
                    ctx.strokeStyle = isFlashing ? '#ffffff' : theme.color;
                    ctx.lineWidth = 3;

                    // Outer box
                    const size = e.radius * 1.8;
                    ctx.beginPath();
                    if (ctx.roundRect) ctx.roundRect(e.x - size / 2, e.y - size / 2, size, size, 8);
                    else ctx.rect(e.x - size / 2, e.y - size / 2, size, size);
                    ctx.fill();
                    ctx.stroke();

                    // Inner pulse frame
                    const pulse = Math.abs(Math.sin(performance.now() / 300)) * 4;
                    ctx.strokeStyle = theme.color + '88';
                    ctx.beginPath();
                    if (ctx.roundRect) ctx.roundRect(e.x - size / 2 + 4 - pulse / 2, e.y - size / 2 + 4 - pulse / 2, size - 8 + pulse, size - 8 + pulse, 4);
                    else ctx.rect(e.x - size / 2 + 4 - pulse / 2, e.y - size / 2 + 4 - pulse / 2, size - 8 + pulse, size - 8 + pulse);
                    ctx.stroke();

                    // Draw Icon centered
                    ctx.fillStyle = isFlashing ? '#000000' : theme.color;
                    ctx.font = `bold ${e.radius * 1.2}px Arial`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    // Slight Y adjustment for optical centering
                    ctx.fillText(theme.icon, e.x, e.y + e.radius * 0.1);
                    ctx.restore();
                } else if (e.type === 'titan_guard') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#556677';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(85, 102, 119, 0.4)';
                    ctx.lineWidth = 5;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    ctx.strokeStyle = '#00ffff'; ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 10, 0, Math.PI * 2); ctx.stroke();
                } else if (e.type === 'void_legion') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#b388ff';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(51, 0, 136, 0.6)';
                    ctx.lineWidth = 4;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    for (let k = 0; k < 3; k++) {
                        let r = e.radius * (0.4 + k * 0.2);
                        let rot = performance.now() / (200 + k * 100);
                        ctx.beginPath(); ctx.arc(e.x, e.y, r, rot, rot + Math.PI); ctx.stroke();
                    }
                } else if (e.type === 'mirror_glass') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#99ddff';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(153, 221, 255, 0.3)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    for (let i = 0; i < 8; i++) {
                        let a = i * Math.PI / 4 + performance.now() / 1000;
                        let px = e.x + Math.cos(a) * e.radius, py = e.y + Math.sin(a) * e.radius;
                        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
                    }
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                    ctx.beginPath(); ctx.moveTo(e.x - e.radius * 0.5, e.y - e.radius * 0.5); ctx.lineTo(e.x + e.radius * 0.5, e.y + e.radius * 0.5); ctx.stroke();
                } else if (e.type === 'nebula_weaver') {
                    ctx.save();
                    ctx.shadowBlur = 15; ctx.shadowColor = '#aa77cc';
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#aa77cc';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(170, 119, 204, 0.4)';
                    ctx.lineWidth = 3;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    ctx.restore();
                } else if (e.type === 'pulse_reactor') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#ffcc00';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(255, 204, 0, 0.4)';
                    ctx.lineWidth = 4;
                    let pulse = 1 + Math.sin(performance.now() / 100) * 0.1;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * 1.5, 0, Math.PI * 2); ctx.stroke();
                } else if (e.type === 'gravity_anchor') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#777777';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(17, 17, 17, 0.8)';
                    ctx.lineWidth = 5;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1;
                    for (let i = 1; i <= 3; i++) {
                        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + i * 15, 0, Math.PI * 2); ctx.stroke();
                    }
                } else if (e.type === 'phase_shifter') {
                    let alpha = 0.3 + Math.abs(Math.sin(performance.now() / 200)) * 0.4;
                    ctx.strokeStyle = isFlashing ? '#ffffff' : `rgba(68, 255, 255, ${alpha + 0.2})`;
                    ctx.fillStyle = isFlashing ? '#ffffff' : `rgba(68, 255, 255, ${alpha})`;
                    ctx.lineWidth = 3;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                } else if (e.type === 'overclocker') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#dd3300';
                    ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(221, 51, 0, 0.5)';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(e.x - e.radius, e.y - e.radius); ctx.lineTo(e.x + e.radius, e.y); ctx.lineTo(e.x - e.radius, e.y + e.radius);
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                    ctx.fillStyle = '#ffaa00'; ctx.beginPath(); ctx.arc(e.x - e.radius * 0.5, e.y, e.radius * 0.3, 0, Math.PI * 2); ctx.fill();
                } else if (e.type === 'obsidian_goliath') {
                    ctx.strokeStyle = isFlashing ? '#ffffff' : '#ff4400';
                    ctx.fillStyle = isFlashing ? '#ffffff' : '#222222';
                    ctx.lineWidth = 6;
                    ctx.beginPath();
                    for (let i = 0; i < 6; i++) {
                        let a = i * Math.PI / 3;
                        let r = e.radius * (i % 2 === 0 ? 1 : 0.8);
                        let px = e.x + Math.cos(a) * r, py = e.y + Math.sin(a) * r;
                        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
                    }
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                    ctx.strokeStyle = 'rgba(255, 68, 0, 0.5)'; ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.moveTo(e.x - 20, e.y - 10); ctx.lineTo(e.x + 20, e.y + 10); ctx.stroke();
                } else {
                    let currentHp = Math.max(0, e.hp);
                    let maxHp = e.maxHp || 1;
                    const _now = performance.now();
                    let baseFlashing = e.hitFlash && (_now - e.hitFlash < 100);
                    const _scaledR = e.radius * (e.hitScale || 1);
                    ctx.fillStyle = baseFlashing ? '#ffffff' : (e.color || 'rgba(255, 0, 60, 0.2)');
                    ctx.strokeStyle = baseFlashing ? '#ffffff' : (e.outlineColor || '#ff003c');
                    if (baseFlashing) { ctx.shadowBlur = 18; ctx.shadowColor = '#ffffff'; }
                    if (maxHp >= 5 && (e.type.startsWith('boss') || e.type.includes('guardian'))) {
                        ctx.lineWidth = 3; ctx.beginPath();
                        let coreDrawRadius = Math.max(10, e.radius - 28);
                        ctx.arc(e.x, e.y, coreDrawRadius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                        let totalArcs = maxHp; let arcSpan = (Math.PI * 2) / totalArcs; let gapAngle = arcSpan * 0.6;
                        ctx.strokeStyle = '#9e9e9e'; ctx.lineWidth = 8;
                        let rot = (e.radius * 2.5) + (performance.now() / 1500);
                        for (let i = 0; i < maxHp; i++) {
                            let startAngle = rot + i * arcSpan + gapAngle / 2;
                            let endAngle = rot + (i + 1) * arcSpan - gapAngle / 2;
                            ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, startAngle, endAngle);
                            ctx.strokeStyle = (i < currentHp) ? '#9e9e9e' : 'rgba(255,255,255,0.05)'; ctx.stroke();
                        }
                        const bScale = 1 / Math.sqrt(gameScale);
                        const bW = (e.radius * 2) * bScale, bH = 4 * bScale;
                        const bX = e.x - (bW / 2), bY = e.y + e.radius + 5;
                        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(bX, bY, bW, bH);
                        ctx.fillStyle = '#00ff88'; ctx.fillRect(bX, bY, bW * (currentHp / maxHp), bH);
                    } else {
                        ctx.lineWidth = 3; ctx.beginPath();
                        const _sr = _scaledR;   // hitScale 반영 반지름
                        let baseCoreRadius = Math.max(8, _sr - (maxHp * 6));
                        ctx.arc(e.x, e.y, baseCoreRadius + 6, 0, Math.PI * 2); ctx.fill();
                        for (let i = 0; i < currentHp; i++) {
                            ctx.beginPath(); ctx.arc(e.x, e.y, baseCoreRadius + (i + 1) * 6, 0, Math.PI * 2); ctx.stroke();
                        }
                    }
                    // 피격 glow 초기화
                    if (baseFlashing) { ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; }
                }
            }

            // Arc Node slow tint
            if (e.slowTimer > 0) {
                ctx.save();
                ctx.globalAlpha = 0.35;
                ctx.fillStyle = '#7fbfff';
                ctx.beginPath();
                ctx.arc(e.x, e.y, (e.radius || 20) + 3, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            ctx.restore();
        });

        // Particles Loop
        // Particles Loop
        particles.forEach(p => {
            if (p.type === 'flash') {
                ctx.fillStyle = p.color || `rgba(255, 255, 255, ${p.life * 0.5})`;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - p.life), 0, Math.PI * 2); ctx.fill();
            } else if (p.type === 'shockwave') {
                ctx.save(); ctx.globalAlpha = p.life * p.life;
                ctx.strokeStyle = p.color || '#fff'; ctx.lineWidth = 3 / gameScale;
                let curR = p.size * (1 + (1 - p.life) * 2);
                ctx.beginPath(); ctx.arc(p.x, p.y, curR, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
            } else if (p.type === 'sparkle') {
                let tw = Math.abs(Math.sin(performance.now() / 150));
                ctx.save(); ctx.globalAlpha = p.life * tw;
                ctx.fillStyle = p.color || '#ffff64';
                ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + tw), 0, Math.PI * 2); ctx.fill(); ctx.restore();
            } else if (p.type === 'coin') {
                ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 1.5);
                ctx.fillStyle = p.color || '#ffd700'; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                ctx.fillStyle = `rgba(255,255,255,${p.life * 0.7})`;
                ctx.beginPath(); ctx.arc(p.x - p.size * 0.3, p.y - p.size * 0.3, p.size * 0.38, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            } else if (p.type === 'goldtext') {
                ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 1.2);
                let fontSize = p.size / Math.pow(gameScale, 0.6);
                ctx.font = `bold ${Math.round(fontSize)}px 'Orbitron', monospace`;
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3 / gameScale;
                ctx.strokeStyle = '#000'; ctx.strokeText(p.text || '+', p.x, p.y);
                ctx.fillStyle = p.color || '#ffd700'; ctx.fillText(p.text || '+', p.x, p.y); ctx.restore();
            } else if (p.type === 'lightning_line') {
                ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 3.3));
                ctx.strokeStyle = p.color || '#00ffff'; ctx.lineWidth = 3; ctx.beginPath();
                ctx.moveTo(p.x, p.y); let midX = (p.x + p.targetX) / 2 + (Math.random() - 0.5) * 20; let midY = (p.y + p.targetY) / 2 + (Math.random() - 0.5) * 20;
                ctx.lineTo(midX, midY); ctx.lineTo(p.targetX, p.targetY); ctx.stroke(); ctx.restore();
            } else if (p.type === 'data') {
                ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 1.5);
                ctx.fillStyle = p.color || '#00ffff';
                let dSize = (p.size || 14) / Math.sqrt(gameScale);
                ctx.font = `bold ${Math.round(dSize)}px 'Orbitron', monospace`;
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.shadowBlur = 10 / gameScale; ctx.shadowColor = p.color || '#00ffff';
                ctx.fillText(p.text || '0', p.x, p.y); ctx.restore();
            } else {
                ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
                ctx.globalAlpha = Math.min(1, Math.max(0, p.life));
                ctx.fillStyle = p.color || 'rgba(255, 0, 0, 1)';
                ctx.fillRect(-p.size, -1, p.size * 2, 2); ctx.restore();
            }
        });

        // Drop Items Rendering
        dropItems.forEach(item => {
            let blink = Math.abs(Math.sin((performance.now() + item.x) / 150));
            ctx.save();
            ctx.translate(item.x, item.y);
            if (item.life < 3) ctx.globalAlpha = Math.abs(Math.sin(performance.now() / 50));

            // ── 랜덤 드랍 박스 ──────────────────────────────────────────
            if (item.type === 'loot_box') {
                const cfg = LOOT_BOX_RARITIES[item.rarity] || LOOT_BOX_RARITIES.common;
                const t = item.pulseT || 0;
                const pulse = Math.sin(t * 3.5) * 0.5 + 0.5; // 0~1 부드러운 펄스
                const r = item.radius;

                // 소멸 직전 깜빡임 (마지막 3초)
                if (item.life < 3) ctx.globalAlpha = 0.4 + pulse * 0.6;

                // 외부 글로우 (legendary · epic은 더 크게)
                const glowR = r * (item.rarity === 'legendary' ? 3.2 : item.rarity === 'epic' ? 2.8 : 2.2);
                const grd = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, glowR);
                grd.addColorStop(0, cfg.glow + 'aa');
                grd.addColorStop(1, cfg.glow + '00');
                ctx.fillStyle = grd;
                ctx.beginPath(); ctx.arc(0, 0, glowR, 0, Math.PI * 2); ctx.fill();

                // 박스 몸통 (사다리꼴 느낌의 사각형)
                const hw = r, hh = r * 0.85;
                ctx.shadowBlur = 12 + pulse * 8;
                ctx.shadowColor = cfg.glow;

                // 몸통
                ctx.fillStyle = cfg.color;
                ctx.strokeStyle = cfg.rim;
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.roundRect(-hw, -hh * 0.4, hw * 2, hh * 1.4, 3);
                ctx.fill(); ctx.stroke();

                // 뚜껑 (위쪽 약간 작은 직사각형)
                ctx.fillStyle = cfg.rim;
                ctx.strokeStyle = cfg.color;
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.roundRect(-hw * 0.9, -hh, hw * 1.8, hh * 0.7, 2);
                ctx.fill(); ctx.stroke();

                // 중앙 리본 선 (수평)
                ctx.strokeStyle = cfg.rim + 'cc';
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.moveTo(-hw, -hh * 0.05); ctx.lineTo(hw, -hh * 0.05);
                ctx.stroke();

                // 반짝이는 별 (희귀도 아이콘 대신 심플 도트)
                const dotR = r * 0.28;
                ctx.fillStyle = `rgba(255,255,255,${0.6 + pulse * 0.4})`;
                ctx.shadowBlur = 6; ctx.shadowColor = '#fff';
                ctx.beginPath(); ctx.arc(0, hh * 0.35, dotR, 0, Math.PI * 2); ctx.fill();
                ctx.shadowBlur = 0;

                // legendary: 추가 별 2개
                if (item.rarity === 'legendary') {
                    ctx.fillStyle = `rgba(255,220,50,${0.7 + pulse * 0.3})`;
                    ctx.beginPath(); ctx.arc(-hw * 0.5, hh * 0.35, dotR * 0.7, 0, Math.PI * 2); ctx.fill();
                    ctx.beginPath(); ctx.arc( hw * 0.5, hh * 0.35, dotR * 0.7, 0, Math.PI * 2); ctx.fill();
                }

                // 희귀도 레이블 (rare 이상만 표시, 박스 아래쪽)
                if (item.rarity !== 'common') {
                    ctx.globalAlpha *= (0.7 + pulse * 0.3);
                    ctx.font = `bold ${r * 0.7}px 'Orbitron', sans-serif`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'top';
                    ctx.fillStyle = cfg.glow;
                    ctx.shadowBlur = 4; ctx.shadowColor = cfg.glow;
                    ctx.fillText(cfg.label, 0, hh * 1.1);
                    ctx.shadowBlur = 0;
                }

                ctx.restore();
                return;
            }
            // ── 기존 아이템 타입들 ────────────────────────────────────
            if (item.type === 'gold') {
                ctx.fillStyle = '#ffaa00'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.arc(0, 0, item.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                ctx.fillStyle = `rgba(255, 255, 255, ${blink})`;
                ctx.beginPath(); ctx.arc(-2, -2, item.radius * 0.4, 0, Math.PI * 2); ctx.fill();
            } else if (item.type === 'xp') {
                ctx.fillStyle = '#00ffff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(0, -item.radius * 1.5); ctx.lineTo(item.radius * 0.8, 0); ctx.lineTo(0, item.radius * 1.5); ctx.lineTo(-item.radius * 0.8, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
            } else if (item.type === 'jewel_box') {
                ctx.fillStyle = '#9932CC'; ctx.strokeStyle = '#DA70D6'; ctx.lineWidth = 2;
                ctx.fillRect(-8, -8, 16, 16); ctx.strokeRect(-8, -8, 16, 16);
                ctx.fillStyle = '#FFD700'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = `rgba(218, 112, 214, ${blink * 0.5})`;
                ctx.beginPath(); ctx.arc(0, 0, item.radius * 2.5, 0, Math.PI * 2); ctx.fill();
            } else if (item.type === 'core') {
                // Emerald Core Rendering
                ctx.fillStyle = '#00ffaa'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
                ctx.beginPath();
                // Hexagon shape
                for (let i = 0; i < 6; i++) {
                    let a = i * Math.PI / 3;
                    let px = Math.cos(a) * item.radius;
                    let py = Math.sin(a) * item.radius;
                    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fill(); ctx.stroke();
                ctx.fillStyle = `rgba(255, 255, 255, ${blink * 0.7})`;
                ctx.beginPath(); ctx.arc(0, 0, item.radius * 0.4, 0, Math.PI * 2); ctx.fill();
            } else if (item.type === 'auto_weapon_core') {
                ctx.fillStyle = '#00ffaa'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
                ctx.shadowBlur = 10; ctx.shadowColor = '#00ffaa';
                ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                for (let i = 0; i < 8; i++) {
                    let a = (performance.now() / 1000) + (i * Math.PI / 4);
                    ctx.fillRect(Math.cos(a) * 8 - 2, Math.sin(a) * 8 - 2, 4, 4);
                }
            } else if (item.type === 'mine_timer') {
                if (currentMode !== 'mine') {
                    // Neon Golden Mine Key Rendering
                    ctx.fillStyle = '#ffaa00'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
                    ctx.beginPath(); ctx.arc(0, 0, item.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    // Key icon
                    ctx.fillStyle = `rgba(255, 255, 255, ${blink})`;
                    ctx.font = '14px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.fillText('🔑', 0, 0);
                } else {
                    // Neon Lime Clock Rendering (Inside Mine)
                    ctx.fillStyle = '#00ff00'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
                    ctx.beginPath(); ctx.arc(0, 0, item.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                    // Clock hands
                    ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -item.radius * 0.7); ctx.stroke();
                    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(item.radius * 0.5, 0); ctx.stroke();
                    // Blinking clock symbol
                    ctx.fillStyle = `rgba(255, 255, 255, ${blink})`;
                    ctx.font = '12px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.fillText('⏱', 0, 0);
                }
            }
            ctx.restore();
        });
        ctx.restore(); // Restore world scaling
    } catch (e) {
        console.error("Render Error:", e);
    } finally {
        // Ensure we always return to a clean state for GUI/next frame
        ctx.setTransform(1, 0, 0, 1, 0, 0);

        // [ADVANCED] Digital Noise Overlay during Shatter/Glitch
        if (mapBoundary && (mapBoundary.glitchTimer > 0 || timeFreezeTimer > 0)) {
            ctx.save();
            ctx.fillStyle = `rgba(0, 255, 255, ${0.05 + Math.random() * 0.1})`;
            for (let i = 0; i < 100; i++) {
                ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
            }
            if (Math.random() < 0.1) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
                ctx.fillRect(0, Math.random() * canvas.height, canvas.width, 1);
            }
            ctx.restore();
        }
    }
}

// Start
try {
    showLobby();
    requestAnimationFrame(gameLoop);
} catch (e) {
    console.error("Critical Start Error:", e);
}

// Setup Weapon UPGRADE Logic
let selectedUpgradeWeapon = equippedWeapon;

function renderInventorySlots() {
    document.querySelectorAll('.item-slot').forEach(slot => {
        let weaponId = slot.getAttribute('data-id');
        let currentGrade = weaponGrades[weaponId] || 0;

        // Remove old grade classes
        for (let i = 0; i <= 5; i++) slot.classList.remove('grade-' + i);
        slot.classList.add('grade-' + currentGrade);

        // Dimension active status
        if (weaponId === equippedDimensionWeapon) {
            slot.classList.add('in-dimension');
        } else {
            slot.classList.remove('in-dimension');
        }

        // Add label if doesn't exist
        let label = slot.querySelector('.grade-label');
        if (!label) {
            label = document.createElement('div');
            label.className = 'grade-label';
            slot.appendChild(label);
        }
        label.textContent = WEAPON_GRADES_INFO[currentGrade].name;
    });
}

function updateUpgradePanel(weaponId) {
    selectedUpgradeWeapon = weaponId;
    const upgradeSection = document.getElementById('weapon-upgrade-section');
    if (!weaponId) {
        upgradeSection.style.display = 'none';
        return;
    }
    upgradeSection.style.display = 'flex';

    let currentGrade = weaponGrades[weaponId] || 0;
    let info = WEAPON_GRADES_INFO[currentGrade];
    let weaponObj = WEAPONS[weaponId] || { name: weaponId };

    document.getElementById('upgrade-weapon-name').textContent = weaponObj.name.toUpperCase();

    let nextGrade = currentGrade + 1;
    let btn = document.getElementById('btn-upgrade-weapon');
    let statsDiv = document.getElementById('upgrade-weapon-stats');

    if (nextGrade >= WEAPON_GRADES_INFO.length) {
        statsDiv.innerHTML = `Grade: <span style="color:${info.color}">${info.name}</span> (DMG x${info.mult}) ➜ <span style="color:#ff00ff">MAX LEVEL</span>`;
        btn.textContent = 'MAX LEVEL REACHED';
        btn.disabled = true;
        btn.style.filter = 'grayscale(100%)';
        btn.style.opacity = '0.5';
    } else {
        let nextInfo = WEAPON_GRADES_INFO[nextGrade];
        statsDiv.innerHTML = `Grade: <span style="color:${info.color}">${info.name}</span> (DMG x${info.mult}) ➜ <span style="color:${nextInfo.color}">${nextInfo.name}</span> (x${nextInfo.mult})`;

        let costStr = info.currency === 'gold' ? `${info.cost} G` : `${info.cost} SHARDS`;
        btn.textContent = `UPGRADE (${costStr})`;
        btn.disabled = false;
        btn.style.filter = 'none';

        // Check if can afford
        if ((info.currency === 'gold' && playerGold >= info.cost) || (info.currency === 'shards' && playerEternityShards >= info.cost)) {
            btn.style.opacity = '1.0';
            btn.style.cursor = 'none'; // Will use game cursor
        } else {
            btn.style.opacity = '0.4';
            btn.style.cursor = 'not-allowed';
        }
    }
}

document.getElementById('btn-upgrade-weapon').addEventListener('click', () => {
    if (!selectedUpgradeWeapon) return;
    let currentGrade = weaponGrades[selectedUpgradeWeapon] || 0;
    if (currentGrade >= WEAPON_GRADES_INFO.length - 1) return; // Maxed out

    let info = WEAPON_GRADES_INFO[currentGrade];
    let canUpgrade = false;

    if (info.currency === 'gold' && playerGold >= info.cost) {
        playerGold -= info.cost;
        updateGoldHUD();
        canUpgrade = true;
    } else if (info.currency === 'shards' && playerEternityShards >= info.cost) {
        playerEternityShards -= info.cost;
        canUpgrade = true;
    }

    if (canUpgrade) {
        weaponGrades[selectedUpgradeWeapon]++;
        saveProgress();
        renderInventorySlots();
        updateUpgradePanel(selectedUpgradeWeapon);
        updateIngameLevelUI(); // Updates gold and shards visually

        // Show upgrade effect on the upgrade button or panel name
        const upgradeBtn = document.getElementById('btn-upgrade-weapon');
        if (upgradeBtn) showSkillUpEffect(upgradeBtn);
    }
});

// --- Weapon Stats Tooltip Logic ---
const weaponTooltip = document.getElementById('weapon-tooltip');

function getWeaponStats(weaponId) {
    let baseDmg = 1;
    let rateStr = "-";
    let desc = "";
    let icon = "🏹";

    switch (weaponId) {
        case 'chargingBow':
            baseDmg = 5;
            let chargeLvl = getSkillLevel('BowCharge');
            let reqChargeTime = 3000 - (chargeLvl * 500);
            rateStr = (reqChargeTime / 1000).toFixed(1) + "s Charge";
            desc = "Hold to charge energy.\nReleases powerful piercing shot.";
            icon = "🏹";
            break;
        case 'dualBow':
            baseDmg = 3;
            rateStr = "Dual Charge";
            desc = "Advanced bow with dual charging gauges.\nFires two arrows at once.";
            icon = "🏹";
            break;
        case 'plasmaGrenade':
            baseDmg = 10;
            rateStr = "1.2s Reload";
            desc = "Fires explosives that deal AoE damage.";
            icon = "💣";
            break;
        case 'teslaArc':
            baseDmg = 4;
            rateStr = "0.8s Tick";
            desc = "Fires chain lightning between multiple targets.";
            icon = "⚡";
            break;
        case 'meteorStrike':
            baseDmg = 50;
            rateStr = "5.0s Cooldown";
            desc = "Calls down a massive orbital strike.";
            icon = "☄️";
            break;
        case 'flickRevolver':
            baseDmg = 15;
            rateStr = "Manual Flick";
            desc = "Aim training weapon.\nReload by hovering over tower.";
            icon = "🎯";
            break;
        case 'homingBurst':
            baseDmg = 6;
            rateStr = "2.0s Burst";
            desc = "Fires a flurry of missiles that seek out enemies.";
            icon = "🚀";
            break;
        case 'chainSawChakram':
            baseDmg = 8;
            rateStr = "1.8s Reload";
            desc = "Saw blade that bounces off walls and shreds enemies.";
            icon = "🪚";
            break;
        case 'dualTrigger':
        case 'dualTriggerToggle':
            baseDmg = 1;
            rateStr = "Dual Charge";
            desc = "Dual-chamber blaster balanced to Twin Striker levels.\nFires 2 parallel shots in Burst mode.";
            icon = "🔫";
            break;
        case 'testBlaster':
            baseDmg = 1;
            rateStr = "1.0 / sec";
            desc = "Test weapon. Super fast bullets.";
            icon = "⚡";
            break;
    }

    return { baseDmg, rateStr, desc, icon };
}

function showWeaponTooltip(weaponId, e) {
    if (!weaponId) return;

    let wObj = WEAPONS[weaponId];
    if (!wObj) return;

    let currentGrade = weaponGrades[weaponId] || 0;
    let gInfo = WEAPON_GRADES_INFO[currentGrade];
    let stats = getWeaponStats(weaponId);

    document.getElementById('wpn-tip-icon').textContent = stats.icon;
    document.getElementById('wpn-tip-name').textContent = wObj.name.toUpperCase();

    let gradeHtml = `<span style="color:${gInfo.color}; font-weight:bold;">${gInfo.name}</span>`;
    document.getElementById('wpn-tip-grade-text').innerHTML = gradeHtml;
    document.getElementById('weapon-tooltip').style.borderColor = gInfo.color;

    let totalDmg = (stats.baseDmg * gInfo.mult).toFixed(1);

    let statsHtml = `
        <div class="wpn-stat-row">
            <span>Base DMG:</span>
            <span class="wpn-stat-val">${stats.baseDmg}</span>
        </div>
        <div class="wpn-stat-row">
            <span>Grade Mult:</span>
            <span class="wpn-stat-val" style="color:${gInfo.color}">x${gInfo.mult}</span>
        </div>
        <div class="wpn-stat-row" style="margin-top: 5px; border-top: 1px dotted #555; padding-top: 5px;">
            <span>Final DMG:</span>
            <span class="wpn-stat-total">${totalDmg}</span>
        </div>
        <div class="wpn-stat-row" style="margin-top: 5px;">
            <span>Action Speed:</span>
            <span class="wpn-stat-val" style="font-size:10px;">${stats.rateStr}</span>
        </div>
    `;
    document.getElementById('wpn-tip-stats').innerHTML = statsHtml;
    document.getElementById('wpn-tip-desc').textContent = stats.desc;

    weaponTooltip.classList.remove('hidden');
    moveWeaponTooltip(e);
}

function moveWeaponTooltip(e) {
    if (weaponTooltip.classList.contains('hidden')) return;
    // Add offset so cursor doesn't cover tooltip
    let x = e.clientX + 15;
    let y = e.clientY + 15;

    // Boundary checks
    const tw = weaponTooltip.offsetWidth;
    const th = weaponTooltip.offsetHeight;
    if (x + tw > window.innerWidth) x = window.innerWidth - tw - 10;
    if (y + th > window.innerHeight) y = window.innerHeight - th - 10;

    weaponTooltip.style.left = x + 'px';
    weaponTooltip.style.top = y + 'px';
}

function hideWeaponTooltip() {
    weaponTooltip.classList.add('hidden');
}

// Inventory Drag & Drop Order
function saveInventoryOrder() {
    const grid = document.getElementById('item-grid');
    if (!grid) return;
    const slots = Array.from(grid.querySelectorAll('.item-slot'));
    const order = slots.map(s => s.getAttribute('data-id'));
    localStorage.setItem('inventoryOrder', JSON.stringify(order));
}

function loadInventoryOrder() {
    const savedStr = localStorage.getItem('inventoryOrder');
    if (savedStr) {
        try {
            const order = JSON.parse(savedStr);
            const grid = document.getElementById('item-grid');
            if (!grid) return;
            order.forEach(id => {
                const slot = grid.querySelector(`.item-slot[data-id="${id}"]`);
                if (slot) grid.appendChild(slot);
            });

            // NEW: Append any slots that aren't in the saved order (e.g. newly added items)
            const allSlots = Array.from(grid.querySelectorAll('.item-slot'));
            allSlots.forEach(slot => {
                const id = slot.getAttribute('data-id');
                if (!order.includes(id)) {
                    grid.appendChild(slot);
                }
            });
        } catch (e) { }
    }
}
loadInventoryOrder();

// Initialize default equipped display
renderInventorySlots();
updateUpgradePanel(equippedWeapon);

let draggedSlot = null;

document.querySelectorAll('.item-slot').forEach(slot => {
    // Drag & Drop Setup
    slot.setAttribute('draggable', 'true');
    slot.addEventListener('dragstart', (e) => {
        draggedSlot = slot;
        e.dataTransfer.effectAllowed = 'move';
        setTimeout(() => slot.classList.add('dragging'), 0);
    });
    slot.addEventListener('dragend', () => {
        slot.classList.remove('dragging');
        draggedSlot = null;
        saveInventoryOrder();
    });
    slot.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    });
    slot.addEventListener('drop', (e) => {
        e.preventDefault();
        if (draggedSlot && draggedSlot !== slot) {
            const grid = document.getElementById('item-grid');
            const allSlots = Array.from(grid.querySelectorAll('.item-slot'));
            const draggedIndex = allSlots.indexOf(draggedSlot);
            const targetIndex = allSlots.indexOf(slot);

            if (draggedIndex < targetIndex) {
                grid.insertBefore(draggedSlot, slot.nextSibling);
            } else {
                grid.insertBefore(draggedSlot, slot);
            }
        }
    });

    slot.classList.remove('equipped');
    if (slot.getAttribute('data-id') === equippedWeapon) {
        slot.classList.add('equipped');
        slot.classList.add('selected');
    }

    // Equip and select on click
    slot.addEventListener('click', () => {
        const weaponId = slot.getAttribute('data-id');
        if (!unlockedItems.includes(weaponId)) {
            const cond = UNLOCK_CONDITIONS[weaponId];
            const msg = cond ? `Reach Wave ${cond.value} to unlock this weapon!` : "This weapon is locked.";

            // Visual feedback for locked click
            slot.style.animation = 'none';
            void slot.offsetWidth;
            slot.style.animation = 'box-shake 0.3s';

            console.log(`[Unlock] ${msg}`);
            return;
        }

        document.querySelectorAll('.item-slot').forEach(s => {
            s.classList.remove('equipped');
            s.classList.remove('selected');
        });
        slot.classList.add('equipped');
        slot.classList.add('selected');
        equippedWeapon = weaponId;
        saveProgress();

        if (WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].onEquip) {
            WEAPONS[equippedWeapon].onEquip();
        }
        refreshSkillNodes();
        updateUpgradePanel(equippedWeapon);
    });


    // Tooltip Events
    slot.addEventListener('mouseenter', (e) => {
        showWeaponTooltip(slot.getAttribute('data-id'), e);
    });
    slot.addEventListener('mousemove', (e) => {
        moveWeaponTooltip(e);
    });
    slot.addEventListener('mouseleave', () => {
        hideWeaponTooltip();
    });
});

// End of file

// === QA 패널: 광산 레벨 즉시 변경 ===
(function injectMineLevelQA() {
    const qaPanel = document.getElementById('qa-panel');
    if (!qaPanel) return;

    const section = document.createElement('div');
    section.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid #333;';
    section.innerHTML = `
        <div style="font-family:Orbitron,monospace;font-size:10px;color:#ffaa00;margin-bottom:4px;text-align:center;">⛏ 광산 레벨 (난이도)</div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;" id="qa-mine-level-btns">
            ${[1, 2, 3, 4, 5].map(lv => `
                <button id="qa-mine-lv${lv}" style="
                    font-family:Orbitron,monospace;font-size:10px;padding:4px 7px;
                    border:1px solid #ffaa00;background:rgba(255,170,0,0.1);
                    color:#ffaa00;cursor:pointer;border-radius:3px;"
                >Lv.${lv}</button>
            `).join('')}
        </div>
        <div id="qa-mine-lv-label" style="font-family:monospace;font-size:9px;color:#aaa;text-align:center;margin-top:3px;"></div>
    `;
    qaPanel.appendChild(section);

    const MINE_LV_NAMES = ['', '얕은 갱도', '중간 갱도', '깊은 갱도', '마그마 층', '고대 결정층'];
    [1, 2, 3, 4, 5].forEach(lv => {
        document.getElementById(`qa-mine-lv${lv}`).addEventListener('click', () => {
            // 실제 해금 처리: mineLevel 업데이트 + unlockedItems에 추가
            mineLevel = lv;
            selectedMineLevel = lv;
            for (let i = 1; i <= lv; i++) {
                const uid = `mineLevel${i}`;
                if (!unlockedItems.includes(uid)) {
                    unlockedItems.push(uid);
                }
            }
            saveProgress();
            renderMineLevelSelector();

            const label = document.getElementById('qa-mine-lv-label');
            if (label) label.textContent = `✔ ${MINE_LV_NAMES[lv]} 해금 및 적용됨`;
            // Update all mine level buttons highlight
            [1, 2, 3, 4, 5].forEach(l => {
                const b = document.getElementById(`qa-mine-lv${l}`);
                if (b) b.style.background = l === lv ? 'rgba(255,170,0,0.5)' : 'rgba(255,170,0,0.1)';
            });
            // Visual feedback: brief flash on canvas
            if (currentMode === 'mine') {
                particles.push({ x: tower.x, y: tower.y - 60, vx: 0, vy: -60, life: 1.5, size: 6, color: '#ffaa00', type: 'goldtext', text: `LV.${lv} 해금!` });
            }
            console.log(`[QA] Mine level unlocked & set to ${lv}: ${MINE_LV_NAMES[lv]}`);
        });
    });
    // --- WEAPON UNLOCK SECTION ---
    const wpSection = document.createElement('div');
    wpSection.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid #333;';
    wpSection.innerHTML = `
        <div style="font-family:Orbitron,monospace;font-size:10px;color:#00ffff;margin-bottom:4px;text-align:center;">🔫 무기 해금 (테스트)</div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
            ${['chargingBow', 'quickBow', 'autoBlaster', 'testBlaster', 'dualBow', 'plasmaGrenade', 'teslaArc', 'meteorStrike', 'flickRevolver', 'homingBurst', 'chainSawChakram'].map(id => `
                <button class="qa-wp-unlock" data-id="${id}" style="
                    font-family:Orbitron,monospace;font-size:9px;padding:3px 5px;
                    border:1px solid #00ffff;background:rgba(0,255,255,0.1);
                    color:#00ffff;cursor:pointer;border-radius:3px;"
                >${id.toUpperCase()}</button>
            `).join('')}
        </div>
    `;
    qaPanel.appendChild(wpSection);

    document.querySelectorAll('.qa-wp-unlock').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            if (!unlockedItems.includes(id)) {
                unlockedItems.push(id);
                saveProgress();
                updateWeaponInventoryUI();
                renderShopItems();
                particles.push({ x: tower.x, y: tower.y - 40, vx: 0, vy: -50, life: 1, size: 5, color: '#00ffff', type: 'goldtext', text: `${id} 해금!` });
                console.log(`[QA] Weapon Unlocked: ${id}`);
            }
        });
    });


    // --- PLAYER LEVEL SECTION ---
    const lvSection = document.createElement('div');
    lvSection.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid #333;';
    lvSection.innerHTML = `
        <div style="font-family:Orbitron,monospace;font-size:10px;color:#32cd32;margin-bottom:4px;text-align:center;">⬆ 플레이어 레벨 설정</div>
        <div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap;">
            ${[10, 50, 100].map(lv => `
                <button class="qa-set-level" data-lv="${lv}" style="
                    font-family:Orbitron,monospace;font-size:10px;padding:4px 8px;
                    border:1px solid #32cd32;background:rgba(50,205,50,0.1);
                    color:#32cd32;cursor:pointer;border-radius:3px;"
                >LV.${lv}</button>
            `).join('')}
        </div>
        <div id="qa-level-label" style="font-family:monospace;font-size:9px;color:#aaa;text-align:center;margin-top:3px;"></div>
    `;
    qaPanel.appendChild(lvSection);

    document.querySelectorAll('.qa-set-level').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetLv = parseInt(btn.getAttribute('data-lv'));
            playerLevel = targetLv;
            playerXP = 0;
            saveProgress();
            updateIngameLevelUI();
            renderShopItems();
            checkUnlockConditions();

            const label = document.getElementById('qa-level-label');
            if (label) label.textContent = `✔ 플레이어 레벨 ${targetLv} 적용됨`;

            particles.push({ x: tower.x, y: tower.y - 40, vx: 0, vy: -50, life: 1.5, size: 6, color: '#32cd32', type: 'goldtext', text: `LV.${targetLv} 설정!` });
            console.log(`[QA] Player level set to ${targetLv}`);
        });
    });
})();


// Jewel UI Elements
let btnToJewels = document.getElementById('btn-to-jewels');
let jewelPanel = document.getElementById('jewel-panel-overlay');
let btnCloseJewels = document.getElementById('btn-close-jewels');
let jewelGrid = document.getElementById('jewel-inventory-grid');
let jewelDetail = document.getElementById('jewel-detail-info');
let selectedJewelId = null; // Selection state for click-to-socket


if (btnToJewels) {
    btnToJewels.addEventListener('click', () => {
        if (jewelPanel) {
            jewelPanel.classList.toggle('hidden');
            if (!jewelPanel.classList.contains('hidden')) {
                selectedJewelId = null;
                renderJewelInventory();
                initJewelSockets(); // Ensure listeners are active
            }
        }
    });
}


if (btnCloseJewels) {
    btnCloseJewels.addEventListener('click', () => {
        jewelPanel.classList.add('hidden');
    });
}

function renderJewelInventory() {
    if (!jewelGrid) return;
    jewelGrid.innerHTML = '';

    playerJewels.forEach(jewel => {
        // Show only unsocketed jewels in inventory
        const isSocketed = Object.values(socketedJewels).some(id => id === jewel.id);
        if (isSocketed) return;

        const el = document.createElement('div');
        el.className = `jewel-item rarity-${jewel.rarity}`;
        if (selectedJewelId === jewel.id) el.classList.add('selected');
        el.draggable = true;
        el.innerHTML = JEWEL_TYPES[jewel.type].icon;
        el.dataset.id = jewel.id;

        el.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('jewelId', jewel.id);
            el.classList.add('dragging');
            selectedJewelId = jewel.id; // Also select on drag start
        });

        el.addEventListener('dragend', () => {
            el.classList.remove('dragging');
        });

        el.addEventListener('click', (e) => {
            e.stopPropagation();
            selectedJewelId = (selectedJewelId === jewel.id) ? null : jewel.id;
            renderJewelInventory();
        });

        el.addEventListener('mouseenter', () => {
            const typeInfo = JEWEL_TYPES[jewel.type];
            const rarityInfo = JEWEL_RARITIES[jewel.rarity];
            jewelDetail.innerHTML = `
                <strong style="color:${rarityInfo.color}">${rarityInfo.name} ${typeInfo.name}</strong><br>
                ${typeInfo.desc} (Bonus x${rarityInfo.multiplier})
            `;
        });

        jewelGrid.appendChild(el);
    });
}


// Global initialization for sockets (called after DOM loaded or during first refresh)
function initJewelSockets() {
    document.querySelectorAll('.skill-node.socket').forEach(socket => {
        // Prevent default to allow drop
        const handleDrag = (e) => {
            e.preventDefault();
            e.stopPropagation();
            socket.style.boxShadow = '0 0 25px #00ffff';
            socket.style.borderColor = '#fff';
        };

        socket.addEventListener('dragover', handleDrag);
        socket.addEventListener('dragenter', handleDrag);

        socket.addEventListener('dragleave', () => {
            const socketId = socket.getAttribute('data-id');
            const jewelId = socketedJewels[socketId];
            if (!jewelId) {
                socket.style.boxShadow = '';
                socket.style.borderColor = '';
            } else {
                // Revert to jewel rarity color
                const jewel = playerJewels.find(j => j.id === jewelId);
                socket.style.borderColor = JEWEL_RARITIES[jewel.rarity].color;
            }
        });

        socket.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            socket.style.boxShadow = '';
            const jewelId = e.dataTransfer.getData('jewelId') || selectedJewelId;
            const socketId = socket.getAttribute('data-id');
            if (jewelId) {
                attachJewel(jewelId, socketId);
                selectedJewelId = null;
            }
        });

        // Single listener for click (Attach or Un-socket)
        socket.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            const socketId = socket.getAttribute('data-id');

            if (selectedJewelId) {
                // Attach selected
                attachJewel(selectedJewelId, socketId);
                selectedJewelId = null;
            } else if (socketedJewels[socketId]) {
                // Un-socket if right click or normal click on filled socket
                socketedJewels[socketId] = null;
                saveProgress();
                refreshSkillNodes();
                renderJewelInventory();
            }
        };

        // Also handle right click specifically for un-socketing
        socket.oncontextmenu = (e) => {
            e.preventDefault();
            const socketId = socket.getAttribute('data-id');
            if (socketedJewels[socketId]) {
                socketedJewels[socketId] = null;
                saveProgress();
                refreshSkillNodes();
                renderJewelInventory();
            }
        };
    });
}


function attachJewel(jewelId, socketId) {
    // Remove if already in another socket
    for (let sId in socketedJewels) {
        if (socketedJewels[sId] === jewelId) {
            socketedJewels[sId] = null;
        }
    }

    socketedJewels[socketId] = jewelId;
    saveProgress();
    refreshSkillNodes();
    renderJewelInventory();

    // UI Feedback
    const jewel = playerJewels.find(j => j.id === jewelId);
    if (jewel) {
        console.log(`[Jewel] ${jewelId} attached to ${socketId}`);
    }
}

function getJewelBonus(weaponType) {
    const socketId = `socket-${weaponType}`;
    const jewelId = socketedJewels[socketId];
    if (!jewelId) return { damage: 1, chargeSpeed: 1, size: 1, gold: 1 };

    const jewel = playerJewels.find(j => j.id === jewelId);
    if (!jewel) return { damage: 1, chargeSpeed: 1, size: 1, gold: 1 };

    const rarityInfo = JEWEL_RARITIES[jewel.rarity];
    const bonusValue = rarityInfo.multiplier; // 1 to 10

    const bonuses = { damage: 1, chargeSpeed: 1, size: 1, gold: 1 };

    // Ruby: Damage +10% per multiplier point
    // Sapphire: Charge Speed +10%
    // Emerald: Ultimate Size +10%
    // Topaz: Gold/Shard +10% (Placeholder)

    if (jewel.type === 'ruby') bonuses.damage = 1 + (0.1 * bonusValue);
    if (jewel.type === 'sapphire') bonuses.chargeSpeed = 1 + (0.1 * bonusValue);
    if (jewel.type === 'emerald') bonuses.size = 1 + (0.1 * bonusValue);
    if (jewel.type === 'topaz') bonuses.gold = 1 + (0.1 * bonusValue);

    // Apply Tower Item Global Bonuses
    const tStats = getEquippedItemStats();
    bonuses.damage *= (1 + tStats.damageMult);
    bonuses.gold *= (1 + tStats.goldMult);

    return bonuses;
}

// Global Balance Ready State
window._balanceReady = false;

// Call init once
setTimeout(async () => {
    loadBalanceData().then(() => {
        // Balance data loaded - re-check UI state in case shop is already open
        console.log('[Initial] Balance loading sequence complete.');
    });
    await loadWeaponNodes();
    initJewelSockets();
    checkUnlockConditions(); // Startup check
    updateUILocks();         // Level-based locks check
    updateWeaponInventoryUI();

    // Ensure UI reflects correct equipped weapon
    document.querySelectorAll('.item-slot').forEach(slot => {
        slot.classList.remove('equipped', 'selected');
        if (slot.getAttribute('data-id') === equippedWeapon) {
            slot.classList.add('equipped', 'selected');
        }
    });
    refreshSkillNodes();
    updateUpgradePanel(equippedWeapon);
}, 1000);
