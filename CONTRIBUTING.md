# 贡献指南

## 自托管自己的连接器目录

在 GitHub 选择 **Use this template**（仓库启用模板时）创建独立仓库，或选择 **Fork** 保留上游历史。用 Node.js ≥ 20 打开副本，按[开发手册](https://orbis-sdk.github.io/orbis-connector-starter/)创建连接器。在自己的副本中只保留有权分发的插件，核对清单中的 HTTPS 域名。

运行 `npm run market:build` 后验证索引。在 Settings → Pages 选择 GitHub Actions，运行 **Publish connector subscription**。确认自己站点的 `index.json` 和 ZIP 可访问，再分享该站点的订阅地址。

## 向上游提交改进

欢迎修复协议、工具、模板和文档。请从 Fork 新建分支，一次解决一个问题，说明使用场景、变更前后行为与兼容性。个人目录请留在自己的仓库。

- 只使用 Node.js ≥ 20 标准库。修改解析逻辑时提供最小脱敏 fixture，覆盖正常结果、末页和错误；不要提交账号、令牌、签名链接或个人信息。
- 拒绝未经授权接入第三方商业流媒体或小说网站的 PR，也拒绝绕过登录凭据、付费墙、验证码或其他访问控制的实现。
- 提交前运行以下命令，把结果写入 PR。涉及手册时另运行 `npm run docs:build`。

```sh
npm test
npm run check
npm run market:validate
```

安全问题和版权通知请按 [SECURITY.md](SECURITY.md) 私下联系。
