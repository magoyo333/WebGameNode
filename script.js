// --- Player Data & Skill Logic ---
let playerLevel = parseInt(localStorage.getItem('nodebuster_level')) || 1;
let playerXP = parseInt(localStorage.getItem('nodebuster_xp')) || 0;
let spentSP = parseInt(localStorage.getItem('nodebuster_spentSP')) || 0;
let unlockedSkills = JSON.parse(localStorage.getItem('nodebuster_skills')) || [];

function saveProgress() {
    localStorage.setItem('nodebuster_level', playerLevel);
    localStorage.setItem('nodebuster_xp', playerXP);
    localStorage.setItem('nodebuster_spentSP', spentSP);
    localStorage.setItem('nodebuster_skills', JSON.stringify(unlockedSkills));
}

function getRequiredXP(level) {
    return level * level * 25 + 25;
}

function addXP(amount) {
    playerXP += amount;
    let reqXP = getRequiredXP(playerLevel);
    while (playerXP >= reqXP) {
        playerXP -= reqXP;
        playerLevel++;
        reqXP = getRequiredXP(playerLevel);
    }
    saveProgress();
}

function getAvailableSP() {
    return (playerLevel - 1) - spentSP;
}

function hasSkill(id) {
    return unlockedSkills.includes(id);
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

const btnStart = document.getElementById('btn-start');
const btnSkillTree = document.getElementById('btn-skill-tree');
const btnBack = document.getElementById('btn-back');
const btnRestart = document.getElementById('btn-restart');
const btnIngameBack = document.getElementById('btn-ingame-back');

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

let mouseX = 0, mouseY = 0;

// --- Resize ---
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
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

    if (isPanning) {
        skillTreeX = e.clientX - startPanX;
        skillTreeY = e.clientY - startPanY;
        updateSkillTreeTransform();
    }
});

// --- UI Navigation ---
function showLobby() {
    startPanel.classList.remove('hidden');
    skillPanel.classList.add('hidden');
    gameOverPanel.classList.add('hidden');
    ingameHud.classList.add('hidden');
    hud.classList.remove('hidden');
    updateHUD();
}

function showSkillTree() {
    startPanel.classList.add('hidden');
    skillPanel.classList.remove('hidden');
    skillTreeScale = 1;
    skillTreeX = skillViewport.clientWidth / 2 - 1500;
    skillTreeY = skillViewport.clientHeight / 2 - 1500;
    updateSkillTreeTransform();
    refreshSkillNodes();
}

btnStart.addEventListener('click', startGame);
btnSkillTree.addEventListener('click', showSkillTree);
btnBack.addEventListener('click', showLobby);
btnRestart.addEventListener('click', showLobby);
btnIngameBack.addEventListener('click', () => {
    if (confirm("Return to menu? progress not saved.")) {
        gameState = 'lobby';
        showLobby();
    }
});

document.getElementById('btn-reset-skills').addEventListener('click', () => {
    if (confirm("Reset skills?")) {
        unlockedSkills = [];
        spentSP = 0;
        saveProgress();
        refreshSkillNodes();
        updateHUD();
    }
});

// --- Skill Tree UI ---
document.querySelectorAll('.skill-node').forEach(node => {
    node.addEventListener('click', () => {
        const id = node.getAttribute('data-id');
        const cost = parseInt(node.getAttribute('data-cost'));
        const req = node.getAttribute('data-req');
        if (hasSkill(id)) return;
        if (getAvailableSP() >= cost && (!req || hasSkill(req))) {
            unlockedSkills.push(id);
            spentSP += cost;
            saveProgress();
            refreshSkillNodes();
            updateHUD();
        }
    });
});

function refreshSkillNodes() {
    document.querySelectorAll('.skill-node').forEach(node => {
        const id = node.getAttribute('data-id');
        const x = node.getAttribute('data-x');
        const y = node.getAttribute('data-y');
        node.style.left = x + 'px';
        node.style.top = y + 'px';
        node.classList.remove('unlocked', 'available', 'locked');
        if (hasSkill(id)) node.classList.add('unlocked');
        else {
            const cost = parseInt(node.getAttribute('data-cost'));
            const req = node.getAttribute('data-req');
            if (getAvailableSP() >= cost && (!req || hasSkill(req))) node.classList.add('available');
            else node.classList.add('locked');
        }
    });
    drawSkillConnections();
}

function updateHUD() {
    hudLevel.textContent = `LEVEL ${playerLevel.toString().padStart(2, '0')}`;
    hudXp.textContent = `XP: ${playerXP} / ${getRequiredXP(playerLevel)}`;
    hudSp.textContent = `SP: ${getAvailableSP()}`;
    if (skillSpLabel) skillSpLabel.textContent = `SP: ${getAvailableSP()}`;
}

