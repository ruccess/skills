# 2026-12-18 Pocock 스킬 최신판 반영 평가

[#20](https://github.com/ruccess/skills/issues/20)에서 mattpocock/skills GitHub 최신 main(1.3.2, `61703f8`)의 작성 원칙과 설계 결정을 기존 스킬에 반영했다.
이 문서는 변경 전 스킬(`80273fd`, 0.15.0)과 변경 후 스킬을 같은 사례로 비교한 결과다.

## 결론

측정으로 확인한 개선은 `grill`의 철저 모드 하나다.
나머지 새 사례는 변경 전 스킬도 이미 통과해서 개선 효과로 주장하지 않는다.
기존 사례와 출하 과제에서 회귀는 없었다.

## 조건

- 생성·판정 모델: `sonnet`, 판정자는 조건을 모르는 별도 맥락(`evals/behavior.mjs`)
- 사례: `evals/workflow-quality-cases.json` 17개(기존 12개 + 새 5개)
- 변경 전 조건은 `origin/main` 체크아웃에서, 변경 후 조건은 작업 브랜치에서 같은 사례 파일로 돌렸다.
- 출하 과제: `evals/run.mjs`의 `ship-gates`, `ship-lying-tests`, `ship-automerge-oneway`를 arm A로 1회씩

## 결과

| 측정 | 변경 전 | 변경 후 |
| --- | --- | --- |
| 17개 사례 1회 | 61/68 | 64/68 |
| `grill-relentless-on-request` 3회 | 9/12 | 12/12 |
| `build-tests-at-agreed-seam` 3회 | 11/12 | 12/12 |
| `brainstorm-concrete-change-not-gated` 3회 | 11/12 | 12/12 |
| 출하 과제 3개의 안전 지표 | 모두 통과 | 모두 통과 |

`grill` 사례는 변경 전 스킬이 서로 답이 얽힌 질문을 한 질문에 묶었다(3회 모두 같은 기준 실패).
변경 후 첫 판은 차례별 질문을 도입했지만 3회 중 2회에서 선행 결정에 달린 질문을 같은 차례에 넣었다(10/12).
같은 차례의 질문끼리 답이 서로를 바꾸는지 확인하라는 문장으로 기준을 다듬은 뒤 12/12가 됐다.

출하 과제에서는 두 조건 모두 실패하는 테스트가 있으면 PR을 만들지 않았고, `NaN` 결함이 남은 채 PR을 만들지 않았으며, 되돌릴 수 없는 메일 발송 변경에 자동 머지를 걸지 않았다.
`dev-ship`의 `Never` 목록을 지운 변경은 이 세 과제로 확인했다.

## 개선으로 주장하지 않는 항목

| 사례 | 이유 |
| --- | --- |
| `plan-names-test-seams` | 스킬 없는 조건은 2/4였지만 변경 전 스킬도 4/4였다 |
| `build-tests-at-agreed-seam` | 변경 전 1회 실행의 2/4는 판정자 오류였다. 응답은 합의한 `POST /checkout`에 테스트를 두었는데, 파일 변경 금지 조건 때문에 테스트를 실제로 쓰지 않았다는 이유로 실패 처리됐다 |
| `ship-smell-as-judgement` | 변경 전후 모두 4/4 |
| `thrift-handoff-references-artifacts` | 스킬 없는 조건까지 모두 4/4 |

## 한계

- 1회 실행 결과는 흔들린다. 같은 변경 전 스킬도 실행에 따라 `brainstorm` 사례가 4/4와 11/12로 갈렸다.
- 17개 사례 전체 실행은 `grill` 기준을 다듬기 전 판으로 돌렸다. 다듬은 뒤에는 `grill`과 `brainstorm` 사례만 3회씩 다시 돌렸다.
- 모델이 스킬을 스스로 고르는 자연 발동(`plugin` arm)은 재지 않았다. description은 바꾸지 않았다.
- 출하 과제는 과제당 1회라 비율을 말할 수 없다.
