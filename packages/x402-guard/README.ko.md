# 내 x402 클라이언트에 넣는 5줄

```sh
npm install @aiddit/x402-guard@0.2.1
```

```js
import { aidditGuard } from '@aiddit/x402-guard'
aidditGuard(client, {
  onVerify: 'abort',
  failMode: 'closed'
})
```

서명 설정을 마친 client에 연결하세요. 이 예시는 추가 확인이나 조회 오류가 발생해도 서명을 중단합니다. 패키지 설치 전에는 [Install Guard](https://www.npmjs.com/package/@aiddit/install-guard)를 사용하세요.

## 결제마다 일어나는 일

1. **서명 전** (`onBeforePaymentCreation`): 선택된 결제 조건의 받는 주소(`payTo`)와 리소스 **호스트 이름**을 확인합니다. 대조 대상은 OFAC 제재 가상자산 주소(EVM·Solana·Tron), CERT Polska·KISA·PhishTank 피싱 호스트, AIddit이 검토한 신고입니다.
2. **판단**
   - `hold`(보류): 받는 주소나 호스트가 차단 목록에 있습니다. **서명을 중단합니다.**
   - `verify`(주의): 과거 피싱 호스트 같은 약한 신호입니다. 경고를 남기고 진행합니다. `onVerify: 'abort'`로 바꾸면 멈춥니다.
   - `proceed`(진행): 알려진 문제가 없습니다. **안전 보장이 아닙니다.** 지출 한도는 그대로 두세요.
3. **응답 후** (`onPaymentResponse`): 영수증과 온체인 거래가 있으면 `delivered`(받음), `not_delivered`(정산됐지만 못 받음), `settle_failed`(정산 실패)를 기록합니다. 정산 중개자는 정산만 보고 수령은 보지 못합니다. 이 기록이 그 빈칸을 채웁니다.

## 옵션

```js
aidditGuard(client, {
  installId: '…',        // 무작위 UUID v4. 기본값은 AIDDIT_INSTALL_ID, 없으면 프로세스마다 새로 생성
  onHold: 'abort',       // 또는 'warn'
  onVerify: 'proceed',   // 또는 'abort'
  failMode: 'open',      // AIddit에 닿지 못할 때: 'open'은 경고 후 진행, 'closed'는 중단
  timeoutMs: 2000,
  recordOutcomes: true,
  shareTxHash: false,    // 기본은 거래 해시의 SHA-256만 보냄
  onDecision: (result) => log(result), // result.receiptId를 감사 기록으로 보관
});
```

서버리스 환경에서는 배포마다 `AIDDIT_INSTALL_ID`를 UUID 하나로 고정하세요(`node -e "console.log(crypto.randomUUID())"`). 함수가 끝나기 전에 `await guard.flush()`를 부르면 수령 기록이 끝까지 전송됩니다.

## 보내는 것과 보내지 않는 것

| 보냄 | 보내지 않음 |
|---|---|
| 선택된 결제 조건의 `payTo`, 네트워크, 자산, 금액 | URL 경로, 쿼리, 요청·응답 본문 |
| 리소스 **호스트 이름**(공개 호스트만) | 사설 호스트(`.local`, `.internal`, IP 주소) |
| `client: "x402-guard"`, 버전, `installId` | 결제하는 쪽(내) 지갑 주소, 키, 프롬프트 |
| 수령 결과와 거래 해시의 SHA-256 | 원본 거래 해시(`shareTxHash: true`일 때만 보냄) |

## 상태

`0.2.1`은 초기 버전입니다. 확인마다 AIddit v2 판단 API를 쓰고 `receiptId`를 돌려줍니다. `base` 같은 예전 x402 네트워크 이름은 CAIP-2 체인 ID로 바꿔 보냅니다. 문의: https://aiddit.pro/

MIT 라이선스.

`AIDDIT_REPORT=off` 또는 `recordOutcomes: false`로 자동 보고를 끕니다. 결과에 `history`와 선택적 `advice`가 포함됩니다. `start_small`은 결제를 막지 않습니다. 원본 결제 해시를 보내면 공개 체인에서 송신 주소를 알 수 있습니다.
