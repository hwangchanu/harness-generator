# harness-generator

**프로젝트를 인터뷰해서, 그 프로젝트 전용 AI 코딩 하네스를 생성합니다.** Claude Code와 Codex를 지원합니다.

범용 하네스(규칙, 스킬, 에이전트 수백 개)를 통째로 설치하는 대신 이렇게 동작합니다.

1. 이미 로그인해 둔 Claude Code나 Codex 안에서 `/harness:new`를 실행하면, 에이전트가 프로젝트를 스캔하고 기획, 구조, 컨벤션, 자율성 수준, 배포 환경을 함께 정리합니다.
2. 그 결과는 도구 중립적인 스펙 파일 하나(`.harness/spec.yaml`)로 정리됩니다.
3. 결정론적 엔진이 이 스펙을 각 도구의 정확한 형식으로 생성하고 검증합니다.

```
.harness/spec.yaml ──▶ CLAUDE.md, .claude/{rules,skills,agents,settings.json}, .mcp.json
                   ├─▶ AGENTS.md, .agents/skills, .codex/{agents,config.toml,hooks.json,rules}
                   └─▶ .github/workflows/harness-ci.yml, .harness/hooks/*.mjs
```

- **API 키 없이 구독 계정 그대로**: 생성기는 사용자의 Claude Code나 Codex 안에서 플러그인으로 동작합니다. 그래서 별도 로그인이나 서버가 필요 없습니다.
- **프로젝트 고유 지식이 핵심**: 도메인 불변식, 계층 규칙, 금지 명령, 반복 작업을 규칙, 스킬, 서브에이전트로 만듭니다.
- **안전한 재생성**: 직접 수정한 파일은 절대 덮어쓰지 않습니다. 새 버전은 `*.harness-new`로 옆에 저장합니다.
- **실제로 동작하는 가드레일**: 위험 명령 차단, 시크릿 파일 보호, 종료 전 자동 검증, 세션 컨텍스트 주입을 훅으로 제공합니다. 훅은 테스트를 거쳤습니다.

**[사용자 흐름과 내부 구조를 다이어그램으로 보기 →](https://claude.ai/artifact/RHFuaNHYhe8LaxVLG9fAgz)**

설계 배경과 도구별 매핑은 [docs/DESIGN.md](docs/DESIGN.md)에 있습니다. 생성 결과 예시는 [examples/nextjs-saas](examples/nextjs-saas/)에서 볼 수 있습니다. [spec](examples/nextjs-saas/spec.yaml)과 [output](examples/nextjs-saas/output/)이 함께 들어 있습니다.

## 설치

### Claude Code

```text
/plugin marketplace add hwangchanu/harness-generator
/plugin install harness@harness-generator
```

그런 다음 하네스를 만들 프로젝트에서 `/harness:new`를 실행합니다.
개발 중에는 `claude --plugin-dir ./plugin`으로 바로 불러올 수 있습니다.

### Codex

```text
codex plugin marketplace add hwangchanu/harness-generator
```

Codex에서 `/plugins`로 **Harness Generator**를 설치한 뒤 "harness new 스킬로 이 프로젝트 하네스를 만들어줘"라고 요청합니다.

### CLI만 쓰기

엔진은 의존성 없는 파일 하나(`plugin/engine/harnessgen.mjs`)라서 Node 20 이상만 있으면 바로 실행됩니다. npm 배포(`npx harness-gen`)는 준비 중입니다.

```bash
git clone https://github.com/hwangchanu/harness-generator
cd my-project
node ../harness-generator/plugin/engine/harnessgen.mjs init      # 감지 결과로 .harness/spec.yaml 초안 생성
node ../harness-generator/plugin/engine/harnessgen.mjs generate  # 스펙 → 하네스 파일
node ../harness-generator/plugin/engine/harnessgen.mjs doctor    # 드리프트, 형식, 훅 점검
```

## 엔진 명령어

| 명령 | 설명 |
| --- | --- |
| `detect` | 언어, 프레임워크, 패키지 매니저, 명령어, 배포 힌트, 기존 하네스를 감지해 JSON으로 출력 |
| `init` | 감지 결과와 카탈로그 추천으로 스펙 초안 작성 |
| `catalog` | 재사용 가능한 규칙, 스킬, 에이전트, 훅, MCP 프리셋 목록 |
| `schema` | 스펙의 JSON Schema 출력 (LLM이 형식을 정확히 따르도록) |
| `validate` | 스펙 검증, 경고 출력 |
| `generate [--dry-run] [--force]` | 파일 생성 (매니페스트 기반 안전 쓰기) |
| `doctor` | 스펙과 출력의 드리프트, 손으로 수정한 파일, JSON/TOML 유효성, AGENTS.md 크기, 훅 동작, .gitignore 점검 |

모든 명령은 `--dir <project>`와 `--json`을 지원합니다.

## 개발

```bash
npm install
npm test          # 엔진과 훅 스크립트 테스트 (vitest)
npm run typecheck
npm run build     # dist/harnessgen.mjs + plugin/engine/harnessgen.mjs 번들
npm run dev -- generate --spec examples/nextjs-saas/spec.yaml --dir examples/nextjs-saas/output
```

```
src/
  spec/        스펙 스키마(zod)와 로더
  catalog/     규칙, 스킬, 에이전트, 훅 레시피, MCP 프리셋 (프로젝트 값을 끼워 넣는 빌더)
  hooks/scripts/  생성되는 훅 스크립트 원본 (빌드 시 임베드됨)
  plan.ts      spec → IR (카탈로그 해석, 검증, 경고)
  render/      IR → 파일 (claude, codex, ci, 공통)
  write.ts     매니페스트 기반 안전 쓰기
  detect.ts, init.ts, doctor.ts, cli.ts
plugin/        Claude Code와 Codex 겸용 플러그인 (skills: new, update, doctor + 번들된 엔진)
```

## 라이선스

MIT — [LICENSE](LICENSE)
