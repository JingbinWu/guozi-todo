# Windows 代码签名（SignPath Foundation）

本项目使用 [SignPath Foundation](https://signpath.org/) 为开源项目提供的免费代码签名：证书由 SignPath Foundation 持有，只有 GitHub Actions 从本仓库的 tag 构建出的安装包才会被签名。

> 代码签名需要外部证书/服务，仓库本身不保存任何私钥。下面的账号申请与审核需要项目维护者完成；申请通过后，把 4 个变量和 1 个 secret 配到 GitHub，发布工作流就会自动签名。

## 1. 申请前置

- 项目是公开仓库，且有 OSI 认可的开源许可（本仓库已加入 [MIT LICENSE](../LICENSE)）。
- 有明确的签名策略：[code-signing-policy.md](code-signing-policy.md)。
- 所有构建都在 GitHub 托管的 runner 上完成（当前 `windows-latest` 即满足）。

在 <https://signpath.org/> 提交开源项目申请，说明项目地址、维护者、使用场景，并链接上面的签名策略。

## 2. SignPath 侧配置

申请通过后，在 SignPath 控制台完成：

1. 创建 Organization，安装并授权 [SignPath GitHub App](https://github.com/apps/signpath)（访问本仓库）。
2. 添加 Trusted Build System **GitHub.com**，并关联到项目。
3. 创建 Project（例如 `guozi-todo`），记下 **project slug**。
4. 创建 Artifact Configuration，选择 ZIP 里的 PE 文件签名，内容可以是：

   ```xml
   <artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
     <zip-file>
       <pe-file path="*.exe">
         <authenticode-sign/>
       </pe-file>
     </zip-file>
   </artifact-configuration>
   ```

   安装包文件名是 `果子待办_<version>_x64-setup.exe`，用 `*.exe` 即可匹配；如果也想签便携版 exe，把它一起放进同一个 artifact。

5. 创建 Signing Policy（建议 production），记下 **signing policy slug**。
6. 创建一个 API Token（只授予该项目的 submitter 权限）。

## 3. GitHub 配置

在仓库 **Settings → Secrets and variables → Actions** 添加：

| 类型 | 名称 | 内容 |
| --- | --- | --- |
| Secret | `SIGNPATH_API_TOKEN` | 上一步创建的 API Token |
| Variable | `SIGNPATH_ORGANIZATION_ID` | SignPath Organization ID |
| Variable | `SIGNPATH_PROJECT_SLUG` | 项目 slug |
| Variable | `SIGNPATH_SIGNING_POLICY_SLUG` | 签名策略 slug |
| Variable | `SIGNPATH_ARTIFACT_CONFIGURATION_SLUG` | Artifact Configuration slug |

没有配置 `SIGNPATH_API_TOKEN` 时，发布工作流保持现在的行为：直接发布未签名安装包。

## 4. 发布流程

1. 更新版本号并提交。
2. 打 tag 并推送：`git tag -a v0.2.2 -m "果子待办 v0.2.2"; git push origin main v0.2.2`
3. `Release` 工作流：
   - 在 `windows-latest` 上执行 `pnpm tauri build`；
   - 把未签名安装包上传为 GitHub Actions artifact；
   - 提交 SignPath 签名并等待完成；
   - 用签名后的安装包创建 GitHub Release。
4. 打开 Release 页面，安装包应显示签名；下载后可用：

   ```powershell
   signtool verify /pa /v "果子待办_0.2.2_x64-setup.exe"
   ```

   预期签名者：**SignPath Foundation**，并带 RFC 3161 时间戳。

## 5. 注意事项

- SignPath 只对 GitHub Actions 上传的 artifact 签名，不能用它签本地文件；本地构建仍是未签名的。
- 免费版要求项目持续开源、无专有组件、构建全程使用 GitHub 托管 runner。
- 首次拿到证书后，SmartScreen 信誉仍需要一段时间积累；安装包签名能消除“未知发布者”，但不等于立刻零提示。
- 当前只签 NSIS 安装包；安装后目录里的 `guozi.exe` 由安装包释放，本身未单独签名。如果后续要发布便携版，可以把 `guozi.exe` 一起打进 artifact 并用同一套配置签名。
