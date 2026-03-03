// --- Player Data & Skill Logic ---
let playerLevel = parseInt(localStorage.getItem('nodebuster_level')) || 1;
let playerXP = parseInt(localStorage.getItem('nodebuster_xp')) || 0;
let spentSP = parseInt(localStorage.getItem('nodebuster_spentSP')) || 0;
let weaponSkills = JSON.parse(localStorage.getItem('nodebuster_weapon_skills')) || null;

if (!weaponSkills) {
    let oldSkills = JSON.parse(localStorage.getItem('nodebuster_skills'));
    weaponSkills = {
        'autoBlaster': Array.isArray(oldSkills) ? oldSkills : [],
        'chargingBow': [],
        'testBlaster': [],
        'global': []
    };
} else {
    // Ensure nested objects
    if (!weaponSkills.autoBlaster) weaponSkills.autoBlaster = [];
    if (!weaponSkills.chargingBow) weaponSkills.chargingBow = [];
    if (!weaponSkills.testBlaster) weaponSkills.testBlaster = [];
    if (!weaponSkills.global) weaponSkills.global = [];
}

function saveProgress() {
    localStorage.setItem('nodebuster_level', playerLevel);
    localStorage.setItem('nodebuster_xp', playerXP);
    localStorage.setItem('nodebuster_spentSP', spentSP);
    localStorage.setItem('nodebuster_weapon_skills', JSON.stringify(weaponSkills));
}

function getRequiredXP(level) {
    // 레벨 1일 때 10부터 시작.
    // 공식: (level - 1)² * 25 + 10
    // 예: Lv1=10, Lv2=35, Lv3=110, Lv4=235...
    return (level - 1) * (level - 1) * 25 + 10;
}

function addXP(amount) {
    playerXP += amount;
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
    }
}

function updateIngameLevelUI() {
    const req = getRequiredXP(playerLevel);
    const el = document.getElementById('ingame-level');
    const xpEl = document.getElementById('ingame-xp');
    const xpReqEl = document.getElementById('ingame-xp-req');
    const xpBar = document.getElementById('ingame-xp-bar');
    if (el) el.textContent = playerLevel;
    if (xpEl) xpEl.textContent = playerXP;
    if (xpReqEl) xpReqEl.textContent = req;
    if (xpBar) xpBar.style.width = Math.min(100, (playerXP / req) * 100) + '%';
}

function getAvailableSP() {
    return (playerLevel - 1) - spentSP;
}

function hasSkill(id) {
    if (id === 'WeaponSocket') return true;
    if (weaponSkills['global'] && weaponSkills['global'].includes(id)) return true;
    if (weaponSkills[equippedWeapon] && weaponSkills[equippedWeapon].includes(id)) return true;
    return false;
}

function getSkillLevel(id) {
    let count = 0;
    if (weaponSkills['global']) count += weaponSkills['global'].filter(s => s === id).length;
    if (weaponSkills[equippedWeapon]) count += weaponSkills[equippedWeapon].filter(s => s === id).length;
    return count;
}

function getFireRate() {
    let rate = 5000; // Base rate: 1 bullet per 5 seconds
    if (hasSkill('AttackSpeed1')) rate = 3000;
    if (hasSkill('AttackSpeed2')) rate = 1000;
    return rate;
}

function getBulletCount() {
    return hasSkill('MultiShot1') ? 2 : 1;
}

