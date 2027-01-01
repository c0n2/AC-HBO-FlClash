# AC N2 · Netflix iOS 官方双字幕诊断 R2

用于 iPhone 或 iPad 原生播放器的短测。遇到已确认的完整明文 TTML 或 WebVTT 时，尝试把同一集的两条官方字幕合并成英上中下。仅含 Netflix 规则，无机翻。已通过离线回放，iOS 原生 App 显示效果待实机验证。

## 安装与验证

| 客户端 | 固定链接 | 导入位置 |
| --- | --- | --- |
| Loon | [AC-NF-Diagnostic-R2.plugin](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/7a6ea9f7a395cf354d538a6efbee3ff2d4332b5c/Loon/AC-NF-Diagnostic-R2.plugin) | 配置 → 插件 |
| 小火箭 Shadowrocket | [AC-NF-Diagnostic-R2.srmodule](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/7a6ea9f7a395cf354d538a6efbee3ff2d4332b5c/Shadowrocket/AC-NF-Diagnostic-R2.srmodule) | 配置 → 模块 |

1. 退出播放。选一个客户端，暂时关掉 N1、Manual RC1、Google 版、G3 和其他会处理 Netflix 的字幕脚本，保留旧版。使用现有 HTTPS 脚本环境，复制相应链接并导入，只开启 N2。确认脚本已下载。无需更换证书。
2. 选一集此前没播放过、同时有英文和简中或繁中字幕的长剧。先选英语或英语 CC，出现 WAIT 或两三句对白后，在两分钟内切一次中文，停在中文看几句。如果一开始就是中文，可反向操作。只开一个播放器。
3. 看画面是否英上中下。只需反馈客户端名、AC-N2 短码顺序和画面结果。没有弹窗时可在脚本日志里找 AC-N2。请勿分享完整日志、播放网址、台词或账户信息。若仍出现 AC-N1，检查是否有旧插件同时开启。
4. 复测后关闭 N2，恢复原来使用的配置。若需再次观察弹窗，请留意下述限频。

## 短码说明

| 短码 | 含义 |
| --- | --- |
| WAIT | 本机已暂存一轨，切换到另一语言。只有 WAIT 表示尚未看到成功配对。 |
| OK | 脚本已返回合并文字，仍要确认实际画面。条数依次是目标轨总数、合并数。 |
| SLICE | 有字幕格式或类型线索，且字节范围只覆盖一部分。HEAD、MID、TAIL 分别表示首段、中段、尾段。不拼接或补取。 |
| NOHDR / SIZE | 范围信息缺失、无法确认或存在冲突，或长度检查未通过。 |
| ENC / FORMAT / PARSE | 编码或解压状态无法确认、缺少可识别的文字开头，或结构与时间码检查未通过。 |
| LANG / SHORT / BIG | 语言无法确认、字幕过短或数据超限。 |
| TIME / ALIGN | 两轨格式、时间范围或逐句重合度不符合要求。当前轨成为新的首轨。 |
| STORE / RACE / ERROR | 存储失败、同时到达的请求发生冲突或处理异常。保留原响应。 |
| SKIP | 只在日志中出现。MEDIA 为音视频等媒体类型或容器标记，DATA 为疑似二进制，EMPTY 为无可读正文，OTHER 为缺乏字幕线索，STATUS 为状态不适用。不能据此断言没有字幕。 |

示例 `WAIT TT EN 105 DECODED → OK TT ZS 105 103 FULL` 表示先接收英文，切到简中后合并 103 条。TT 表示 TTML，VTT 表示 WebVTT。EN 为英文，ZS 为简中，ZT 为繁中，ZH 为未细分中文。星号表示语言由文字推测，可能有误。TEXT 为普通文本响应，FULL 为完整字节范围，DECODED 为保留压缩头且正文已是可解析文字的完整范围。

WAIT、OK、其他问题共三类通知，每类五分钟内最多提示一次。由本机存储的时间戳限频，无法可靠记录时不弹窗。日志中的 SKIP 也按类别限频。未见通知可能是限频、客户端设置、缓存或规则未命中。没有任何 AC-N2 日志时，无法确定是否收到目标响应。

## 修订与限制

- N1 在识别正文之前就可能发出 PART，普通媒体分段也会触发。N2 先检查类型与正文特征。范围只覆盖部分文件、缺少可靠边界或内容不明时保留原样，不会覆盖有效首轨。
- 对 206 响应，必须有从第一个字节到最后一个字节的完整范围。普通文本核对 UTF-8 字节数。若保留 gzip、br 或 deflate 标记，只在长度头与范围一致、正文已呈明文且有文档边界时尝试解析。脚本不解压二进制。成功改写完整 206 时更新长度和范围，移除失效的编码、摘要和缓存验证字段。播放器是否接受改写后的响应需实测。
- 只合并同格式长轨，每轨至少 60 条、跨度至少 5 分钟。根据语言和时间轴判断同集，仍可能误配。分段、图像或无法确认的内容不强行合并。若原生播放器只提供真实分段，本版只能定位这一情况。
- 沿用 N1 的 `*.oca.nflxvideo.net` 和原路径参数规则。脚本不主动发请求、不向翻译服务发送字幕、不修改证书或 DRM。脚本自身的短码与通知不包含台词、链接或凭据。代理客户端自身的日志设置独立。
- N2 使用独立的本地存储键。只暂存一条符合条件的字幕文字和时间轴，配对成功即清空，120 秒到期后不再使用。过期数据在下一次命中时清理。若中断或直接停用，本机可能仍有残留。测试期间不要跨集切换。

## 离线验证

使用 Node.js 20 或更高版本运行自拟数据和配置测试。最后两项为 macOS JavaScriptCore 与 Foundation 检查，需本机提供对应工具。

```sh
shasum -a 256 -c SHA256SUMS
node --test tests/netflix.cjs
node tests/routes.cjs
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tests/apple.js
testdir="$(mktemp -d)"
clang -fno-modules -fobjc-arc -framework Foundation tests/foundation.m -o "$testdir/check"
"$testdir/check" Loon/*.plugin Shadowrocket/*.srmodule
```
