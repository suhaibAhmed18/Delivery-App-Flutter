import 'package:flutter/services.dart' show appFlavor;

/// The build flavor. Each flavor has its own backend, keys and app id.
///
/// Android sets it with `--flavor`. iOS builds run as [dev] until the
/// flavor schemes are added in Xcode (on the Mac), so an iOS build can never
/// silently use production settings.
enum Flavor {
  dev,
  staging,
  prod;

  /// The flavor this build was made with.
  static Flavor get current => fromName(appFlavor);

  /// Resolves a flavor name. No name means [dev]; an unknown name is a
  /// build mistake and fails at startup instead of picking wrong settings.
  static Flavor fromName(String? name) => switch (name) {
    null || 'dev' => dev,
    'staging' => staging,
    'prod' => prod,
    _ => throw StateError('Unknown build flavor "$name"'),
  };

  /// Whether this build talks to production services.
  bool get isProduction => this == prod;
}
