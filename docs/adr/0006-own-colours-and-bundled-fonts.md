# Own fixed colours and bundled fonts instead of Material You and the system font

The app looked bland and read as a web form. It gets its own look: a fixed light and dark palette in which green means Home and blue means Public, and the Barlow and Barlow Condensed fonts bundled in the APK. The system decides only between light and dark. The rules are in [`visual-language.md`](../visual-language.md). Details: map [#146](https://github.com/jiricmi/car-battery-pricing/issues/146), research [#147](https://github.com/jiricmi/car-battery-pricing/issues/147), spec [#157](https://github.com/jiricmi/car-battery-pricing/issues/157).

## Considered Options

- **Material You** (colours from the wallpaper): the colours carry meaning here, and a palette that differs per phone could make Home and Public look alike, and its contrast can't be checked in advance. Rejected.
- **System font**: no extra size, but it differs between phones and has no guaranteed condensed cut for the large amounts. Kept only as a fallback.
- **Fonts from a CDN**: needs network access, which [ADR 0003](0003-no-network-access-apk-requests-no-permissions.md) rules out. Rejected.

## Consequences

- The app doesn't match the phone's theme. Only the themed launcher icon takes the system's colours.
- A new colour has to be added to the table in `visual-language.md`, for light and dark, with its contrast checked.
- The APK grows by about 110 KB (latin and latin-ext only). The font and icon packages are `dependencies`, so their licenses get into `THIRD_PARTY_NOTICES.txt`.
- The CSP blocks `data:` URLs, so Vite must not inline small assets (`build.assetsInlineLimit: 0`), and `check:csp` fails on a build that has one.
