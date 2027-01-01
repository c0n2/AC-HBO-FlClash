# AC N4 · Netflix iOS 官方双字幕跨段测试

N4 是单独的 Netflix 官方双字幕测试版，目标是英文在上、中文在下。沿用 [N3b](https://github.com/c0n2/AC-HBO-FlClash/tree/ea39acf3c1405ccd74c3ccffd9e803242f61490a) 的响应范围，只处理播放器实际请求的明文字幕。没有机翻，不主动下载另一种语言。请保留旧版，一次只启用一个字幕插件。

## 固定安装链接

| 客户端 | 配置 | 入口 |
| --- | --- | --- |
| Loon | [AC-NF-Diagnostic-R4.plugin](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/3a7beb8a250b5e11c56a6d4915d9936845ca23f3/Loon/AC-NF-Diagnostic-R4.plugin) | 插件 |
| Shadowrocket | [AC-NF-Diagnostic-R4.srmodule](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/3a7beb8a250b5e11c56a6d4915d9936845ca23f3/Shadowrocket/AC-NF-Diagnostic-R4.srmodule) | 模块 |
| Stash | [AC-NF-Diagnostic-R4.stoverride](https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/3a7beb8a250b5e11c56a6d4915d9936845ca23f3/Stash/AC-NF-Diagnostic-R4.stoverride) | 覆写 |

### 试用

1. 在已有脚本环境下，暂时关闭 N3b 和其他 Netflix 字幕脚本，保留配置。导入所用客户端对应的文件，单独启用 N4，确认已下载 AC-N4-Netflix-Official。无需为本次升级更换证书。
2. 选择有官方英中双轨的长剧。先选中文，看到几句后在两分钟内切到英语 CC，在英语 CC 上继续播放。反向也可以。若播放器已缓存，切换时可能不产生新请求。
3. 进入新分段或下一集后，如果只有一种语言，请在同一集内再切换一次另一轨。缺第二种语言时不会自行补全。两次请求时间差、播放器缓存、字幕定位样式和可用字节都可能影响效果。
4. 回退时先停用 N4，再恢复原配置。保留 N3b 的固定入口和独立存储。遇到异常无需清除代理应用的数据。

## 跨段处理的边界

- 遇到 206 明文 WebVTT，只处理能够确认边界的完整字幕块。验证 UTF-8 字节数、时间映射、语言与时间轴。保留断开的开头和结尾，各单元字节数及返回的范围不变。必要时省略部分定位样式，可能改变字幕位置。空间不足时保留原内容。
- 首轨最多保留两个相邻分段，按语言、文件大小、范围顺序及字幕时间筛选。每个重叠区间至少 14 秒，双方各至少 8 条，分别验证前、中、后三段的时间锚点。支持乱序到达、一个目标段横跨两个首轨段，或一个首轨段对应两个不同的目标段。完整 TTML / WebVTT 仍按一条长轨处理。
- 每个分段自收到起最多 120 秒可用。首次配对后最多再用 15 秒，仍受原始 120 秒限制，重取和拆分不延时。过期在下次符合规则的响应到达时清理。停用、应用退出或写入异常可能导致本机残留。只保存一个语言方向的首轨文字，目标轨只留校验信息、范围和时间。
- 不读取账户资料、请求头或播放清单，不记录播放链接，不修改证书或 DRM。仅匹配原有 *.oca.nflxvideo.net 规则。同集判断依赖时间和内容特征，没有可靠的剧集 ID。相同时间轴仍有误配风险，建议同一时间只播放一集。
- 仅有一种语言、时间不对应或已超时，均无法保证连续双语。自动进入下一集和自动取得两种字幕是两件事。

## 本机诊断

Loon 可在「配置 → 数据持久化 → 读取指定数据」输入小写 `ac4`。保留最近十条短码，行首为本小时已过秒数。不要导出整份数据。脚本的提示不包含原文、网址或凭据。客户端自己的日志设置独立。

| 标记 | 含义 |
| --- | --- |
| WIN | 分段条数、起止秒数、单元数 |
| WAIT / NEXT / SAME | 暂存首轨、保留相邻段、首轨重复 |
| OK / REPLAY | 已生成双语响应、已为重取重新生成。两个数字分别为参与对齐的目标条数和实际改写条数，实际画面需另行检查 |
| CROSS / SPLIT | 目标段跨两个首轨段、同一首轨段收到第二个独立目标段 |
| NEED / TIME / ALIGN | 缺少对应轨、时间或格式不符、对齐证据不够 |
| SLICE / NOHDR / SIZE / EDGE / SPACE | 范围或边界不符、长度异常或没有足够字节空间 |
| LANG / PARSE / SHORT / BIG / FORMAT / ENC | 无法确定语言、解析失败、过短、过大、未知格式或编码 |
| RACE / STORE / NOKEEP / ERROR / SKIP | 存储冲突、存储失败、重取缓存未保存、脚本异常或其他内容跳过 |

EN、ZS、ZT、ZH 分别表示英语、简体、繁体和未区分的中文，星号表示根据正文推断。推断中文时不自行简繁转换。

## 自拟数据离线复测

在项目目录执行 `sh tests/check.sh`。需要 Node.js 20 以上、Ruby 和 shasum。在 macOS 上还会运行 JavaScriptCore 与 Foundation 正则测试。客户端接口模拟和配置检查不能代替真机播放。
