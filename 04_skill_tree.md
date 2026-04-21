# 🌳 Nodebuster Skill Tree Documentation (스킬 트리 가이드)

이 문서는 게임 내 모든 스킬의 정보와 업그레이드 경로를 정리한 가이드입니다. 이 파일을 수정하여 기획안을 작성하거나, 실제 `index.html`의 데이터를 관리하는 용도로 활용하세요.

---

## 🛠️ 용어 정리
- **ID**: 시스템 내부 식별자
- **SP (Skill Points)**: 레벨업 시 소모되는 포인트
- **Prerequisite (선행)**: 해당 스킬을 배우기 위해 먼저 습득해야 하는 스킬이나 조건
- **Max Level**: 업그레이드 가능한 최대 수치

---

## 🌐 글로벌 공통 스킬 (Global Skills)
전체적인 게임 안정성, 경제, 유틸리티를 담당하는 스킬군입니다.

### 🛡️ 전투 보조
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **HEALTH BOOST** | `HPUp` | 5 | 1 | - | 허용 최대 적(HP) 상한선을 증가 (+3/lv) |
| **공격력 강화** | `BulletAP` | 4 | 2 | - | 탄환의 기본 공격력 증가 |
| **승리 조건 완화** | `WinCondReduction` | 5 | 2 | - | 웨이브 클리어에 필요한 처치 수 감소 |
| **스폰 간격 조절** | `SpawnInterval` | 20 | 2 | - | 몬스터 스폰 간격 +0.1초 증가 |

### 💰 경제 및 파밍
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **행운의 채굴 I** | `LuckyMining1` | 20 | 1 | - | 골드 +1개 추가 드롭 확률 +1%/lv |
| **행운의 채굴 II** | `LuckyMining2` | 20 | 2 | Mining I (10lv) | 골드 +1개 추가 드롭 확률 +2%/lv |
| **학자의 행운 I** | `ScholarLuck1` | 20 | 1 | - | 경험치 조각 +1개 추가 드롭 확률 +1%/lv |
| **학자의 행운 II** | `ScholarLuck2` | 20 | 2 | Scholar I (10lv) | 경험치 조각 +1개 추가 드롭 확률 +2%/lv |
| **황금 고블린 추적** | `GoblinHunt` | 10 | 2 | Mining I (5lv) | 황금 고블린 출현 확률/스폰율 증가 (+3%/lv) |
| **시간 조각의 행운** | `TimePieceLuck` | 10 | 2 | GoblinHunt (3lv) | 광산 시간 조각(시계) 드롭 확률 +1%/lv |

### 🧱 방벽 시스템 (Wall System)
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **방벽 설치** | `PlaceWall` | 1 | 2 | - | '5' 키로 방어벽 설치 가능 |
| **반사 방벽** | `BounceWall` | 1 | 3 | PlaceWall | 방어벽 충돌 시 탄환 반사 |
| **증폭 방벽** | `AmpWall` | 1 | 3 | BounceWall | 통과하는 탄환의 속도/데미지 강화 (키: 5) |
| **굴절 방벽** | `RefractWall` | 1 | 4 | BounceWall | 탄환 반사 시 2발로 분열 (키: 6) |
| **가속 반사** | `AccelRicochet` | 5 | 3 | BounceWall | 반사될 때마다 탄속 가속 (+5%/lv) |
| **슬러지 방벽** | `SludgeWall` | 1 | 3 | BounceWall | 통과하는 적의 이동 속도 감소 (키: 7) |

---

## 🔫 무기 전용 스킬 (Weapon Specific)

### 🤖 오토 블래스터 (Auto Blaster)
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **분열 사격** | `SplitShot` | 1 | 1 | - | 적중 시 총알이 2개로 갈라짐 |
| **고속 연사 I** | `AttackSpeed1` | 1 | 1 | SplitShot | 발사 쿨다운 크게 감소 |
| **고속 연사 II** | `AttackSpeed2` | 1 | 2 | AttackSpeed1 | 발사 쿨다운 더욱 단축 |
| **트윈 샷** | `MultiShot1` | 1 | 2 | AttackSpeed1 | 2발 동시 발사 |

