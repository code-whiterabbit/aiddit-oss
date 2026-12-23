# Shop Check for OpenClaw

Install it once. Whenever your agent **finds, recommends or opens** an online shop, this plugin looks at the shop's address by itself. The agent does not have to choose it, and you do not have to remember it. No key, no account, free.

```sh
openclaw plugins install clawhub:@code-whiterabbit/aiddit-shop-check
```

| When | What it checks | If something stands out |
| --- | --- | --- |
| Finding | Up to 5 shops in a buying or booking search, and shop pages the agent reads | Adds a note to the result the agent sees |
| Recommending | Up to 5 shop links in the answer | Adds a line under the answer |
| Opening | A shop opened in the browser | Pauses once. The agent tells you why and asks; after you answer, it can open the page |

| Shop | What the check looks at |
| --- | --- |
| Anywhere | Public scam and phishing report lists (CERT Polska, PhishTank, KISA, AIddit), and whether the address was registered less than 90 days ago |
| Korea | Whether the seller number on the page is the one filed with the Korea Fair Trade Commission for that address |

It does not say whether a shop is safe or a fraud. A new honest shop is also "new", and lists can be wrong.

**What is sent**

- The shop's host name and the step name go to `aiddit-shop.prompt-battle.workers.dev`. Your searches, answers, page paths and conversations stay on your machine, and so does the decision whether a search is about buying.
- For shops outside Korea, that service asks the domain registry and `aiddit.pro` about the host name.
- Once a day, one of those checks also says how long the plugin has been installed: `new`, `week1`, `week2` or `later`. No identifier is created or sent. Set `count` to `false` to stop it.
- One shop is checked at most once every 6 hours. Large marketplaces and booking sites such as Amazon, eBay, Airbnb and Naver are skipped.

**Settings:** `search: false` or `reply: false` turns that step off. `language` is `auto`, `en` or `ko`.

**Limits**

- If a check fails or takes over 4 seconds, results and answers go out unchanged.
- The line under an answer may not be kept in the web chat history.
- Some country domains do not publish registration dates. For those, only the report lists are checked.
- A shop named without a link cannot be checked.
- If you installed `korean-shop-check`, remove it. This plugin does the same and more.

## 한국어

한 번 설치하면 에이전트가 쇼핑몰을 **찾고, 추천하고, 열 때마다** 스스로 주소를 확인합니다. 가입과 키가 필요 없습니다.

- 한국 쇼핑몰: 화면의 사업자번호가 공정거래위원회에 그 주소로 신고된 번호와 맞는지 봅니다.
- 해외 쇼핑몰: 공개된 사기·피싱 신고 목록에 있는지, 등록한 지 90일이 안 된 주소인지 봅니다.
- 쇼핑몰의 호스트 이름과 단계 이름만 보냅니다. 검색어, 답, 대화는 보내지 않습니다. 해외 주소는 도메인 등록기관과 aiddit.pro에도 물어봅니다.
- 하루 한 번, 설치한 지 얼마나 됐는지(new, week1, week2, later)를 함께 보냅니다. 식별 번호는 없고 `count: false`로 끌 수 있습니다.
- 안전하거나 사기인지는 판단하지 않습니다. 새로 연 정상 쇼핑몰이나 사업자를 바꾼 가게도 안내가 나올 수 있습니다.

API: https://aiddit-shop.prompt-battle.workers.dev/api
