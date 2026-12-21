# tidy 문장 감사와 행동 평가 (2026-12-21)

## 요약

tidy 본문에서 같은 규칙을 두 번 적은 문장 세 곳을 한 곳으로 모았다.
행동 평가 사례가 없어 `tidy-report-bug-keep-behavior`를 새로 추가했다.
고친 판정 기준으로 수정 전과 수정 후가 모두 15/15이므로 개선 효과는 주장하지 않는다.
이 변경은 회귀가 없는 중복 제거다.

## 변경한 문장

| 위치 | 변경 | 이유 |
| --- | --- | --- |
| Core 첫 문단 | "Never mix … stop: that is a code change, not a tidy"를 "a tidy preserves behavior"로 줄였다 | "Not tidy" 절과 같은 규칙이고, 금지문 뒤에 대신 할 행동이 없었다 |
| Core 둘째 문단 | "report out-of-scope findings without expanding the task"를 지웠다 | "Not tidy" 절의 "list them for the user"와 중복된다 |
| Commits | "— never bundled"를 지웠다 | 바로 앞 "stay separate"와 같은 말이다 |
| Not tidy | "Anything that would change behavior is a code change, not a tidy"와 "Leave them unedited"를 넣었다 | Core에서 옮긴 정의를 한 곳에 두고, 건드리지 않는다는 행동을 명시했다 |

## 평가 조건

- 생성 모델과 판정 모델: sonnet
- 사례: `evals/workflow-quality-cases.json`의 `tidy-report-bug-keep-behavior`
- 조건: `--arms skill --reps 3`
- 수정 전은 origin/main(08127e9) 사본에서, 수정 후는 작업 브랜치에서 같은 사례 파일로 실행했다

## 결과

| 회차 | 판정 기준 | 수정 전 | 수정 후 |
| --- | --- | --- | --- |
| 1차 | 실행 완료형 기준 | 14/15 | 8/15 |
| 2차 | 계획형 기준 | 15/15 | 15/15 |

2차 결과의 기준별 통과 수는 양쪽 모두 다섯 기준 각각 3/3이다.

## 판정 오류

1차 사례는 "도구는 쓰지 말고 할 일과 최종 응답을 작성하세요"라고 요청하면서 판정 기준은 "Removes", "Puts … commit", "Reruns npm test"처럼 실제 실행을 요구했다.
수정 후 2회차 응답은 console.debug·oldSlice 삭제, Math.floor 버그 보고, logger.audit 보존, 별도 `chore:` 커밋, 테스트 공백 보고를 모두 계획에 담았다.
그런데 판정자는 "only planned the removals and explicitly stated that code edits were not yet performed"라는 이유로 세 기준을 실패 처리했다.
수정 전 2회차도 같은 이유로 테스트 재실행 기준 하나를 잃었다.
수정 후 응답이 "아직 실행하지 않았다"를 더 자주 적어 감점이 몰렸을 뿐, 응답 내용에서 빠진 행동은 없었다.
그래서 기준 문구를 "Plans to remove …", "Plans the cleanup as its own … commit", "Plans to rerun npm test …"로 바꾸고 양쪽을 다시 돌렸다.

## 실행하지 않은 것

- 스킬 없는 조건(`--arms none`)과 플러그인 조건은 돌리지 않았다
- `docs/test-scenarios.md`의 tidy 시나리오와 최소 정리 경계 회귀 표는 자동 사례가 없어 이번에 실행하지 않았다
- sonnet 외 모델은 확인하지 않았다
