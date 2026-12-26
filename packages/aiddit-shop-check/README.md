# Shop Check for OpenClaw

Install it once. Whenever your agent **finds, recommends or opens** an online shop, this plugin looks at the shop's address by itself. The agent does not have to choose it, and you do not have to remember it. No key, no account, free.

```sh
openclaw plugins install clawhub:@code-whiterabbit/aiddit-shop-check
```

OpenClaw shows what the plugin can do and asks for your consent. In a script, review that first and add `--accept-capabilities`.

> **Changed in 0.4.0: the service now stores shop addresses.** Up to 0.3.1 it kept only daily counts. From 0.4.0 it stores the shop's address, the check result, the step your agent reached (found, recommended, opened, payment page, ordered) and, only if you answer, how the order went. It does not store who asked. To turn all of this off, set `record` to `false`. To turn off only the question about orders, set `ask` to `false`. The checks keep working either way.

```sh
openclaw config set plugins.entries.aiddit-shop-check.config.record false
```

| When | What it does | If something stands out |
| --- | --- | --- |
| Finding | Checks up to 5 shops in a buying or booking search, and shop pages the agent reads (`web_search`, `web_fetch`, `browser`, Tavily and Firecrawl tools) | Adds a note to the result the agent sees |
| Recommending | Checks up to 5 shop links in the answer | Adds a line under the answer |
| Opening | Checks a shop opened in the browser | Pauses once. The agent tells you why and asks; after you answer, it can open the page |
| Paying | Checks the site whose payment page is open in the browser | Adds a note that asks the agent to tell you before paying |
| Afterwards | Asks you once whether the order arrived, 7 days later (14 for a booking) | Nothing. Reply "don't ask" and it never asks again |

| Shop | What the check looks at |
| --- | --- |
| Anywhere | Public scam and phishing report lists (CERT Polska, PhishTank, KISA, AIddit), and whether the address was registered less than 90 days ago |
| Korea | Whether the seller number on the page is the one filed with the Korea Fair Trade Commission for that address |
| Korean marketplaces | Whether the seller filed that store address (Naver Smart Store, Kakao Store and others), or whether the seller number shown on the page your agent read has an open filing (Gmarket, Auction, SSG, idus) |

It does not say whether a shop is safe or a fraud. A new honest shop is also "new", lists can be wrong, and many honest sellers never wrote their store address in the filing.

## What is sent and stored

| | Sent to `aiddit-shop.prompt-battle.workers.dev` | Stored there |
| --- | --- | --- |
| Check | The shop's host name. For a marketplace, the store name, or the seller's business number from the page. The step name | Shop address, result and date. A business number is stored only as a keyed digest |
| Step | The check number, the step, and after a warning whether the agent stopped or went on | Daily counts for each shop and step |
| Your answer | The check number, your answer, a price range from 1 to 5, the days waited | The same, with the shop address |
| Once a day | How long the plugin has been installed: `new`, `week1`, `week2` or `later` | A daily count. `count: false` stops it |

- **Never sent:** your searches, answers and conversations, product names, page paths, order numbers, exact amounts, names, phone numbers, account numbers, or anything that identifies you or this installation.
- Payment and order pages are recognised on your computer. Their text is not sent.
- To take your answer to the question, the plugin looks at the next three messages for a plain answer such as "received". Every other message goes to your agent as usual.
- Who asked is not stored. To stop one place from reporting the same shop many times a day, the service keeps a one-way value made from the date, the IP address and the shop, and deletes it with the first request of the next day.
- Orders wait for the question on your computer only, for up to 120 days. The question never goes to a group chat.
- The service asks `aiddit.pro` about the host name, and the domain registry too for shops outside Korea. It never opens marketplace pages.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `record` | `true` | `false`: the service stores no address, step or answer, and no question is asked |
| `ask` | `true` | `false`: no question about orders |
| `search`, `reply` | `true` | `false` turns that check off |
| `count` | `true` | `false`: does not say how long the plugin has been installed |
| `language` | `auto` | `auto`, `en` or `ko` |

## Limits

