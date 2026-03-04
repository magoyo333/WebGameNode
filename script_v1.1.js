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
    // ?덈꺼 1????10遺???쒖옉.
    // 怨듭떇: (level - 1)짼 * 25 + 10
    // ?? Lv1=10, Lv2=35, Lv3=110, Lv4=235...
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
    updateIngameLevelUI(); // ?멸쾶???덈꺼/XP ?⑤꼸 ?ㅼ떆媛?媛깆떊

    // ?덈꺼???좊땲硫붿씠??泥섎━
    if (leveledUp) {
        const panel = document.getElementById('ingame-level-panel');
        if (panel) {
            panel.classList.remove('level-up-anim'); // 湲곗〈 ?좊땲硫붿씠??由ъ뀑
            void panel.offsetWidth; // 由ы뵆濡쒖슦 媛뺤젣 (?좊땲硫붿씠???ъ떆??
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

    dangerSegments.forEach((seg, i) => {
        if (i < enemies.length) seg.classList.add('active');
        else seg.classList.remove('active');
    });
}

function showWaveClear() {
    gameState = 'victory';
    killsInWave = 10; // 寃뚯씠吏媛 苑?李??곹깭瑜??좎??섎룄濡?媛뺤젣 ?ㅼ젙
    updateGaugesUI(); // 利됱떆 UI 諛섏쁺
    waveClearTitle.textContent = `WAVE ${wave} CLEAR`;
    waveClearPanel.classList.remove('hidden');
}

function nextWave() {
    waveClearPanel.classList.add('hidden');
    wave++;
    waveText.textContent = `WAVE: ${wave}`;
    bullets = [];
    enemies = [];
    killsInWave = 0; // ?ㅼ쓬 ?⑥씠釉??쒖옉 ??寃뚯씠吏 珥덇린??    gameState = 'playing';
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
btnNextWave.addEventListener('click', nextWave);
btnClearSkill.addEventListener('click', () => { waveClearPanel.classList.add('hidden'); showSkillTree(); });
btnOverSkill.addEventListener('click', () => { gameOverPanel.classList.add('hidden'); showSkillTree(); });
btnIngameBack.addEventListener('click', () => {
    gameState = 'lobby';
    showLobby();
});

// --- QA Debug ---
const qaBtn = document.getElementById('btn-qa-toggle');
const qaContainer = document.getElementById('qa-container');
const qaPanel = document.getElementById('qa-panel');

let isDraggingQA = false;
let qaStartX, qaStartY, qaInitialLeft, qaInitialTop;

qaBtn.addEventListener('mousedown', (e) => {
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

document.getElementById('qa-spawn-enemy').addEventListener('click', () => {
    if (gameState === 'playing') {
        nextSpawnTime = 0; // 利됱떆 ?ㅽ룿 ?몃━嫄?    }
});

document.getElementById('qa-spawn-goblin').addEventListener('click', () => {
    if (gameState === 'playing') {
        let side = Math.floor(Math.random() * 4);
        let x, y;
        let offset = 30; // Closer spawn to bring them in sight faster
        if (side === 0) { x = Math.random() * canvas.width; y = -offset; } // Top
        else if (side === 1) { x = canvas.width + offset; y = Math.random() * canvas.height; } // Right
        else if (side === 2) { x = Math.random() * canvas.width; y = canvas.height + offset; } // Bottom
        else { x = -offset; y = Math.random() * canvas.height; } // Left

        let speed = 125; // 鍮좊쫫 (湲곗〈 ?덈컲)
        let angleToCenter = Math.atan2(tower.y - y, tower.x - x);

        enemies.push({
            x: x,
            y: y,
            vx: Math.cos(angleToCenter) * speed,
            vy: Math.sin(angleToCenter) * speed,
            hp: 6,
            radius: 10, // ?꾩＜ ?묒쓬 (湲곗〈 ?덈컲)
            type: 'golden_goblin'
        });
    }
});

document.getElementById('qa-reset-level').addEventListener('click', () => {
    playerLevel = 1;
    playerXP = 0;

    // UI ?낅뜲?댄듃
    updateHUD();
    updateIngameLevelUI();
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

document.getElementById('btn-add-sp').addEventListener('click', () => {
    // ?덈꺼???щ젮 SP瑜?100 異붽? (移섑듃 湲곕뒫)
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

    // RPG ?댄똻 hover
    node.addEventListener('mouseenter', () => {
        const name = node.getAttribute('data-name') || node.getAttribute('data-id');
        const desc = node.getAttribute('data-desc') || '';
        const icon = node.getAttribute('data-icon') || '?';
        const cost = parseInt(node.getAttribute('data-cost')) || 1;
        const id = node.getAttribute('data-id');
        const unlocked = hasSkill(id);
        const sp = getAvailableSP();

        document.getElementById('sk-tip-icon').textContent = icon;
        document.getElementById('sk-tip-name').textContent = name;
        document.getElementById('sk-tip-desc').textContent = desc;
        document.getElementById('sk-tip-level').textContent = unlocked ? 'Lv. 1 / 1 ?? : `Lv. 0 / 1`;

        const canAfford = sp >= cost;
        const costBar = document.getElementById('sk-tip-cost-bar');
        const costLabel = document.getElementById('sk-tip-cost-label');
        const costIcon = document.querySelector('.sk-tip-cost-icon');
        // 諛?鍮꾩쑉: ?꾩옱SP/?붽뎄SP (理쒕? 100%)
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
        // ?붾㈃ 諛뽰쑝濡??섍?吏 ?딅룄濡?議곗젙
        if (x + 240 > window.innerWidth) x = e.clientX - 245;
        if (y + tt.offsetHeight > window.innerHeight) y = window.innerHeight - tt.offsetHeight - 10;
        tt.style.left = x + 'px';
        tt.style.top = y + 'px';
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
    // ?ㅽ궗 ?몃━ ?ㅽ꺈 ?⑤꼸 媛깆떊
    const sp = getAvailableSP();
    const statValSp = document.getElementById('stat-val-sp');
    if (statValSp) statValSp.textContent = sp;
    // HP 諛?(?뚮젅?댁뼱 ?덈꺼 湲곕컲)
    const statValHp = document.getElementById('stat-val-hp');
    const statBarHp = document.getElementById('stat-bar-hp');
    if (statValHp) statValHp.textContent = playerLevel;
    if (statBarHp) statBarHp.style.width = Math.min(100, (playerLevel / 100) * 100) + '%';
    // SP 諛?(?ъ슜??SP 湲곕컲)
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
    updateIngameLevelUI(); // ?쒖옉 ???덈꺼/XP ?⑤꼸 珥덇린??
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

    if (isHovering || isAttackMode) {
        tower.fireTimer -= dt * 1000;
        if (tower.fireTimer <= 0) {
            let count = getBulletCount();
            for (let i = 0; i < count; i++) {
                let angle = Math.random() * Math.PI * 2;
                bullets.push({ x: tower.x, y: tower.y, vx: Math.cos(angle) * 600, vy: Math.sin(angle) * 600, radius: 12 });
            }
            tower.maxFireTimer = getFireRate();
            tower.fireTimer = tower.maxFireTimer;
            tower.pulse = 1.4; // Expansion effect
        }
    } else {
        tower.fireTimer = tower.maxFireTimer; // Reset timer when NOT hovering/attacking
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

        // Add Portal Effect
        portals.push({
            x: x,
            y: y,
            life: 1.0,
            radius: 40,
            maxRadius: 60,
            color: wave >= 3 ? '#ff00ff' : '#00ffff',
            persistent: wave >= 3 // Wave 3 portals stay longer
        });

        enemies.push({
            x: x,
            y: y,
            vx: Math.cos(angleToCenter) * speed,
            vy: Math.sin(angleToCenter) * speed,
            hp: 1,
            radius: 35 // 紐ъ뒪???ш린瑜??ㅼ떆 35濡?蹂듦뎄 (?ъ슜???붿껌)
        });
        console.log(`Enemy spawned at: ${Math.round(x)}, ${Math.round(y)}`);
        nextSpawnTime = timestamp + 5000;

        // Game Over Condition: 10 or more enemies
        if (enemies.length >= 10) {
            gameOver(`GAME OVER! Too many nodes (10+) survived.`);
            return;
        }
    }

    enemies.forEach((e, i) => {
        if (e.type === 'golden_goblin') {
            // ?덉륫 遺덇??ν븯寃??대━?由???(鍮덈룄? ?띾룄 ?덈컲?쇰줈)
            if (Math.random() < 0.01) {
                let angle = Math.random() * Math.PI * 2;
                let speed = 100 + Math.random() * 75;
                e.vx = Math.cos(angle) * speed;
                e.vy = Math.sin(angle) * speed;
            }
            // ?대룞 沅ㅼ쟻???곕씪 諛섏쭩?대뒗 ?뚰떚???앹꽦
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
            if (b.active !== false && Math.hypot(e.x - b.x, e.y - b.y) < e.radius + b.radius) {
                e.hp--;
                b.active = false; // Mark for removal
                if (e.hp <= 0) {
                    e.dead = true;
                    if (e.type === 'golden_goblin') {
                        score += 500;
                        addXP(50); // ?꾩껌??XP 蹂댁긽
                        for (let k = 0; k < 50; k++) {
                            let angle = Math.random() * Math.PI * 2;
                            let speed = 200 + Math.random() * 400; // ?볤쾶 ?쇱쭚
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

                    // Add an explosive flash particle (怨듯넻)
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

    // Tower
    ctx.strokeStyle = '#0ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(tower.x, tower.y, tower.radius * tower.pulse, 0, Math.PI * 2); ctx.stroke();

    // Charging Animation
    if (isHovering || isAttackMode) {
        let chargeRatio = 1 - Math.max(0, tower.fireTimer / tower.maxFireTimer);
        ctx.fillStyle = '#0ff';
        ctx.beginPath(); ctx.arc(tower.x, tower.y, tower.radius * chargeRatio * tower.pulse, 0, Math.PI * 2); ctx.fill();
    }



    // Portals
    portals.forEach(p => {
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4;
        ctx.globalAlpha = p.life;

        // Outer ring
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();

        // Inner vortex effect
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 5]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.6, performance.now() / 200, performance.now() / 200 + Math.PI * 1.5);
        ctx.stroke();

        ctx.restore();
    });

    // Bullets & Enemies
    ctx.fillStyle = '#0ff'; bullets.forEach(b => { ctx.beginPath(); ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2); ctx.fill(); });

    // Glowing Hollow Enemies (Fixed: No shadowBlur to avoid invisibility)
    enemies.forEach(e => {
        ctx.save();
        if (e.type === 'golden_goblin') {
            ctx.strokeStyle = '#ffd700'; // Gold
            ctx.fillStyle = 'rgba(255, 215, 0, 0.4)';
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#ffd700';
        } else {
            ctx.strokeStyle = '#ff003c';
            ctx.fillStyle = 'rgba(255, 0, 60, 0.2)';
        }

        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
        ctx.restore();
    });

    // Particles
    particles.forEach(p => {
        if (p.type === 'flash') {
            ctx.fillStyle = p.color || `rgba(255, 255, 255, ${p.life * 0.5})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - p.life), 0, Math.PI * 2); ctx.fill();
        } else if (p.type === 'sparkle') { // ?⑷툑 怨좊툝由?鍮쏅굹???댄럺??            let twinkle = Math.abs(Math.sin(performance.now() / 150));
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
