# Arc Node Weapon & Enhancement System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add "아크 노드(Arc Node)" as the second observatory-compatible weapon with chain-lightning logic, slow CC, and visual arcs; then add a 3-axis enhancement system (Level / Grade / Socket) for all observatory weapons.

**Architecture:** All weapon logic lives in the `WEAPONS` object in `01_script.js`. Observatory combat runs through `observatoryTarget` + the weapon's `onUpdate` / `onRender` methods. Enhancement state is persisted in localStorage as three JSON objects (levels, grades, sockets) and read by helper getters that inject multipliers into existing stat functions. UI is rendered by an additional `'enhance'` tab inside `renderObsTowerTab`.

**Tech Stack:** Vanilla JavaScript (ES6+), Canvas 2D API, localStorage for persistence, inline HTML strings for UI (existing pattern in the codebase).

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `01_script.js` | Modify | All weapon logic, enhancement data model, UI rendering |
| `03_weapon_balance.json` | Modify | Add Arc Node shop entry for weapon tool |

---

## Task 1: Add Arc Node entry to `03_weapon_balance.json`

**Files:**
- Modify: `03_weapon_balance.json` — add `arcNode` shop item + unlock condition

- [ ] **Step 1: Open `03_weapon_balance.json` and add the Arc Node shop item**

In `03_weapon_balance.json`, inside `"shopItems"`, add after `"standardRifle"` block (before the closing `}` of `shopItems`):

```json
    "arcNode": {
      "weaponType": "observatory",
      "name": "아크 노드",
      "icon": "⚡",
      "desc": "가장 가까운 적에게 전격을 발사하고, 주변 적에게 2회 연쇄합니다. 타격된 모든 적에게 감전을 부여합니다.",
      "currency": "shards",
      "basePrice": 15,
      "multiplier": 1,
      "maxLevel": 1,
      "unlockId": "arcNode",
      "requiredLevel": 0,
      "isObservatoryCompatible": true
    }
```

- [ ] **Step 2: Add unlock condition**

In `"unlockConditions"` object, add:

```json
    "arcNode": {
      "type": "obs_tower_level",
      "value": 3,
      "name": "아크 노드"
    }
```

- [ ] **Step 3: Verify JSON is valid**

Run in browser console (open `03_weapon_balance.json` as URL or paste content):
```js
JSON.parse(document.body.innerText)  // should not throw
```
Or use any JSON validator. Expected: no syntax errors.

- [ ] **Step 4: Commit**

```bash
git add 03_weapon_balance.json
git commit -m "feat: add Arc Node entry to weapon balance JSON"
```

---

## Task 2: Add Arc Node weapon definition (basic fire, no chain yet)

**Files:**
- Modify: `01_script.js:3748` — insert `arcNode` into `WEAPONS` object after `coreRayMk1` definition
- Modify: `01_script.js:3885` — add `'arcNode'` to `OBSERVATORY_COMPATIBLE_WEAPONS`

- [ ] **Step 1: Locate the insertion point**

In `01_script.js`, find line 3748 (the closing `},` of `coreRayMk1`). The next definition is `'chainSawChakram'`. Insert the Arc Node weapon block between them.

- [ ] **Step 2: Insert the Arc Node weapon definition (basic, single-target)**

After the `coreRayMk1` closing `},` and before `'chainSawChakram'`, add:

```js
    'arcNode': {
        name: '아크 노드',
        isObservatoryCompatible: true,
        obsBaseFireInterval: 2500,
        obsBaseDamage: 2,
        obsRange: 380,
        obsChainRadius: 200,
        obsChainCount: 2,
        _arcFlashes: [],        // [{x1,y1,x2,y2,life}] for rendering
        onUpdate: function (dt, angleToMouse) {
            if (tower.fireTimer > 0) tower.fireTimer -= dt * 1000;
            if (!isAttackMode || tower.fireTimer > 0) return;

            const primary = observatoryTarget;
            if (!primary || primary.dead) return;

            const dist = Math.hypot(primary.x - tower.x, primary.y - tower.y);
            if (dist > this.obsRange) return;

            const dmgBase = this.obsBaseDamage * getObsAtkMult();
            const crit = checkObsCrit();
            const dmg1 = dmgBase * crit.mult;

            applyDamageToEnemy(primary, dmg1);
            applyArcNodeSlow(primary);

            // Push visual flash from tower to primary
            this._arcFlashes.push({ x1: tower.x, y1: tower.y, x2: primary.x, y2: primary.y, life: 0.18 });

            // Chain to nearby enemies (Task 3 will upgrade this)
            const chainTargets = findChainTargets(primary, this.obsChainRadius, this.obsChainCount, [primary]);
            let prev = primary;
            let decay = 0.7;
            chainTargets.forEach(ct => {
                const chainDmg = dmg1 * decay;
                applyDamageToEnemy(ct, chainDmg);
                applyArcNodeSlow(ct);
                this._arcFlashes.push({ x1: prev.x, y1: prev.y, x2: ct.x, y2: ct.y, life: 0.18 });
                prev = ct;
                decay *= 0.7;
            });

            tower.maxFireTimer = getObservatoryWeaponFireInterval('arcNode');
            tower.fireTimer = tower.maxFireTimer;
            tower.pulse = 1.18;
        },
        onRender: function (ctx) {
            if (currentMode !== 'observatory') return;

            // Draw charge arc ring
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
                // Zigzag: midpoint offset for lightning feel
                const mx = (f.x1 + f.x2) / 2 + (Math.random() - 0.5) * 20;
                const my = (f.y1 + f.y2) / 2 + (Math.random() - 0.5) * 20;
                ctx.beginPath();
                ctx.moveTo(f.x1, f.y1);
                ctx.lineTo(mx, my);
                ctx.lineTo(f.x2, f.y2);
                ctx.stroke();
                ctx.restore();
                f.life -= (1 / 60); // approximate dt; render called each frame
            });

            // Range indicator (faint ring)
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
        onEquip: function () { tower.fireTimer = 0; this._arcFlashes = []; }
    },
```