// --- Weapon System ---
const WEAPONS = {
    'chargingBow': {
        name: 'Charging Bow',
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
            let bulletSpeed = 100 + (speedLvl * 60);

            // Skill: BowCharge (-500ms charge time per level)
            let chargeLvl = getSkillLevel('BowCharge');
            let reqChargeTime = 3000 - (chargeLvl * 500); // Level 0 -> 3s, Level 5 -> 0.5s

            // Skill: BowDoubleShot (Fires one extra shot)
            let doubleShot = hasSkill('BowDoubleShot');

            if (chargeDuration >= reqChargeTime) {
                // Full charge
                let finalAngle = fireAngle;
                bullets.push({
                    x: tower.x, y: tower.y,
                    vx: Math.cos(finalAngle) * bulletSpeed,
                    vy: Math.sin(finalAngle) * bulletSpeed,
                    radius: 8, damage: 5, color: '#00ffee',
                    isChargingBow: true // Tag for later logic
                });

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
                        x: tower.x, y: tower.y,
                        vx: Math.cos(d.angle) * d.speed,
                        vy: Math.sin(d.angle) * d.speed,
                        radius: 8, damage: 5, color: '#00ffee',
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

            if (isCharging) {
                let duration = performance.now() - chargeStartTime;
                let chargeLvl = getSkillLevel('BowCharge');
                let reqChargeTime = 3000 - (chargeLvl * 500);
                currentChargeRatio = Math.min(1, duration / reqChargeTime);

                // 1. Particle Explosion at exact full charge (Reduced)
                if (currentChargeRatio >= 1 && !this.hasExploded) {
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
                ctx.fillStyle = 'rgba(0,0,0,0.5)';
                ctx.fillRect(tower.x - 30 + rx, tower.y + 40 + ry, 60, 8);
                ctx.fillStyle = currentChargeRatio >= 1 ? '#ffcc00' : '#00aa00'; // Make bar yellow when full
                ctx.fillRect(tower.x - 30 + rx, tower.y + 40 + ry, 60 * currentChargeRatio, 8);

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
        onUpdate: function (dt, angleToMouse, count) {
            tower.fireTimer -= dt * 1000;
            if (tower.fireTimer <= 0) {
                for (let i = 0; i < count; i++) {
                    let spread = (i - (count - 1) / 2) * 0.15;
                    bullets.push({
                        x: tower.x, y: tower.y,
                        vx: Math.cos(angleToMouse + spread) * 600,
                        vy: Math.sin(angleToMouse + spread) * 600,
                        radius: 8, damage: 1, color: '#0ff'
                    });
                }
                tower.maxFireTimer = getFireRate();
                tower.fireTimer = tower.maxFireTimer;
                tower.pulse = 1.4; // Expansion effect
            }
        },
        onEquip: function () {
            tower.fireTimer = tower.maxFireTimer;
        }
    },
    'testBlaster': {
        name: 'Test Blaster',
        onUpdate: function (dt, angleToMouse, count) {
            tower.fireTimer -= dt * 1000;
            if (tower.fireTimer <= 0) {
                // 테스트용 기관총: 아주 빠른 탄속과 여유로운 연사력 (1초 대기)
                bullets.push({
                    x: tower.x, y: tower.y,
                    vx: Math.cos(angleToMouse) * 1500,
                    vy: Math.sin(angleToMouse) * 1500,
                    radius: 8, damage: 1, color: '#ff00ff'
                });
                tower.maxFireTimer = 1000; // 1000ms = 1초에 1발
                tower.fireTimer = tower.maxFireTimer;
                tower.pulse = 1.2;
            }
        },
        onEquip: function () {
            tower.fireTimer = 0; // 장착 즉시 한발 발사 시작
        }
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

const startPanel = document.getElementById('start-panel');
const skillPanel = document.getElementById('skill-panel');
const gameOverPanel = document.getElementById('game-over-panel');
const ingameHud = document.getElementById('ingame-hud');
const scoreText = document.getElementById('score-text');
const waveText = document.getElementById('wave-text');
const finalScoreText = document.getElementById('final-score');
const xpGainedText = document.getElementById('xp-gained');
const waveClearPanel = document.getElementById('wave-clear-panel');
const waveClearTitle = document.getElementById('wave-clear-title');

const waveSegments = document.querySelectorAll('#wave-gauge .segment');
const dangerSegments = document.querySelectorAll('#danger-gauge .segment');

const btnStart = document.getElementById('btn-start');
const btnSkillTree = document.getElementById('btn-skill-tree');
const btnBack = document.getElementById('btn-back');
const btnRestart = document.getElementById('btn-restart');
const btnIngameBack = document.getElementById('btn-ingame-back');
const btnNextWave = document.getElementById('btn-next-wave');
const btnClearSkill = document.getElementById('btn-clear-skill');
const btnOverSkill = document.getElementById('btn-over-skill');

// --- Skill Tree Zoom/Pan State ---
let skillTreeScale = 1;
let skillTreeX = 0;
let skillTreeY = 0;
let isPanning = false;
let startPanX = 0, startPanY = 0;

const skillViewport = document.getElementById('skill-tree-viewport');
const skillContent = document.getElementById('skill-tree-content');
const skillSvg = document.getElementById('skill-tree-svg');
const skillTooltip = document.getElementById('skill-tooltip');
const skillSpLabel = document.getElementById('skill-tree-sp');

let mouseX = 0, mouseY = 0, gameMouseX = 0, gameMouseY = 0, isHovering = false;
let isCharging = false;
let chargeStartTime = 0;
let currentChargeRatio = 0;
let equippedWeapon = 'chargingBow'; // Default weapon

// --- Resize ---
canvas.width = 1100;
canvas.height = 800;
window.addEventListener('resize', () => {
    // Keep internal logic centered if needed, but width/height are fixed
    if (gameState === 'playing') {
        tower.x = canvas.width / 2;
        tower.y = canvas.height / 2;
    }
});

// --- Mouse Tracking ---
window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    cursor.style.left = mouseX + 'px';
    cursor.style.top = mouseY + 'px';

    const rect = canvas.getBoundingClientRect();
    gameMouseX = (e.clientX - rect.left) * (canvas.width / rect.width);
    gameMouseY = (e.clientY - rect.top) * (canvas.height / rect.height);

    if (isPanning) {
        skillTreeX = e.clientX - startPanX;
        skillTreeY = e.clientY - startPanY;
        updateSkillTreeTransform();
    }
});

// --- Mouse Drag/Pan & Charge Attack Events ---
window.addEventListener('mousedown', e => {
    // Check if the click is inside the skill tree viewport and we're currently showing the skill panel
    if (gameState === 'lobby' && !skillPanel.classList.contains('hidden')) {
        // Prevent panning if we clicked on a UI button (e.g. Back, Add SP, etc inside the menu) or QA panel
        // For simplicity, we just enable it generally since the viewport covers most of the area.
        const targetClassList = e.target.classList;
        if (!e.target.closest('#qa-container') && !targetClassList.contains('skill-panel-btn') && !targetClassList.contains('neon-button') && !targetClassList.contains('skill-node')) {
            isPanning = true;
            startPanX = e.clientX - skillTreeX;
            startPanY = e.clientY - skillTreeY;
            skillViewport.style.cursor = 'grabbing';
        }
    } else if (gameState === 'playing') {
        const rect = canvas.getBoundingClientRect();
        if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
            if (WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].onMouseDown) {
                WEAPONS[equippedWeapon].onMouseDown(e);
            }
        }
    }
});

window.addEventListener('mouseup', (e) => {
    isPanning = false;
    skillViewport.style.cursor = 'grab';

    if (gameState === 'playing') {
        if (WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].onMouseUp) {
            let chargeDuration = performance.now() - chargeStartTime;
            let angleToMouse = Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x);
            let count = getBulletCount();
            WEAPONS[equippedWeapon].onMouseUp(e, angleToMouse, count, chargeDuration);
        }
    }
});

// --- UI Navigation ---
function showLobby() {
    gameState = 'lobby';
    startPanel.classList.remove('hidden');
    skillPanel.classList.add('hidden');
    gameOverPanel.classList.add('hidden');
    ingameHud.classList.add('hidden');
    hud.classList.remove('hidden');
    updateHUD();
}

