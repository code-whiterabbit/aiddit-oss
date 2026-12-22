# 코딩 에이전트가 악성 패키지를 설치하려 할 때 막기

```sh
npx -y @aiddit/install-guard@0.5.0 setup claude-code
```

바뀌는 설정을 먼저 보여 주고, y를 눌러야 적용합니다. 재시작하면 Claude Code가 npm·PyPI 패키지를 설치하기 직전에 OSV의 실시간 악성 기록과 AIddit을 매번 확인합니다. 악성 기록이 있는 버전은 막고 이유를 에이전트에게 알려 줍니다.

```text
postmark-mcp@1.0.16 hold malicious_package
https://aiddit.pro/c/npm:postmark-mcp@1.0.16
```

`claude-code` 자리에 `codex`, `cursor`, `gemini`, `opencode`, `pi`를 넣을 수 있습니다. Codex는 `/hooks`에서 신뢰 승인이 한 번 필요합니다. 같은 명령 뒤에 `--remove`를 붙이면 지워집니다. 무료이고 가입이 없으며 MIT 라이선스입니다.

## 설정을 바꾸지 않고 시험하기

```sh
npx -y @aiddit/install-guard@0.5.0 -- npm i postmark-mcp@1.0.16
```

Node 18 이상에서 검사기만 실행하고 대상 패키지는 설치하지 않습니다. 종료 코드는 proceed 0, hold 2, verify 3입니다.

## 설정이 쓰는 파일

- `~/.aiddit`에 검사기 사본을 두고 에이전트 설정에 훅을 추가합니다. 다른 설정은 그대로 두며 예전 버전의 항목은 교체합니다.
- `~/.aiddit/install-id`에 무작위 설치 번호를 둡니다. 실제로 쓰는 설치 수를 세는 데만 쓰고 서버에는 키가 있는 해시로 저장합니다. `--no-id`를 붙이면 만들지 않습니다.

`--print`는 미리 보기만, `--yes`는 묻지 않고 적용합니다. proceed는 기존 권한 확인을 유지하고, verify는 사용자에게 묻고, hold는 이유를 보여 주며 막습니다. AIDDIT_PROBE=1은 내부 점검용입니다.

## Codex·Cursor용 AGENTS.md 예시

```text
공개 패키지 설치 직전에 npx -y @aiddit/install-guard@0.5.0 -- 뒤에 설치 명령과 인수를 붙여 실행하세요.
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
| [OSV](https://osv.dev) | 생태계, 이름, 버전 | 나머지 전부. AIDDIT_OSV=off로 끔 |
| 공개 npm·PyPI | 버전을 찾을 패키지 이름 | 명령 전체, 경로, 작업 폴더, 환경 변수 |
| AIddit v2/check | 생태계, 이름, 버전, 설치 동작, 패키지 역할, 자동 모드, aiddit-install-guard 및 선택한 무작위 UUID | 명령 전체, 경로, 환경 변수 목록, 인증 정보, 소스 파일 |

공개 패키지 전용입니다. 사설 레지스트리 설정을 읽지 않습니다. 자동 설정은 --no-id가 없으면 무작위 설치 번호를 보냅니다. 한 번만 확인할 때는 보내지 않습니다. 서버는 대상과 설치 ID를 HMAC으로 보관하고 90일 뒤 영수증 조회를 종료합니다. [개인정보 안내](https://aiddit.pro/privacy)

한 번에 최대 5개를 확인합니다. ~/.aiddit/install-cache에 해시 키로 24시간 결과를 보관하며 버전 확인을 위해 공개 레지스트리를 다시 조회할 수 있습니다. 요청별 제한은 3초입니다. 오류 시 경고 후 통과하며 AIDDIT_FAIL=closed이면 차단합니다. 지원하지 않는 문법은 계속 검사에서 빠집니다. node-semver 6.3.1의 ISC 라이선스는 SEMVER-LICENSE.txt에 있습니다.

## 링크 확인

URL 도구에서 공개 DNS 호스트명만 보냅니다. hold는 차단, verify는 경고하며 오류나 3초 초과 시 통과합니다. 24시간 캐시하며 AIDDIT_LINKS=off로 끕니다. Codex 내장 WebSearch는 제외되며 Pi는 URL 도구 확장이 필요합니다.
