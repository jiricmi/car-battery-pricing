# The APK is published on GitHub Releases, signed only on the laptop

[ADR 0001](0001-capacitor-apk-instead-of-pwa.md) allowed no publishing at all: the APK went from the laptop to one phone over ADB. The repo is public anyway, so anyone may now also download the signed APK from GitHub Releases, as is, without support. It is the only distribution channel; there is still no web hosting. `npm run release` builds and signs the APK on the laptop and uploads it as a draft, which is published by hand after trying it on the phone.

## Considered Options

- **Build and sign in GitHub Actions on a tag**: less manual work, but the release keystore would have to be a CI secret. Whoever got it could sign an update that installs over the app, and replacing the key is hard. Not worth it for a few releases a year. Rejected.
- **Register for Android developer verification**: a limited distribution account is free, but covers at most 50 devices, each authorized individually, which doesn't suit public downloads. A full account costs $25 and needs identity verification, too much for a hobby app. Rejected for now; can be done later.
- **Tell the user about updates in the app**: needs network access, which [ADR 0003](0003-no-network-access-apk-requests-no-permissions.md) rules out. Rejected.

## Consequences

- Once verification is enforced (globally from 2027), the downloaded APK can be installed only over ADB or through Android's advanced flow. The README says so.
- CI stays without secrets, so nothing but the release script proves that an APK matches its tag: it builds only from a clean `main` that equals `origin/main` and passed CI.
- The script compares the APK's certificate with the known one, so an APK signed with a wrong key is never uploaded.
- Immutable releases are turned on in the repo: a published APK or tag can't be changed, a fix needs a new version. The first release is 1.3; older versions are not added.
- Publishing the APK redistributes its libraries, so their licenses are in `THIRD_PARTY_NOTICES.txt`, attached to every release.