function updateSkillTreeTransform() {
    skillContent.style.transform = `translate(${skillTreeX}px, ${skillTreeY}px) scale(${skillTreeScale})`;
}

function drawSkillConnections() {
    skillSvg.innerHTML = '';
    document.querySelectorAll('.skill-node').forEach(node => {
        const reqId = node.getAttribute('data-req');
        if (reqId) {
            const parent = document.getElementById(`node-${reqId}`);
            if (parent) {
                const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                line.setAttribute('x1', node.getAttribute('data-x'));
                line.setAttribute('y1', node.getAttribute('data-y'));
                line.setAttribute('x2', parent.getAttribute('data-x'));
                line.setAttribute('y2', parent.getAttribute('data-y'));
                if (hasSkill(reqId)) line.classList.add('active');
                skillSvg.appendChild(line);
            }
        }
    });
}

// --- GAME LOGIC ---
let gameState = 'lobby';
let score = 0;
let wave = 1;
let lastTime = 0;
let nextSpawnTime = 0;
let spawnInterval = 5000;
let tower = { x: 0, y: 0, radius: 20, fireTimer: 0, maxFireTimer: 5000, pulse: 1.0 };
let ultimateCharge = 0;
let ultimateReady = false;
let bullets = [];
let enemies = [];
let particles = [];
let customWalls = [];
let isAttackMode = false;

window.addEventListener('keydown', e => {
    if (gameState === 'playing') {
        const placeWall = (type, color) => {
            if (!hasSkill(type)) return;
            if (customWalls.length >= 5) customWalls.shift();
            customWalls.push({ x: mouseX - 50, y: mouseY - 10, width: 100, height: 20, type: type, color: color });
        };
        if (e.key === '5') placeWall('AmpWall', '#00ffff');
        else if (e.key === '6') placeWall('RefractWall', '#ff00ff');
        else if (e.key === '7') placeWall('SludgeWall', '#00ff00');
        else if (e.key === '1') isAttackMode = !isAttackMode;
    }
});

window.addEventListener('mousedown', e => {
    if (gameState === 'playing' && ultimateReady && e.button === 0) {
        for (let i = 0; i < 10; i++) {
            let angle = (Math.PI * 2 / 10) * i;
            bullets.push({ x: tower.x, y: tower.y, vx: Math.cos(angle) * 800, vy: Math.sin(angle) * 800, radius: 15 });
        }
        ultimateCharge = 0; ultimateReady = false;
    }
});

function startGame() {
    startPanel.classList.add('hidden'); hud.classList.add('hidden');
    gameOverPanel.classList.add('hidden'); ingameHud.classList.remove('hidden');
    score = 0; wave = 1; bullets = []; enemies = []; particles = []; customWalls = [];
    ultimateCharge = 0; ultimateReady = false;
    tower.pulse = 1.0; isAttackMode = false;

    scoreText.textContent = `Score: ${score}`;
    waveText.textContent = `Wave: ${wave}`;

    tower.x = canvas.width / 2; tower.y = canvas.height / 2;
    tower.maxFireTimer = getFireRate();
    tower.fireTimer = 0; // Fire immediately on start
    nextSpawnTime = performance.now(); // Ensure enemies spawn immediately or within interval
    gameState = 'playing'; lastTime = performance.now();
}

function gameOver(reason) {
    gameState = 'lobby';
    showLobby();
    alert(reason || `GAME OVER! Score: ${score}`);
}

