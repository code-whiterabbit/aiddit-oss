# Korean Shop Check for OpenClaw

This plugin is now **[Shop Check](https://clawhub.ai/plugins/@code-whiterabbit/aiddit-shop-check)**. For a new install, use that one:

```sh
openclaw plugins install clawhub:@code-whiterabbit/aiddit-shop-check
```

If you already have `korean-shop-check`, it keeps working. Version 0.3.1 has the same checks, settings and fixes as Shop Check. Do not run both, or each shop is reported twice.

**What it does, what it sends, settings and limits:** the same as in the [Shop Check guide](https://github.com/code-whiterabbit/aiddit-oss/tree/main/packages/aiddit-shop-check#readme). Only the shop's host name, the step name and, once a day, how long the plugin has been installed are sent. Searches, answers and conversations stay on your machine.

**Changed since 0.2.0**

- Notes are written inside the plugin. Text from the service can no longer reach the agent.
- Shops outside Korea are checked too, against public report lists and by how new the address is.
- In chat apps the note under an answer now appears, and a paused page opens after you answer.
- Needs OpenClaw 2026.6.8 or newer.

## 한국어

이 플러그인은 이제 **Shop Check**(`aiddit-shop-check`)입니다. 새로 설치한다면 위 명령을 쓰세요. 이미 설치한 `korean-shop-check`도 0.3.1부터 똑같이 동작합니다. 둘 다 켜면 안내가 두 번 나오니 하나만 쓰세요.
