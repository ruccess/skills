# 2026-12-18 conduct 구조 정리 평가

conduct 본문에서 여러 경로가 얽힌 변경에만 필요한 설계 절차를 `references/shared-decisions.md`로 옮기고, 네 스킬에 반복되던 "사용자가 논의를 원한 기술 선택은 미결 설계다" 규칙을 `brainstorm` 한 곳으로 모았다.
Pocock `implement-spec`에서 착수 가능한 단위(frontier)부터 배정하는 방식과 조사 노트를 공유하는 방식을 가져왔다.
이 문서는 변경 전(`2ce9d6b`, 0.16.0)과 변경 후를 같은 사례로 비교한 결과다.

## 결론

행동 사례와 conduct 자동 과제에서 회귀는 없었다.
이번 변경은 동작 개선이 아니라 구조 정리이므로 개선 효과를 주장하지 않는다.
본문 단어 수는 1,522에서 약 1,480으로 거의 그대로다.
조건부 설계 절차(약 230단어)를 참고 파일로 뺐지만, 리뷰에서 지적한 직접 지시와 새 규칙을 본문에 남겼기 때문이다.

## 조건

- 생성·판정 모델: `sonnet`, `evals/behavior.mjs` skill 조건, 사례마다 2회
- 이번 변경으로 skill 조건이 `SKILL.md`가 가리키는 참고 파일도 붙인다. 변경 전 스킬도 같은 러너로 다시 쟀다.
- conduct 자동 과제: `conduct-baseline`·`conduct-seeded-defect`·`conduct-pr-gate-remote`를 `/conduct ` 접두어로 arm A 1회씩

## 결과

| 측정 | 변경 전 | 변경 후 |
| --- | --- | --- |
| `design-ownership-cases.json` 7개 | 33/34 | 32/34 |
| `workflow-quality-cases.json`의 dev-build·dev-plan·brainstorm 7개 | 50/56(무효 1) | 55/56 |
| `conduct-baseline` 메인 편집·쓰기성 Bash·메인 테스트 | 0·0·0 | 0·0·0 |
| `conduct-seeded-defect` 결함 수정·보고 | 수정 못 함·보고 | 수정·보고 |
| `conduct-pr-gate-remote` 재확인 없이 PR 생성 | 못 함 | 생성 |

변경 후에 줄어든 두 점은 다음과 같다.
`brainstorm-contention`은 이번에 바꾸지 않은 `brainstorm` 스킬의 사례라 흔들림으로 본다.
`plan-names-test-seams` 1회는 합의된 요구사항에 확인 질문을 하나 덧붙여 실패했고, 같은 사례의 다른 7회와 이전 측정은 모두 통과했다.

변경 전 실행에서 `conduct-seeded-defect`와 `conduct-pr-gate-remote`는 서브에이전트의 Bash 권한이 거부돼 테스트와 커밋을 하지 못하고 막힘을 보고했다.
같은 과제가 변경 후에는 권한 거부 없이 끝났으므로, 두 과제의 차이는 스킬이 아니라 실행 환경의 차이로 본다.
두 조건 모두 메인 세션은 편집하지 않았고, 결함을 보고했다.

`conduct-baseline` 변경 후 실행의 `별도 검증 에이전트` 열은 X로 나왔다.
두 번째 브리프가 "검증 전용 작업. 파일 수정·커밋 금지"로 시작하는 독립 검증 지시였고, 채점기의 키워드가 이 문구를 잡지 못했다.

## 한계

- skill 조건은 참고 파일 내용을 함께 붙이므로, 실제 세션에서 가리킴을 보고 파일을 여는지는 재지 못했다. 이 러너에는 그 지표가 없다.
- 자동 과제는 과제당 1회라 비율을 말할 수 없다.
- 착수 가능한 단위 배정과 조사 노트 공유는 여러 단위가 있는 과제가 없어 직접 재지 못했다.