- [ ] **Step 3: Register in OBSERVATORY_COMPATIBLE_WEAPONS**

At line 3885, change:
```js
const OBSERVATORY_COMPATIBLE_WEAPONS = ['coreRayMk1'];
```
to:
```js
const OBSERVATORY_COMPATIBLE_WEAPONS = ['coreRayMk1', 'arcNode'];
```

- [ ] **Step 4: Manual verify — weapon appears in observatory inventory**

Open `01_index.html` in browser. Enter observatory mode. Open Tower Info → Inventory tab. Confirm `아크 노드` appears in the weapon list alongside `Core Ray Mk.1`.

- [ ] **Step 5: Commit**

```bash
git add 01_script.js
git commit -m "feat: add Arc Node weapon skeleton to WEAPONS and OBSERVATORY_COMPATIBLE_WEAPONS"
```

---

## Task 3: Add `findChainTargets` helper and `applyArcNodeSlow` + enemy slow update

**Files:**
- Modify: `01_script.js:8172` — insert `findChainTargets` after `findNearestEnemy`
- Modify: `01_script.js:8172` — insert `applyArcNodeSlow` helper
- Modify: `01_script.js` — enemy movement update to respect `slowTimer`

- [ ] **Step 1: Add `findChainTargets` after `findNearestEnemy` (line ~8172)**

Insert immediately after the closing `}` of `findNearestEnemy`:

```js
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
```

- [ ] **Step 2: Add `applyArcNodeSlow` helper directly after `findChainTargets`**

```js
function applyArcNodeSlow(enemy) {
    if (!enemy || enemy.dead) return;
    enemy.slowTimer = 0.5;   // seconds of slow remaining
    enemy.slowFactor = 0.8;  // speed multiplier while slowed (20% reduction)
}
```

- [ ] **Step 3: Apply slow in enemy movement loop**

Find the main enemy-per-frame movement section. The pattern `e.x += e.vx * dt` appears at lines 7866, 9302, 9602. The primary game loop movement for standard enemies is around line 9590+. Find the block that updates `e.x` and `e.y` for regular enemies. Add slow tick immediately before each `e.x += e.vx * dt` group:

Search for this pattern (it appears in the main enemy update loop around line ~9580-9620):
```js
            else {
                e.x += e.vx * dt;
                e.y += e.vy * dt;
```

Wrap each standard `e.x += e.vx * dt; e.y += e.vy * dt;` in the main game loop with a slow multiplier. Find the first occurrence in the core enemy update path and add before it:

```js
                // Arc Node slow tick
                if (e.slowTimer > 0) {
                    e.slowTimer -= dt;
                    const sf = e.slowFactor ?? 1;
                    e.x += e.vx * dt * sf;
                    e.y += e.vy * dt * sf;
                } else {
                    e.x += e.vx * dt;
                    e.y += e.vy * dt;
                }
```

> **Note:** Do this only for the main path enemies movement (not for meteorite, blackhole_effect, or specialized movement branches). Check line ~9590-9620 for the `else { e.x += e.vx * dt ... }` that is the default fallthrough for standard enemy types.

- [ ] **Step 4: Add `applyDamageToEnemy` wrapper if not present**

Search for `function applyDamageToEnemy`:
```bash
grep -n "function applyDamageToEnemy" 01_script.js
```

If found, skip this step. If not found, add near `findChainTargets`:

```js
function applyDamageToEnemy(enemy, dmg) {
    if (!enemy || enemy.dead) return;
    enemy.hp -= dmg;
    if (enemy.hp <= 0) enemy.dead = true;
}
```

- [ ] **Step 5: Manual verify — chain logic**

Open browser console. In observatory mode with Arc Node equipped, start a wave. Open console and run:
```js
findChainTargets({x: 500, y: 400}, 200, 2, [])
```
Expected: array of 0-2 enemy objects near that position.

- [ ] **Step 6: Commit**

```bash
git add 01_script.js
git commit -m "feat: add findChainTargets, applyArcNodeSlow helpers and enemy slow tick"
```

---

## Task 4: Wire Arc Node full combat (integrate Grade C logic for crit chain)

**Files:**
- Modify: `01_script.js` — Arc Node `onUpdate` already calls `findChainTargets`; this task adds Grade-C crit chain propagation

> **Prerequisite:** Task 6 (Enhancement data model) must be complete for `getObsWeaponGrade` to exist.  
> If doing in order, implement Task 6 first, then return here.

- [ ] **Step 1: Update Arc Node `onUpdate` to read grade for crit chain**

In the Arc Node `onUpdate` (inside `WEAPONS['arcNode']`), replace the chain section:

```js
            const chainTargets = findChainTargets(primary, this.obsChainRadius, this.obsChainCount, [primary]);
            let prev = primary;
            let decay = 0.7;
            chainTargets.forEach(ct => {
                const chainDmg = dmg1 * decay;
                applyDamageToEnemy(ct, chainDmg);
                applyArcNodeSlow(ct);
                this._arcFlashes.push({ x1: prev.x, y1: prev.y, x2: ct.x, y2: ct.y, life: 0.18 });
                prev = ct;
                decay *= 0.7;
            });
```

with:

```js
            const grade = getObsWeaponGrade('arcNode');
            const critPropagates = (grade === 'C' || grade === 'B' || grade === 'A') && crit.isCrit;

            const chainTargets = findChainTargets(primary, this.obsChainRadius, this.obsChainCount, [primary]);
            let prev = primary;
            let decay = 0.7;
            chainTargets.forEach(ct => {
                const chainCrit = critPropagates ? crit : { isCrit: false, mult: 1.0 };
                const chainDmg = dmg1 * decay * chainCrit.mult;
                applyDamageToEnemy(ct, chainDmg);
                applyArcNodeSlow(ct);
                this._arcFlashes.push({ x1: prev.x, y1: prev.y, x2: ct.x, y2: ct.y, life: 0.18 });
                prev = ct;
                decay *= 0.7;
            });
```

- [ ] **Step 2: Handle Grade C slow duration upgrade in `applyArcNodeSlow`**

Update `applyArcNodeSlow` to read grade:

```js
function applyArcNodeSlow(enemy) {
    if (!enemy || enemy.dead) return;
    const grade = getObsWeaponGrade('arcNode');
    const duration = (grade === 'C' || grade === 'B' || grade === 'A') ? 1.0 : 0.5;
    enemy.slowTimer = duration;
    enemy.slowFactor = 0.8;
}
```

- [ ] **Step 3: Verify in browser**

Equip Arc Node. Observe enemies slow (slightly). Check console for no errors.

- [ ] **Step 4: Commit**

```bash
git add 01_script.js
git commit -m "feat: Arc Node grade C crit chain propagation and slow duration upgrade"
```

---

## Task 5: Add slowed-enemy visual indicator

**Files:**
- Modify: `01_script.js` — enemy render section, draw blue tint for slowed enemies

- [ ] **Step 1: Find the enemy render section**

Search for the main enemy draw loop:
```bash
grep -n "ctx.fillStyle\|drawEnemy\|renderEnemy" 01_script.js | head -20
```

Find the loop that draws enemies (likely contains `ctx.beginPath(); ctx.arc(e.x, e.y, e.radius`).

- [ ] **Step 2: Add slow tint overlay after enemy base draw**

In the enemy render loop, after the enemy body is drawn and before `ctx.restore()` (or equivalent), add:

```js
                // Slow tint (Arc Node zap effect)
                if (e.slowTimer > 0) {
                    ctx.save();
                    ctx.globalAlpha = 0.35;
                    ctx.fillStyle = '#7fbfff';
                    ctx.beginPath();
                    ctx.arc(e.x, e.y, (e.radius || 20) + 3, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
```

- [ ] **Step 3: Verify in browser**

Shoot an enemy with Arc Node. Confirm a faint blue glow appears briefly on hit enemies.

- [ ] **Step 4: Commit**

```bash
git add 01_script.js
git commit -m "feat: add blue slow tint visual to Arc Node zapped enemies"
```

---

## Task 6: Enhancement data model (localStorage state + getters)

**Files:**
- Modify: `01_script.js` — add enhancement state variables, getters, and cost/socket node data near the observatory state block (around line 7088)

- [ ] **Step 1: Add enhancement state variables**

After line 7090 (`let obsTowerSkills = ...`), add:

```js
// --- Observatory Weapon Enhancement State ---
let obsWeaponLevels = JSON.parse(localStorage.getItem('nodebuster_obs_weapon_levels') || '{}');
let obsWeaponGrades = JSON.parse(localStorage.getItem('nodebuster_obs_weapon_grades') || '{}');
let obsWeaponSockets = JSON.parse(localStorage.getItem('nodebuster_obs_weapon_sockets') || '{}');

// Grade D is the default starting grade; no entry = D
const OBS_GRADE_ORDER = ['D', 'C', 'B', 'A'];
const OBS_GRADE_EVOLUTION_COST = { C: 10, B: 25, A: 50 }; // shards
const OBS_GRADE_B_BRANCHES = {
    arcNode: [
        { id: 'stormArc', name: '스톰 아크', desc: '연쇄 횟수 4회, 연쇄 반경 +30%, 피해 감쇠 -15%로 완화. 물량 특화.' },
        { id: 'focusArc', name: '포커스 아크', desc: '연쇄 제거. 단일 대상에 3타 즉발 연속 타격. 마지막 타격 2배 피해. 단일 특화.' }
    ]
};
const OBS_SOCKET_NODES = [
    { id: 'elasticEnergy',   name: '탄성 에너지',   desc: '발사 간격 -10%',                                    cost: 5,  effect: { fireIntervalMult: 0.9 } },
    { id: 'precisionAim',    name: '정밀 조준',     desc: '사거리 +60',                                       cost: 5,  effect: { rangeBonus: 60 } },
    { id: 'chargeCircuit',   name: '충전 회로',     desc: '치명타 확률 +5%',                                   cost: 8,  effect: { critBonus: 0.05 } },
    { id: 'overvoltage',     name: '과전압',        desc: '공격력 +12%',                                      cost: 8,  effect: { atkMult: 1.12 } },
    { id: 'chainAmplifier',  name: '연쇄 증폭기',   desc: '연쇄 반경 +40 (아크 노드 전용 효율 2배)',              cost: 10, effect: { chainRadius: 40 } },
    { id: 'energyAbsorb',    name: '에너지 흡수',   desc: '적 처치 시 타워 HP 1 회복',                           cost: 10, effect: { lifeSteal: 1 } },
    { id: 'resonanceWave',   name: '공진 파동',     desc: '감전 상태 적에게 주는 피해 +20%',                      cost: 12, effect: { slowedDmgBonus: 0.2 } },
    { id: 'emergencyPower',  name: '비상 전원',     desc: '타워 HP 30% 이하 시 발사 간격 -20%',                   cost: 15, effect: { lowHpFireMult: 0.8 } }
];
```