function updateGaugesUI() {
    waveSegments.forEach((seg, i) => {
        if (i < killsInWave) seg.classList.add('active');
        else seg.classList.remove('active');
    });

    let hpLvl = getSkillLevel('HPUp');
    let maxEnemies = 10 + (hpLvl * 5); // Base 10 + 5 per level (max 35)
    let fillRatio = enemies.length / maxEnemies;
    let fillSegments = Math.ceil(fillRatio * dangerSegments.length);

    dangerSegments.forEach((seg, i) => {
        if (i < fillSegments) seg.classList.add('active');
        else seg.classList.remove('active');
    });
}

function showWaveClear() {
    gameState = 'victory';
    killsInWave = 10; // 게이지가 꽉 찬 상태를 유지하도록 강제 설정
    updateGaugesUI(); // 즉시 UI 반영
    waveClearTitle.textContent = `WAVE ${wave} CLEAR`;
    waveClearPanel.classList.remove('hidden');
}

function nextWave() {
    waveClearPanel.classList.add('hidden');
    wave++;
    waveText.textContent = `WAVE: ${wave}`;
    bullets = [];
    enemies = [];
    particles = [];   // 이전 웨이브의 이펙트(폭발, 스파클) 초기화
    customWalls = []; // 유저가 설치한 특수 벽 초기화 (새 출발)
    portals = [];     // 적 소환 포탈 초기화
    killsInWave = 0; // 다음 웨이브 시작 시 게이지 초기화

    // dt 폭증 방지: 일시정지(victory) 상태를 해제하기 전 마지막 시간을 현재로 초기화
    lastTime = performance.now();
    gameState = 'playing';
}

function showSkillTree() {
    startPanel.classList.add('hidden');
    document.getElementById('item-panel').classList.add('hidden'); // Hide item panel if returning
    skillPanel.classList.remove('hidden');
    skillTreeScale = 1;
    skillTreeX = skillViewport.clientWidth / 2 - 1500;
    skillTreeY = skillViewport.clientHeight / 2 - 1500;
    updateSkillTreeTransform();
    refreshSkillNodes();
}

function showItemInventory() {
    skillPanel.classList.add('hidden');
    document.getElementById('item-panel').classList.remove('hidden');
}

btnStart.addEventListener('click', startGame);
btnSkillTree.addEventListener('click', showSkillTree);
btnBack.addEventListener('click', showLobby);
btnRestart.addEventListener('click', showLobby);
btnNextWave.addEventListener('click', nextWave);
btnClearSkill.addEventListener('click', () => { waveClearPanel.classList.add('hidden'); showSkillTree(); });
btnOverSkill.addEventListener('click', () => { gameOverPanel.classList.add('hidden'); showSkillTree(); });
btnIngameBack.addEventListener('click', () => {
    gameState = 'lobby';
    showLobby();
});

// New Inventory Button Listeners
document.getElementById('btn-to-inventory').addEventListener('click', showItemInventory);
document.getElementById('btn-inv-back').addEventListener('click', showSkillTree);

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
        killsInWave = 10;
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
        scoreText.textContent = `Score: ${score}`;
    }
});

document.getElementById('qa-spawn-selected').addEventListener('click', () => {
    if (gameState === 'playing') {
        const type = document.getElementById('qa-monster-type-select').value;

        let side = Math.floor(Math.random() * 4);
        let x, y;
        let offset = 30; // Closer spawn to bring them in sight faster
        if (side === 0) { x = Math.random() * canvas.width; y = -offset; } // Top
        else if (side === 1) { x = canvas.width + offset; y = Math.random() * canvas.height; } // Right
        else if (side === 2) { x = Math.random() * canvas.width; y = canvas.height + offset; } // Bottom
        else { x = -offset; y = Math.random() * canvas.height; } // Left

        let speed = 100 + Math.random() * 50;
        let angleToCenter = Math.atan2(tower.y - y, tower.x - x);

        // 추가: 정직하게 중앙으로만 오지 않고 약간의 궤도 변수(약 ±15도) 부여
        angleToCenter += (Math.random() - 0.5) * 0.5;

        // Define monster stats based on selection
        let hp = 1, maxHp = 1, radius = 35;
        if (type === 'red_t1') { hp = 1; maxHp = 1; radius = 35; }
        else if (type === 'red_t2') { hp = 2; maxHp = 2; radius = 38; }
        else if (type === 'red_t3') { hp = 3; maxHp = 3; radius = 42; }
        else if (type === 'red_t4') { hp = 1; maxHp = 6; radius = 100; } // 체력 1 (한방컷), 껍데기 개수 6개 유지
        else if (type === 'golden_goblin') { hp = 1; maxHp = 1; radius = 15; speed = 125; }

        enemies.push({
            x: x,
            y: y,
            vx: Math.cos(angleToCenter) * speed,
            vy: Math.sin(angleToCenter) * speed,
            hp: hp,
            maxHp: maxHp,
            radius: radius,
            type: type.startsWith('red') ? 'red' : type
        });
        console.log(`[QA] Spawned manually: ${type} at ${Math.round(x)}, ${Math.round(y)}`);
    }
});

