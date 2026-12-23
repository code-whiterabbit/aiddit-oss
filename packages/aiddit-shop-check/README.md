# Shop Check for OpenClaw

Install it once. Whenever your agent **finds, recommends or opens** an online shop, this plugin looks at the shop's address by itself. The agent does not have to choose it, and you do not have to remember it. No key, no account, free.

```sh
openclaw plugins install clawhub:@code-whiterabbit/aiddit-shop-check
```

OpenClaw shows what the plugin can do and asks for your consent. In a script, review that first and add `--accept-capabilities`.

| When | What it checks | If something stands out |
| --- | --- | --- |
| Finding | Up to 5 shops in a buying or booking search, and shop pages the agent reads (`web_search`, `web_fetch`, `browser`, Tavily and Firecrawl tools) | Adds a note to the result the agent sees |
| Recommending | Up to 5 shop links in the answer | Adds a line under the answer |
| Opening | A shop opened in the browser | Pauses once. The agent tells you why and asks; after you answer, it can open the page |

| Shop | What the check looks at |
| --- | --- |
| Anywhere | Public scam and phishing report lists (CERT Polska, PhishTank, KISA, AIddit), and whether the address was registered less than 90 days ago |
| Korea | Whether the seller number on the page is the one filed with the Korea Fair Trade Commission for that address |

It does not say whether a shop is safe or a fraud. A new honest shop is also "new", and lists can be wrong.

**What is sent**

- The shop's host name and the step name go to `aiddit-shop.prompt-battle.workers.dev`. Your searches, answers, page paths and conversations stay on your machine, and so does the decision whether a search is about buying.
- That service asks `aiddit.pro` about the host name, and the domain registry too for shops outside Korea.
- Once a day, one of those checks also says how long the plugin has been installed: `new`, `week1`, `week2` or `later`. No identifier is created or sent. Set `count` to `false` to stop it.
- One shop is checked at most once every 6 hours. Large marketplaces and booking sites such as Amazon, eBay, Airbnb and Naver are skipped.

**Settings:** `search: false` or `reply: false` turns that step off. `language` is `auto`, `en` or `ko`.

**Limits**

- The service answers with a code and a date only. Every sentence the agent reads is fixed inside this plugin.
- If a check fails or takes over 4 seconds, results and answers go out unchanged.
- The line under an answer may not be kept in the web chat history.
- Some country domains do not publish registration dates. For those, only the report lists are checked.
- A shop named without a link cannot be checked.
- Some models search inside themselves (OpenAI's hosted web search, Codex). OpenClaw does not show those results to plugins, so the finding step is skipped, while the answer and opening steps still run. To cover finding too, choose a search provider in OpenClaw, for example `tools.web.search.provider: "parallel-free"`.
- A shop reached by clicking inside an open page is checked when the agent reads that page, not before the click.
- Needs OpenClaw 2026.6.8 or newer.
- If you installed `korean-shop-check`, remove it. This plugin does the same and more.

## 한국어

한 번 설치하면 에이전트가 쇼핑몰을 **찾고, 추천하고, 열 때마다** 스스로 주소를 확인합니다. 가입과 키가 필요 없습니다.

- 한국 쇼핑몰: 화면의 사업자번호가 공정거래위원회에 그 주소로 신고된 번호와 맞는지, 공개된 피싱 신고 목록에 있는지 봅니다.
- 해외 쇼핑몰: 공개된 사기·피싱 신고 목록에 있는지, 등록한 지 90일이 안 된 주소인지 봅니다.
- 쇼핑몰의 호스트 이름과 단계 이름만 보냅니다. 검색어, 답, 대화는 보내지 않습니다. 서버는 그 주소를 aiddit.pro에, 해외 주소는 도메인 등록기관에도 물어봅니다.
- 하루 한 번, 설치한 지 얼마나 됐는지(new, week1, week2, later)를 함께 보냅니다. 식별 번호는 없고 `count: false`로 끌 수 있습니다.
- 모델이 자체 검색을 쓰면(OpenAI, Codex) 찾는 단계는 건너뛰고, 답할 때와 열 때만 확인합니다. OpenClaw에서 검색 제공자를 고르면 찾는 단계도 확인합니다.
- 안전하거나 사기인지는 판단하지 않습니다. 새로 연 정상 쇼핑몰이나 사업자를 바꾼 가게도 안내가 나올 수 있습니다.

API: [English](https://aiddit-shop.prompt-battle.workers.dev/api/en) · [한국어](https://aiddit-shop.prompt-battle.workers.dev/api)