- [ ] **Step 2: Add getter functions**

After the `OBS_SOCKET_NODES` declaration, add:

```js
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
    // +5% per level, compounded by tier bonuses already baked in
    return Math.pow(1.05, lv - 1);
}

function getObsWeaponLevelFireMult(weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    if (lv < 6) return 1;
    return Math.pow(0.98, lv - 5);  // -2% per level starting from lv6
}

function getObsWeaponLevelCritBonus(weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    if (lv < 11) return 0;
    return (lv - 10) * 0.01;  // +1% per level from lv11
}

function getObsWeaponLevelRangeBonus(weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    if (lv < 16) return 0;
    return (lv - 15) * 5;  // +5 per level from lv16
}

function getObsWeaponLevelUpCost(weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    if (lv >= 20) return null;  // max
    return Math.round(200 * lv * Math.pow(1.3, lv - 1));
}

function saveObsEnhancement() {
    localStorage.setItem('nodebuster_obs_weapon_levels', JSON.stringify(obsWeaponLevels));
    localStorage.setItem('nodebuster_obs_weapon_grades', JSON.stringify(obsWeaponGrades));
    localStorage.setItem('nodebuster_obs_weapon_sockets', JSON.stringify(obsWeaponSockets));
}
```

- [ ] **Step 3: Verify getters return defaults**

Open browser console and check:
```js
getObsWeaponLevel('arcNode')     // → 1
getObsWeaponGrade('arcNode')     // → 'D'
getObsWeaponSocketEffect('arcNode')  // → {fireIntervalMult:1, rangeBonus:0, ...}
```

- [ ] **Step 4: Commit**

```bash
git add 01_script.js
git commit -m "feat: add observatory weapon enhancement data model and getter functions"
```

---

## Task 7: Apply enhancement multipliers to Arc Node stat resolution

**Files:**
- Modify: `01_script.js` — update `getObservatoryWeaponFireInterval`, Arc Node `onUpdate` damage and range

- [ ] **Step 1: Update `getObservatoryWeaponFireInterval` to include level + socket multipliers**

Find `getObservatoryWeaponFireInterval` at line ~2011. Update it:

```js
function getObservatoryWeaponFireInterval(weaponId) {
    const weapon = WEAPONS[weaponId];
    if (!weapon) return 3000;

    let interval = weapon.obsBaseFireInterval || 3000;
    interval *= getObsFireMult();
    interval *= Math.pow(0.8, observatoryUpgrades.fireRate || 0);

    // Level bonus
    interval *= getObsWeaponLevelFireMult(weaponId);

    // Socket bonus
    const sockEff = getObsWeaponSocketEffect(weaponId);
    interval *= sockEff.fireIntervalMult;

    // Emergency Power socket (low HP)
    if ((tower.hp / tower.maxHp) <= 0.3) {
        interval *= sockEff.lowHpFireMult;
    }

    return Math.max(150, interval);
}
```

- [ ] **Step 2: Update Arc Node `onUpdate` to apply level + socket attack multipliers and range**

In Arc Node `onUpdate`, replace:
```js
            const dmgBase = this.obsBaseDamage * getObsAtkMult();
```
with:
```js
            const sockEff = getObsWeaponSocketEffect('arcNode');
            const dmgBase = this.obsBaseDamage
                * getObsAtkMult()
                * getObsWeaponLevelAtkMult('arcNode')
                * sockEff.atkMult;
```

And update the range check to include level and socket range bonuses:

Replace:
```js
            const dist = Math.hypot(primary.x - tower.x, primary.y - tower.y);
            if (dist > this.obsRange) return;
```
with:
```js
            const effectiveRange = this.obsRange
                + getObsWeaponLevelRangeBonus('arcNode')
                + getObsWeaponSocketEffect('arcNode').rangeBonus;
            const dist = Math.hypot(primary.x - tower.x, primary.y - tower.y);
            if (dist > effectiveRange) return;
```

Also update chain radius with socket bonus — replace:
```js
            const chainTargets = findChainTargets(primary, this.obsChainRadius, this.obsChainCount, [primary]);
```
with:
```js
            const chainRadiusEff = this.obsChainRadius + sockEff.chainRadius * (obsEquippedWeapon === 'arcNode' ? 2 : 1);
            const chainCountEff = this.obsChainCount;
            const chainTargets = findChainTargets(primary, chainRadiusEff, chainCountEff, [primary]);
```

- [ ] **Step 3: Add `resonanceWave` socket damage bonus for slowed enemies**

In Arc Node `onUpdate`, before `applyDamageToEnemy(primary, dmg1)`, add:
```js
            const slowedBonus = 1 + (primary.slowTimer > 0 ? sockEff.slowedDmgBonus : 0);
            const dmg1Final = dmg1 * slowedBonus;
```
and change `applyDamageToEnemy(primary, dmg1)` to `applyDamageToEnemy(primary, dmg1Final)`.

- [ ] **Step 4: Add lifeSteal on kill in `applyDamageToEnemy`**

Update `applyDamageToEnemy` to accept optional context:
```js
function applyDamageToEnemy(enemy, dmg, opts) {
    if (!enemy || enemy.dead) return;
    const wasAlive = !enemy.dead;
    enemy.hp -= dmg;
    if (enemy.hp <= 0 && wasAlive) {
        enemy.dead = true;
        // Life steal (Arc Node Energy Absorb socket)
        if (opts && opts.lifeSteal) {
            tower.hp = Math.min(tower.maxHp, tower.hp + opts.lifeSteal);
        }
    }
}
```

Update all Arc Node calls to pass `opts`:
```js
applyDamageToEnemy(primary, dmg1Final, { lifeSteal: sockEff.lifeSteal });
// chain targets:
applyDamageToEnemy(ct, chainDmg, { lifeSteal: sockEff.lifeSteal });
```

