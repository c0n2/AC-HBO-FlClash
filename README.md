# AC Universal · FlClash 2.1.0

三平台正式版 • Netflix 官方中英双轨 / HBO Max / Disney+

## 选择一种用法

| 想看什么 | 开启模块 | 关闭模块 |
| --- | --- | --- |
| Netflix 官方中英双语，兼看 HBO、Disney+ | Universal | Companion、M1 |
| Netflix 英文机翻，兼看 HBO、Disney+ | Companion 和 M1 | Universal |
| 只看 Netflix 英文机翻 | M1 | Universal、Companion |

**Universal 和 M1 都匹配 Netflix 英文字幕，不要直接同开。** Companion 保留 Universal 的全部七条 HBO、Disney+ 规则，移除了 Netflix。搭配 M1 时只有一个 Netflix 处理脚本。此组合经过路由模拟检查，尚未进行双模块同时开启的实机验收。

## 通过链接安装

复制下面任一配置的原始地址，在 FlClash 的「工具 → 模块 → ＋ → 通过 URL 导入」粘贴。仅在你管理的设备与已有可信代理、证书环境中使用。停用处理相同站点的旧模块，保留以便回退。

**Universal 完整版**，5 个主机范围，8 条脚本规则，6 个文件。

```text
https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/universal-v2.1.0/Install/AC-Universal-FlClash.plugin
```

**Companion 共用配置**，4 个主机范围，7 条脚本规则，5 个文件。

```text
https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/universal-v2.1.0/Install/AC-HBO-Disney-Companion.plugin
```

机翻需要另装 [Netflix 机翻 M1 与 Mac 助手](https://github.com/c0n2/AC-HBO-FlClash/tree/netflix-mt-v2.2.0-m1)。Universal 单独运行时不需要助手。

## 看片方法

- **Netflix** 先选择英语或英语 CC，等英文出现，在 120 秒内选择同一集的官方简体或繁体中文，保持在中文轨。英文显示在上。反向切换也支持，英语 CC 独有的提示可能保留单语。换集后可能需要再切一次。若播放器已缓存两条单语轨，保持英语并刷新同一集，再切中文。纯英文节目不会自动机翻。
- **HBO Max** 需要同时提供英文与简中的 DASH 和 WebVTT 片源。先选英语 CC，必要时切简中再切回。
- **Disney+** 选择英语对应的「官方字幕」双语项。另列的「翻译字幕」可能把字幕发送给外部翻译服务。

## 使用边界

Netflix 仅配对已收到的完整 TTML 时间轴，推荐单窗口播放。第一轨文字与时间会暂存 FlClash 本机持久存储，配对时尝试清空并核验。120 秒是配对有效期，未配对、异常中断或写入失败可能残留，没有后台定时擦除。时间轴不能唯一识别剧集。片段可能漏配、折行或丢失行内样式。跨设备、连播和长时间播放请自行验证。

脚本可以访问命中主机的 HTTPS 流量。Disney+ 组件可能缓存清单地址、使用请求头获取对应字幕或写入共享 DualSubs 设置。请勿公开原始播放地址、账号请求头、台词、存储或请求日志。关闭模块不会移除证书或清空已有缓存。

## 依赖与离线检查

远程脚本在 Install 内固定到具体提交或上游发布版本。Disney+ 引用 [DualSubs Universal 1.7.5](https://github.com/DualSubs/Universal/releases/tag/v1.7.5) 的清单和翻译脚本及 [1.7.6](https://github.com/DualSubs/Universal/releases/tag/v1.7.6) 的合并脚本。HBO 和英文优先脚本见配置中的固定地址。感谢上游维护者。

下载失败时不要启用不完整的模块。Local 文件夹提供本地配置。按 Install 同名配置的 script-path 下载其余五份依赖，核对 tests/check.cjs 内的 SHA-256，使用原文件名添加附件。完整版还需同目录的 AC-Netflix-TTML.js。根目录同名混合配置用于开发校验。

使用 Node.js 24 在本目录运行以下命令。最后一条可以追加本地依赖目录进行三平台交替模拟。测试不访问流媒体。

```sh
node --test tests/netflix.cjs
node tests/release.cjs
node tests/check.cjs
```
