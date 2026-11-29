# TypeScript + Vite instead of no-build vanilla JS

The brief asks for vanilla JS with no build step. But the Capacitor APK ([ADR 0001](0001-capacitor-apk-instead-of-pwa.md)) already requires Node/npm and a `cap sync` step, so "no build" no longer saves a toolchain. We write TypeScript (`strict`) and build it with Vite (`vanilla-ts` template, no UI framework, no PWA plugin), output `dist/` = Capacitor `webDir`. `npm run build` runs `tsc --noEmit` first, because Vite doesn't check types. Tests use Vitest. Details: research on [#4](https://github.com/jiricmi/car-battery-pricing/issues/4), decision on [#6](https://github.com/jiricmi/car-battery-pricing/issues/6).

## Considered Options

- **JS + JSDoc + `@ts-check`**: same types without a build, but types live in verbose comments, and it's a less common syntax for a TS newcomer to learn. Rejected.
- **TS + plain `tsc`**: fewer dependencies (31 MB vs 67 MB), but needs a script to copy HTML/CSS and has no dev server. Rejected.
- **`node --test`** instead of Vitest: zero dependencies, but limited to erasable TS syntax and configured separately from Vite. Rejected.
