{
  description = "Nabito: dev shell with Node, JDK, Android SDK and adb";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { nixpkgs, ... }:
    let
      systems = [ "x86_64-linux" ];
      forAllSystems =
        f:
        nixpkgs.lib.genAttrs systems (
          system:
          f (
            import nixpkgs {
              inherit system;
              config = {
                allowUnfree = true;
                android_sdk.accept_license = true;
              };
            }
          )
        );
    in
    {
      devShells = forAllSystems (
        pkgs:
        let
          # Must match android/variables.gradle (compileSdkVersion) and the
          # build-tools version the Android Gradle Plugin expects.
          platformVersion = "37.0";
          buildToolsVersion = "37.0.0";

          android = pkgs.androidenv.composeAndroidPackages {
            platformVersions = [ platformVersion ];
            # 36.0.0: default of AGP 9.4, used by the Capacitor plugin modules
            # in node_modules (release build). The SDK is read-only, so AGP
            # cannot download it itself.
            buildToolsVersions = [ buildToolsVersion "36.0.0" ];
            includeEmulator = false;
            includeSystemImages = false;
            includeNDK = false;
          };
          sdk = "${android.androidsdk}/libexec/android-sdk";
          # Capacitor 9 compiles with Java 21 (sourceCompatibility VERSION_21).
          jdk = pkgs.jdk21;
        in
        {
          default = pkgs.mkShell {
            packages = [
              pkgs.nodejs_24
              jdk
              android.androidsdk # includes platform-tools, i.e. adb
              pkgs.typescript-language-server
              pkgs.unzip # scripts/third-party-notices.mjs
            ];

            ANDROID_HOME = sdk;
            ANDROID_SDK_ROOT = sdk;
            JAVA_HOME = jdk.home;
            # Gradle's downloaded aapt2 doesn't run on NixOS; use the SDK's one.
            GRADLE_OPTS = "-Dorg.gradle.project.android.aapt2FromMavenOverride=${sdk}/build-tools/${buildToolsVersion}/aapt2";
          };
        }
      );
    };
}