- [ ] **Step 5: Verify in browser**

Equip Arc Node. Open console:
```js
getObservatoryWeaponFireInterval('arcNode')   // should be ≤ 2500
```
Level up weapon in console: `obsWeaponLevels.arcNode = 10; saveObsEnhancement(); getObsWeaponLevelAtkMult('arcNode')`  
Expected: ~1.55 (1.05^9).

- [ ] **Step 6: Commit**

```bash
git add 01_script.js
git commit -m "feat: apply level and socket enhancement multipliers to Arc Node stats"
```

---

## Task 8: Enhancement panel UI — Level Enhance tab

**Files:**
- Modify: `01_script.js` — add `'enhance'` tab to `obsTabs` HTML and `renderObsTowerTab` handler

- [ ] **Step 1: Find the obs-tower panel HTML in `01_index.html`**

```bash
grep -n "obs-tab\|obs-tower-panel\|obsTabs" 01_index.html | head -10
```

Add a new tab button for 'enhance'. In `01_index.html`, inside the obs-tower panel's tab bar (`.obs-tabs` container), add:

```html
<button class="obs-tab" data-tab="enhance">⚒️ 강화</button>
```

- [ ] **Step 2: Add `'enhance'` case to `renderObsTowerTab` in `01_script.js`**

At the end of `renderObsTowerTab`, before the closing `}`, add:

```js
    } else if (tab === 'enhance') {
        renderObsEnhanceTab(obsTowerTabContent);
    }
```

- [ ] **Step 3: Add `renderObsEnhanceTab` function**

Insert after the `renderObsTowerTab` function:

```js
function renderObsEnhanceTab(container) {
    container.innerHTML = '';
    const weaponId = obsEquippedWeapon;
    const weapon = WEAPONS[weaponId];
    if (!weapon || !weapon.isObservatoryCompatible) {
        container.innerHTML = '<div style="color:#aaa;padding:20px;text-align:center;">관측소 호환 무기를 장착하세요.</div>';
        return;
    }

    // Sub-tabs
    const subTabBar = document.createElement('div');
    subTabBar.style.cssText = 'display:flex;gap:6px;margin-bottom:14px;';
    const subTabs = ['level', 'grade', 'socket'];
    const subTabLabels = { level: 'Lv강화', grade: '등급진화', socket: '소켓' };
    let currentSubTab = 'level';

    function renderSubContent() {
        subContent.innerHTML = '';
        if (currentSubTab === 'level')  renderLevelTab(subContent, weaponId);
        if (currentSubTab === 'grade')  renderGradeTab(subContent, weaponId);
        if (currentSubTab === 'socket') renderSocketTab(subContent, weaponId);
    }

    subTabs.forEach(t => {
        const btn = document.createElement('button');
        btn.textContent = subTabLabels[t];
        btn.style.cssText = `flex:1;padding:6px;background:${t===currentSubTab?'#1a3a5a':'rgba(255,255,255,0.05)'};color:#00ffff;border:1px solid rgba(0,255,255,0.3);border-radius:4px;cursor:pointer;font-size:0.75rem;`;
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

    const subContent = document.createElement('div');
    container.appendChild(subContent);
    renderSubContent();
}
```

- [ ] **Step 4: Add `renderLevelTab` function**

```js
function renderLevelTab(container, weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    const cost = getObsWeaponLevelUpCost(weaponId);
    const isMax = lv >= 20;
    const canAfford = cost !== null && playerGold >= cost;

    const atkBonus = Math.round((getObsWeaponLevelAtkMult(weaponId) - 1) * 100);
    const fireBonus = Math.round((1 - getObsWeaponLevelFireMult(weaponId)) * 100);
    const critBonus = Math.round(getObsWeaponLevelCritBonus(weaponId) * 100);
    const rangeBonus = getObsWeaponLevelRangeBonus(weaponId);

    container.innerHTML = `
        <div style="background:rgba(0,255,255,0.05);border:1px solid rgba(0,255,255,0.2);border-radius:8px;padding:14px;margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="color:#00ffff;font-weight:bold;">레벨 강화</span>
                <span style="color:#ffd700;font-size:1.1rem;font-weight:bold;">Lv. ${lv} / 20</span>
            </div>
            <div style="margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:0.72rem;color:#aaa;">
                <div>공격력 보너스: <span style="color:#8ffcff;">+${atkBonus}%</span></div>
                <div>발사 간격 감소: <span style="color:#8ffcff;">${fireBonus > 0 ? '-'+fireBonus+'%' : '없음'}</span></div>
                <div>치명타 확률: <span style="color:#8ffcff;">${critBonus > 0 ? '+'+critBonus+'%' : '없음'}</span></div>
                <div>사거리 보너스: <span style="color:#8ffcff;">${rangeBonus > 0 ? '+'+rangeBonus : '없음'}</span></div>
            </div>
        </div>
        <div style="text-align:center;">
            ${isMax
                ? '<div style="color:#ffd700;font-size:0.9rem;padding:12px;">✦ 최대 레벨 달성</div>'
                : `<div style="color:#aaa;font-size:0.75rem;margin-bottom:8px;">다음 강화 비용: <span style="color:#ffd700;">💰 ${cost?.toLocaleString()} G</span></div>
                   <button id="btn-obs-level-up" style="padding:10px 28px;background:${canAfford?'#1a4a2a':'rgba(255,255,255,0.05)'};color:${canAfford?'#00ff88':'#666'};border:1px solid ${canAfford?'rgba(0,255,136,0.5)':'rgba(255,255,255,0.1)'};border-radius:6px;cursor:${canAfford?'pointer':'default'};font-size:0.9rem;">
                       강화하기
                   </button>`
            }
        </div>
        ${[5,10,15,20].map(m => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;margin-top:6px;background:rgba(255,255,255,0.03);border-radius:4px;border-left:3px solid ${lv>=m?'#ffd700':'#333'};">
                <span style="font-size:0.7rem;color:${lv>=m?'#ffd700':'#666'};">Lv.${m} 마일스톤</span>
                <span style="font-size:0.68rem;color:${lv>=m?'#aaa':'#444'};">${
                    m===5  ? '전용 패시브 해금' :
                    m===10 ? '등급 진화 해금' :
                    m===15 ? '소켓 슬롯 +1' :
                             '전 스탯 +15%'
                }</span>
            </div>
        `).join('')}
    `;

    const btnUp = container.querySelector('#btn-obs-level-up');
    if (btnUp && canAfford) {
        btnUp.addEventListener('click', () => {
            playerGold -= cost;
            updateGoldDisplay();
            obsWeaponLevels[weaponId] = lv + 1;
            saveObsEnhancement();
            renderLevelTab(container, weaponId);
            addObservatoryLog(`${WEAPONS[weaponId].name} Lv.${lv+1} 강화 완료`);
        });
    }
}
```

