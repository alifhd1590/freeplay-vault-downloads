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

### A listing's link is pinned to its tag

The URL names one tag, so it always serves exactly that build. When a game ships an update, you create a new tag and the listing's install URL has to move to it. Skip that step and the button keeps serving last month's build without any error - the download just quietly works on the old file. GitHub's `/releases/latest/download/<file>` shortcut does not solve this: it points at the newest release in the whole repository, not per game.

## Size limits and how to upload

- Each asset file must be under 2 GiB. There is no limit on the total size of a release, and no bandwidth limit.
- Keep this repo public. In a private repo every download needs a signed-in GitHub account, which rules out one-click links.

Two ways to get a build in:

1. Small files, up to 25 MiB: Releases, "Draft a new release", attach the file on the page. Fine for a small zip, not for a real game build.
2. Anything bigger, up to 2 GiB: upload through the GitHub API with a fine-grained token that has this one repository and Contents: Read and write - that permission is what covers releases and their assets. The upload host is uploads.github.com, not api.github.com:

```
curl -X POST \
  -H "Authorization: Bearer $GITHUB_TOKEN" \
  -H "Content-Type: application/octet-stream" \
  --data-binary @build.zip \
  "https://uploads.github.com/repos/alifhd1590/freeplay-vault-downloads/releases/<release-id>/assets?name=build.zip"
```

Get `<release-id>` from `https://api.github.com/repos/alifhd1590/freeplay-vault-downloads/releases/tags/<tag>`. Measured: a 30 MB asset goes up in about 3 seconds this way.

## Adding a game

1. Releases, then "Draft a new release".
2. New tag `<game-slug>-v<version>`, target `main`.
3. Title: game name and version.
4. Attach the build, then publish.
5. Copy the asset link into the store listing, and note the tag it is pinned to.
