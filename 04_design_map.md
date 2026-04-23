# 🗺️ Nodebuster: System Design Map (Master Documentation)

This document serves as the single source of truth for all major game systems in **Nodebuster: Special Walls Edition**. Use this to align development and prevent conflicting logic.

---

## 1. Core Game Loop & Win/Loss Conditions
- **Win Condition**: Defeat a set number of enemies per wave (default 10).
- **Loss Condition**: Accumulate **10 Aggressive Monsters** on the screen.
- **[CRITICAL] Passive Entities**: Boxes, Mineral Nodes, and Ticking Vaults are **NOT** counted toward the loss condition.

## 2. Entity Categories

### 👾 Aggressive Monsters (Enemies)
*Count toward Game Over limit. Active threats.*
- **T1/T2/T3/T4 Red**: Basic and Elite attackers.
- **Splitter/Blinker/Tanker**: Specialized combatants.
- **Bosses/Cores**: Wave 10 specific threats.
- **Golden Goblin**: High value, low spawn rate enemy.

### 📦 Passive Interactables
*Do NOT count toward Game Over. Provide rewards/effects.*
- **Static Special Box**: Randomly spawned at intervals (30s). Static location.
- **Mineral Node**: Only spawns in Mine Mode. Static location.
- **Ticking Vault**: High-risk, high-reward challenge entity.

---

## 3. Currency System

| Currency | Purpose | Source |
| :--- | :--- | :--- |
| **Gold** | Main progression. Shop items, weapon upgrades. | Kills, Boxes, Goblins. |
| **XP** | Player Level. Unlocks Skill Points (SP). | Kills, Orbs. |
| **SP** | Skill Tree upgrades. | Leveling up. |
| **Shards (Eternity)** | High-tier Shop, Boss items. | Bosses, Rare drops. |
| **Cores** | Facility development (Passive income). | Bosses, Special Events. |

---

## 4. Weapon Hierarchy
Players carry **one primary weapon** but can unlock and switch at the shop.

1.  **Bows**: Charging Bow -> Fast Bow -> **Dual Bow** (Endgame).
2.  **Blasters**: Auto Blaster -> Test Blaster -> **Pulse Repeater** (Automation).
3.  **Special**: Plasma Grenade (AoE), Tesla Arc (Chain), Meteor Strike (Tactical).
4.  **Skill-Based**: **Flick Revolver** (Precision/Click-to-kill).

---

## 5. Map & Navigation
- **Normal Mode**: Fixed 1100x800 arena.
- **Mine Mode**: Multi-layer progression (Lv 1~5) with unique backdrops and hazards.
- **Expansion**: Arena expands during the Wave 10 Boss fight using `MapBoundary`.

---

## 6. Skill Tree Navigation
- **Global**: HP, Spawn Rate, Wall Placement.
- **Walls**: Amplifier (Dmg), Refraction (Split), Sludge (Slow).
- **Weapon-Specific**: Deep branching for each weapon type.
- **Jewels**: Late-game stat boosters socketed into weapon ultimates.
