# Korean Shop Check for OpenClaw

Before your agent opens a Korean online shop, this plugin checks whether the seller number on the page matches the Korea Fair Trade Commission filing for that address. If it does not match, OpenClaw asks you first. No key, account or settings.

에이전트가 한국 쇼핑몰을 열기 직전에, 화면의 사업자번호가 공정거래위원회에 그 주소로 신고된 번호와 맞는지 확인합니다. 다르면 OpenClaw가 먼저 물어봅니다. 설정, 가입, 키가 필요 없습니다.

```sh
openclaw plugins install clawhub:@code-whiterabbit/korean-shop-check
```

| 결과 | 동작 |
| --- | --- |
| 일치, 확인 못 함 | 그대로 엽니다 |
| 다름, 운영 화면 없음 | 이유를 보여 주고 열지 묻습니다 |
| 조회 실패 | 그대로 엽니다 |

- `browser` 도구로 `.kr` 주소나 상품·주문 화면으로 보이는 주소를 열 때만 확인합니다. 네이버, 쿠팡 같은 큰 장터는 확인하지 않습니다.
- `aiddit-shop.prompt-battle.workers.dev`로 쇼핑몰의 호스트 이름만 보냅니다. 경로, 검색어, 대화 내용은 보내지 않습니다. 같은 쇼핑몰은 6시간에 한 번만 확인합니다.
- 이미 열린 화면 안에서 링크를 눌러 옮겨 간 쇼핑몰은 확인하지 못합니다.
- 안전하거나 위험한 가게인지는 판단하지 않습니다. 사업자를 바꾸고 신고를 고치지 않은 곳도 다름으로 나옵니다.

API: https://aiddit-shop.prompt-battle.workers.dev/api