document.getElementById('qa-wave-jump').addEventListener('click', () => {
    if (gameState === 'playing' || gameState === 'victory') {
        const targetWave = parseInt(document.getElementById('qa-wave-input').value, 10);
        if (isNaN(targetWave) || targetWave < 1) return;

        wave = targetWave;
        waveText.textContent = `WAVE: ${wave}`;

        // 화면에 있는 모든 적 파괴 및 로직 초기화 
        bullets = [];
        enemies = [];
        particles = [];
        customWalls = [];
        portals = [];
        killsInWave = 0;

        // 현재 화면 정리 후 웨이브 바로 속개
        gameState = 'playing';
        waveClearPanel.classList.add('hidden');
        lastTime = performance.now();
        updateGaugesUI();

        console.log(`[QA] Jumped to wave ${wave}`);
    }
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
        weaponSkills = {
            'autoBlaster': [],
            'chargingBow': [],
            'testBlaster': [],
            'global': []
        };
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

document.querySelectorAll('.skill-node').forEach(node => {
    node.addEventListener('click', () => {
        const id = node.getAttribute('data-id');
        if (!id || id === 'weaponSocket') return; // Ignore socket clicks

        const cost = parseInt(node.getAttribute('data-cost'));
        const req = node.getAttribute('data-req');
        const weaponType = node.getAttribute('data-weapon');

        const maxLevel = parseInt(node.getAttribute('data-max-level')) || 1;
        const currentLevel = getSkillLevel(id);

        if (currentLevel >= maxLevel) return;
        if (getAvailableSP() >= cost && (!req || hasSkill(req))) {
            let group = weaponType === 'global' ? 'global' : equippedWeapon;
            if (!weaponSkills[group]) weaponSkills[group] = [];
            weaponSkills[group].push(id);
            spentSP += cost;
            saveProgress();
            refreshSkillNodes();
            updateHUD();
        }
    });

    // RPG 툴팁 hover
    node.addEventListener('mouseenter', () => {
        const name = node.getAttribute('data-name') || node.getAttribute('data-id');
        const desc = node.getAttribute('data-desc') || '';
        const icon = node.getAttribute('data-icon') || '?';
        const cost = parseInt(node.getAttribute('data-cost')) || 1;
        const id = node.getAttribute('data-id');
        const sp = getAvailableSP();
        const maxLevel = parseInt(node.getAttribute('data-max-level')) || 1;
        const currentLevel = getSkillLevel(id);

        document.getElementById('sk-tip-icon').textContent = icon;
        document.getElementById('sk-tip-name').textContent = name;
        document.getElementById('sk-tip-desc').textContent = desc;
        document.getElementById('sk-tip-level').textContent = `Lv. ${currentLevel} / ${maxLevel}` + (currentLevel >= maxLevel ? ' ✔' : '');

        const canAfford = sp >= cost;
        const costBar = document.getElementById('sk-tip-cost-bar');
        const costLabel = document.getElementById('sk-tip-cost-label');
        const costIcon = document.querySelector('.sk-tip-cost-icon');
        // 바 비율: 현재SP/요구SP (최대 100%)
        const ratio = Math.min(1, sp / cost) * 100;
        costBar.style.width = ratio + '%';
        costBar.style.background = canAfford ? '#33cc33' : '#cc3333';
        costLabel.textContent = `${sp} / ${cost}`;
        if (costIcon) costIcon.style.color = canAfford ? '#44ee44' : '#ff4455';

        skillTooltip.classList.remove('hidden');
    });

    node.addEventListener('mouseleave', () => {
        skillTooltip.classList.add('hidden');
    });

    node.addEventListener('mousemove', e => {
        const tt = skillTooltip;
        let x = e.clientX + 14;
        let y = e.clientY - 10;
        // 화면 밖으로 나가지 않도록 조정
        if (x + 240 > window.innerWidth) x = e.clientX - 245;
        if (y + tt.offsetHeight > window.innerHeight) y = window.innerHeight - tt.offsetHeight - 10;
        tt.style.left = x + 'px';
        tt.style.top = y + 'px';
    });
});

function refreshSkillNodes() {
    // 1. 소켓 업데이트 (무기 장착 상태 표시)
    const socketIcon = document.getElementById('socket-icon');
    const socketName = document.getElementById('socket-name');
    if (socketIcon && socketName) {
        if (equippedWeapon && WEAPONS[equippedWeapon]) {
            let e = { 'chargingBow': '🏹', 'autoBlaster': '🔫', 'testBlaster': '⚡' }[equippedWeapon] || '⚔️';
            socketIcon.textContent = e;
            socketIcon.style.opacity = '1';
            socketIcon.style.filter = 'none';
            socketName.textContent = WEAPONS[equippedWeapon].name.toUpperCase();
        } else {
            socketIcon.textContent = '?';
            socketIcon.style.opacity = '0.5';
            socketIcon.style.filter = 'grayscale(100%)';
            socketName.textContent = 'NO WEAPON';
        }
    }

    document.querySelectorAll('.skill-node').forEach(node => {
        const weaponType = node.getAttribute('data-weapon');

        // 필터링: 무기 소켓 전용 스킬이 아니면 숨김
        if (weaponType && weaponType !== 'global' && weaponType !== equippedWeapon) {
            node.style.display = 'none';
            return;
        } else {
            node.style.display = 'flex';
        }

        const id = node.getAttribute('data-id');
        const x = node.getAttribute('data-x');
        const y = node.getAttribute('data-y');
        node.style.left = x + 'px';
        node.style.top = y + 'px';

        // CSS 충돌이 없으므로 자바스크립트에서 명시적으로 아이콘 텍스트 주입 및 레벨 뱃지 표시
        const icon = node.getAttribute('data-icon') || '?';
        const maxLevel = parseInt(node.getAttribute('data-max-level')) || 1;
        const currentLevel = getSkillLevel(id);

        let nodeInner = icon;

        // 뱃지 스타일 정의
        const badgeBaseStyle = "position:absolute;bottom:-8px;right:-12px;font-size:10px;padding:2px 4px;border-radius:4px;font-weight:bold;font-family:'Orbitron',sans-serif;pointer-events:none;";

        if (maxLevel > 1) {
            if (currentLevel >= maxLevel) {
                nodeInner += `<div style="${badgeBaseStyle}background:rgba(0,0,0,0.8);border:1px solid #0f0;color:#0f0;">MAX</div>`;
            } else if (currentLevel > 0) {
                nodeInner += `<div style="${badgeBaseStyle}background:rgba(0,0,0,0.8);border:1px solid #0ff;color:#0ff;">${currentLevel}/${maxLevel}</div>`;
            } else {
                nodeInner += `<div style="${badgeBaseStyle}background:rgba(0,0,0,0.8);border:1px solid #555;color:#aaa;">0/${maxLevel}</div>`;
            }
        } else {
            // 단일 레벨 스킬 (max = 1)
            if (currentLevel >= maxLevel) {
                nodeInner += `<div style="${badgeBaseStyle}background:rgba(0,0,0,0.8);border:1px solid #0f0;color:#0f0;">✔</div>`;
            } else {
                nodeInner += `<div style="${badgeBaseStyle}background:rgba(0,0,0,0.8);border:1px solid #555;color:#aaa;">0/1</div>`;
            }
        }

        if (node.innerHTML !== nodeInner) {
            node.innerHTML = nodeInner;
        }

        // Add proper z-index inline to ensure visibility
        node.style.zIndex = '50';

        node.classList.remove('unlocked', 'available', 'locked');

        if (currentLevel >= maxLevel) node.classList.add('unlocked');
        else {
            const cost = parseInt(node.getAttribute('data-cost'));
            const req = node.getAttribute('data-req');
            if (getAvailableSP() >= cost && (!req || hasSkill(req))) node.classList.add('available');
            else {
                if (currentLevel > 0) node.classList.add('available'); // Max 도달은 아니지만 이미 하나라도 찍은 경우 업그레이드 가능 표시
                else node.classList.add('locked');
            }
        }
    });
    drawSkillConnections();
}

function updateHUD() {
    hudLevel.textContent = `LEVEL ${playerLevel.toString().padStart(2, '0')}`;
    hudXp.textContent = `XP: ${playerXP} / ${getRequiredXP(playerLevel)}`;
    hudSp.textContent = `SP: ${getAvailableSP()}`;
    // 스킬 트리 스탯 패널 갱신
    const sp = getAvailableSP();
    const statValSp = document.getElementById('stat-val-sp');
    if (statValSp) statValSp.textContent = sp;
    // HP 바 (허용 최대 적 수치 기반)
    const statValHp = document.getElementById('stat-val-hp');
    const statBarHp = document.getElementById('stat-bar-hp');
    let hpLvl = getSkillLevel('HPUp');
    let maxEnemies = 10 + (hpLvl * 5); // Base 10 + (0~5 * 5) = max 35
    if (statValHp) statValHp.textContent = maxEnemies;
    if (statBarHp) statBarHp.style.width = Math.min(100, (maxEnemies / 35) * 100) + '%';
    // SP 바 (사용한 SP 기반)
    const statValMp = document.getElementById('stat-val-mp');
    const statBarMp = document.getElementById('stat-bar-mp');
    if (statValMp) statValMp.textContent = spentSP;
    if (statBarMp) statBarMp.style.width = Math.min(100, (spentSP / Math.max(1, spentSP + sp)) * 100) + '%';
}

function updateSkillTreeTransform() {
    skillContent.style.transform = `translate(${skillTreeX}px, ${skillTreeY}px) scale(${skillTreeScale})`;
}

function drawSkillConnections() {
    skillSvg.innerHTML = '';
    document.querySelectorAll('.skill-node').forEach(node => {
        if (node.style.display === 'none') return; // 안보이는 노드는 선 안그림

        const reqId = node.getAttribute('data-req');
        const weaponType = node.getAttribute('data-weapon');
        if (weaponType && weaponType !== 'global' && weaponType !== equippedWeapon) return;

        if (reqId) {
            const parent = document.getElementById(`node-${reqId}`);
            if (parent && parent.style.display !== 'none') {
                const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                line.setAttribute('x1', node.getAttribute('data-x'));
                line.setAttribute('y1', node.getAttribute('data-y'));
                line.setAttribute('x2', parent.getAttribute('data-x'));
                line.setAttribute('y2', parent.getAttribute('data-y'));

                let isReqMet = false;
                if (reqId === 'WeaponSocket') isReqMet = true; // 소켓 선은 항상 활성화 가능
                else isReqMet = hasSkill(reqId);

                if (isReqMet) line.classList.add('active');
                skillSvg.appendChild(line);
            }
        }
    });
}

const WAVE_DATA = [
    { w: 1, interval: 5000, pools: [{ type: 'red', hp: 1, maxHp: 1, radius: 35, p: 1.0 }] },
    { w: 2, interval: 4500, pools: [{ type: 'red', hp: 1, maxHp: 1, radius: 35, p: 1.0 }] },
    { w: 3, interval: 4000, pools: [{ type: 'red', hp: 1, maxHp: 1, radius: 35, p: 0.98 }, { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15, p: 0.02 }] },
    { w: 4, interval: 3600, pools: [{ type: 'red', hp: 1, maxHp: 1, radius: 35, p: 0.75 }, { type: 'red', hp: 2, maxHp: 2, radius: 38, p: 0.20 }, { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15, p: 0.05 }] },
    { w: 5, interval: 3200, pools: [{ type: 'red', hp: 1, maxHp: 1, radius: 35, p: 0.45 }, { type: 'red', hp: 2, maxHp: 2, radius: 38, p: 0.50 }, { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15, p: 0.05 }] },
    { w: 6, interval: 2800, pools: [{ type: 'red', hp: 2, maxHp: 2, radius: 38, p: 0.72 }, { type: 'red', hp: 3, maxHp: 3, radius: 42, p: 0.20 }, { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15, p: 0.08 }] },
    { w: 7, interval: 2400, pools: [{ type: 'red', hp: 2, maxHp: 2, radius: 38, p: 0.50 }, { type: 'red', hp: 3, maxHp: 3, radius: 42, p: 0.40 }, { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15, p: 0.10 }] },
    { w: 8, interval: 2000, pools: [{ type: 'red', hp: 2, maxHp: 2, radius: 38, p: 0.30 }, { type: 'red', hp: 3, maxHp: 3, radius: 42, p: 0.60 }, { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15, p: 0.10 }] },
    { w: 9, interval: 1700, pools: [{ type: 'red', hp: 3, maxHp: 3, radius: 42, p: 0.75 }, { type: 'red', hp: 1, maxHp: 5, radius: 100, p: 0.10 }, { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15, p: 0.15 }] },
    { w: 10, interval: 1400, pools: [{ type: 'red', hp: 3, maxHp: 3, radius: 42, p: 0.50 }, { type: 'red', hp: 1, maxHp: 6, radius: 110, p: 0.30 }, { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15, p: 0.20 }] },
    { w: 15, interval: 1000, pools: [{ type: 'red', hp: 1, maxHp: 7, radius: 120, p: 0.75 }, { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15, p: 0.25 }] },
    { w: 20, interval: 800, pools: [{ type: 'red', hp: 1, maxHp: 8, radius: 130, p: 0.70 }, { type: 'golden_goblin', hp: 1, maxHp: 1, radius: 15, p: 0.30 }] },
];

function getCurrentWaveConfig() {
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
let spawnInterval = 5000;
let tower = { x: 0, y: 0, radius: 20, fireTimer: 0, maxFireTimer: 5000, pulse: 1.0 };
let ultimateCharge = 0;
let ultimateReady = false;
let bullets = [];
let particles = [];
let customWalls = [];
let portals = [];
let isAttackMode = false;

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
        else if (e.key === '1') isAttackMode = !isAttackMode;
    }
});

