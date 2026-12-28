# AC Universal iOS 2.3.0 Manual RC1

Loon、Stash 和 Shadowrocket（小火箭）的远程安装候选版。每份都包含 HBO Max、Disney+ 和 Netflix，Official 与 Google 只改变 Netflix 的处理方式。无需浏览器扩展或 Mac 翻译助手。

## 远程安装

**第一次只开 Official。** 在 iPhone 上长按下表中对应的链接，复制链接地址，进入客户端的插件、覆写或模块管理页，选择通过网址添加。两个版本可以都保存，使用时只开一个。请先停用同范围的 G3、DualSubs Universal、DualSubs Netflix 和其他重复规则，保留旧版以便切回。

| 客户端 | 管理入口 | Netflix 官方双轨 | Netflix Google 机翻 |
| --- | --- | --- | --- |
| Loon | 配置 → 插件 | [Official.plugin](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/0ebb35cd132f3a05e367421944bd1be2724dd95e/Loon/AC-iOS-Official.plugin) | [Google.plugin](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/0ebb35cd132f3a05e367421944bd1be2724dd95e/Loon/AC-iOS-Google.plugin) |
| Stash | 首页 → 覆写 | [Official.stoverride](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/0ebb35cd132f3a05e367421944bd1be2724dd95e/Stash/AC-iOS-Official.stoverride) | [Google.stoverride](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/0ebb35cd132f3a05e367421944bd1be2724dd95e/Stash/AC-iOS-Google.stoverride) |
| Shadowrocket | 配置 → 模块 | [Official.srmodule](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/0ebb35cd132f3a05e367421944bd1be2724dd95e/Shadowrocket/AC-iOS-Official.srmodule) | [Google.srmodule](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/0ebb35cd132f3a05e367421944bd1be2724dd95e/Shadowrocket/AC-iOS-Google.srmodule) |

以上链接固定到 [RC1 配置提交](https://github.com/c0n2/AC-HBO-FlClash/tree/0ebb35cd132f3a05e367421944bd1be2724dd95e)。Loon Google 会自动下载[专用脚本](https://github.com/c0n2/AC-HBO-FlClash/blob/71e11936a4e083e4b27a9b0c07c927816aa050be/Loon/AC-Netflix-Google-Loon.js)，无需手动放置 JS 文件。请检查客户端能否下载全部脚本，并使用已有、受信任的 HTTPS 脚本环境。配置本身不安装证书，也不修改代理选择。

**切换到 Google 前先检查本集菜单。** 仅当没有可用中文且同意将英文字幕发送给 Google 时启用。看完切回 Official。两个版本的 HBO 和 Disney+ 都保留在线翻译能力。

## 播放

**Netflix 官方双轨**　进入含英、中两种字幕的正片。先选英语或英语 CC，显示后在两分钟内切到简中或繁中。若开场已经有中文，直接切英语。预期英文在上、中文在下。播放器需要重新请求两轨。无新请求时退出本集再进，换集后重新配对。未匹配的字幕保留当前轨原文。仅打开一个播放器。

**Netflix Google 机翻**　先确认字幕菜单没有可用的中文，并接受把英文字幕发给 Google。退出播放，关 Official，开 Google，再进入同一集选择英语 CC。启用期间遇到符合条件的英语轨道就可能整轨送译，预载和已有官方中文的节目也可能触发。字幕去重后分批发送，目标是简中。失败时可能仅显示英文。切换到其他剧集或自动连播前关 Google，再开 Official。

**HBO Max**　两种配置都引用 G3 的 HLS 播放清单和 WebVTT 逻辑。优先配对英语及官方简中。若清单未发现中文，英文字幕可发送给 Google。沿用 G3 的提示码和限流等待。若出现 [G3 M]，说明当前没有可用的 HLS 主清单。本版只处理 HBO 的 HLS 播放链路。

**Disney+**　选播放器提供的官方双语或翻译字幕。翻译会将字幕发到在线服务。沿用已固定版本的 DualSubs 清单与字幕脚本。英语优先脚本会把本客户端 DualSubs 共用设置中的 Position 写为 Forward，可能影响其他共用该设置的插件。原有自定义顺序需要先记下，回退时可恢复。

## 适用范围与数据

- Official 只表示 Netflix 官方配对时不联网送译。两个版本的 HBO 和 Disney+ 都保留在线翻译能力。只包含这三个平台的相关域名，完整列表见各配置。请仅用于自己的设备和有权观看的内容。
- Netflix 依赖能读取的长篇明文 TTML 整轨，至少 60 条，跨度至少 5 分钟。不会给 Netflix 菜单增加新选项。客户端只提供分段、其他格式或无法处理该请求时，可能保持单语。没有修改 DRM、证书校验或登录流程的代码。
- 官方首轨暂存本机，有效期 120 秒，配对时清空。机翻译文可在 180 秒内复用一次，重取后清空。有效期在处理请求时检查，异常退出、停用或无后续请求都可能留有本地缓存。HBO 沿用 G3 的缓存和限流状态。不要公开含字幕、凭据或完整播放地址的日志。
- 遇到播放异常，先关当前候选配置，再恢复原先启用的模块。记录客户端与版本、平台、当前模式、切轨顺序、屏幕上是否双语及简短错误码即可。

## 验证范围

已用自拟字幕和模拟的客户端接口对六份配置做离线回放。另用 macOS JavaScriptCore 验证脚本语法、Netflix 配对、并发回包顺序与重取。iPhone 真机导入与播放仍待验收。

## 维护与来源

- [AC G3 移动端 HBO 脚本](https://github.com/c0n2/Universal/tree/3f8f9252fc4427cd03042b20188d665ee7feabe6/ac/rc2-g3) 分为 Loon 毫秒版和其他客户端秒版。
- [AC Manual RC1 Netflix](https://github.com/c0n2/AC-HBO-FlClash/tree/fb1b49a9eac9f5dd994b1e0e97300383e4bb3f5d) 为官方与机翻的基础。Loon 独立脚本将 Google 请求超时值从 9 秒换成 9000 毫秒。
- [English First](https://github.com/c0n2/Universal/blob/e713d016eec726ddf1c1e981fba859a5ce974244/tools/loon-enforce-forward.js) 和 [DualSubs Universal](https://github.com/DualSubs/Universal/releases) 的 Manifest 1.7.5、Composite 1.7.6、Translate 1.7.5 为 Disney+ 依赖。第三方脚本仍由原项目托管。
- [DualSubs 安装说明](https://dualsubs.github.io/guide/universal) · [Netflix 兼容说明](https://dualsubs.github.io/guide/netflix) · [Loon 脚本 API](https://nsloon.app/docs/Script/script_api/) · [Stash 脚本 API](https://stash.wiki/script/syntax-and-interface)

## 离线验证

在本分支根目录下运行。需要 Node.js 20+ 和 Ruby。Python 3 用于重新生成配置。

```sh
shasum -a 256 -c SHA256SUMS
node tests/check.cjs
python3 build.py
shasum -a 256 -c SHA256SUMS
```

如需完整模拟播放，按配置中的固定地址准备其余八份脚本，按原始文件名放在 `dev/deps` 下。Loon 专用脚本已包含在本分支。运行 `node tests/check.cjs dev/deps`，测试会按 `tests/deps.json` 校验依赖，再进行离线模拟。测试不会访问真实播放器或翻译服务。若 Mac 本机提供 JavaScriptCore 命令行工具，还可以在校验依赖后运行以下命令。

```sh
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tests/apple.js
```
