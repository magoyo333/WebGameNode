# 02_weapon_tool 확장 2주차 스프린트 기획서

**작성일:** 2026-04-21  
**목표:** 차원 무기 등록 지원 + 인게임 스킬트리와 동일한 형태의 노드 편집기 구현  
**범위:** `02_weapon_tool.html`, `03_weapon_balance.json`, 신규 `03_weapon_nodes.json`, `01_script.js` 데이터 외부화

---

## 배경 및 문제

### 현재 상태
- `02_weapon_tool.html`: Shop / Unlocks / Skills 3개 탭 기준의 밸런스 편집 툴
- `03_weapon_balance.json`: 상점 등록, 해금 조건, 스킬 메타 보관
- `01_script.js` 168번째 줄~: `SplitShot`, `BowSpeed`, `DualBow_*` 등 **스킬 노드 배열이 하드코딩**
- 차원 무기(`DIMENSION_CONFIG`: standard / void / neon)는 런타임 코드에만 존재, 툴에서 편집 불가
- `equippedDimensionWeapon`의 기본값이 `chargingBow`로 하드코딩 — 차원 전용 무기 개념 없음

### 해결 목표
1. 차원 무기를 `weapon tool`의 정식 관리 대상으로 편입
2. 스킬 노드를 JSON으로 외부화하여 툴에서 직접 보고 수정
3. "인게임 스킬트리처럼" 캔버스에서 노드 배치/연결을 확인하며 편집

---

## 1주차: 데이터 기반 + 차원 무기 등록

### Day 1–2 | 스킬 노드 JSON 외부화

**목표:** `01_script.js` 하드코딩 노드 배열 → `03_weapon_nodes.json`으로 분리

**작업 내용:**
- `01_script.js` 스킬 노드 배열 추출 후 아래 포맷으로 저장

```json
{
  "weapons": {
    "autoBlaster": {
      "nodes": [
        {
          "id": "SplitShot",
          "name": "분열 사격",
          "desc": "[Auto Blaster] 적 타격 시 총알이 2개로 갈라져 흩어집니다.",
          "icon": "💥",
          "x": 950, "y": 1500,
          "cost": 1,
          "maxLevel": 1,
          "req": "WeaponSocket",
          "nodeType": "branch"
        }
      ]
    },
    "chargingBow": { "nodes": [] },
    "dualBow":     { "nodes": [] }
  }
}
```

- `01_script.js`는 시작 시 `03_weapon_nodes.json`을 fetch하여 로드
- 기존 하드코딩 배열은 삭제하고 JSON 로드 결과로 대체

**완료 기준:**
- [ ] `03_weapon_nodes.json` 파일 생성, 기존 모든 노드 포함
- [ ] `01_script.js`가 JSON을 로드해 동일하게 동작함
- [ ] 인게임 스킬트리 정상 작동 확인

---

### Day 3–4 | `03_weapon_balance.json` 포맷 확장 + 차원 무기 필드 추가

**목표:** 기존 무기 엔트리에 `weaponType` 필드 추가, 차원 무기 신규 등록

**기존 무기 엔트리 변경:**
```json
{
  "autoBlaster": {
    "weaponType": "normal",
    "name": "Auto Blaster",
    ...
  }
}
```

**차원 무기 신규 필드:**
```json
{
  "voidRifle": {
    "weaponType": "dimension",
    "name": "보이드 라이플",
    "icon": "🜁",
    "currency": "gold",
    "basePrice": 250000,
    "maxLevel": 1,
    "dimension": {
      "dimensionOnly": true,
      "availableDimensions": ["void"],
      "equippedKey": "nodebuster_equipped_dimension"
    }
  }
}
```

**현재 DIMENSION_CONFIG 기준 등록 대상 차원 무기:**
| 차원 | 현재 기본 무기 | 차원 전용 무기 후보 |
|------|--------------|-----------------|
| standard | chargingBow | - |
| void | chargingBow | voidRifle (신규) |
| neon | chargingBow | neonBlaster (신규) |

**완료 기준:**
- [ ] 기존 모든 무기에 `weaponType: "normal"` 추가
- [ ] 차원 전용 무기 최소 1종 이상 JSON 등록

---

### Day 5 | `02_weapon_tool.html` — Weapons 탭 신설

