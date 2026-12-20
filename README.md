# AC HBO Dual Subs · FlClash 1.0.0

在 HBO Max 同时显示官方英文和简体中文字幕，英文在上，简中在下。适用于带 HTTPS 解密和脚本模块功能的 FlClash。节目和播放器需要提供可配对的 DASH 清单与 WebVTT 双轨。

## 通过 URL 安装

复制下面一整行到 FlClash「工具 → 模块 → ＋ → 通过 URL 导入」。

    https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/v1.0.0/releases/1.0.0/AC-HBO-FlClash.plugin

1. 先确认节目能正常播放，再退出播放器。检查模块来源、[脚本源码](https://github.com/c0n2/AC-HBO-FlClash/blob/0e6e797daece3b6262d5e021f5d8c5366e175872/AC-HBO-FlClash.js)和下方权限说明。仅在自己管理、信任证书的设备上启用。
2. 停用其他处理 HBO 字幕的模块。导入后启用 **AC HBO Dual Subs · FlClash 1.0.0 (Remote)**，确认 FlClash 正在运行，HTTPS 解密已开启、证书已信任。
3. 打开模块详情，确认有 1 项主机名、2 条有效脚本，远程文件显示「已下载」。若显示尚未下载，检查网络后点击「重新下载」。请等脚本就绪再开始播放。
4. 重新打开 HBO，从剧集详情页进入，选择 English CC 或 Chinese (Simplified)。建议先用 English CC，观察几句连续对白。

## 本地安装

在解压后的根目录找到同名的 .plugin 和 .js。选择「通过文件导入」并打开 `AC-HBO-FlClash.plugin`。若此时提示启动脚本，可先取消。进入模块详情，选择「添加本地文件」，添加 `AC-HBO-FlClash.js`。启用本地模块，按上面的步骤检查并播放。远程版与本地版二选一。

## 验证范围

| 平台 | 验证情况 |
| --- | --- |
| macOS 15.1 · Safari · FlClash 0.9.6 | 已观察到双语显示和自动换集 |
| Fire TV Stick 4K 初代 · HBO Max · FlClash 0.9.7-pre.2 armv7 | 已观察到英文主轨双语显示 |
| Windows · FlClash | 使用同一个模块。浏览器播放与字幕格式待实测 |
| Android 手机 · FlClash | 使用同一个模块。原生客户端播放待实测 |

上述实机验证使用 RC1 的脚本与规则。正式版沿用同一个脚本提交，保留脚本内的 RC1 注释和存储前缀。版本号看模块名称。原 RC1 可继续使用，切换版本请先停用旧模块。

## 只有单语时

- 如果中途才开模块，先退出播放器，再从剧集详情页重新进入，确保脚本能先收到清单。电视端可完整退出 HBO 再打开。
- 检查节目有无英文和明确标注的简中字幕。音效、时间交叠不足的条目和请求失败的片段可能只有单语。相邻短句合并时，第二句可能稍早显示。
- 一次只处理最新清单。连续一小时未成功合并，或同一清单已超过四小时，请重新进入播放。时限已用模拟时钟验证。
- 不含机器翻译、HLS、内嵌 MP4 字幕、Disney+ 或 iOS 适配。切换回旧版时停用本版，开启旧版并重新进入播放。

## 数据与权限

HTTPS 解密使代理有能力读取匹配主机上的流量。模块仅声明 `*.e.hbo`，两条响应规则处理 MPD 和 WebVTT。脚本只向清单指定的同一字幕主机请求配对字幕，不复制 Cookie 或 Authorization，不自动带 Cookie 或跟随跳转。脚本不调用外部翻译或遥测服务。本地保留配对所需的路径差异片段、字段指纹、时间和计数，不保存完整播放链接或台词。过期键可能留到下次覆盖。停用模块不会自动移除系统证书。

## 校验

在源码目录运行 `node tools/check.cjs --release`，仅使用合成样例、模拟 HTTP 和虚拟时钟。测试环境为 Node 24。参见 [校验清单](releases/1.0.0/manifest.json) 和 [版本记录](CHANGELOG.md)。