window.addEventListener('mousedown', e => {
    if (gameState === 'playing' && ultimateReady && e.button === 0) {
        // Prevent normal charge if ultimate is fired
        isCharging = false;
        for (let i = 0; i < 10; i++) {
            let angle = (Math.PI * 2 / 10) * i;
            bullets.push({ x: tower.x, y: tower.y, vx: Math.cos(angle) * 800, vy: Math.sin(angle) * 800, radius: 15 });
        }
        ultimateCharge = 0; ultimateReady = false;
    }
});

function startGame() {
    startPanel.classList.add('hidden'); hud.classList.add('hidden');
    gameOverPanel.classList.add('hidden');
    waveClearPanel.classList.add('hidden');
    ingameHud.classList.remove('hidden');
    score = 0; wave = 1; killsInWave = 0; bullets = []; enemies = []; particles = []; customWalls = []; portals = [];
    ultimateCharge = 0; ultimateReady = false;
    tower.pulse = 1.0; isAttackMode = false;

    scoreText.textContent = `Score: ${score}`;
    waveText.textContent = `Wave: ${wave}`;
    updateIngameLevelUI(); // 시작 시 레벨/XP 패널 초기화

    tower.x = canvas.width / 2; tower.y = canvas.height / 2;
    tower.maxFireTimer = getFireRate();
    tower.fireTimer = 0; // Fire immediately on start
    nextSpawnTime = performance.now(); // Ensure enemies spawn immediately or within interval
    gameState = 'playing'; lastTime = performance.now();
    render(); // Clear any previous frame residue
}

