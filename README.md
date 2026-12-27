# AC Universal 2.3.0 Manual RC1 · FlClash

HBO Max、Disney+ 和 Netflix 三平台候选版。两份配置都含三个平台，差别只在 Netflix。无需 Safari 扩展、浏览器用户脚本或 Mac 翻译助手。请先装 Official。

| FlClash 配置 | 何时使用 | Netflix 操作 |
| --- | --- | --- |
| [AC-Manual-Official.plugin](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/manual-v2.3.0-rc.1/AC-Manual-Official.plugin) | 日常使用，或还没看过字幕菜单 | 先选英语或英语 CC，再在两分钟内切到简中或繁中。已经开着中文时，切到英文即可。 |
| [AC-Manual-Google.plugin](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/manual-v2.3.0-rc.1/AC-Manual-Google.plugin) | 本集菜单确认没有中文，且同意发送英文字幕给 Google | 暂停并退出播放，关 Official，开 Google，重新进入本集选择英文。看完先关 Google，再开 Official。 |

**只开一份。** 两个配置会命中相同网址，FlClash 的开关需要手动互斥。切换前关闭同范围的旧字幕模块和网页菜单脚本，保留旧模块以便恢复。复制表内链接到 FlClash 的「工具 → 模块 → ＋」远程导入，核对模块名称、启用状态和脚本下载情况。导入时若询问是否开启，先确认另一份已关。需要已有、可用的 FlClash HTTPS 脚本环境。仅在自己的设备和有权观看的内容上使用。

## 使用边界

- **Netflix Official** 仅在本机配对两条官方字幕，英文在前，中文在后。播放器重试英文、等待超时和未配对台词都不会触发机翻。没配到的条目保留当前轨原文。首轨按时间轴匹配，换集后请重新切轨。建议一次只开一个播放器。
- **Netflix Google** 适用于你已确认没有中文字幕的节目。脚本看不到完整字幕菜单。开启期间，符合条件的英文整轨都可能发给 Google，包括预加载和有官方中文的节目。请在换片或自动连播前关掉。英文去重、分批送译，译文为简中。请求不携带播放链接、凭据或时间轴。机器翻译有误译和限流风险，失败或不符合条件的条目保留原文。
- **HBO Max** 两份配置都优先配对 DASH 清单中的英文及简中 WebVTT。若清单符合检查条件且未发现中文，选英文可能自动将字幕发给 Google。清单不明确时不自动送译。
- **Disney+** 两份配置都沿用 2.1 的菜单方案。选官方双语可配对，选翻译会把字幕发送到所选在线服务，默认 Google。模块里的 Disney+ 参数只影响 Disney+。因此 Official 仅指 Netflix 官方模式，不能理解为三个平台都禁止在线翻译。

## 缓存和兼容性

Netflix 官方首轨暂存在 FlClash 本机存储，有效期 120 秒，配对即清空。Google 模式允许相同轨道在 180 秒内复用一次译文，读取后清空。此间继续重取可能只显示英文，超时或换轨后重新请求可能再次送译。有效期在处理请求时检查，关模块、异常退出或没有后续请求时，过期数据可能仍留在本机。请勿公开 FlClash 存储或日志。

当前支持符合规则的 Netflix 长篇明文 TTML 整轨，至少 60 个条目、跨度至少 5 分钟。无新的字幕请求时，切换配置不会改变已缓存的画面。可退出本集再进入，浏览器也可从源站重新载入。短片、分段字幕、其他格式或不经过 FlClash 脚本的客户端可能只有单语。脚本不处理 DRM。

本轮在 macOS Safari 关闭扩展后，用 Netflix 单平台测试配置验证了官方配对与英文送译后的重取显示。机翻实测另有限定单集和次数的保护。三平台配置经过离线测试，HBO Max 和 Disney+ 本轮仅离线验证。其他浏览器、Windows、Android、Fire TV 和原生应用仍待分别实测。

## 源码和验证

两份配置引用同一版 AC-Manual-HBO.js，分别搭配 AC-Manual-Official.js 或 AC-Manual-Google.js。自有脚本固定在 [源码提交](https://github.com/c0n2/AC-HBO-FlClash/tree/fb1b49a9eac9f5dd994b1e0e97300383e4bb3f5d)。Disney+ 引用 [English First](https://github.com/c0n2/Universal/blob/e713d016eec726ddf1c1e981fba859a5ce974244/tools/loon-enforce-forward.js) 及 [DualSubs Universal](https://github.com/DualSubs/Universal/releases) 的 Manifest、Translate 1.7.5 和 Composite 1.7.6。第三方脚本由原项目托管，适用原项目许可。网络需能访问这些依赖。

使用 Node.js 20 或更新版本运行下列离线检查。测试中的字幕和请求均为合成数据。

```sh
node --test tests/official.cjs tests/google.cjs
node tests/hbo.cjs
node tests/routes.cjs Official
node tests/routes.cjs Google
shasum -a 256 -c SHA256SUMS
```

若本地已有上述四个 Disney+ 脚本，可在两条 routes.cjs 命令的模式名后追加该目录路径。测试会先检查依赖的 SHA-256，再使用模拟响应检查 Disney+ 主清单、字幕清单、官方配对、翻译和跨平台存储隔离。
