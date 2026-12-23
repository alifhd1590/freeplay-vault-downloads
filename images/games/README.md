# Game listing images

One folder per game, named with the same slug as its release tag (`sky-runner-v1.0.0` -> `sky-runner`).

    images/games/<game-slug>/icon.png    square icon, 512x512
    images/games/<game-slug>/1.png       screenshot, 16:9, 1280x720
    images/games/<game-slug>/2.png
    images/games/<game-slug>/3.png

Referenced exactly like the blog images:

    https://cdn.jsdelivr.net/gh/alifhd1590/freeplay-vault-downloads@main/images/games/<game-slug>/<file-name>

Fallback: `https://raw.githubusercontent.com/alifhd1590/freeplay-vault-downloads/main/images/games/<game-slug>/<file-name>`

## Rules

- The slug must match the release tag prefix, so a listing's images, build and tag all read the same.
- Screenshots come from the actual build, not from a store page.
- 1280x720, JPEG or WebP, 100-300 KB each. The icon stays square at 512px so the card grid does not stretch it.
- Never reuse a file name for different content: jsDelivr caches a branch path for up to 12 hours, so a replaced file can serve the old picture. Add a version or hash when a screenshot changes.
- Blog illustrations stay flat in `images/`; only game listing assets go under `images/games/`.