function gameLoop(timestamp) {
    if (gameState !== 'playing') {
        render();
        if (gameState === 'lobby') requestAnimationFrame(gameLoop);
        return;
    }
    let dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;

    let distToMouse = Math.hypot(tower.x - mouseX, tower.y - mouseY);
    let isHovering = distToMouse < 60;

    if (isHovering && hasSkill('Ultimate1')) {
        if (!ultimateReady) {
            ultimateCharge += dt * 33;
            if (ultimateCharge >= 100) { ultimateCharge = 100; ultimateReady = true; }
        }
    } else { ultimateCharge = 0; ultimateReady = false; }

    tower.fireTimer -= dt * 1000;
    if ((isHovering || isAttackMode) && tower.fireTimer <= 0) {
        let count = getBulletCount();
        for (let i = 0; i < count; i++) {
            let angle = Math.random() * Math.PI * 2;
            bullets.push({ x: tower.x, y: tower.y, vx: Math.cos(angle) * 600, vy: Math.sin(angle) * 600, radius: 12 });
        }
        tower.maxFireTimer = getFireRate();
        tower.fireTimer = tower.maxFireTimer;
        tower.pulse = 1.4; // Expansion effect
    }

    // Smoothly return pulse to 1.0
    tower.pulse += (1.0 - tower.pulse) * 10 * dt;

    bullets.forEach((b, i) => {
        b.x += b.vx * dt; b.y += b.vy * dt;
        customWalls.forEach(w => {
            if (b.x > w.x && b.x < w.x + w.width && b.y > w.y && b.y < w.y + w.height) {
                if (w.type === 'AmpWall') { b.vx *= 1.1; b.vy *= 1.1; }
                else if (w.type === 'RefractWall') { /* Logic simplified for rollback */ }
                else b.vy *= -1;
            }
        });

        // Bounce off canvas edges (only if moving AWAY from center)
        if (b.x < 0 && b.vx < 0) { b.x = 0; b.vx *= -1; }
        else if (b.x > canvas.width && b.vx > 0) { b.x = canvas.width; b.vx *= -1; }
        if (b.y < 0 && b.vy < 0) { b.y = 0; b.vy *= -1; }
        else if (b.y > canvas.height && b.vy > 0) { b.y = canvas.height; b.vy *= -1; }
    });

    if (timestamp > nextSpawnTime) {
        let side = Math.floor(Math.random() * 4);
        let x, y;
        let offset = 30; // Closer spawn to bring them in sight faster
        if (side === 0) { x = Math.random() * canvas.width; y = -offset; } // Top
        else if (side === 1) { x = canvas.width + offset; y = Math.random() * canvas.height; } // Right
        else if (side === 2) { x = Math.random() * canvas.width; y = canvas.height + offset; } // Bottom
        else { x = -offset; y = Math.random() * canvas.height; } // Left

        let speed = 100 + Math.random() * 50;
        let angleToCenter = Math.atan2(tower.y - y, tower.x - x);

        enemies.push({
            x: x,
            y: y,
            vx: Math.cos(angleToCenter) * speed,
            vy: Math.sin(angleToCenter) * speed,
            hp: 1,
            radius: 60
        });
        console.log(`Enemy spawned at: ${Math.round(x)}, ${Math.round(y)}`);
        nextSpawnTime = timestamp + 500; // Fixed spawn interval of 500ms as requested

        // Game Over Condition: 10 or more enemies
        if (enemies.length >= 10) {
            gameOver(`GAME OVER! Too many nodes (10+) survived.`);
            return;
        }
    }

    enemies.forEach((e, i) => {
        // Random wandering/floating movement
        e.x += e.vx * dt; e.y += e.vy * dt;

        // Bounce off edges (only if moving AWAY from center)
        if (e.x < 0 && e.vx < 0) e.vx *= -1;
        if (e.x > canvas.width && e.vx > 0) e.vx *= -1;
        if (e.y < 0 && e.vy < 0) e.vy *= -1;
        if (e.y > canvas.height && e.vy > 0) e.vy *= -1;

        bullets.forEach((b, j) => {
            if (b.active !== false && Math.hypot(e.x - b.x, e.y - b.y) < e.radius + b.radius) {
                e.hp--;
                b.active = false; // Mark for removal
                if (e.hp <= 0) { e.dead = true; score++; addXP(1); }
            }
        });
    });

    // Final cleanup of dead objects
    bullets = bullets.filter(b => b.active !== false);
    enemies = enemies.filter(e => !e.dead);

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

    // Tower
    ctx.strokeStyle = '#0ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(tower.x, tower.y, tower.radius * tower.pulse, 0, Math.PI * 2); ctx.stroke();

    // Charging Animation
    let chargeRatio = 1 - Math.max(0, tower.fireTimer / tower.maxFireTimer);
    ctx.fillStyle = 'rgba(0, 255, 255, 0.4)';
    ctx.beginPath(); ctx.arc(tower.x, tower.y, tower.radius * chargeRatio, 0, Math.PI * 2); ctx.fill();

    // Core of the tower
    ctx.fillStyle = '#0ff';
    ctx.beginPath(); ctx.arc(tower.x, tower.y, 5, 0, Math.PI * 2); ctx.fill();

    // Walls
    customWalls.forEach(w => { ctx.fillStyle = w.color; ctx.fillRect(w.x, w.y, w.width, w.height); });

    // Bullets & Enemies
    ctx.fillStyle = '#0ff'; bullets.forEach(b => { ctx.beginPath(); ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2); ctx.fill(); });

    // Glowing Hollow Enemies
    enemies.forEach(e => {
        ctx.save();
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#f00';
        ctx.strokeStyle = '#f00';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    });
}

// Start
showLobby();
requestAnimationFrame(gameLoop);
