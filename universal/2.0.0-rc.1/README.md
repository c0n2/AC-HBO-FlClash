# AC Universal · FlClash 2.0.0-rc.1

用一个 FlClash 模块播放 Disney+ 和 HBO Max 的中英双字幕，目标顺序为英文在上、中文在下。此为首个整合候选版。两个来源模块已分别通过 Windows 实机播放，整合版已通过模拟测试，仍待实机验收。

## 安装

1. 先退出两个播放器。在 FlClash 中关闭 Universal G3、AC HBO 独立版和其他处理相同字幕的模块。保留旧模块以便回退。
2. 打开「工具 → 模块 → ＋ → 通过 URL 导入」，粘贴下方地址。也可从本地文件导入同一份 `.plugin`。两种方式都需要联网下载脚本。

   ```text
   https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/universal-flclash/universal/2.0.0-rc.1/AC-Universal-FlClash.plugin
   ```

3. 仅在自己管理、信任本机证书的设备上使用。检查代理与 HTTPS 解密状态，只启用 **AC Universal · FlClash 2.0.0-rc.1** 这一份字幕模块。应有 **4 项主机名、7 条有效脚本规则**，引用 5 个不同的 JS 文件。等下载完成再打开播放器。
4. 若脚本未下载齐，请在模块详情重新下载。仍有无效规则时请记录规则名称和错误类型，避免分享账号信息或播放链接。

## 实机验收

全程保持同一个模块开启。每次从影片详情页进入，选择有英文、中文两条官方字幕的节目。

| 顺序 | 操作 | 观察点 |
| --- | --- | --- |
| 1 · Disney+ | 选择英语对应的「官方字幕」双语项 | 连续几句对白英上中下，无重复 |
| 2 · HBO Max | 先选 English CC，先观察再切简中，最后切回英文 | 分别记录首次播放和换轨后的结果，确认没有 G3 标记 |
| 3 · Disney+ | 回到另一部影片或另一集，重选官方双语 | 不需要切换模块，无上一部内容残留 |

若只显示单语，先确认脚本已下载，再完整退出播放，从详情页重进。若仍然失败，请记录系统、浏览器、服务、选择的轨道、换轨前后的结果。回退时关闭整合版，播放 HBO 只开 1.0.0，播放 Disney+ 只开 G3。

## 兼容范围和隐私

- HBO 保留 [1.0.0](https://github.com/c0n2/AC-HBO-FlClash/releases/tag/v1.0.0) 的两条响应规则和同一份 JS。支持 DASH 清单及可配对的官方英文和简中 WebVTT。时间不匹配的条目可保留单语。未加入旧 G3 的 HBO HLS、翻译或诊断脚本。
- Disney+ 沿用 [G3](https://github.com/c0n2/Universal/blob/4f80c8bc70580059021b42a72e2d29c4ecc514b5/ac/rc2-g3/AC-Universal-TV-RC2-Google-G3.plugin) 的 HLS 清单、字幕列表、双语与翻译选项，限制主机与路径。保留 ac.5 的英文在上设置脚本，使用固定提交。它会把共享的 DualSubs 字幕位置设为 Forward，可能影响其他读取同一设置的模块。
- Disney+ 清单和翻译脚本引用 [DualSubs Universal v1.7.5](https://github.com/DualSubs/Universal/releases/tag/v1.7.5)。合并脚本单独使用 [v1.7.6](https://github.com/DualSubs/Universal/releases/tag/v1.7.6)，处理 v1.7.5 在单片段模拟中调用未定义 log 的问题。感谢 DualSubs 上游项目。远程脚本来自各自仓库，使用前请审阅。
- HTTPS 解密范围为 `*.e.hbo`、`*.media.dssott.com`、`*.media.starott.com`、`*.prod.dssedge.com`。Disney+ 的第三方脚本可读取请求、缓存清单与字幕地址、沿用请求头获取配对字幕。使用翻译选项时，字幕可能发送给 Google 等翻译服务。希望只用官方字幕时请选择官方双语项。停用模块不会卸载系统证书或清空已有缓存。

## 复现测试

在本目录下使用 Node.js 20 或更高版本，无需安装额外依赖。

```sh
node build.cjs --check
node tests/check.cjs
```

第一条命令校验两个源配置的 SHA-256 并重建比对。第二条检查规则并下载 5 个脚本，校验摘要后用模拟请求运行。不访问流媒体服务器或翻译服务。检查主机与路径过滤、单片段与多片段、HBO 双向换轨、两个平台交替处理时的存储隔离和字幕顺序。翻译仅检查菜单和规则。此测试不能代替 FlClash 实际导入和播放。

也可向两条命令追加本地依赖目录，内含 G3.plugin、HBO.plugin 和五个原名脚本。直接运行 `node build.cjs` 会重建本目录的插件文件。