### 🏹 차징 보우 (Charging Bow)
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **PROJECTILE SPEED** | `BowSpeed` | 5 | 1 | - | 탄속 상시 증가 |
| **QUICK CHARGE** | `BowCharge` | 5 | 1 | BowSpeed | 풀차지 소요 시간 감소 |
| **더블 샷** | `BowDoubleShot` | 1 | 1 | BowCharge | 연속 2발 발사 |

### 🌓 듀얼 보우 (Dual Bow)
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **추가 탄창** | `DualAmmoUp` | 3 | 20 | - | 최대 탄창 개수 +1 증가 |
| **예측 사격** | `DualBounceAim` | 10 | 15 | AmmoUp | 예측 궤적 확장 및 벽 반사 1회 추가 |
| **화살 속도** | `DualProjSpeed` | 3 | 15 | - | 비행 속도 증가 |
| **신속 충전** | `DualChargeSpeed` | 3 | 30 | - | 게이지 충전 속도 증가 |
| **궁극기: 심판** | `DualUltimate` | 1 | 100 | ProjSpeed | 즉시 최대 위력 탄환 발사 |

### ⚡ 펄스 리피터 (Pulse Repeater)
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **펄스 자동화** | `PulseAutomation` | 1 | 25 | - | 자동 조준 및 사격 활성화 |
| **펄스 오버드라이브** | `PulseOverdrive` | 1 | 50 | Automation | 마우스 오버 시 사속 5배 증가 (궁극기) |

### 🧨 플라즈마 유탄 (Plasma Grenade)
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **폭발 반경** | `PlasmaRadius` | 3 | 20 | - | 폭발 범위 15% 증가 |
| **신속 장전** | `PlasmaFireRate` | 3 | 30 | Radius | 재장전 시간 15% 감소 |
| **궁극기: 클러스터** | `PlasmaCluster` | 1 | 100 | FireRate | 폭발 시 3개 소형 유탄 분열 |

### 🌩️ 테슬라 아크 (Tesla Arc)
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **연쇄 전이** | `TeslaBounces` | 3 | 20 | - | 체인 라이트닝 +2회 반사 증가 |
| **전이 범위** | `TeslaRange` | 3 | 30 | Bounces | 전이 범위 20% 증가 |
| **궁극기: 노바** | `TeslaNova` | 1 | 100 | Range | 명중 시 전방위 방전 |

### ☄️ 메테오 스트라이크 (Meteor Strike)
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **포물선 궤도** | `MeteorArc` | 1 | 20 | - | 예측선 및 포물선 궤도 활성화 |
| **폭발 반경** | `MeteorRadius` | 3 | 30 | Arc | 폭발 범위 확장 |
| **충격 강화** | `MeteorDamage` | 3 | 40 | Radius | 폭발 데미지 30% 증가 |
| **궁극기: 샤워** | `MeteorShower` | 1 | 100 | Damage | 추가 소형 운석 낙하 |

### 🔫 플릭 리볼버 (Flick Revolver)
| 이름 | ID | 최대 레벨 | 비용 | 선행 조건 | 효과 설명 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **신속 장전** | `FlickReload` | 3 | 20 | - | 장전 속도 20% 단축 |
| **고화력 탄환** | `FlickDamage` | 3 | 30 | FlickReload | 데미지 25% 증가 |
| **대용량 탄창** | `FlickAmmo` | 40 | 4 | Damage | 최대 장탄수 +2 증가 |

---

## 💎 쥬얼 소켓 (Jewel Sockets)
각 무기 트리의 최종 단계나 특정 지점에 위치하며, 보석을 장착해 추가 스탯을 얻습니다.

| 대상 무기 | ID | 선행 조건 |
| :--- | :--- | :--- |
| **Charging Bow** | `socket-chargingBow` | DoubleShot |
| **Auto Blaster** | `socket-autoBlaster` | MultiShot1 |
| **Dual Bow** | `socket-dualBow` | DualUltimate |
| **Test Blaster** | `socket-testBlaster` | Ultimate1 |
| **Plasma Grenade** | `socket-plasmaGrenade` | PlasmaCluster |
| **Tesla Arc** | `socket-teslaArc` | TeslaNova |
| **Meteor Strike** | `socket-meteorStrike` | MeteorShower |
| **Flick Revolver** | `socket-flickRevolver` | FlickAmmo |
