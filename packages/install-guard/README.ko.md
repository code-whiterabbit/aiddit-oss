# 전역 설치 없이 패키지 확인

```sh
npx -y @aiddit/install-guard@0.4.1 -- npm i lodash@4.17.21
```

```text
lodash@4.17.21 proceed
postmark-mcp@1.0.16 hold malicious_package
exit codes    proceed 0    hold 2    verify 3
```

Node 18 이상에서 검사기만 실행합니다. 대상 패키지는 설치하지 않습니다. 결제 전에는 [x402 도구](https://www.npmjs.com/package/@aiddit/x402-guard)를 사용하세요.

```sh
npx -y @aiddit/install-guard@0.4.1 -- npm i postmark-mcp@1.0.16
```

## 선택 사항 · 전역 설치와 자동 확인

```sh
npm install -g @aiddit/install-guard@0.4.1
aiddit-install-check -- pip install 'requests==2.32.3'
```

## 자동 조회 설정

`aiddit-install-check setup codex --print`로 변경 내용을 확인합니다. codex 대신 claude-code, cursor, gemini, opencode, pi를 지정할 수 있습니다. 옵션 없이 y를 입력하면 적용 명령을 안내합니다. --yes만 파일을 변경합니다. 재시작 후 Codex에서는 /hooks로 신뢰를 승인합니다. 중복 설치하지 마세요. JSON 훅은 PATH의 CLI를 호출하고 Pi와 OpenCode는 로컬 사본을 읽습니다.

기본 출처는 npm이며 훅은 에이전트 이름을 보냅니다. AIDDIT_PROBE=1은 확인용 헤더를 붙이고 캐시 읽기와 쓰기를 생략합니다.

## Claude Code

실행 파일이 PATH에 있는 상태에서 .claude/settings.json에 아래 설정을 추가하세요. Bash PreToolUse 훅은 표준 입력의 tool_input.command를 읽고 종료 코드 0과 JSON을 반환합니다. proceed는 기존 권한 검사를 유지하고 verify는 사용자에게 묻습니다. hold는 이유를 표시하고 차단합니다.

```json
{
  "hooks": {
    "PreToolUse": [{
      "matcher": "Bash",
      "hooks": [{"type": "command", "command": "aiddit-install-check --claude"}]
    }]
  }
}
```

공식 훅 문서 https://code.claude.com/docs/en/hooks

## Codex·Cursor용 AGENTS.md 예시

```text
공개 패키지 설치 직전에 aiddit-install-check -- 뒤에 설치 명령과 인수를 붙여 실행하세요.
비공개 패키지는 넘기지 마세요. 종료 코드 0이면 경고와 기존 권한을 확인한 뒤 진행하세요.
2이면 중단하고 이유를 알리세요. 3이면 설치 전에 사용자 확인을 받으세요.
```

OpenClaw Guard 1.1.0에서는 checkInstalls를 켜면 exec 명령을 확인합니다. verify와 hold 모두 실행을 멈추고 검토를 요청합니다.

## 지원 명령

`npm install`, `npm i`, `npm add`, `pnpm add`, `yarn add`, `bun add`, `pip install`, `pip3 install`, `uv add`, `uv pip install`, `poetry add`, `pipx install`

정확한 버전은 그대로 확인합니다. npm은 태그 또는 범위를 만족하는 가장 높은 버전, PyPI는 info.version을 사용합니다. PyPI 버전 제약이 있으면 실제 설치 버전과 다를 수 있어 확인을 요청합니다. 등록부에 이름이 없으면 주의로 표시합니다. 플래그·경로·git·file·URL은 확인 안 함으로 표시합니다. npm ci, 간접 의존성, 복잡한 셸 치환은 검사하지 않습니다. 범위는 따옴표로 감싸세요. 일치 기록이 없어도 안전을 보장하지 않습니다.

## 전송 범위와 오류

| 받는 곳 | 보내는 정보 | 보내지 않는 정보 |
|---|---|---|
| 공개 npm·PyPI | 버전을 찾을 패키지 이름 | 명령 전체, 경로, 작업 폴더, 환경 변수 |
| AIddit v2/check | 생태계, 이름, 버전, 설치 동작, 패키지 역할, 자동 모드, aiddit-install-guard 및 선택한 무작위 UUID | 명령 전체, 경로, 환경 변수 목록, 인증 정보, 소스 파일 |

공개 패키지 전용입니다. 사설 레지스트리 설정을 읽지 않습니다. 선택 사항인 AIDDIT_INSTALL_ID에는 무작위 UUID v4를 사용하세요. 서버는 대상과 설치 ID를 HMAC으로 보관하고 90일 뒤 영수증 조회를 종료합니다. [개인정보 안내](https://aiddit.pro/privacy)

한 번에 최대 5개를 확인합니다. ~/.aiddit/install-cache에 해시 키로 24시간 결과를 보관하며 버전 확인을 위해 공개 레지스트리를 다시 조회할 수 있습니다. 요청별 제한은 3초입니다. 오류 시 경고 후 통과하며 AIDDIT_FAIL=closed이면 차단합니다. 지원하지 않는 문법은 계속 검사에서 빠집니다. node-semver 6.3.1의 ISC 라이선스는 SEMVER-LICENSE.txt에 있습니다.

## 링크 확인

`@aiddit/install-guard`을 설치한 후 같은 환경에서 --print를 --yes로 바꾸면 적용됩니다. URL 도구에서 공개 DNS 호스트명만 보냅니다. hold는 차단, verify는 경고하며 오류나 3초 초과 시 통과합니다. 24시간 캐시하며 AIDDIT_LINKS=off로 끕니다. Codex 내장 WebSearch는 제외되며 Pi는 URL 도구 확장이 필요합니다.