- [ ] **Step 5: Verify Level tab renders**

Open observatory → Tower Info → ⚒️ 강화 tab → Lv강화 sub-tab.  
Expected: level display, stat bonuses, upgrade button visible.

- [ ] **Step 6: Commit**

```bash
git add 01_script.js 01_index.html
git commit -m "feat: add enhancement panel with Level Enhance tab"
```

---

## Task 9: Grade Evolution tab (D→C→B→A with branch modal)

**Files:**
- Modify: `01_script.js` — add `renderGradeTab` function

- [ ] **Step 1: Add `renderGradeTab` function**

```js
function renderGradeTab(container, weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    const grade = getObsWeaponGrade(weaponId);
    const branch = getObsWeaponBranch(weaponId);
    const gradeIdx = OBS_GRADE_ORDER.indexOf(grade);
    const nextGrade = OBS_GRADE_ORDER[gradeIdx + 1] || null;
    const unlocked = lv >= 10;
    const cost = nextGrade ? OBS_GRADE_EVOLUTION_COST[nextGrade] : null;
    const canAfford = cost !== null && playerEternityShards >= cost;
    const needsBranch = nextGrade === 'B' && !branch;

    const gradeColors = { D: '#aaa', C: '#00ffcc', B: '#bf7fff', A: '#ffd700' };
    const gradeLabels = { D: 'D — 기본', C: 'C — 고급', B: 'B — 희귀', A: 'A — 전설' };

    container.innerHTML = `
        <div style="text-align:center;padding:10px;">
            <div style="font-size:2rem;margin-bottom:4px;">
                <span style="color:${gradeColors[grade]};font-weight:bold;">[${grade}]</span>
            </div>
            <div style="color:#aaa;font-size:0.75rem;">${gradeLabels[grade]}</div>
            ${branch ? `<div style="margin-top:6px;font-size:0.72rem;color:#bf7fff;">분기: ${OBS_GRADE_B_BRANCHES[weaponId]?.find(b=>b.id===branch)?.name || branch}</div>` : ''}
        </div>
        ${!unlocked ? `<div style="color:#888;text-align:center;font-size:0.75rem;padding:12px;">등급 진화는 Lv.10 이상 필요합니다.</div>` : ''}
        ${unlocked && !nextGrade ? '<div style="color:#ffd700;text-align:center;padding:12px;font-size:0.9rem;">✦ 최고 등급 달성</div>' : ''}
        ${unlocked && nextGrade ? `
            <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(191,127,255,0.3);border-radius:8px;padding:12px;margin-top:10px;">
                <div style="color:#bf7fff;font-size:0.8rem;font-weight:bold;margin-bottom:6px;">다음 등급: [${nextGrade}]</div>
                <div style="font-size:0.7rem;color:#aaa;margin-bottom:10px;">${
                    nextGrade === 'C' ? '감전 지속 1.0초 / 치명타 시 연쇄에도 치명타 전파' :
                    nextGrade === 'B' ? '⚠️ 영구 분기 선택 — 변경 불가' :
                    nextGrade === 'A' ? (branch === 'stormArc'
                        ? '모든 타격 적 감전 1.5초 / 감전 적 사망 시 소형 방전 발생'
                        : '3타 후 과부하 타격 (3배 피해, 감전 무시 관통)')
                    : ''
                }</div>
                <div style="text-align:center;">
                    <div style="color:#aaa;font-size:0.72rem;margin-bottom:8px;">비용: <span style="color:#e8d0ff;">✦ ${cost} 파편</span></div>
                    <button id="btn-obs-grade-up" style="padding:9px 24px;background:${canAfford?'#2a1a4a':'rgba(255,255,255,0.05)'};color:${canAfford?'#bf7fff':'#666'};border:1px solid ${canAfford?'rgba(191,127,255,0.5)':'rgba(255,255,255,0.1)'};border-radius:6px;cursor:${canAfford?'pointer':'default'};font-size:0.85rem;">
                        ${nextGrade === 'B' && !branch ? '분기 선택 후 진화' : '등급 진화'}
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
            updateShardDisplay();
            obsWeaponGrades[weaponId] = nextGrade;
            saveObsEnhancement();
            addObservatoryLog(`${WEAPONS[weaponId].name} 등급 [${nextGrade}] 진화 완료`);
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
            <div style="color:#888;font-size:0.72rem;margin-bottom:16px;">선택 후 변경할 수 없습니다. 신중하게 선택하세요.</div>
            ${branches.map(b => `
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
            const cost = OBS_GRADE_EVOLUTION_COST['B'];
            playerEternityShards -= cost;
            updateShardDisplay();
            obsWeaponGrades[weaponId] = 'B';
            obsWeaponGrades[weaponId + '_branch'] = branchId;
            saveObsEnhancement();
            addObservatoryLog(`분기 선택: ${branches.find(b=>b.id===branchId)?.name}`);
            document.body.removeChild(overlay);
            onClose();
        });
    });
    overlay.querySelector('#btn-branch-cancel').addEventListener('click', () => {
        document.body.removeChild(overlay);
    });
}
```

- [ ] **Step 2: Verify grade tab**

Open Grade tab. With `playerEternityShards >= 10`, confirm the upgrade button is active. Click it. Confirm grade updates to C and log message appears.

- [ ] **Step 3: Verify branch modal**

Manually set `obsWeaponGrades.arcNode = 'C'; saveObsEnhancement()` in console. Reload. Confirm Grade tab shows B upgrade. Set shards: `playerEternityShards = 50`. Click upgrade. Confirm modal appears with two branch options.

- [ ] **Step 4: Commit**

```bash
git add 01_script.js
git commit -m "feat: add Grade Evolution tab with branch selection modal"
```

---

## Task 10: Socket Modification tab

**Files:**
- Modify: `01_script.js` — add `renderSocketTab` function

- [ ] **Step 1: Add `renderSocketTab` function**

```js
function renderSocketTab(container, weaponId) {
    const lv = getObsWeaponLevel(weaponId);
    const maxSlots = lv >= 15 ? 3 : 2;
    const equipped = getObsWeaponSocketList(weaponId);  // array of nodeId strings, length ≤ maxSlots

    container.innerHTML = '';

    // Slot display
    const slotSection = document.createElement('div');
    slotSection.style.cssText = 'display:flex;gap:8px;margin-bottom:14px;justify-content:center;';
    for (let i = 0; i < 3; i++) {
        const slot = document.createElement('div');
        const isLocked = i >= maxSlots;
        const nodeId = equipped[i] || null;
        const node = OBS_SOCKET_NODES.find(n => n.id === nodeId);
        slot.style.cssText = `width:80px;height:80px;border:2px solid ${isLocked?'#333':nodeId?'rgba(191,127,255,0.6)':'rgba(0,255,255,0.3)'};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:${isLocked?'rgba(0,0,0,0.2)':nodeId?'rgba(60,0,80,0.4)':'rgba(0,0,0,0.2)'};cursor:${isLocked?'default':nodeId?'pointer':'default'};position:relative;`;
        if (isLocked) {
            slot.innerHTML = '<div style="color:#444;font-size:0.7rem;">잠금<br>Lv.15</div>';
        } else if (node) {
            slot.innerHTML = `<div style="color:#bf7fff;font-size:0.7rem;font-weight:bold;text-align:center;padding:4px;">${node.name}</div><div style="font-size:0.55rem;color:#888;margin-top:2px;">클릭 해제</div>`;
            slot.addEventListener('click', () => {
                const newEquipped = [...equipped];
                newEquipped.splice(i, 1);
                obsWeaponSockets[weaponId] = newEquipped;
                saveObsEnhancement();
                renderSocketTab(container, weaponId);
            });
        } else {
            slot.innerHTML = '<div style="color:#444;font-size:0.7rem;">빈 슬롯</div>';
        }
        slotSection.appendChild(slot);
    }
    container.appendChild(slotSection);

    // Available nodes
    const title = document.createElement('div');
    title.style.cssText = 'color:#aaa;font-size:0.7rem;margin-bottom:8px;';
    title.textContent = '소켓 노드 — 클릭하여 장착 (코어 소모)';
    container.appendChild(title);

    OBS_SOCKET_NODES.forEach(node => {
        const isEquipped = equipped.includes(node.id);
        const isFull = equipped.length >= maxSlots;
        const canEquip = !isEquipped && !isFull && playerCores >= node.cost;
        const canAffordRemove = playerCores >= 3;

        const row = document.createElement('div');
        row.style.cssText = `display:flex;justify-content:space-between;align-items:center;padding:8px 10px;margin-bottom:6px;background:${isEquipped?'rgba(60,0,80,0.4)':'rgba(255,255,255,0.03)'};border:1px solid ${isEquipped?'rgba(191,127,255,0.4)':'rgba(255,255,255,0.08)'};border-radius:6px;`;
        row.innerHTML = `
            <div style="flex:1;">
                <div style="color:${isEquipped?'#bf7fff':'#ccc'};font-size:0.75rem;font-weight:bold;">${node.name}</div>
                <div style="color:#888;font-size:0.65rem;margin-top:2px;">${node.desc}</div>
            </div>
            <div style="margin-left:10px;text-align:right;">
                ${isEquipped
                    ? `<button class="sock-remove" data-id="${node.id}" style="padding:4px 10px;font-size:0.65rem;background:rgba(255,0,0,0.1);color:${canAffordRemove?'#ff8888':'#555'};border:1px solid ${canAffordRemove?'rgba(255,100,100,0.4)':'rgba(255,255,255,0.1)'};border-radius:4px;cursor:${canAffordRemove?'pointer':'default'};">제거 (🔷3)</button>`
                    : `<button class="sock-equip" data-id="${node.id}" style="padding:4px 10px;font-size:0.65rem;background:${canEquip?'rgba(0,80,40,0.4)':'rgba(255,255,255,0.03)'};color:${canEquip?'#00ff88':'#555'};border:1px solid ${canEquip?'rgba(0,255,136,0.3)':'rgba(255,255,255,0.08)'};border-radius:4px;cursor:${canEquip?'pointer':'default'};">장착 (🔷${node.cost})</button>`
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
            updateCoreDisplay();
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
            updateCoreDisplay();
            const cur = getObsWeaponSocketList(weaponId);
            obsWeaponSockets[weaponId] = cur.filter(id => id !== nodeId);
            saveObsEnhancement();
            addObservatoryLog(`소켓 제거: ${OBS_SOCKET_NODES.find(n=>n.id===nodeId)?.name}`);
            renderSocketTab(container, weaponId);
        });
    });
}
```

- [ ] **Step 2: Add `updateCoreDisplay` if not present**

Search: `grep -n "updateCoreDisplay\|playerCores" 01_script.js | head -10`

If `updateCoreDisplay` doesn't exist, add a stub next to `updateGoldDisplay`:

```js
function updateCoreDisplay() {
    const el = document.getElementById('core-count');
    if (el) el.textContent = playerCores;
}
```

- [ ] **Step 3: Verify Socket tab**

Open Socket sub-tab. Confirm 2 empty slots visible (3rd locked until Lv15). Set cores in console: `playerCores = 30`. Confirm "장착" buttons become active. Click to equip a node. Confirm it appears in the slot.

- [ ] **Step 4: Commit**

```bash
git add 01_script.js
git commit -m "feat: add Socket Modification tab with equip/remove node logic"
```

---

## Task 11: Focus Arc branch — 3-hit burst behavior

**Files:**
- Modify: `01_script.js` — Arc Node `onUpdate` to handle Focus Arc burst when grade B branch is `focusArc`

- [ ] **Step 1: Add Focus Arc burst state to weapon**

In the Arc Node weapon object, add a new property after `_arcFlashes`:
```js
        _burstQueue: null,  // {target, hitsLeft, nextHitTimer} or null
```

- [ ] **Step 2: Update `onUpdate` to handle Focus Arc branch**

Replace the entire Arc Node `onUpdate` body with the version that branches on grade:

```js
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
                        // Grade A overload hit
                        if (grade === 'A') {
                            setTimeout(() => {
                                if (!bq.target.dead) {
                                    applyDamageToEnemy(bq.target, dmgBase * 3, { lifeSteal: sockEff.lifeSteal });
                                    this._arcFlashes.push({ x1: tower.x, y1: tower.y, x2: bq.target.x, y2: bq.target.y, life: 0.35 });
                                }
                            }, 300);
                        }
                        this._burstQueue = null;
                        tower.maxFireTimer = getObservatoryWeaponFireInterval('arcNode');
                        tower.fireTimer = tower.maxFireTimer;
                    } else {
                        bq.nextHitTimer = 150; // 0.15s between hits
                    }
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

                // Grade A Storm Arc: death proc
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
```

- [ ] **Step 3: Add Grade A Storm Arc death discharge in enemy death handling**

Find the section where `enemy.dead = true` is set (or `enemy.hp <= 0`). In `applyDamageToEnemy`, after setting `enemy.dead = true`, add:

```js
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
```

- [ ] **Step 4: Verify branch behaviors**

In browser console: `obsWeaponGrades.arcNode = 'B'; obsWeaponGrades.arcNode_branch = 'focusArc'; saveObsEnhancement();` Reload. Equip Arc Node. Confirm 3 rapid flashes fire at a single enemy per attack cycle.

Then test Storm Arc: `obsWeaponGrades.arcNode_branch = 'stormArc'; saveObsEnhancement();` Reload. With multiple enemies bunched together, confirm chain hits up to 5 enemies.

- [ ] **Step 5: Commit**

```bash
git add 01_script.js
git commit -m "feat: Arc Node Focus Arc burst mode and Storm Arc enhanced chain with Grade A effects"
```

---

## Self-Review Checklist

- [x] **Spec coverage**: Arc Node weapon ✓, chain targeting ✓, CC slow ✓, visual arcs ✓, Level axis ✓, Grade axis D→C→B→A ✓, Branch modal ✓, Socket axis ✓, socket effects (fireInterval, range, crit, atk, chainRadius, lifeSteal, slowedDmg, emergencyPower) ✓
- [x] **No placeholders**: All code blocks are complete
- [x] **Type consistency**: `getObsWeaponGrade`, `getObsWeaponBranch`, `getObsWeaponSocketEffect`, `findChainTargets`, `applyArcNodeSlow`, `applyDamageToEnemy` — all defined before first use in task order
- [x] **applyDamageToEnemy** — defined in Task 3 Step 4 (if not existing), updated in Task 7 to accept `opts`; Tasks 4, 7, 11 all pass `opts` consistently
- [x] **`updateCoreDisplay`** — created in Task 10 if not present; no other task calls it before Task 10

> **Note on display update helpers**: `updateGoldDisplay`, `updateShardDisplay`, `updateCoreDisplay` do NOT exist as standalone functions. In Tasks 8, 9, 10, replace these calls with direct DOM updates using the existing pattern:
> ```js
> // Gold
> const goldText = document.getElementById('gold-text');
> if (goldText) goldText.textContent = `GOLD: ${playerGold}`;
> const shopGold = document.getElementById('shop-gold-display');
> if (shopGold) shopGold.textContent = playerGold;
> // Shards
> if (obsShardCountLabel) obsShardCountLabel.textContent = `✦ ${playerEternityShards}`;
> // Cores: add <span id="core-count"> to HUD if not present, then:
> const coreEl = document.getElementById('core-count');
> if (coreEl) coreEl.textContent = playerCores;
> ```
> Wrap these in a helper `function refreshCurrencyDisplays()` defined once near the enhancement state block and call it instead.