**목표:** 기존 Shop/Unlocks/Skills 탭 외에 `Weapons` 탭 추가

**UI 구조:**
```
[Shop] [Unlocks] [Skills] [Weapons] [Skill Nodes]  ← 탭 바
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
좌측 무기 목록                우측 무기 상세 편집 패널
┌──────────────────┐         ┌─────────────────────┐
│ [전체] [일반] [차원] │         │ id: autoBlaster      │
│                  │         │ name: Auto Blaster   │
│ 🔫 Auto Blaster  │         │ weaponType: [normal▼]│
│ 🏹 Charging Bow  │         │ icon: 🔫              │
│ ✨ [차원] Void R │         │ basePrice: 50000     │
│                  │         │ ...                  │
│ [+ 무기 추가]    │         │ [차원 전용 필드 펼치기]│
└──────────────────┘         │ dimensionOnly: ✓     │
                              │ availableDimensions  │
                              │ [저장] [삭제] [복제] │
                              └─────────────────────┘
```

**차원 무기 배지:** 목록에서 `[차원]` 주황색 배지 표시  
**weaponType 셀렉트:** `normal` / `dimension` 선택 시 차원 전용 필드 블록 토글

**완료 기준:**
- [ ] Weapons 탭 추가 및 무기 목록 렌더링
- [ ] 필터(전체/일반/차원) 동작
- [ ] 차원 무기 배지 표시
- [ ] 차원 전용 필드 조건부 표시
- [ ] 저장 시 `03_weapon_balance.json` 갱신

---

## 2주차: 스킬 노드 편집기

### Day 6–7 | `Skill Nodes` 탭 — 캔버스 뷰어

**목표:** 선택한 무기의 스킬 노드를 인게임과 동일한 좌표 체계로 캔버스에 렌더링

**UI 구조:**
```
[Skill Nodes 탭]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
좌측 무기 선택      중앙 노드 캔버스           우측 속성 패널
┌──────────┐     ┌───────────────────┐     ┌──────────────┐
│ autoBlst │     │  [격자 배경]       │     │ 노드 선택 시  │
│ chrgBow  │     │   ○─────●         │     │ id:           │
│>dualBow  │     │   │     │         │     │ name:         │
│ voidRfl  │     │   ●─────○         │     │ desc:         │
└──────────┘     │   (드래그 가능)    │     │ icon:         │
                  │ [+노드] [저장]    │     │ cost:         │
                  └───────────────────┘     │ maxLevel:     │
                                             │ req:          │
                                             │ nodeType:     │
                                             │ [적용]        │
                                             └──────────────┘
```

**구현 방식:** HTML Canvas (SVG 아님)
- 노드: 원형, 아이콘+이름 텍스트 오버레이
- 연결선: 선행 노드 → 후행 노드 직선 (화살표 끝)
- 인게임 좌표(`x`, `y`) 그대로 사용, 뷰포트 오프셋/줌 추가
- 노드 클릭 → 우측 패널 활성화
- 캔버스 드래그 → 뷰포트 이동
- 마우스 휠 → 줌 인/아웃

**완료 기준:**
- [ ] `03_weapon_nodes.json` 로드 후 무기 선택 시 노드 캔버스 렌더링
- [ ] 연결선(req 기준) 표시
- [ ] 노드 클릭 → 우측 속성 패널 로딩
- [ ] 드래그 뷰포트 이동 / 휠 줌 동작

---

### Day 8 | 노드 속성 편집 + 좌표 드래그 수정

**목표:** 우측 패널에서 노드 속성 수정, 캔버스에서 드래그로 좌표 변경

**편집 가능 항목:**
| 필드 | 입력 타입 |
|------|---------|
| id | text (중복 검사) |
| name | text |
| desc | textarea |
| icon | text (이모지) |
| x, y | number (캔버스 드래그 연동) |
| cost | number |
| maxLevel | number |
| req | text (자동완성: 현 무기 노드 id 목록) |
| nodeType | select: default / branch / ultimate / socket / passive |

**캔버스 드래그:** 노드를 드래그하면 `x`, `y` 값 실시간 업데이트, 패널에도 반영

**완료 기준:**
- [ ] 우측 패널 모든 필드 편집 후 `[적용]` 클릭 시 캔버스 즉시 반영
- [ ] 캔버스에서 노드 드래그 시 `x`, `y` 값 동기화
- [ ] 중복 id 입력 시 인라인 오류 표시

