# Code signing policy

This document describes how Windows release artifacts of **果子待办 (Guozi Todo)** are built, signed and verified.

## Project

- Project: 果子待办 / Guozi Todo — a local-first Windows todo app (Tauri 2 + React + SQLite)
- Repository: <https://github.com/JingbinWu/guozi-todo>
- License: MIT, see [LICENSE](../LICENSE)
- Maintainer: [JingbinWu](https://github.com/JingbinWu)

## Signing scope

Only artifacts built from this repository's source code are signed. The Windows NSIS installer is signed through the **SignPath Foundation** free code-signing service for open-source projects; the signing certificate is issued to SignPath Foundation, which vouches that the binary was built from this repository by its GitHub Actions workflow.

Signed artifacts:

- `果子待办_<version>_x64-setup.exe` — Windows x64 NSIS installer

If portable builds are added in the future, they will be listed here and signed the same way.

## Build and signing process

1. A maintainer pushes a version tag (`v*`) to the public repository.
2. [`.github/workflows/release.yml`](../.github/workflows/release.yml) runs on a **GitHub-hosted** `windows-latest` runner.
3. The workflow checks out the tagged commit and builds the installer with `pnpm tauri build`.
4. The unsigned installer is uploaded with `actions/upload-artifact` (v4+) so the artifact is stored by GitHub.
5. `signpath/github-action-submit-signing-request` submits that artifact to SignPath together with the GitHub origin metadata. SignPath verifies the build ran in this repository's workflow on GitHub-hosted runners before signing.
6. The signed installer is downloaded back and published to the GitHub Release for the same tag.

There is no manual signing path: signing requests are only created by the release workflow for tag builds. Arbitrary or locally built binaries are never submitted for signing.

## Verification

Users can verify the signature on Windows:

```powershell
signtool verify /pa /v "果子待办_0.2.2_x64-setup.exe"
```

Expected signer: **SignPath Foundation** (issued by a publicly trusted CA), with a valid RFC 3161 timestamp.

The GitHub Release page also links the workflow run and the SHA-256 digest of the uploaded asset, so the downloaded file can be matched against the build log.

## Security and key handling

- No code-signing private key is stored in this repository, in GitHub secrets, or on maintainers' machines.
- SignPath performs the signing in its own environment; the repository only stores a SignPath API token with submitter permission (GitHub Actions secret).
- The SignPath GitHub App is installed for origin verification, so signing requests cannot be forged from outside the workflow.
- The project contains only open-source components; there is no proprietary code in the signed package.
- Version tags are created by the maintainer after review; the workflow fails closed if signing is configured but unavailable.

## Contact

Questions about the project or this policy: open an issue at <https://github.com/JingbinWu/guozi-todo/issues>.
