# Design

## 문제

ECC 같은 범용 하네스는 수백 개의 에이전트, 스킬, 규칙을 한 번에 제공합니다. 하지만 좋은 하네스의 가치는 대부분 **프로젝트 고유의 지식**에서 나옵니다. 도메인 불변식, 계층 규칙, 금지 명령, 배포 절차, 반복 작업 같은 것들이고, 범용 묶음에는 이런 내용이 없습니다. 또 항상 로드되는 컨텍스트가 커질수록 에이전트 성능은 떨어집니다.

harness-generator는 **프로젝트를 인터뷰해서 그 프로젝트에 필요한 만큼만** 하네스를 만듭니다.

## 아키텍처

```
┌──────────── 사용자의 Claude Code / Codex (구독 로그인 그대로) ────────────┐
│  plugin/skills/new      인터뷰 → 판단 → .harness/spec.yaml 작성           │
│  plugin/skills/update   변경 반영         plugin/skills/doctor  진단       │
└───────────────┬───────────────────────────────────────────────────────────┘
                │ node plugin/engine/harnessgen.mjs <detect|validate|generate|doctor>
┌───────────────▼─────────────────── engine (결정론적, LLM 없음) ───────────┐
│ spec.yaml ─zod─▶ HarnessSpec ─plan()─▶ HarnessIR ─render()─▶ FileMap      │
│                     ▲ catalog (rules/skills/agents/hooks/mcp)   │         │
│                                                  claude ┤ codex ┤ ci ┤ shared
│                                         apply(): manifest 해시 기반 안전 쓰기│
└───────────────────────────────────────────────────────────────────────────┘
```

### 핵심 결정

| 결정 | 이유 |
| --- | --- |
| **LLM은 사용자가 이미 쓰는 에이전트 안에서 실행** (플러그인) | Anthropic은 제3자 제품이 claude.ai 로그인이나 구독 사용량을 제공하는 것을 사전 승인 없이 허용하지 않음. 플러그인 방식이면 사용자의 구독을 그대로 쓰면서 정책 문제가 없고, 별도 API 키도 필요 없음 |
| **LLM과 엔진 분리** | LLM은 인터뷰, 판단, 프로젝트 고유 문장 작성을 맡음. 파일 형식, 검증, 병합은 코드가 맡음. 결과가 재현 가능하고 테스트할 수 있으며, 도구 형식이 바뀌면 렌더러만 고치면 됨 |
| **spec → IR → renderer** | 스펙은 도구 중립적인 추상 개념(capability `read/edit/bash/web`, tier `fast/balanced/deep`, invocation `auto/manual`, autonomy 3단계)만 씀. 렌더러가 각 도구의 실제 어휘로 번역함 |
| **카탈로그 + 커스텀** | 범용 관행은 카탈로그에서 참조함(프로젝트 명령어와 브랜치 이름이 끼워 넣어짐). LLM은 프로젝트 고유 내용만 작성함 |
| **매니페스트 기반 안전 쓰기** | 생성한 파일의 해시를 기록해 두고, 사용자가 수정한 파일은 덮어쓰지 않음. 새 버전은 `*.harness-new`로 옆에 저장하고, 더 이상 생성되지 않는 파일은 수정되지 않은 경우에만 삭제함 |
| **훅 = Node 스크립트 하나를 두 도구가 공유** | Node는 두 도구의 공통 런타임이라 크로스플랫폼으로 동작함. 설정 값은 `config.json`에서 읽고, 스크립트 자체는 단위 테스트함 |
| **엔진을 단일 파일로 번들해 플러그인에 동봉** | 플러그인만 설치하면 바로 동작함. npm 배포 후에는 `npx harness-gen`도 지원함 |

### 도구별 매핑

| 스펙 개념 | Claude Code | Codex |
| --- | --- | --- |
| 지침 | `CLAUDE.md` (규칙은 목록만 링크 + `@.harness/notes.md`) | `AGENTS.md` (규칙 본문 인라인, 32 KiB 검사) |
| rules (+paths) | `.claude/rules/<id>.md` (`paths:` frontmatter) | `AGENTS.md`의 "Applies when…" 섹션 |
| skills auto/manual | `.claude/skills/*/SKILL.md`, manual이면 `disable-model-invocation` | `.agents/skills/*/SKILL.md`, manual이면 `agents/openai.yaml`의 `allow_implicit_invocation: false` |
| agents capability/tier | `.claude/agents/*.md`: `tools`, `model: haiku/sonnet/opus` | `.codex/agents/*.toml`: `model_reasoning_effort`, 권한 범위는 지시문으로 명시 |
| autonomy | `permissions.defaultMode` + allow/ask/deny | `approval_policy` + `sandbox_mode` |
| 명령 허용/금지 | `Bash(cmd *)` 규칙 | `.codex/rules/harness.rules`의 `prefix_rule` |
| hooks | `.claude/settings.json` `hooks` (`$CLAUDE_PROJECT_DIR`) | `.codex/hooks.json` (`git rev-parse` 기준 경로) |
| MCP | `.mcp.json` | `.codex/config.toml`의 `[mcp_servers.*]` |
| deploy/CI | `deploy` 스킬 + `deployment` 규칙 + `.github/workflows/harness-ci.yml` | 동일 |

### 알려진 한계 (MVP)

- Codex는 파일 편집 훅(apply_patch)에 대한 매처를 확인하지 못해서, `protect-paths`와 `format-on-edit`는 Claude 전용입니다. Codex 쪽은 sandbox와 rules로 보완합니다.
- Codex `rules`는 공식적으로 실험 기능이고, 프로젝트 설정은 신뢰된 프로젝트에서만 로드됩니다.
- 사용자 정의 훅 스크립트는 지원하지 않습니다. LLM이 쓴 임의 셸 스크립트를 자동 실행하지 않기 위해, 검증된 레시피만 허용합니다.

## 로드맵

1. **평가(eval) 하네스**: 같은 작업을 하네스 없이 / 범용 하네스로 / 생성 하네스로 실행해 성공률, 규칙 위반, 토큰을 비교. 포트폴리오의 정량 근거가 됨
2. 대상 추가: Cursor(`.cursor/rules/*.mdc`), Gemini CLI(`GEMINI.md`), Copilot
3. `update`의 학습 루프: `.harness/notes.md`에 쌓인 내용을 규칙이나 스킬로 승격하자고 제안
4. 모노레포 지원: 패키지별 스펙 상속
5. npm 배포 및 GitHub 마켓플레이스 공개