---

### Day 9 | 노드 추가/삭제 + 연결 편집

**목표:** 새 노드 생성, 노드 삭제, req 연결 추가/제거

**노드 추가:**
- 상단 `[+ 노드]` 클릭 → 캔버스 중앙에 빈 노드 생성
- id 자동 생성: `{weaponId}_Node_{n}`
- 즉시 우측 패널에서 편집 가능

**노드 삭제:**
- 노드 선택 후 `[삭제]` 클릭
- 해당 노드를 `req`로 참조하는 다른 노드가 있으면 경고 모달
- 확인 시 해당 참조도 함께 제거

**연결 편집:**
- 우측 패널의 `req` 필드에서 직접 입력 (자동완성)
- 또는 캔버스에서 노드 위에서 우클릭 → "연결 추가" → 다른 노드 클릭

**완료 기준:**
- [ ] 노드 추가/삭제 동작
- [ ] 삭제 시 참조 노드 경고 및 정리
- [ ] 연결 추가/제거 후 캔버스 즉시 반영

---

### Day 10 | 검증 + 저장/내보내기 + 통합 테스트

**목표:** 저장 시 검증, JSON 파일 업데이트, 인게임 반영 확인

**저장 검증 규칙:**
- [ ] 노드 id 중복 금지 (같은 무기 내)
- [ ] 존재하지 않는 `req` 참조 금지
- [ ] 순환 참조 금지 (DFS 탐지)
- [ ] `socket` 타입 노드는 무기당 1개 이하
- [ ] 노드 좌표가 캔버스 범위(0~2000×0~2500) 크게 초과 시 경고

**저장 방식:**
1. 툴 내 `[저장]` 클릭 → 브라우저 `localStorage`에 임시 저장
2. `[내보내기]` 클릭 → `03_weapon_nodes.json` 다운로드
3. 파일 교체 후 `01_script.js` 자동 로드 → 인게임 반영

**통합 테스트 체크리스트:**
- [ ] 툴에서 노드 수정 → 내보내기 → 인게임 스킬트리 반영 확인
- [ ] 차원 무기 등록 → 인게임 차원 맵에서 무기 선택 가능 확인
- [ ] 노드 삭제 후 저장 → 인게임에서 해당 노드 미표시 확인
- [ ] 검증 오류 시 저장 차단 확인

---

## 마일스톤 요약

| 일차 | 작업 | 산출물 |
|------|------|--------|
| Day 1–2 | 스킬 노드 JSON 외부화 | `03_weapon_nodes.json` |
| Day 3–4 | weapon_balance 포맷 확장 + 차원 무기 등록 | `03_weapon_balance.json` 업데이트 |
| Day 5 | Weapons 탭 신설 | `02_weapon_tool.html` 업데이트 |
| Day 6–7 | Skill Nodes 탭 + 캔버스 뷰어 | `02_weapon_tool.html` 업데이트 |
| Day 8 | 속성 편집 + 좌표 드래그 | `02_weapon_tool.html` 업데이트 |
| Day 9 | 노드 추가/삭제 + 연결 편집 | `02_weapon_tool.html` 업데이트 |
| Day 10 | 검증 + 저장/내보내기 + 통합 테스트 | 전체 검증 |

---

## 기술 결정 사항

| 항목 | 결정 | 이유 |
|------|------|------|
| 노드 렌더링 | HTML Canvas | 인게임 캔버스와 동일 방식, 줌/드래그 구현 용이 |
| 데이터 포맷 | JSON (별도 파일) | 코드-데이터 분리, 툴 독립 편집 가능 |
| 저장 방식 | 내보내기(다운로드) | 브라우저 환경 한계, 파일 시스템 직접 쓰기 불가 |
| 차원 무기 구분 | `weaponType: "dimension"` | 기존 포맷 최소 변경 |
| 인게임 반영 | JSON fetch on load | 하드코딩 배열 제거, 데이터 단일 출처 유지 |

---

## 제외 범위

- 전투 밸런스 수치 리워크
- 차원 모드 전투 규칙 개편
- 실시간 핫리로드
- 모바일 UI
- 노드 자동 정렬 알고리즘 (Day 10 이후 별도 작업)
