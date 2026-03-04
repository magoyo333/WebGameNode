// --- Player Data & Skill Logic ---
let playerLevel = parseInt(localStorage.getItem('nodebuster_level')) || 1;
let playerXP = parseInt(localStorage.getItem('nodebuster_xp')) || 0;
let spentSP = parseInt(localStorage.getItem('nodebuster_spentSP')) || 0;
let playerGold = parseInt(localStorage.getItem('nodebuster_gold')) || 0;
let playerEternityShards = parseInt(localStorage.getItem('nodebuster_shards')) || 0;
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
    localStorage.setItem('nodebuster_gold', playerGold);
    localStorage.setItem('nodebuster_shards', playerEternityShards);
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
                let reqChargeTime = 3000 - (chargeLvl * 500);
                currentChargeRatio = Math.min(1, duration / reqChargeTime);

                // Auto-fire if full and in attack mode
                if (isAttackMode && currentChargeRatio >= 1) {
                    WEAPONS['chargingBow'].fire(gameMouseX, gameMouseY);
                    isCharging = false;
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
    },
    'quickBow': {
        name: 'Quick Bow',
        onMouseDown: function (e) {
            isCharging = true;
            chargeStartTime = performance.now();
            this.recoilOffsetX = 0;
            this.recoilOffsetY = 0;
        },
        onMouseUp: function (e, angleToMouse, count, chargeDuration) {
            isCharging = false;
            let fireAngle = angleToMouse + Math.PI;

            // Skill Variables
            let speedLvl = getSkillLevel('BowSpeed');
            let baseSpeed = 100 + (speedLvl * 60);
            let chargeLvl = getSkillLevel('BowCharge');
            let reqChargeTime = 3000 - (chargeLvl * 500);
            let doubleShot = hasSkill('BowDoubleShot');

            // Ratio clamping between 0.3 (30%) to 1.2 (120%) dependent on charge duration
            let chargeRatio = Math.min(1.0, chargeDuration / reqChargeTime);
            let speedMultiplier = 0.3 + (0.9 * chargeRatio); // Min 30% speed, Max 120% speed
            let finalSpeed = baseSpeed * speedMultiplier;

            let finalAngle = fireAngle;
            bullets.push({
                x: tower.x, y: tower.y,
                vx: Math.cos(finalAngle) * finalSpeed,
                vy: Math.sin(finalAngle) * finalSpeed,
                radius: 8, damage: 5, color: '#ffbbaa', // Slightly different color for distinction
                isChargingBow: true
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
                        x: tower.x, y: tower.y,
                        vx: Math.cos(d.angle) * d.speed,
                        vy: Math.sin(d.angle) * d.speed,
                        radius: 8, damage: 5, color: '#ffbbaa',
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

            if (isCharging) {
                let duration = performance.now() - chargeStartTime;
                let chargeLvl = getSkillLevel('BowCharge');
                let reqChargeTime = 3000 - (chargeLvl * 500);
                let currentChargeRatio = Math.min(1, duration / reqChargeTime);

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

// const waveSegments = document.querySelectorAll('#wave-gauge .segment'); // Removed
const waveFill = document.getElementById('wave-fill');
const waveTextGauge = document.getElementById('wave-text-gauge');
// const dangerSegments = document.querySelectorAll('#danger-gauge .segment'); // Removed in favor of continuous gauge
const dangerGauge = document.getElementById('danger-gauge');
const dangerFill = document.getElementById('danger-fill');
const dangerText = document.getElementById('danger-text');

const btnStart = document.getElementById('btn-start');
const btnMine = document.getElementById('btn-mine');
const btnTestMap = document.getElementById('btn-test-map');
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
let currentMode = 'normal'; // 'normal', 'test', 'boss_krawl'
let isTestMode = false; // Backward compatibility for specific test zooming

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
    let rawX = (e.clientX - rect.left) * (canvas.width / rect.width);
    let rawY = (e.clientY - rect.top) * (canvas.height / rect.height);

    if (isTestMode) {
        // Reverse tracking of the 0.5 scale around center
        gameMouseX = canvas.width / 2 + (rawX - canvas.width / 2) / 0.5;
        gameMouseY = canvas.height / 2 + (rawY - canvas.height / 2) / 0.5;
    } else {
        gameMouseX = rawX;
        gameMouseY = rawY;
    }

    if (isPanning) {
        skillTreeX = e.clientX - startPanX;
        skillTreeY = e.clientY - startPanY;
        updateSkillTreeTransform();
    }
});

function killEnemy(e) {
    if (e.dead) return;
    e.dead = true;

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
        if (e.type === 'splitter') {
            spawnAnomalyEnemy('little_splitter', e.x + 10, e.y, e.angleToCenter, e.baseSpeed);
            spawnAnomalyEnemy('little_splitter', e.x - 10, e.y, e.angleToCenter, e.baseSpeed);
        } else if (e.type === 'mineral_node') {
            // Drop Eternity Shards upon destroying a mineral node completely!
            let shardAmount = 5 + Math.floor(Math.random() * 10); // 5 to 14 shards
            for (let k = 0; k < shardAmount; k++) {
                let angle = Math.random() * Math.PI * 2;
                let speed = 100 + Math.random() * 200;
                dropItems.push({
                    x: e.x, y: e.y,
                    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                    type: 'eternity_shard',
                    value: 1, // Each item represents 1 shard
                    radius: 7,
                    life: 20.0 // Lasts quite a bit
                });
            }
            // Mega explosion
            for (let p = 0; p < 40; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 500, vy: (Math.random() - 0.5) * 500, life: 2.0, size: 5, color: '#e066ff', type: 'sparkle' });
            particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 1.0, size: 100, color: '#8a2be2', type: 'flash' });
        }

        score++;
        killsInWave++;
        addXP(1);

        // Wave Clear Condition (Boss mode doesn't end via killsInWave)
        if (!isTestMode && !currentMode.startsWith('boss_') && killsInWave >= maxKillsInWave) {
            showWaveClear();
        }
    }
}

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
            bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, radius: 8, damage: 20, active: true, color: '#ff00ff', isFragment: true });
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
        addXP(500);
        for (let p = 0; p < 40; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 500, vy: (Math.random() - 0.5) * 500, life: 2.0, size: 5, color: '#ffd700', type: 'sparkle' });
    }
}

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

// --- DANGER GAUGE UTILITY ---
function getDangerCount() {
    return enemies.reduce((sum, e) => sum + (e.type === 'bomber' ? 5 : 1), 0);
}

