# Freeplay Vault - downloads

Public download host for the games listed on Freeplay Vault. No account is needed to download.

## How it is organised

One release per game, not one release for the whole store.

- Tag: `<game-slug>-v<version>`, for example `sky-runner-v1.0.0`
- Asset: the build itself - installer or `.exe` for Windows, `.apk` for Android, `.zip` for a web or desktop bundle
- Release notes: short description, version, size and platform, so the listing page has honest facts to show

## Install button URL

```
https://github.com/alifhd1590/freeplay-vault-downloads/releases/download/<game-slug>-v<version>/<file-name>
```

Filled example:

```
https://github.com/alifhd1590/freeplay-vault-downloads/releases/download/example-game-v1.0.0/example-game-1.0.0.zip
```

That link starts the download straight away: no page in between, no GitHub account, no extra click.

## Limits

- Each asset file must be under 2 GiB. There is no limit on the total size of a release.
- Keep this repo public. In a private repo every download needs a signed-in GitHub account, which rules out one-click links.

## Adding a game

1. Releases, then "Draft a new release".
2. New tag `<game-slug>-v<version>`, target `main`.
3. Title: game name and version.
4. Attach the build, then publish.
5. Copy the asset link into the store listing.