function gameOver(reason) {
    gameState = 'gameOver';
    finalScoreText.textContent = `FINAL SCORE: ${score}`;
    xpGainedText.textContent = `Gained ${score} XP`; // Assuming 1 XP per score as per addXP(1)
    gameOverPanel.classList.remove('hidden');
    ingameHud.classList.add('hidden');
}

function gameLoop(timestamp) {
    if (gameState !== 'playing') {
        render();
        requestAnimationFrame(gameLoop);
        return;
    }
    let dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;

    let distToMouse = Math.hypot(tower.x - gameMouseX, tower.y - gameMouseY);
    isHovering = distToMouse < 60;

    if (isHovering && hasSkill('Ultimate1')) {
        if (!ultimateReady) {
            ultimateCharge += dt * 33;
            if (ultimateCharge >= 100) { ultimateCharge = 100; ultimateReady = true; }
        }
    } else { ultimateCharge = 0; ultimateReady = false; }

    // Weapon Fire Logic
    if (WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].onUpdate) {
        let count = getBulletCount();
        let angleToMouse = Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x);
        WEAPONS[equippedWeapon].onUpdate(dt, angleToMouse, count);
    }

    // Smoothly return pulse to 1.0
    tower.pulse += (1.0 - tower.pulse) * 10 * dt;

    bullets.forEach((b, i) => {
        b.x += b.vx * dt; b.y += b.vy * dt;
        customWalls.forEach(w => {
            if (b.x + b.radius > w.x && b.x - b.radius < w.x + w.width && b.y + b.radius > w.y && b.y - b.radius < w.y + w.height) {
                if (w.type === 'AmpWall') { b.vx *= 1.1; b.vy *= 1.1; }
                else if (w.type === 'RefractWall') { /* Logic simplified for rollback */ }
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
                }
            }
        });

        // Bounce off canvas edges (only if moving AWAY from center)
        if (b.x < 0 && b.vx < 0) { b.x = 0; b.vx *= -1; }
        else if (b.x > canvas.width && b.vx > 0) { b.x = canvas.width; b.vx *= -1; }
        if (b.y < 0 && b.vy < 0) { b.y = 0; b.vy *= -1; }
        else if (b.y > canvas.height && b.vy > 0) { b.y = canvas.height; b.vy *= -1; }
    });

    if (timestamp > nextSpawnTime) {
        let config = getCurrentWaveConfig();

        let side = Math.floor(Math.random() * 4);
        let x, y;
        let offset = 30; // Closer spawn to bring them in sight faster
        if (side === 0) { x = Math.random() * canvas.width; y = -offset; } // Top
        else if (side === 1) { x = canvas.width + offset; y = Math.random() * canvas.height; } // Right
        else if (side === 2) { x = Math.random() * canvas.width; y = canvas.height + offset; } // Bottom
        else { x = -offset; y = Math.random() * canvas.height; } // Left

        let speed = 100 + Math.random() * 50; // Speed stays mostly identical
        let angleToCenter = Math.atan2(tower.y - y, tower.x - x);

        // 추가: 정직하게 중앙으로만 오지 않고 약간의 궤도 변수(약 ±15도) 부여
        angleToCenter += (Math.random() - 0.5) * 0.5;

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
        for (let pool of config.pools) {
            cumulative += pool.p;
            if (r <= cumulative) {
                selectedEnemy = pool;
                break;
            }
        }

        enemies.push({
            x: x, y: y,
            vx: Math.cos(angleToCenter) * speed,
            vy: Math.sin(angleToCenter) * speed,
            hp: selectedEnemy.hp,
            maxHp: selectedEnemy.maxHp,
            radius: selectedEnemy.radius,
            type: selectedEnemy.type
        });

        console.log(`Enemy spawned at: ${Math.round(x)}, ${Math.round(y)}, type: ${selectedEnemy.type}`);
        nextSpawnTime = timestamp + config.interval;

        // Game Over Condition: Dynamic Max Enemies based on HPUp skill
        let hpLvl = getSkillLevel('HPUp');
        let maxEnemies = 10 + (hpLvl * 5); // 10, 15, 20, 25, 30, 35
        if (enemies.length >= maxEnemies) {
            gameOver(`GAME OVER! Too many nodes (${maxEnemies}+) survived.`);
            return;
        }
    }

    enemies.forEach((e, i) => {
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
        // Random wandering/floating movement
        e.x += e.vx * dt; e.y += e.vy * dt;

        // Bounce off edges (only if moving AWAY from center)
        if (e.x < 0 && e.vx < 0) e.vx *= -1;
        if (e.x > canvas.width && e.vx > 0) e.vx *= -1;
        if (e.y < 0 && e.vy < 0) e.vy *= -1;
        if (e.y > canvas.height && e.vy > 0) e.vy *= -1;

        bullets.forEach((b, j) => {
            let dist = Math.hypot(e.x - b.x, e.y - b.y);
            if (b.active !== false && dist < e.radius + b.radius) {
                // 자신이 태어났을 때 이미 타격했던 부모 몬스터는 분열 파편이 무시합니다 (다단히트 방지)
                if (b.ignoredEnemies && b.ignoredEnemies.has(e)) return;

                // Elite Monster (T4) Armor Reflection Logic
                let hitArmor = false;

                if (e.maxHp >= 5 && e.hp > 0) {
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
                // 정예 몬스터(maxHp >= 5)는 확대한 코어 크기 사용, 일반 몬스터는 (코어 고정 크기 + 남은 테두리에 맞춰) 히트박스를 설정합니다.
                let currentVisualRadius = e.maxHp >= 5 ? e.radius : e.radius - ((e.maxHp - e.hp) * 6);
                let coreRadius = (e.maxHp >= 5) ? Math.max(10, e.radius - 28) : currentVisualRadius;

                if (dist < coreRadius + b.radius) {
                    e.hp -= (b.damage || 1);
                    b.active = false; // Mark for removal
                    e.hitFlash = performance.now(); // 피격 시 하얗게 번쩍이는 타이머

                    // 코어 타격 시 타격감(피격 이펙트) 추가
                    for (let p = 0; p < 8; p++) {
                        particles.push({
                            x: b.x, y: b.y,
                            vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200,
                            life: 0.4, size: 2 + Math.random() * 2, color: '#ff003c', type: 'sparkle'
                        });
                    }

                    // Split Shot (분열탄) 로직
                    if (hasSkill('SplitShot') && !b.isFragment) {
                        // 총알의 원래 방향(각도)
                        let baseAngle = Math.atan2(b.vy, b.vx);
                        let speed = Math.hypot(b.vx, b.vy) * 0.9; // 파편은 살짝 느리거나 비슷함
                        let spread = 0.5; // V자 각도 (약 30도)
                        let dmg = b.damage || 1;

                        bullets.push({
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

                    if (e.hp <= 0) {
                        e.dead = true;
                        if (e.type === 'golden_goblin') {
                            score += 500;
                            addXP(50); // 엄청난 XP 보상
                            for (let k = 0; k < 50; k++) {
                                let angle = Math.random() * Math.PI * 2;
                                let speed = 200 + Math.random() * 400; // 넓게 퍼짐
                                particles.push({
                                    x: e.x, y: e.y,
                                    vx: Math.cos(angle) * speed,
                                    vy: Math.sin(angle) * speed,
                                    life: 1.5,
                                    size: 3 + Math.random() * 5,
                                    angle: angle,
                                    rotSpeed: (Math.random() - 0.5) * 15,
                                    color: '#ffd700'
                                });
                            }
                        } else {
                            score++;
                            killsInWave++;
                            addXP(1);

                            // Wave Clear Condition
                            if (killsInWave >= 10) {
                                showWaveClear();
                            }

                            // Improved explosive death shards
                            for (let k = 0; k < 30; k++) {
                                let angle = Math.random() * Math.PI * 2;
                                let speed = 100 + Math.random() * 250;
                                particles.push({
                                    x: e.x, y: e.y,
                                    vx: Math.cos(angle) * speed,
                                    vy: Math.sin(angle) * speed,
                                    life: 1.0,
                                    size: 2 + Math.random() * 4,
                                    angle: angle,
                                    rotSpeed: (Math.random() - 0.5) * 10
                                });
                            }
                        }

                        // Add an explosive flash particle (공통)
                        particles.push({
                            x: e.x, y: e.y,
                            vx: 0, vy: 0,
                            life: 0.5,
                            size: e.radius * 2,
                            type: 'flash',
                            color: e.type === 'golden_goblin' ? '#ffd700' : '#ffffff'
                        });
                    }
                }
            } // Close if (dist < coreRadius + b.radius)
        });
    });

    // Final cleanup of dead objects
    bullets = bullets.filter(b => b.active !== false);
    enemies = enemies.filter(e => !e.dead);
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
    }
    render();
    requestAnimationFrame(gameLoop);
}

function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Grid
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.1)';
    for (let x = 0; x < canvas.width; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
    for (let y = 0; y < canvas.height; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }

    if (gameState === 'lobby') return;

    // Tower Base
    ctx.strokeStyle = '#0ff';
    ctx.lineWidth = 3;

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

    // Weapon-specific Rendering
    if (WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].onRender) {
        let angleToMouse = Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x);
        WEAPONS[equippedWeapon].onRender(ctx, angleToMouse);
    }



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
        ctx.fillStyle = b.color || '#0ff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
    });

    // Glowing Hollow Enemies (Fixed: No shadowBlur to avoid invisibility)
    enemies.forEach(e => {
        ctx.save();
        if (e.type === 'golden_goblin') {
            ctx.strokeStyle = '#ffd700'; // Gold
            ctx.fillStyle = 'rgba(255, 215, 0, 0.4)';
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#ffd700';

            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fill();
        } else {
            // "Red Monster" - Segmented Border (User Image Style)
            let currentHp = Math.max(0, e.hp);
            let maxHp = e.maxHp || 1;

            // 1. Inner Red Core & Flash Style
            // 피격 직후(hitFlash)라면 잠깐 하얗게 빛나게 만듭니다.
            let isFlashing = e.hitFlash && (performance.now() - e.hitFlash < 100);
            ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(255, 0, 60, 0.2)';
            ctx.strokeStyle = isFlashing ? '#ffffff' : '#ff003c';

            if (maxHp >= 5) {
                // --- 정예 몬스터 (T4) 전용 렌더링 ---
                // 중앙 고정 코어 그리기
                ctx.lineWidth = 3;
                ctx.beginPath();
                let coreDrawRadius = Math.max(10, e.radius - 28);
                ctx.arc(e.x, e.y, coreDrawRadius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // 등분된 완강한 회색 철벽 테두리 그리기
                let totalArcs = maxHp;
                let arcSpan = (Math.PI * 2) / totalArcs;
                let gapAngle = arcSpan * 0.6; // 관통 저격 유도 틈새

                ctx.strokeStyle = '#9e9e9e';
                ctx.lineWidth = 8;
                let rot = (e.radius * 2.5) + (performance.now() / 1500);

                for (let i = 0; i < maxHp; i++) {
                    let startAngle = rot + i * arcSpan + gapAngle / 2;
                    let endAngle = rot + (i + 1) * arcSpan - gapAngle / 2;

                    ctx.beginPath();
                    ctx.arc(e.x, e.y, e.radius, startAngle, endAngle);
                    ctx.stroke();
                }
            } else {
                // --- 일반 레드 몬스터 (T1, T2, T3) 전용 렌더링 ---
                // 중앙 고정 코어 그리기 (항상 1개 존재)
                ctx.lineWidth = 3;
                ctx.beginPath();
                // T2/T3 몬스터의 고정 코어 크기 (테두리 겹 수가 가장 많을 때 안쪽 공간을 차지함)
                let baseCoreRadius = Math.max(8, e.radius - (maxHp * 6));
                ctx.arc(e.x, e.y, baseCoreRadius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // 2. 바깥쪽 테두리 그리기 (체력이 1보다 클 때만, 즉 추가 테두리가 있을 때만 위로 겹쳐서 그림)
                if (currentHp > 1) {
                    for (let i = 0; i < currentHp - 1; i++) {
                        ctx.beginPath();
                        // 6px 간격으로 바깥쪽에 테두리 추가
                        let r = baseCoreRadius + ((i + 1) * 6);
                        ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                }
            }
        }
        ctx.restore();
    });

    // Particles
    particles.forEach(p => {
        if (p.type === 'flash') {
            ctx.fillStyle = p.color || `rgba(255, 255, 255, ${p.life * 0.5})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - p.life), 0, Math.PI * 2); ctx.fill();
        } else if (p.type === 'sparkle') { // 황금 고블린 빛나는 이펙트
            let twinkle = Math.abs(Math.sin(performance.now() / 150));
            ctx.fillStyle = `rgba(255, 255, 100, ${p.life * twinkle})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + twinkle), 0, Math.PI * 2); ctx.fill();
        } else {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.angle);

            if (p.color) {
                ctx.globalAlpha = Math.min(1, Math.max(0, p.life));
                ctx.fillStyle = p.color;
            } else {
                ctx.fillStyle = `rgba(255, 0, 0, ${p.life})`;
            }

            // Draw shrapnel as small rectangles/lines
            ctx.fillRect(-p.size, -1, p.size * 2, 2);
            ctx.restore();
        }
    });
}

// Start
showLobby();
requestAnimationFrame(gameLoop);

// Initialize default equipped display
document.querySelectorAll('.item-slot').forEach(slot => {
    slot.classList.remove('equipped');
    if (slot.getAttribute('data-id') === equippedWeapon) {
        slot.classList.add('equipped');
    }

    // Equip on click
    slot.addEventListener('click', () => {
        document.querySelectorAll('.item-slot').forEach(s => s.classList.remove('equipped'));
        slot.classList.add('equipped');
        equippedWeapon = slot.getAttribute('data-id');

        if (WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].onEquip) {
            WEAPONS[equippedWeapon].onEquip();
        }
        refreshSkillNodes();
    });
});

// End of file
