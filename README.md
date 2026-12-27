# AC Netflix · 2.2.0 M1 Local MT

Mac 独立实验版。用于没有官方中文字幕的英语节目，支持 Netflix 浏览器播放器收到的英文 TTML。机翻由 Apple 翻译框架在本机执行。助手要保持运行，网页无需安装 Chrome 扩展。

## 快速使用

在已配置好的 Mac 上，先打开助手，保持其窗口运行。FlClash 只开 **AC Netflix · 2.2.0 M1 Local MT**。在 Safari 选英语 CC 后按下表操作。

| 助手显示 | 接下来怎么做 |
| --- | --- |
| 等待英文字幕 | 确认已选英语 CC。若之前已加载，刷新当前集一次。 |
| 翻译中 | 暂停等候。只显示英文属预期行为，无需切到其他语言。 |
| 请刷新同一集 | 在 120 秒内按一次 ⌘R。切回 Safari 前先记下集数和大致位置。 |
| 已返回本机结果 | 播放有对白的片段，保持英语 CC。 |
| 本次未完成 | 先保留英文，检查语言包和助手状态。 |

## 与 2.1.0 的关系

[Universal 2.1.0](https://github.com/c0n2/AC-HBO-FlClash/tree/universal-v2.1.0) 负责 Netflix 官方双轨、HBO Max 和 Disney+。M1 是单独的 Netflix 机翻模式，启用后对命中的英文轨生效，即使影片也有官方中文。它只看当前字幕响应，无法判断该片所有可选语言。**不要同时开启完整 Universal 与 M1。** 如需同时使用 HBO Max 和 Disney+，关掉 Universal，改开 Companion 与 M1。两者的主机范围没有重叠，该组合已做路由模拟检查，待实机验收。

## 安装

M1 包括 Mac 助手和 FlClash 插件两部分。仅导入配置无法翻译。当前只支持同一台 Mac，127.0.0.1 指运行 FlClash 的设备，不会连接局域网内另一台电脑。

需要 Apple Silicon Mac、macOS 15、已能正常工作的 FlClash 官方字幕环境及苹果英中语言包。测试机使用 macOS 15.1。首次在另一台 Mac 上使用，建议检查源码，通过终端在解压目录执行下列命令，自行在本机构建。需要安装 Apple Command Line Tools。构建过程不改动系统工具链。

```sh
zsh helper/build.command
```

1. 打开 AC Local Translate.app。若 Apple 提示下载，请按需选择美国英语和简体中文。等到助手提示正在监听本机。
2. 在 FlClash「工具 → 模块 → ＋ → 通过 URL 导入」使用下方固定版本链接。若远程下载失败，可改为导入 Local 内的 .plugin，点击该模块，在「附件 → 添加本地文件」选择同目录下的 .js 并保持原文件名。
3. 检查仅有一个 Netflix 主机范围、一条字幕响应脚本和一条直连规则。后者只作用于本机 127.0.0.1 的 TCP 49172 端口。停用 2.1.0，开启 M1。
4. 在 Safari 选择英语或英语 CC。若第一次播放时助手显示正在翻译，请先暂停，等助手提示完成后 120 秒内刷新同一集，保留英文轨。不要在翻译途中频繁切集。已缓存英文字幕时也需刷新才会重新触发。原英文保留在上，机翻中文在下。未得到中文的部分仍保留英语。
5. 回退时先关 M1 和 Companion，恢复原 2.1.0 开关，再点助手的「停止并退出」。重新进入影片即可重新使用官方双轨。已下载的系统语言包会保留。

**M1 机翻模块**

```text
https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/netflix-mt-v2.2.0-m1/Install/AC-M1-Netflix.plugin
```

**可选的 HBO 和 Disney+ 共用配置**

```text
https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/universal-v2.1.0/Install/AC-HBO-Disney-Companion.plugin
```

## 实现与边界

- 未更改播放器、系统证书或 DRM。仅处理指定 CDN 上符合范围的明文英文 TTML，非 200、其他语言、不支持的标签和无效时间均原样返回。没有付费翻译接口、云端翻译回退或账号配置。
- 只将去重后的英文片段和本次任务编号以 JSON 提交给本机助手。请求不带原始播放地址、Cookie、账号请求头或字幕时间码。助手仅绑定本机 IPv4 回环，拒绝来自网页的 Origin 请求。仅在可信 Mac 上运行，本机其他程序也可能访问此端口。
- 超过 80 句时，脚本请求等待约 2 秒后先返回英文，助手继续翻译。单批翻译开始前如总耗时已超过 5 分钟，则停止本次任务。助手同一时刻处理一集，按原句索引合并结果。输入与翻译只在助手内存中暂存，最多保留最近一批完成结果 120 秒便于刷新复用，退出助手即停止。模块只写数字统计，不要分享 FlClash 的原始存储、请求日志或播放链接。应用与操作系统的常规缓存、日志不在本脚本控制范围内。
- 机翻可能误译人名、俚语、音效或断句。相同英文复用同一译文，不区分上下文。处理后保留时间和位置，段落中的样式和换行可能折叠。浏览器若不重新请求英文轨，助手无法向已加载的页面补发字幕。
- 未验证其他系统、原生客户端、整季连播或长时间稳定性。遇到问题只需要记录系统、剧集、英语或英语 CC、助手完成状态、刷新次数和大概时间。

## 开发复验

用 Node.js 24 运行。最后五项需要先启动助手，仅使用自拟文本，运行时会替换内存中的上一批结果，不要在等待节目机翻时运行。

```sh
node --test tests/test.cjs
node tests/release.cjs
node tests/read.cjs
AC_LIVE=1 node --test tests/test.cjs
node tests/release.cjs
node tests/roundtrip.cjs
python3 tests/live.py 680
python3 tests/loopback.py
node tests/full-proxy.cjs
```

可在 node tests/release.cjs 后追加 Universal 2.1.0 源码根目录以检查两套配置的路由。最后两项只用于已启用 M1 直连规则的 Mac。它们经本机 FlClash 代理分别验证一句自拟英文和 808 段合成字幕。后者通过 Node.js 执行同一份脚本，模拟播放器的重试，并用系统 XML 解析器检查输出。

tests/read.cjs 仅显示本机最近的数字。code 1 表示开始处理，2 表示已生成双语，3 表示助手未就绪或无法访问，4 表示等待或忙，5 表示翻译请求失败，6 表示返回值不符合预期，7 表示等待超时，8 表示解析或长度限制。n 为原轨段落数，unique 为去重后送译的句数，merged 为生成双语的段落数，ms 为本次响应处理时间。
