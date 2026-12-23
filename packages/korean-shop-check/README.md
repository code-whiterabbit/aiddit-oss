# Korean Shop Check for OpenClaw

This plugin is now **[Shop Check](https://clawhub.ai/plugins/@code-whiterabbit/aiddit-shop-check)**. For a new install, use that one:

```sh
openclaw plugins install clawhub:@code-whiterabbit/aiddit-shop-check
```

If you already have `korean-shop-check`, it keeps working. It stays at version 0.3.1: it checks shops when your agent finds, recommends or opens one, and the service keeps only daily counts for it, not shop addresses. Shop Check 0.4.0 adds payment pages, Korean marketplaces and a record of shop addresses, which can be turned off. Do not run both, or each shop is reported twice.

**What it sends:** only the shop's host name, the step name and, once a day, how long the plugin has been installed are sent. The settings are `search`, `reply`, `count` and `language`. Searches, answers and conversations stay on your machine.

**Changed since 0.2.0**

- Notes are written inside the plugin. Text from the service can no longer reach the agent.
- Shops outside Korea are checked too, against public report lists and by how new the address is.
- In chat apps the note under an answer now appears, and a paused page opens after you answer.
- Needs OpenClaw 2026.6.8 or newer.

## 한국어

이 플러그인은 이제 **Shop Check**(`aiddit-shop-check`)입니다. 새로 설치한다면 위 명령을 쓰세요. 이미 설치한 `korean-shop-check`는 0.3.1 그대로 동작하고, 서버에는 하루 합계만 남습니다. 쇼핑몰 주소를 저장하는 기능(끌 수 있음)과 결제 화면, 오픈마켓 확인은 Shop Check 0.4.0에만 있습니다. 둘 다 켜면 안내가 두 번 나오니 하나만 쓰세요.