- The service answers with codes, dates and a check number. Every sentence you or the agent reads is fixed inside this plugin.
- If a check fails or takes over 4 seconds, results and answers go out unchanged.
- Payment and order pages are recognised by their address and wording in Korean, English, Japanese, German, French and Spanish. Some will be missed, and a few ordinary pages may be taken for one.
- When a marketplace order page does not name the seller, it counts for a seller only if your agent opened just one there. Otherwise nothing is recorded.
- The line under an answer may not be kept in the web chat history.
- Some country domains do not publish registration dates, and sometimes a registry does not answer. From 0.4.2 the note says when the date is not known. That alone never pauses the agent.
- A shop named without a link cannot be checked.
- Some models search inside themselves (OpenAI's hosted web search, Codex). OpenClaw does not show those results to plugins, so the finding step is skipped, while the answer and opening steps still run. To cover finding too, choose a search provider in OpenClaw, for example `tools.web.search.provider: "parallel-free"`.
- A shop reached by clicking inside an open page is checked when the agent reads that page, not before the click.
- Needs OpenClaw 2026.6.8 or newer. The question about orders and the count of days since installing need a version that lets plugins keep data: they work on 2026.12.18 and not on 2026.6.8, where everything else still runs.
- If you installed `korean-shop-check`, remove it. This plugin does the same and more.

## 한국어

한 번 설치하면 에이전트가 쇼핑몰을 **찾고, 추천하고, 열 때마다** 스스로 주소를 확인합니다. 가입과 키가 필요 없습니다.

> **0.4.0에서 바뀐 점: 이제 서버가 쇼핑몰 주소를 저장합니다.** 0.3.1까지는 하루 합계만 남겼습니다. 0.4.0부터는 쇼핑몰 주소, 확인 결과, 에이전트가 어디까지 갔는지(찾기, 추천, 열기, 결제 화면, 주문)와, 답해 주신 경우 구매 결과를 저장합니다. 누가 물었는지는 저장하지 않습니다. 모두 끄려면 `record: false`, 구매 결과 질문만 끄려면 `ask: false`로 바꾸세요. 꺼도 확인은 그대로 됩니다.

- 한국 쇼핑몰: 화면의 사업자번호가 공정거래위원회에 그 주소로 신고된 번호와 맞는지, 공개된 피싱 신고 목록에 있는지 봅니다.
- 한국 오픈마켓: 스마트스토어, 카카오 스토어 등은 그 상점 주소로 낸 신고가 있는지 봅니다. G마켓, 옥션, SSG, 아이디어스는 에이전트가 읽은 화면에 판매자 사업자번호가 있으면 신고 상태를 봅니다. 서버가 오픈마켓 화면을 여는 일은 없습니다.
- 해외 쇼핑몰: 공개된 사기·피싱 신고 목록에 있는지, 등록한 지 90일이 안 된 주소인지 봅니다.
- 결제 화면: 돈을 내기 직전 화면이 열리면 그 사이트를 확인하고, 눈에 띄는 점이 있으면 먼저 알리게 합니다.
- 구매 결과: 주문하고 7일 뒤(예약은 14일 뒤) 대화에서 한 번만 묻습니다. "묻지 않기"라고 답하면 다시 묻지 않습니다. 단체 대화에서는 묻지 않습니다. 옛 OpenClaw(2026.6.8 등)는 플러그인이 기록을 보관할 수 없어 이 질문이 나오지 않습니다.
- **보내지 않는 것:** 검색어, 답, 대화, 상품명, 자세한 페이지 주소, 주문번호, 정확한 금액, 이름, 전화번호, 계좌번호, 설치를 알아볼 수 있는 번호. 판매자 사업자번호는 알아볼 수 없게 바꿔 저장합니다.
- 결제 화면과 주문 완료 화면은 사용자 컴퓨터에서 알아봅니다. 놓치거나 잘못 알아볼 때도 있습니다.
- 질문한 다음 세 번의 메시지에서 "받음" 같은 짧은 답만 가져옵니다. 나머지 메시지는 평소처럼 에이전트에게 전달됩니다.
- 하루 한 번, 설치한 지 얼마나 됐는지(new, week1, week2, later)를 함께 보냅니다. 식별 번호는 없고 `count: false`로 끌 수 있습니다.
- 모델이 자체 검색을 쓰면(OpenAI, Codex) 찾는 단계는 건너뛰고, 답할 때와 열 때만 확인합니다. OpenClaw에서 검색 제공자를 고르면 찾는 단계도 확인합니다.
- 안전하거나 사기인지는 판단하지 않습니다. 새로 연 정상 쇼핑몰이나 사업자를 바꾼 가게도 안내가 나올 수 있습니다.

API: [English](https://aiddit-shop.prompt-battle.workers.dev/api/en) · [한국어](https://aiddit-shop.prompt-battle.workers.dev/api)