function updateGaugesUI() {
    let fillRatioWave = Math.min(1, killsInWave / maxKillsInWave);
    if (waveFill) waveFill.style.width = (fillRatioWave * 100) + '%';
    if (waveTextGauge) waveTextGauge.textContent = `${killsInWave} / ${maxKillsInWave}`;

    let hpLvl = getSkillLevel('HPUp');
    let maxEnemies = 10 + (hpLvl * 5); // Base 10 + 5 per level (max 35)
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

function showWaveClear() {
    gameState = 'victory';
    killsInWave = maxKillsInWave; // 게이지가 꽉 찬 상태를 유지하도록 강제 설정
    updateGaugesUI(); // 즉시 UI 반영
    waveClearTitle.textContent = `WAVE ${wave} CLEAR`;
    waveClearTitle.style.color = '#00ffff';
    document.querySelector('#wave-clear-panel h2').style.display = '';
    document.querySelector('#wave-clear-panel .panel-buttons').style.display = 'flex';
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
    updateGaugesUI(); // UI에 즉시 0% 반영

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

btnStart.addEventListener('click', () => startGame('normal'));
btnMine.addEventListener('click', () => startGame('mine'));
btnTestMap.addEventListener('click', () => startGame('test'));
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
        killsInWave = maxKillsInWave;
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

        if (type === 'boss_krawl' || type === 'boss_mother_hive' || type === 'boss_zenith' || type === 'boss_labyrinth') {
            spawnTargetBoss(type);
            console.log(`[QA] Spawned manually Boss ${type}`);
            return;
        }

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

        // Call factory function
        spawnAnomalyEnemy(type, x, y, angleToCenter, speed, null);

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

// --- ENEMY SPAWNER FACTORY ---
function spawnAnomalyEnemy(type, x, y, angleToCenter, baseSpeed, poolConfig = null) {
    let hp = 1, maxHp = 1, radius = 35, speed = baseSpeed;
    let actualType = type;

    // QA Specific or Anomaly overrides
    if (type.startsWith('red_t')) {
        let t = parseInt(type.replace('red_t', ''));
        if (t === 1) { hp = 1; maxHp = 1; radius = 35; }
        else if (t === 2) { hp = 2; maxHp = 2; radius = 38; speed = baseSpeed * 0.9; }
        else if (t === 3) { hp = 3; maxHp = 3; radius = 42; speed = baseSpeed * 0.8; }
        else if (t === 4) { hp = 1; maxHp = 6; radius = 100; speed = baseSpeed * 0.7; }
        actualType = 'red';
    }
    else if (type === 'splitter') { hp = 1; maxHp = 3; radius = 60; speed = baseSpeed * 0.6; }
    else if (type === 'blinker') { hp = 1; maxHp = 1; radius = 25; speed = baseSpeed * 1.2; }
    else if (type === 'tanker') { hp = 1; maxHp = 5; radius = 45; speed = baseSpeed * 0.5; }
    else if (type === 'summoner') { hp = 1; maxHp = 4; radius = 40; speed = baseSpeed * 0.7; }
    else if (type === 'zigzagger') { hp = 1; maxHp = 2; radius = 30; speed = baseSpeed * 1.1; }
    else if (type === 'parasite') { hp = 1; maxHp = 1; radius = 20; speed = baseSpeed * 1.3; }
    else if (type === 'phantom') { hp = 1; maxHp = 2; radius = 30; speed = baseSpeed * 1.2; }
    else if (type === 'magnetizer') { hp = 1; maxHp = 8; radius = 50; speed = baseSpeed * 0.4; }
    else if (type === 'bomber') { hp = 1; maxHp = 2; radius = 28; speed = baseSpeed * 0.2; } // 매우 느리게 접근
    else if (type === 'chameleon') { hp = 1; maxHp = 3; radius = 25; speed = baseSpeed * 1.0; }
    else if (type === 'anchor') { hp = 1; maxHp = 10; radius = 35; speed = 0; } // 이동하지 않음
    else if (type.startsWith('incubator_t')) {
        let t = parseInt(type.replace('incubator_t', ''));
        hp = 1; maxHp = t; radius = 40 + (t * 5); speed = baseSpeed * 0.3; // Very slow
        actualType = 'incubator';
    }
    else if (type.startsWith('meteorite_')) {
        hp = 1; maxHp = 10000; radius = 70; speed = 10 + Math.random() * 10; // Extremely slow
        actualType = type; // Keep specific meteorite type
    }
    else if (type === 'little_splitter') { hp = 1; maxHp = 1; radius = 25; speed = baseSpeed * 1.3; }
    else if (type === 'summon_minion') { hp = 1; maxHp = 1; radius = 15; speed = baseSpeed * 1.4; actualType = 'red'; }
    else if (type === 'mineral_node') { hp = 1; maxHp = 5000; radius = 60; speed = 0; } // Very high HP static node
    // Fallback or gameLoop pool configuration
    else {
        if (poolConfig) {
            hp = poolConfig.hp || 1;
            maxHp = poolConfig.maxHp || 1;
            radius = poolConfig.radius || 35;
            if (type === 'golden_goblin') speed = 125;
        } else if (type === 'golden_goblin') {
            hp = 1; maxHp = 1; radius = 15; speed = 125;
        }
    }

    let enemy = {
        x: x, y: y,
        vx: Math.cos(angleToCenter) * speed,
        vy: Math.sin(angleToCenter) * speed,
        hp: hp,
        maxHp: maxHp,
        radius: radius,
        type: actualType,
        originalType: type,
        baseSpeed: speed,
        angleToCenter: angleToCenter
    };

    // Anomaly specific state variables initialization
    if (actualType === 'blinker') enemy.blinkTimer = performance.now() + 2000 + Math.random() * 1000;
    if (actualType === 'tanker') enemy.hasShield = true;
    if (actualType === 'summoner') { enemy.summonTimer = performance.now() + 3000; enemy.orbitAngle = angleToCenter; }
    if (actualType === 'zigzagger') { enemy.zigzagBaseAngle = angleToCenter; enemy.zigzagTime = 0; }
    if (actualType === 'parasite') { enemy.targetFound = false; enemy.targetEnemy = null; }
    if (actualType === 'phantom') { enemy.phantomTimer = performance.now(); enemy.isPhantom = true; }
    if (actualType === 'magnetizer') enemy.magnetRadius = 250;
    if (actualType === 'bomber') {
        enemy.bomberStartTime = performance.now();
        enemy.bomberDuration = 10000; // 10s fuse
        enemy.isTrembling = false;
        enemy.vxOriginal = enemy.vx;
        enemy.vyOriginal = enemy.vy;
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

    enemies.push(enemy);
}

// --- BOSS SPAWNER FACTORY ---
function spawnTargetBoss(type) {
    if (type === 'boss_krawl') {
        const boss = {
            x: tower.x + 300, y: tower.y, // Start 300px away on the right
            vx: 0, vy: 0,
            hp: 2000, maxHp: 2000,
            radius: 60,
            type: 'boss_krawl',
            originalType: 'boss_krawl',
            baseSpeed: 0, // Movement is handled by orbit
            // AI States
            state: 'orbit', // 'orbit', 'laser_charge', 'laser_firing', 'stunned'
            stateTimer: 0,
            orbitAngle: 0,
            orbitRadius: 350,
            orbitSpeed: 0.5, // rad/sec
            mineTimer: 2.0,  // Drops a mine every 2 seconds
            laserLine: null  // To store laser visual collision point
        };
        enemies.push(boss);
        // Play warning text or UI (placeholder)
        waveClearTitle.textContent = "! WARNING ! KRAWL DETECTED !";
        waveClearTitle.style.color = '#ff4455';
        document.querySelector('#wave-clear-panel h2').style.display = 'none';
        document.querySelector('#wave-clear-panel .panel-buttons').style.display = 'none';
        waveClearPanel.classList.remove('hidden');
        setTimeout(() => {
            if (gameState === 'playing') waveClearPanel.classList.add('hidden');
        }, 3000);
    } else if (type === 'boss_mother_hive') {
        const boss = {
            x: tower.x - 350, y: tower.y, // Start 350px away on the left
            vx: 0, vy: 0,
            hp: 3000, maxHp: 3000,
            radius: 80,
            type: 'boss_mother_hive',
            originalType: 'boss_mother_hive',
            baseSpeed: 10, // Very slow approach towards center
            // AI States
            state: 'summoning', // 'summoning', 'sucking', 'nova_firing'
            stateTimer: 0,
            summonTimer: 3.0,
            minionsEaten: 0
        };
        enemies.push(boss);
        waveClearTitle.textContent = "! WARNING ! MOTHER HIVE DETECTED !";
        waveClearTitle.style.color = '#9370db';
        document.querySelector('#wave-clear-panel h2').style.display = 'none';
        document.querySelector('#wave-clear-panel .panel-buttons').style.display = 'none';
        waveClearPanel.classList.remove('hidden');
        setTimeout(() => {
            if (gameState === 'playing') waveClearPanel.classList.add('hidden');
        }, 3000);
    } else if (type === 'boss_zenith') {
        const boss = {
            x: tower.x + 250, y: tower.y - 250, // Top Right corner
            vx: 0, vy: 0,
            hp: 5000, maxHp: 5000,
            radius: 50,
            type: 'boss_zenith',
            originalType: 'boss_zenith',
            baseSpeed: 0,
            // AI States
            state: 'blinking',
            stateTimer: 2.0, // Blink every 2 seconds
            hasShield: true,
            shieldPulse: 0
        };
        enemies.push(boss);

        // Spawn 4 reflecting mirrors around the edge of the battle area
        let dist = 400;
        let mirrorPositions = [
            { x: tower.x - dist, y: tower.y - dist, w: 200, h: 20 }, // Top-Left Horiz
            { x: tower.x + dist - 200, y: tower.y - dist, w: 200, h: 20 }, // Top-Right Horiz
            { x: tower.x - dist, y: tower.y + dist, w: 200, h: 20 }, // Bottom-Left Horiz
            { x: tower.x + dist - 200, y: tower.y + dist, w: 200, h: 20 }, // Bottom-Right Horiz
            { x: tower.x - dist, y: tower.y - dist, w: 20, h: 200 }, // Top-Left Vert
            { x: tower.x + dist, y: tower.y - dist, w: 20, h: 200 }, // Top-Right Vert
            { x: tower.x - dist, y: tower.y + dist - 200, w: 20, h: 200 }, // Bottom-Left Vert
            { x: tower.x + dist, y: tower.y + dist - 200, w: 20, h: 200 } // Bottom-Right Vert
        ];

        mirrorPositions.forEach(p => {
            customWalls.push({ x: p.x, y: p.y, width: p.w, height: p.h, type: 'RefractWall', color: '#ff00ff', isZenithMirror: true });
        });

        waveClearTitle.textContent = "! WARNING ! ZENITH DETECTED !";
        waveClearTitle.style.color = '#4682b4';
        document.querySelector('#wave-clear-panel h2').style.display = 'none';
        document.querySelector('#wave-clear-panel .panel-buttons').style.display = 'none';
        waveClearPanel.classList.remove('hidden');
        setTimeout(() => {
            if (gameState === 'playing') waveClearPanel.classList.add('hidden');
        }, 3000);
    } else if (type === 'boss_labyrinth') {
        const boss = {
            x: tower.x, y: tower.y - 450, // Starts far top
            vx: 0, vy: 0,
            hp: 8000, maxHp: 8000,
            radius: 40, // Central core radius
            type: 'boss_labyrinth',
            originalType: 'boss_labyrinth',
            baseSpeed: 0,
            rotation: 0,
            rotationSpeed: 0.1, // radians per sec
            state: 'active',
            pulseTimer: 0,
            nullifierTimer: 15.0, // Every 15s it casts wall nullifier
            localWalls: [
                // Outer Shell Box (400x400)
                { x: -200, y: -200, w: 400, h: 20 }, // Top
                { x: -200, y: -180, w: 20, h: 360 }, // Left
                { x: 180, y: -180, w: 20, h: 360 },  // Right
                { x: -200, y: 180, w: 160, h: 20 },  // Bottom-Left
                { x: 40, y: 180, w: 160, h: 20 },    // Bottom-Right (Entrance gap: x=-40 to x=40)

                // Maze Baffles
                { x: -100, y: 80, w: 200, h: 20 },   // Baffle blocking direct shot from entrance
                { x: -100, y: -40, w: 20, h: 120 },  // Vertical wall on left
                { x: 80, y: -40, w: 20, h: 140 },    // Vertical wall on right
                { x: -200, y: -80, w: 120, h: 20 },  // Horizontal baffle top-left
                { x: 80, y: -80, w: 120, h: 20 }     // Horizontal baffle top-right
            ],
            shieldWalls: [
                { x: -60, y: -60, w: 120, h: 20 },
                { x: -60, y: 40, w: 120, h: 20 },
                { x: -60, y: -40, w: 20, h: 80 },
                { x: 40, y: -40, w: 20, h: 80 }
            ],
            subCoresList: [
                { x: -150, y: -150, hp: 500, maxHp: 500, radius: 20, active: true },
                { x: 140, y: -150, hp: 500, maxHp: 500, radius: 20, active: true },
                { x: 140, y: 140, hp: 500, maxHp: 500, radius: 20, active: true }
            ]
        };
        enemies.push(boss);

        waveClearTitle.textContent = "! THE LABYRINTH CORE !";
        waveClearTitle.style.color = '#ffd700';
        document.querySelector('#wave-clear-panel h2').style.display = 'none';
        document.querySelector('#wave-clear-panel .panel-buttons').style.display = 'none';
        waveClearPanel.classList.remove('hidden');
        setTimeout(() => {
            if (gameState === 'playing') waveClearPanel.classList.add('hidden');
        }, 3000);
    }
}

function getCurrentWaveConfig() {
    // Mine Mode Specific Endless Scaling
    if (currentMode === 'mine') {
        let baseInterval = 2000;
        let scaleFactor = Math.floor(wave / 5); // difficulty spikes every 5 waves
        let speedMult = 1.0 + (scaleFactor * 0.05); // 5% faster every 5 waves

        // Spawn rates gets faster the deeper you go but cap at 300ms
        let currentInterval = Math.max(300, baseInterval - (wave * 50));

        // At higher waves, probability of stronger enemies increases
        let redProb = Math.max(0.2, 0.9 - (wave * 0.02));
        let tankerProb = Math.min(0.3, wave * 0.01);
        let blinkerProb = Math.min(0.2, wave * 0.005);
        let nodeProb = Math.min(0.1, 0.02 + (wave * 0.002)); // Minerals appear more often deeper

        return {
            w: wave,
            interval: currentInterval,
            pools: [
                { type: 'red', hp: 1 + scaleFactor, maxHp: 1 + scaleFactor, radius: 35, p: redProb },
                { type: 'tanker', hp: 1, maxHp: 5 + scaleFactor, radius: 45, p: tankerProb },
                { type: 'blinker', hp: 1, maxHp: 1 + Math.floor(scaleFactor / 2), radius: 25, p: blinkerProb },
                { type: 'mineral_node', hp: 1, maxHp: 5000 + (scaleFactor * 1000), radius: 60, p: nodeProb }
            ]
        };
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
let tower = { x: 0, y: 0, radius: 20, fireTimer: 0, maxFireTimer: 5000, pulse: 1.0 };
let ultimateCharge = 0;
let ultimateReady = false;
let bullets = [];
let particles = [];
let dropItems = []; // 마우스로 비벼서 먹는 골드/XP 드랍 아이템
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

function startGame(mode = 'normal') {
    currentMode = mode;
    isTestMode = (mode === 'test'); // test 맵 전용(마우스 클릭 즉사 기능 활성화)
    startPanel.classList.add('hidden'); hud.classList.add('hidden');
    gameOverPanel.classList.add('hidden');
    waveClearPanel.classList.add('hidden');
    ingameHud.classList.remove('hidden');

    // Mode specific UI overrides
    if (currentMode === 'test') {
        waveText.textContent = `WAVE: TEST MAP (2x Size)`;
        document.getElementById('wave-gauge').style.display = 'none'; // hide wave progression in test
    } else if (currentMode === 'mine') {
        waveText.textContent = `ENDLESS MINE (AUTO-BATTLER)`;
        document.getElementById('wave-gauge').style.display = 'none'; // endless, no max kill progression
    } else if (currentMode.startsWith('boss_')) {
        waveText.textContent = `BOSS ENCOUNTER`;
        document.getElementById('wave-gauge').style.display = 'none'; // hide wave progression using custom boss logic later
    } else {
        document.getElementById('wave-gauge').style.display = 'flex';
        waveText.textContent = `Wave: 1`;
    }

    score = 0; wave = 1; killsInWave = 0; bullets = []; enemies = []; particles = []; dropItems = []; customWalls = []; portals = [];
    ultimateCharge = 0; ultimateReady = false;
    tower.pulse = 1.0; isAttackMode = false;

    updateGaugesUI(); // UI 강제 초기화 (빈 게이지 상태)

    // Mode Specific Setup
    if (currentMode === 'boss_krawl' || currentMode === 'boss_mother_hive' || currentMode === 'boss_zenith') {
        // Spawn boss manually soon
        setTimeout(() => {
            spawnTargetBoss(currentMode);
        }, 1000); // 1s delay for dramatic effect
    }

    scoreText.textContent = `Score: ${score}`;
    const goldText = document.getElementById('gold-text');
    if (goldText) goldText.textContent = `GOLD: ${playerGold}`;

    // Wave start updates manually since some modes override
    if (currentMode === 'normal') updateIngameLevelUI();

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

    // Auto-Battler Logic in Mine Mode
    if (currentMode === 'mine') {
        isAttackMode = true; // Always fire
        let closestDist = Infinity;
        let target = null;
        enemies.forEach(e => {
            if (!e.dead && e.type !== 'laser_tick_dummy' && e.type !== 'blackhole_effect') {
                let d = Math.hypot(e.x - tower.x, e.y - tower.y);
                if (d < closestDist) { closestDist = d; target = e; }
            }
        });
        if (target) {
            gameMouseX = target.x;
            gameMouseY = target.y;
        } else {
            // No enemies, aim up
            gameMouseX = tower.x;
            gameMouseY = tower.y - 100;
        }
    }

    // Weapon Fire Logic
    if (isAttackMode && WEAPONS[equippedWeapon] && WEAPONS[equippedWeapon].onUpdate) {
        let count = getBulletCount();
        let angleToMouse = Math.atan2(gameMouseY - tower.y, gameMouseX - tower.x);
        WEAPONS[equippedWeapon].onUpdate(dt, angleToMouse, count);
    }

    // Smoothly return pulse to 1.0
    tower.pulse += (1.0 - tower.pulse) * 10 * dt;

    // Check if Anchor is alive to slow down bullets globally
    let hasAnchor = enemies.some(e => e.type === 'anchor' && !e.dead);
    let speedMult = hasAnchor ? 0.3 : 1.0; // 속도가 30%로 강제 감속됨

    bullets.forEach((b, i) => {
        b.x += b.vx * dt * speedMult; b.y += b.vy * dt * speedMult;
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
                }
            }
        });

        // Bounce off canvas edges (only if moving AWAY from center)
        let minX = isTestMode ? canvas.width / 2 - canvas.width : 0;
        let maxX = isTestMode ? canvas.width / 2 + canvas.width : canvas.width;
        let minY = isTestMode ? canvas.height / 2 - canvas.height : 0;
        let maxY = isTestMode ? canvas.height / 2 + canvas.height : canvas.height;

        if (b.x < minX && b.vx < 0) { b.x = minX; b.vx *= -1; }
        else if (b.x > maxX && b.vx > 0) { b.x = maxX; b.vx *= -1; }
        if (b.y < minY && b.vy < 0) { b.y = minY; b.vy *= -1; }
        else if (b.y > maxY && b.vy > 0) { b.y = maxY; b.vy *= -1; }
    });

    if (timestamp > nextSpawnTime && !isTestMode && !currentMode.startsWith('boss_')) {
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
        for (let pool of config.pools) {
            cumulative += pool.p;
            if (r <= cumulative) {
                selectedEnemy = pool;
                break;
            }
        }

        // Call factory mechanism
        spawnAnomalyEnemy(selectedEnemy.type, x, y, angleToCenter, speed, selectedEnemy);

        console.log(`Enemy spawned at: ${Math.round(x)}, ${Math.round(y)}, type: ${selectedEnemy.type}`);
        nextSpawnTime = timestamp + config.interval;

        // Game Over Condition: Dynamic Max Enemies based on HPUp skill
        if (!isTestMode) {
            let hpLvl = getSkillLevel('HPUp');
            let maxEnemies = 10 + (hpLvl * 5); // 10, 15, 20, 25, 30, 35
            let currentDanger = getDangerCount();
            if (currentDanger >= maxEnemies) {
                gameOver(`GAME OVER! Too many nodes (${maxEnemies}+) survived.`);
                return;
            }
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
                // 플레이어 레벨에 비례하여 붉은 몬스터 생성 (기본 3마리 + 2레벨당 1마리씩 추가)
                let spawnCount = Math.floor(playerLevel / 2) + 3;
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
                    waveClearTitle.textContent = "KRAWL: OMEGA LASER INITIATED!";
                    waveClearTitle.style.color = '#ff0000';
                    waveClearPanel.classList.remove('hidden');
                    setTimeout(() => waveClearPanel.classList.add('hidden'), 2000);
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

        // Base movement
        e.x += e.vx * dt;
        e.y += e.vy * dt;

        // Bounce off edges (only if moving AWAY from center)
        let minX = isTestMode ? canvas.width / 2 - canvas.width : 0;
        let maxX = isTestMode ? canvas.width / 2 + canvas.width : canvas.width;
        let minY = isTestMode ? canvas.height / 2 - canvas.height : 0;
        let maxY = isTestMode ? canvas.height / 2 + canvas.height : canvas.height;

        if (e.x < minX && e.vx < 0) e.vx *= -1;
        if (e.x > maxX && e.vx > 0) e.vx *= -1;
        if (e.y < minY && e.vy < 0) e.vy *= -1;
        if (e.y > maxY && e.vy > 0) e.vy *= -1;

        bullets.forEach((b, j) => {
            let dist = Math.hypot(e.x - b.x, e.y - b.y);
            let hitRadius = e.hasShield ? e.radius + 5 : e.radius; // Shield is rendered slightly larger
            if (e.type === 'boss_labyrinth') hitRadius = 300; // Big bound box early-out radius

            if (b.active !== false && dist < hitRadius + b.radius) {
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
                        hitSubCore.hp -= (b.damage || 1);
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
                        e.hp -= (b.damage || 1);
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
                                        bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, radius: 8, damage: Math.max(5, b.damage * 2), active: true, color: '#ff00ff', isFragment: true });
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
                            let bulletAng = Math.asin(Math.min(1, b.radius / Math.max(1, dist)));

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
                        killEnemy(e);
                    } else if (e.type === 'mineral_node') {
                        // 광석 방어 기제: 100 데미지를 받을 때마다 잡몹 1마리 분출
                        if (e.lastMinedHp - e.hp >= 100) {
                            e.lastMinedHp = e.hp;
                            // 소환 (자신을 때린 b.x, b.y 반대 방향이거나 랜덤 방향으로)
                            let spawnAngle = Math.random() * Math.PI * 2;
                            spawnAnomalyEnemy('summon_minion', e.x, e.y, spawnAngle, 100);
                            for (let p = 0; p < 5; p++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 100, life: 0.8, size: 3, color: '#8a2be2', type: 'sparkle' });
                        }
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

    // Update Drop Items
    dropItems.forEach(item => {
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        // Friction to slow them down smoothly
        item.vx *= 0.95;
        item.vy *= 0.95;
        item.life -= dt;

        // Bounce off canvas edges
        let minX = isTestMode ? canvas.width / 2 - canvas.width : 0;
        let maxX = isTestMode ? canvas.width / 2 + canvas.width : canvas.width;
        let minY = isTestMode ? canvas.height / 2 - canvas.height : 0;
        let maxY = isTestMode ? canvas.height / 2 + canvas.height : canvas.height;

        if (item.x < minX && item.vx < 0) item.vx *= -1;
        if (item.x > maxX && item.vx > 0) item.vx *= -1;
        if (item.y < minY && item.vy < 0) item.vy *= -1;
        if (item.y > maxY && item.vy > 0) item.vy *= -1;

        // 마우스 커서 콜리전 (비벼서 먹기) - 픽업 반경 대략 35px
        if (!item.collected) {
            let distToMouse = Math.hypot(item.x - gameMouseX, item.y - gameMouseY);
            if (distToMouse < 35) {
                // 수집 이펙트 및 스코어 증가
                item.collected = true;
                if (item.type === 'gold') {
                    playerGold += item.value;
                    const goldText = document.getElementById('gold-text');
                    if (goldText) goldText.textContent = `GOLD: ${playerGold}`;
                    saveProgress();
                    // 먹는 짤짤이 파티클
                    particles.push({ x: item.x, y: item.y, vx: 0, vy: -50, life: 0.5, size: 3, color: '#ffd700', type: 'sparkle' });
                } else if (item.type === 'xp') {
                    addXP(item.value);
                    particles.push({ x: item.x, y: item.y, vx: 0, vy: -50, life: 0.5, size: 4, color: '#00ffff', type: 'sparkle' });
                } else if (item.type === 'eternity_shard') {
                    playerEternityShards = (typeof playerEternityShards !== 'undefined' ? playerEternityShards : 0) + item.value;
                    // TODO: Update Shard UI Text Element here when designed
                    saveProgress();
                    // 보라색 영롱한 조각 이펙트
                    for (let i = 0; i < 3; i++) particles.push({ x: item.x, y: item.y, vx: (Math.random() - 0.5) * 100, vy: -50 - Math.random() * 50, life: 0.8, size: 5, color: '#e066ff', type: 'sparkle' });
                }
            }
        }
    });
    dropItems = dropItems.filter(item => item.life > 0 && !item.collected);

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

    if (gameState === 'lobby') return;

    if (isTestMode) {
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.scale(0.5, 0.5);
        ctx.translate(-canvas.width / 2, -canvas.height / 2);
    }

    // Calculate grid drawing bounds
    let minX = isTestMode ? canvas.width / 2 - canvas.width : 0;
    let maxX = isTestMode ? canvas.width / 2 + canvas.width : canvas.width;
    let minY = isTestMode ? canvas.height / 2 - canvas.height : 0;
    let maxY = isTestMode ? canvas.height / 2 + canvas.height : canvas.height;

    // Grid
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.1)';
    for (let x = minX; x < maxX; x += 50) { ctx.beginPath(); ctx.moveTo(x, minY); ctx.lineTo(x, maxY); ctx.stroke(); }
    for (let y = minY; y < maxY; y += 50) { ctx.beginPath(); ctx.moveTo(minX, y); ctx.lineTo(maxX, y); ctx.stroke(); }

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
                // 부르르 떨 때는 블링크 속도를 엄청나게 빠르게 처리
                let extraPulse = e.isTrembling ? performance.now() / 50 : performance.now() / 100;
                let blinkRate = Math.abs(Math.sin(extraPulse));

                ctx.strokeStyle = isFlashing ? '#ffffff' : '#ff4500';
                ctx.fillStyle = isFlashing ? '#ffffff' : `rgba(255, ${69 + (e.isTrembling ? 100 * blinkRate : 0)}, ${e.isTrembling ? 100 * blinkRate : 0}, 0.4)`;

                ctx.lineWidth = 3 + (e.isTrembling ? Math.random() * 4 : 0);
                if (e.isTrembling) {
                    ctx.shadowBlur = 20 * blinkRate;
                    ctx.shadowColor = '#ff4500';
                }
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

                // Bomb fuse/core blinking (코어도 크레센도)
                ctx.fillStyle = `rgba(255, 255, 0, ${blinkRate})`;
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * (0.5 + (e.isTrembling ? blinkRate * 0.2 : 0)), 0, Math.PI * 2); ctx.fill();
                ctx.shadowBlur = 0; // 빛번짐 초기화
            } else if (e.type === 'chameleon') {
                // 탄환, 파티클(빛원) 등과의 거리 계산
                let minDist = Math.hypot(tower.x - e.x, tower.y - e.y); // 일단 중앙 타워와의 거리
                for (let b of bullets) { let d = Math.hypot(b.x - e.x, b.y - e.y); if (d < minDist) minDist = d; }
                for (let p of particles) { let d = Math.hypot(p.x - e.x, p.y - e.y); if (d < minDist) minDist = d; }

                // 빛원(탄환/파티클 등)이 120px 이내로 들어오면 실루엣이 보이기 시작. (hitFlash 시엔 100% 보임)
                let visibility = isFlashing ? 1.0 : Math.max(0, 1.0 - (minDist / 120));

                if (visibility > 0.05 || isFlashing) {
                    ctx.strokeStyle = `rgba(255, 255, 255, ${visibility})`;
                    ctx.fillStyle = `rgba(180, 255, 255, ${visibility * 0.4})`;
                    ctx.lineWidth = 3;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                }
            } else if (e.type === 'anchor') {
                ctx.strokeStyle = isFlashing ? '#ffffff' : '#4a4a4a';
                ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(74, 74, 74, 0.4)';
                ctx.lineWidth = 4;

                // 무거운 닻 / 포탑 사각형 모양
                ctx.beginPath();
                ctx.rect(e.x - e.radius, e.y - e.radius, e.radius * 2, e.radius * 2);
                ctx.moveTo(e.x - e.radius, e.y - e.radius); ctx.lineTo(e.x + e.radius, e.y + e.radius);
                ctx.moveTo(e.x + e.radius, e.y - e.radius); ctx.lineTo(e.x - e.radius, e.y + e.radius);
                ctx.fill(); ctx.stroke();

                // 주변에 뿜어내는 강력한 중장력 (감속 오라 파동)
                let waveRadius = (performance.now() % 1500) / 1500; // 0 ~ 1 반복
                ctx.strokeStyle = `rgba(150, 150, 150, ${1.0 - waveRadius})`;
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 30 + (waveRadius * 150), 0, Math.PI * 2); ctx.stroke();
            } else if (e.type === 'incubator') {
                let pulse = Math.abs(Math.sin(performance.now() / 200));
                ctx.strokeStyle = isFlashing ? '#ffffff' : '#a0522d';
                ctx.fillStyle = isFlashing ? '#ffffff' : `rgba(160, 82, 45, ${0.4 + (e.isTrembling ? 0.4 : 0)})`;
                ctx.lineWidth = 3 + (e.isTrembling ? Math.random() * 3 : 0);
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                // Draw multiple internal egg cores corresponding to level
                ctx.fillStyle = '#ff8c00';
                for (let k = 0; k < e.maxHp; k++) {
                    let a = (Math.PI * 2 / e.maxHp) * k + (performance.now() / 1000);
                    let dist = e.radius * 0.5 * (e.isTrembling ? 1.2 : 1);
                    ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * dist, e.y + Math.sin(a) * dist, 6 + pulse * 2 + (e.isTrembling ? Math.random() * 2 : 0), 0, Math.PI * 2); ctx.fill();
                }
            } else if (e.type === 'mineral_node') {
                ctx.strokeStyle = isFlashing ? '#ffffff' : '#8a2be2';
                ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(138, 43, 226, 0.5)';
                ctx.lineWidth = 4;

                // Draw Crystal Shape
                ctx.beginPath();
                for (let i = 0; i < 6; i++) {
                    let a = (Math.PI * 2 / 6) * i;
                    let r = i % 2 === 0 ? e.radius : e.radius * 0.7;
                    if (i === 0) ctx.moveTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r);
                    else ctx.lineTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r);
                }
                ctx.closePath();
                ctx.fill(); ctx.stroke();

                // Draw inner core representing HP left
                let hpRatio = Math.max(0, e.hp / e.maxHp);
                ctx.fillStyle = `rgba(255, 100, 255, ${0.5 + Math.sin(performance.now() / 300) * 0.2})`;
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * 0.5 * hpRatio, 0, Math.PI * 2); ctx.fill();

            } else if (e.type.startsWith('meteorite_')) {
                let isOnCooldown = performance.now() < e.triggerCooldown;
                let color = e.type === 'meteorite_nova' ? '#ff00ff' : e.type === 'meteorite_blackhole' ? '#8a2be2' : '#ffd700';

                // Draw inner Core
                ctx.fillStyle = isFlashing ? '#ffffff' : color;
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * 0.45, 0, Math.PI * 2); ctx.fill();

                // Draw Outer Shell with Gap
                ctx.strokeStyle = isOnCooldown ? '#555555' : color;
                ctx.lineWidth = 10;
                ctx.lineCap = 'round';

                let startAngle = e.rotation + e.gapAngle;
                let endAngle = e.rotation + (Math.PI * 2) - e.gapAngle;

                ctx.beginPath();
                // If on cooldown, shell is completely closed
                if (isOnCooldown) {
                    ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
                } else {
                    ctx.arc(e.x, e.y, e.radius, startAngle, endAngle);
                }
                ctx.stroke();

                // Draw some aura if it's ready
                if (!isOnCooldown) {
                    ctx.strokeStyle = `rgba(${e.type === 'meteorite_nova' ? '255,0,255' : e.type === 'meteorite_blackhole' ? '138,43,226' : '255,215,0'}, ${0.2 + Math.abs(Math.sin(performance.now() / 200)) * 0.2})`;
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 15, 0, Math.PI * 2); ctx.stroke();
                }
            } else if (e.type === 'boss_krawl') {
                // Boss Krawl Render
                let isStunned = e.state === 'stunned';
                ctx.strokeStyle = isFlashing ? '#ffffff' : (isStunned ? '#00ffff' : '#ff4455');
                ctx.fillStyle = isFlashing ? '#ffffff' : (isStunned ? 'rgba(0, 255, 255, 0.4)' : 'rgba(255, 68, 85, 0.7)');
                ctx.lineWidth = isStunned ? 2 : 6;
                // Base Body
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

                // Orbiting Rings
                if (!isStunned) {
                    ctx.strokeStyle = '#ffa07a'; ctx.lineWidth = 2;
                    let angleSpeed = performance.now() / 500;
                    ctx.beginPath(); ctx.ellipse(e.x, e.y, e.radius * 1.5, e.radius * 0.5, angleSpeed, 0, Math.PI * 2); ctx.stroke();
                    ctx.beginPath(); ctx.ellipse(e.x, e.y, e.radius * 1.5, e.radius * 0.5, -angleSpeed, 0, Math.PI * 2); ctx.stroke();
                }

                // Laser Charge Effect
                if (e.state === 'laser_charge') {
                    let pulse = Math.abs(Math.sin(performance.now() / 50)) * 50;
                    ctx.fillStyle = `rgba(255, 0, 0, 0.5)`;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + pulse, 0, Math.PI * 2); ctx.fill();
                    // Draw Line of sight
                    ctx.strokeStyle = 'rgba(255, 0, 0, 0.3)'; ctx.lineWidth = 5;
                    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(tower.x, tower.y); ctx.stroke();
                }

                // Laser Firing Effect
                if (e.state === 'laser_firing' && e.laserLine) {
                    let shake = Math.random() * 6 - 3;
                    ctx.strokeStyle = '#ff0000'; ctx.lineWidth = 15 + Math.random() * 5;
                    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.laserLine.x2 + shake, e.laserLine.y2 + shake); ctx.stroke();
                    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
                    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.laserLine.x2 + shake, e.laserLine.y2 + shake); ctx.stroke();

                    // Endpoint burst
                    ctx.fillStyle = '#ffaa00'; ctx.beginPath(); ctx.arc(e.laserLine.x2, e.laserLine.y2, 30 + Math.random() * 20, 0, Math.PI * 2); ctx.fill();
                }

                // Stunned Effect
                if (isStunned) {
                    ctx.fillStyle = '#00ffff'; ctx.font = "bold 20px 'Orbitron'"; ctx.textAlign = "center";
                    ctx.fillText("STUNNED!", e.x, e.y - e.radius - 15);
                }

            } else if (e.type === 'boss_mother_hive') {
                ctx.strokeStyle = isFlashing ? '#ffffff' : '#9370db';
                ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(147, 112, 219, 0.4)';
                ctx.lineWidth = 5;
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

                // Internal egg sacs
                ctx.fillStyle = '#32cd32';
                for (let k = 0; k < 6; k++) {
                    let a = (Math.PI * 2 / 6) * k + (performance.now() / 1500);
                    let dist = e.radius * 0.5;
                    ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * dist, e.y + Math.sin(a) * dist, 12 + Math.sin(performance.now() / 200) * 3, 0, Math.PI * 2); ctx.fill();
                }

                // Sucking effect
                if (e.state === 'sucking') {
                    ctx.strokeStyle = 'rgba(255, 0, 255, 0.3)';
                    ctx.lineWidth = 8;
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 30 + (Math.random() * 10), 0, Math.PI * 2); ctx.stroke();
                }

                // Nova effect
                if (e.state === 'nova_firing') {
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 4;
                    ctx.setLineDash([10, 5]);
                    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 40, performance.now() / 100, performance.now() / 100 + Math.PI * 2); ctx.stroke();
                    ctx.setLineDash([]);
                }

                ctx.fillStyle = '#ff00ff'; ctx.font = "bold 16px 'Orbitron'"; ctx.textAlign = "center";
                ctx.fillText(`M. EATEN: ${e.minionsEaten}`, e.x, e.y - e.radius - 15);

            } else if (e.type === 'boss_zenith') {
                ctx.strokeStyle = isFlashing ? '#ffffff' : '#4682b4';
                ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(70, 130, 180, 0.6)';
                ctx.lineWidth = 4;

                // Diamond shape
                ctx.beginPath();
                ctx.moveTo(e.x, e.y - e.radius);
                ctx.lineTo(e.x + e.radius, e.y);
                ctx.lineTo(e.x, e.y + e.radius);
                ctx.lineTo(e.x - e.radius, e.y);
                ctx.closePath();
                ctx.fill(); ctx.stroke();

                // Inner core
                ctx.fillStyle = '#00ffff';
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * 0.3, 0, Math.PI * 2); ctx.fill();

                // Zenith Shield
                if (e.hasShield) {
                    let pulseRadius = Math.abs(Math.sin(e.shieldPulse * 3)) * 5;
                    ctx.strokeStyle = 'rgba(0, 255, 255, 0.8)';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(e.x, e.y, e.radius + 15 + pulseRadius, 0, Math.PI * 2);
                    ctx.stroke();

                    // Shield visual health or indicator
                    ctx.fillStyle = 'rgba(0, 255, 255, 0.2)';
                    ctx.fill();
                }

            } else if (e.type === 'boss_labyrinth') {
                ctx.save();
                ctx.translate(e.x, e.y);
                ctx.rotate(e.rotation);

                let isFlashing = e.hitFlash && (performance.now() - e.hitFlash < 100);
                let hasActiveSubcores = e.subCoresList.some(sc => sc.active);

                // Draw Local Walls (Shell & Baffles)
                ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(20,20,30,0.95)';
                ctx.strokeStyle = '#ffd700'; // Golden labyrinth walls
                ctx.lineWidth = 4;
                for (let w of e.localWalls) {
                    ctx.fillRect(w.x, w.y, w.w, w.h);
                    ctx.strokeRect(w.x, w.y, w.w, w.h);
                }

                // Draw Shield Walls
                if (hasActiveSubcores) {
                    ctx.fillStyle = 'rgba(255, 0, 0, 0.2)';
                    ctx.strokeStyle = '#ff0000';
                    ctx.lineWidth = 3;
                    for (let w of e.shieldWalls) {
                        ctx.fillRect(w.x, w.y, w.w, w.h);
                        // Add warning hash lines
                        ctx.save();
                        ctx.beginPath();
                        ctx.rect(w.x, w.y, w.w, w.h);
                        ctx.clip();
                        ctx.strokeStyle = 'rgba(255, 0, 0, 0.5)';
                        ctx.lineWidth = 2;
                        for (let i = -w.w - w.h; i < w.w + w.h; i += 10) {
                            ctx.beginPath(); ctx.moveTo(w.x + i, w.y); ctx.lineTo(w.x + i + w.h, w.y + w.h); ctx.stroke();
                        }
                        ctx.restore();
                        ctx.strokeRect(w.x, w.y, w.w, w.h);
                    }
                }

                // Draw Sub-cores
                for (let sc of e.subCoresList) {
                    if (!sc.active) {
                        // Draw empty broken socket
                        ctx.fillStyle = 'rgba(50,50,50,0.5)'; ctx.strokeStyle = '#333';
                        ctx.beginPath(); ctx.arc(sc.x, sc.y, sc.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                        continue;
                    }
                    ctx.fillStyle = '#00ffff';
                    ctx.strokeStyle = '#0088ff';
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(sc.x, sc.y, sc.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

                    // Pulse effect for subcore
                    let pulse = Math.sin(performance.now() / 200) * 5;
                    ctx.strokeStyle = `rgba(0, 255, 255, ${0.5 + Math.sin(performance.now() / 100) * 0.2})`;
                    ctx.beginPath(); ctx.arc(sc.x, sc.y, sc.radius + 5 + pulse, 0, Math.PI * 2); ctx.stroke();
                }

                // Draw Main Core
                ctx.fillStyle = isFlashing ? '#ffffff' : '#ff4455';
                ctx.strokeStyle = '#cc0000';
                ctx.lineWidth = 3;
                ctx.beginPath(); ctx.arc(0, 0, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

                // Core details (spinning inner shape)
                ctx.fillStyle = '#ffaa00';
                let coreAngle = performance.now() / 500;
                ctx.beginPath(); ctx.arc(Math.cos(coreAngle) * 10, Math.sin(coreAngle) * 10, e.radius / 2, 0, Math.PI * 2); ctx.fill();

                ctx.restore();
            } else if (e.type === 'mine') {
                ctx.strokeStyle = isFlashing ? '#ffffff' : '#ffaa00';
                ctx.fillStyle = isFlashing ? '#ffffff' : 'rgba(255, 170, 0, 0.6)';
                ctx.lineWidth = 3;
                let blink = Math.abs(Math.sin(performance.now() / (e.mineTimer > 1.0 ? 200 : 50)));
                ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + (blink * 5), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                // small bomb core
                ctx.fillStyle = '#ff0000'; ctx.beginPath(); ctx.arc(e.x, e.y, 5, 0, Math.PI * 2); ctx.fill();
            } else if (e.type === 'laser_tick_dummy') {
                // Ignore rendering
            } else {
                // Default "red" base rendering logic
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
            } // Close the inner 'else' block for default red
        } // Close the outer 'else' block for non-golden_goblin
        ctx.restore();
    });

    // Particles
    particles.forEach(p => {
        if (p.type === 'flash') {
            ctx.fillStyle = p.color || `rgba(255, 255, 255, ${p.life * 0.5})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - p.life), 0, Math.PI * 2); ctx.fill();
        } else if (p.type === 'sparkle') { // 황금 고블린 및 운석 수집 빛나는 이펙트
            let twinkle = Math.abs(Math.sin(performance.now() / 150));
            if (p.color) {
                // If it's a hex or predefined string, parse it or just use globalAlpha
                ctx.save();
                ctx.globalAlpha = p.life * twinkle;
                ctx.fillStyle = p.color;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + twinkle), 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            } else {
                ctx.fillStyle = `rgba(255, 255, 100, ${p.life * twinkle})`;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + twinkle), 0, Math.PI * 2); ctx.fill();
            }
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

            // Draw shrapnel as small rectangles/lines (v1.1.0 Rollback)
            ctx.fillRect(-p.size, -1, p.size * 2, 2);
            ctx.restore();
        }
    });

    // Drop Items Rendering (마우스 비벼 먹는 아이템들)
    dropItems.forEach(item => {
        let blink = Math.abs(Math.sin((performance.now() + item.x) / 150));
        ctx.save();
        ctx.translate(item.x, item.y);

        // 아이템 소멸 임박(3초 미만) 시 점멸 효과
        if (item.life < 3) {
            ctx.globalAlpha = Math.abs(Math.sin(performance.now() / 50));
        }

        if (item.type === 'gold') {
            // 금화(Gold Coin) 모양
            ctx.fillStyle = '#ffaa00';
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(0, 0, item.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            // 반짝임
            ctx.fillStyle = `rgba(255, 255, 255, ${blink})`;
            ctx.beginPath(); ctx.arc(-2, -2, item.radius * 0.4, 0, Math.PI * 2); ctx.fill();
        } else if (item.type === 'xp') {
            // 경험치(XP) 크리스탈 모양
            ctx.fillStyle = '#00ffff';
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, -item.radius * 1.5);
            ctx.lineTo(item.radius * 0.8, 0);
            ctx.lineTo(0, item.radius * 1.5);
            ctx.lineTo(-item.radius * 0.8, 0);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            // 반짝임 오라
            ctx.fillStyle = `rgba(255, 255, 255, ${blink * 0.5})`;
            ctx.beginPath(); ctx.arc(0, 0, item.radius * 2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
    });

    if (isTestMode) {
        ctx.restore();
    }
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
