# AC N1 · Netflix iOS 官方双字幕诊断 R1

用于排查 iPhone 和 iPad 原生播放器切换字幕后仍然单语的情况。此版只处理 Netflix 的特定字幕响应，尝试本地合并官方英中字幕，同时报告进度。无需 Google 或翻译助手。没有 HBO 或 Disney+ 规则。原三平台版本保持不变。

## 只选一个客户端测试

| 客户端 | 远程安装地址 | 入口 |
| --- | --- | --- |
| Loon | [AC-NF-Diagnostic-R1.plugin](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/9bf1c4fb4675bbf2c76eff2f2c9b549c19e54524/Loon/AC-NF-Diagnostic-R1.plugin) | 配置 → 插件 |
| Shadowrocket（小火箭） | [AC-NF-Diagnostic-R1.srmodule](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/9bf1c4fb4675bbf2c76eff2f2c9b549c19e54524/Shadowrocket/AC-NF-Diagnostic-R1.srmodule) | 配置 → 模块 |

1. 退出当前播放，先临时停用 AC Manual RC1、Google 版、G3 和其他字幕模块，保留文件。在现有可用的 HTTPS 脚本环境中，长按上表链接复制网址，导入并单独开启 N1。确认脚本已下载。
2. 重新进入 Netflix，选择一集有英文和简体或繁体中文、此前未打开过的长剧。先选英语或英语 CC，等两句对白或收到 WAIT，再在两分钟内切一次中文并停在中文。若默认已选中文，也能按相反顺序测试。请只用一个播放器。
3. 留意标题以 AC-N1 开头的本地通知。没有通知时可以在客户端脚本日志里只查 AC-N1。不要发送整份日志、完整播放网址、台词、账号或凭据。
4. 反馈客户端、短码顺序和是否双语即可。例如 `Loon，WAIT TT EN 100 → OK TT ZS 100 95，画面双语`。若没有任何短码，请区分“没有通知且日志也没有 AC-N1”和“没有通知，未查看日志”。
5. 测完关闭 N1，再恢复原来的三平台配置。无需更换证书或更改系统安全设置。

## 怎样读短码

| 短码 | 当前观测 |
| --- | --- |
| WAIT | 已暂存一条符合条件的轨道。切到另一种语言。若切换后仍只有 WAIT，记下各次的语言。 |
| OK | 脚本已返回合并后的内容。后面依次是目标轨格式、语言、原条数、配对条数。仍需确认播放器是否实际显示。 |
| STORE | 本机首轨暂存或回读失败。 |
| SHORT / PART | 轨道过短或是局部响应。 |
| LANG | 不能可靠确定英中语言，或收到的是其他语种。 |
| FORMAT / EMPTY / PARSE | 格式无法识别、未取得文字、时间码或结构不支持。 |
| TIME / ALIGN | 两轨的格式、时间范围或逐句对齐未通过校验。当前轨作为新的首轨。 |
| BIG / STATUS | 长度超限或响应状态不受支持。 |
| RACE / ERROR | 请求交叠或脚本异常，保留原字幕。 |
| 没有任何短码 | 暂不能确定规则是否触发。也可能是客户端通知或日志不可见、播放器使用了缓存或走了其他格式。 |

TT 表示 TTML，VTT 表示 WebVTT。EN 是英文，ZS 是简中，ZT 是繁中，ZH 是未细分的中文。星号表示按多句文字推测语言，可能误判。重复通知会合并，逐次短码可在脚本日志中查看。

## 数据与边界

- 仅处理 `*.oca.nflxvideo.net` 下符合固定参数模式的响应。脚本不发子请求，不访问账户或播放清单，不修改 DRM 或系统证书。
- 只在设备本地暂存一条完整字幕的文本和时间轴。配对成功清空，120 秒后不再用于配对。过期清理依赖下一次匹配的响应，中断或直接停用可能在本机留有数据。脚本自己的日志和通知仅含短码、分类、数字与固定提示，不含台词和链接。客户端自身的请求日志另有设置。
- 只处理可读的长篇整轨，至少 60 条、跨度至少 5 分钟。保留原有跨集时间轴和配对率检查。不会自动翻译漏配内容。分段、图像字幕及无法取得文本的请求保留原样。
- R1 保留有效首轨直到匹配、过期或换成其他有效轨道。短轨、空响应或无关语言不会直接清掉它。增加通用中文标签、响应头语言、完整 WebVTT 及返回完整文件且长度可核实的 206 响应支持。
- 已完成模拟回放和 macOS JavaScriptCore、Foundation 兼容性检查。尚待 iPhone 或 iPad 实机验收。这些离线结果不能确定具体设备上单语的根因。

## 离线测试

使用 Node.js 20+。测试只使用自拟字幕和模拟响应。

```sh
shasum -a 256 -c SHA256SUMS
node --test tests/netflix.cjs
node tests/routes.cjs
```

Mac 上如有对应工具，可另行验证 JavaScriptCore 及 Foundation 正则表达式。

```sh
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tests/apple.js
clang -fno-modules -fobjc-arc -framework Foundation tests/foundation.m -o ./test-n1
./test-n1 Loon/*.plugin Shadowrocket/*.srmodule
```

[原 AC Universal iOS Manual RC1](https://github.com/c0n2/AC-HBO-FlClash/tree/ios-manual-v2.3.0-rc.1)
