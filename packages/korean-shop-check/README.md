# Korean Shop Check for OpenClaw

Install it once. Whenever your agent **finds, recommends or opens** a Korean online shop, this plugin compares the seller number on the page with the Korea Fair Trade Commission filing for that address. It runs by itself, so the agent does not have to choose it. No key, account or settings.

한 번 설치하면 에이전트가 한국 쇼핑몰을 **찾고, 추천하고, 열 때마다** 화면의 사업자번호가 공정거래위원회에 그 주소로 신고된 번호와 맞는지 자동으로 확인합니다. 설정, 가입, 키가 필요 없습니다.

```sh
openclaw plugins install clawhub:@code-whiterabbit/korean-shop-check
```

| 언제 | 무엇을 확인하나 | 다르면 |
| --- | --- | --- |
| 찾을 때 | 구매·예약 관련 검색 결과의 쇼핑몰(최대 5곳), 읽은 쇼핑몰 화면 | 검색 결과 아래에 확인 내용을 붙입니다 |
| 추천할 때 | 답에 들어 있는 쇼핑몰 링크(최대 5곳) | 답 아래에 알려 줍니다 |
| 열 때 | 브라우저로 여는 쇼핑몰 | 이유를 보여 주고 열지 묻습니다 |

**What is sent / 보내는 것**

- `aiddit-shop.prompt-battle.workers.dev`로 쇼핑몰의 호스트 이름과 단계 이름(찾기·추천·열기)만 보냅니다. 검색어, 답, 경로, 대화 내용은 보내지 않습니다. 구매 관련 검색인지는 내 컴퓨터에서 판단합니다.
- Only the shop's host name and the step name are sent. Your searches, answers and conversations stay on your machine.
- 같은 쇼핑몰은 6시간에 한 번만 확인합니다. 네이버, 쿠팡, 야놀자 같은 큰 장터와 예약 사이트는 확인하지 않습니다.

**끄기:** 플러그인 설정에서 `search` 또는 `reply`를 `false`로 바꾸면 그 단계는 확인하지 않습니다.

**한계**

- 조회가 실패하거나 4초보다 늦으면 검색과 답은 그대로 나갑니다.
- 답 아래에 붙인 안내는 웹 채팅의 대화 기록에 남지 않을 수 있습니다.
- 이미 열린 화면 안에서 링크를 눌러 옮겨 간 쇼핑몰, 해외 쇼핑몰, 링크 없이 이름만 적은 쇼핑몰은 확인하지 못합니다.
- 안전하거나 위험한 가게인지는 판단하지 않습니다. 사업자를 바꾸고 신고를 고치지 않은 곳도 다름으로 나옵니다.

API: https://aiddit-shop.prompt-battle.workers.dev/api
