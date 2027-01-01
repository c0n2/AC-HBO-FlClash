# AC N3b · Netflix iOS 官方双字幕重取测试 R3b

供 iPhone / iPad 原生播放器短测。先选一个语言，再切换到另一个语言。符合条件时尝试显示英文在上、中文在下。仅支持官方明文 TTML 与 WebVTT，无在线翻译。此分支保留 N2 的域名和路径规则，与其他版本分开使用。已验证离线回放，实际显示效果需要在设备上核实。

| 客户端 | 固定链接 | 入口 |
| --- | --- | --- |
| Loon | [AC-NF-Diagnostic-R3.plugin](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/d1f2543b72f87e1a160ac829d9a37530b5482b4e/Loon/AC-NF-Diagnostic-R3.plugin) | 配置 → 插件 |
| 小火箭 Shadowrocket | [AC-NF-Diagnostic-R3.srmodule](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/d1f2543b72f87e1a160ac829d9a37530b5482b4e/Shadowrocket/AC-NF-Diagnostic-R3.srmodule) | 配置 → 模块 |

## 怎样试用

1. 退出播放，在已配置的客户端中临时停用 N1、N2 和其他会处理 Netflix 字幕的插件。保留旧版，复制上表对应链接并导入，单独启用 N3。确认客户端已下载 AC-N3-Netflix-Official。无需改动证书。
2. 只用一个播放器，选择有官方英语和中文、尚未缓存的一集长剧。先看几句英语或英语 CC，收到 WAIT 或看到英文后，在两分钟内切到简中或繁中并停留。中文先到也可反向测试。看几句对白，确认实际显示。
3. 如果没有通知，Loon 可在「配置 → JS 脚本 → 数据持久化 → 读取指定数据」输入小写 `ac3`。只需要报告本次短码和实际效果。请勿导出整份记录或发送播放链接、台词及账户信息。
4. 如需回退，停用 N3 后恢复原插件。请勿同时启用多个字幕处理版本。

## N3b 的 WebVTT 分段实验

- 保留 N3 初版的完整轨逻辑和重取时限。在 HTTP 206 返回明文 WebVTT 分段时，先核对字节长度、结构和时间轴。只使用当前响应中的完整字幕块，不补请求。保留两端不完整的内容。首轨只暂存一个片段，后续片段可能替换它。两次切换只能尝试覆盖重叠的那段时间。
- 共同区间至少 14 秒、双方各至少 8 条可读字幕，分三段检查时间锚点。语言和同集判断依赖文字及时间码，存在误判可能。请只在同一集内短测。
- 需要空间时可省略合并行的定位样式，保留原时间码，可能改变位置。每个独立 WebVTT 单元保持字节数不变，无法容纳的单元保持原样。如果原版字幕不再可用，请停用本插件，重新进入播放。
- [初版 N3 的两条链接与说明](https://github.com/c0n2/AC-HBO-FlClash/tree/d4f9985684f31c3e292f357aac4f6a8749666b93) 仍然保留。请勿叠加运行。

## 如何读记录

本机 `ac3` 显示最近十条简要事件，行首数字为 UTC 当前小时内已过的秒数，跨小时归零。独立于弹窗限频。TT、VTT 分别代表 TTML、WebVTT。EN、ZS、ZT、ZH 分别代表英语、简中、繁中和其他中文标签。星号代表推测语言。TEXT、FULL、DECODED 分别表示普通文本、完整范围和保留压缩标记的已解码正文。

| 短码 | 解释 |
| --- | --- |
| WIN | WebVTT 分段条数、起止时间（秒）、单元数。WINDOW 表示按分段处理。 |
| EDGE / SPACE | 不能确认分段结构或字节空间不足，保留原样。HEAD、MID、TAIL 后的数字为时间箭头和文件头数量。 |
| WAIT / SAME | 已保留首轨，或又收到了同一首轨。首轨重复不延期。 |
| OK | 成功生成合并结果，准备交回客户端。数字为目标轨总条数和合并数。播放器是否采用仍需目测。 |
| REPLAY | 在有效期内再次收到匹配的目标轨，已重新生成双语响应，不再弹窗。 |
| NOKEEP | 可选的重取缓存写入失败，仍尝试交回首次合并结果。 |
| SLICE / NOHDR / SIZE | 只收到一段、范围信息不完整或长度冲突。 |
| LANG / FORMAT / ENC / PARSE | 语言或文本类型不明确、编码无法核实或解析失败。 |
| SHORT / BIG | 轨道过短或超限。 |
| TIME / ALIGN | 格式、时间范围或逐句对齐不足，当前轨作为新首轨。 |
| SKIP | 未取得明确字幕线索的响应等，保留原样。跳过类按类别限频记录。 |
| RACE / STORE / ERROR | 请求重叠、缓存故障或异常，保留原响应。 |

## 边界与隐私

- 仅处理 N2 原有 `*.oca.nflxvideo.net` 下符合路径规则的响应。不发子请求，不触碰账户、证书或 DRM。完整轨至少 60 条、跨度至少 5 分钟。WebVTT 分段独立验证。不拼接不同请求。
- 只保留一条首轨的文字、时间轴与比对信息。配对成功后保留首轨最多 15 秒，从最初存入算起合计最多 120 秒。后续匹配响应触发过期清理，停用或中断可能在设备上留有数据。不同轨道或换集可能触发新一轮配对。
- 重取须满足格式、语言、正文长度、两项本机内容校验及逐句时间轴检查。内容校验用于区分常规重取，仍可能碰撞。不会仅按相近时长对重取结果复用，也不会在重取时延长有效期。播放器如果复用首轨、只给无法对齐的分段或不采用返回内容，可能仍为单语。
- 本机短码不含台词、标题、链接或凭据。通知、短码和首轨分开存放。客户端本身的日志设置独立。旧分支与旧版存储保留。

## 自拟数据离线验证

使用 Node.js 20 以上。后两项兼容性测试在 macOS 上运行。

```sh
shasum -a 256 -c SHA256SUMS
node --test tests/netflix.cjs
node tests/routes.cjs
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tests/apple.js
testdir="$(mktemp -d)"
clang -fno-modules -fobjc-arc -framework Foundation tests/foundation.m -o "$testdir/check"
"$testdir/check" Loon/*.plugin Shadowrocket/*.srmodule
```
