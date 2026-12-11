import 'dart:convert';

/// Where the app signs in and which service it calls. Comes from the build
/// (`--dart-define-from-file`), never from the device or a server response.
final class AuthConfig {
  const new _({
    required this.supabaseUrl,
    required this.publishableKey,
    required this.apiUrl,
  });

  /// The Supabase project, for example `https://abcd.supabase.co`.
  final Uri supabaseUrl;

  /// The project's publishable (client) key. Safe to ship in an app: it only
  /// identifies the project, and row-level security decides what it can read.
  final String publishableKey;

  /// The delivery service, for example `https://api.example.com`.
  final Uri apiUrl;

  /// The settings this build was made with, or null when it was made without
  /// any (tests, previews). Throws when they are present but unsafe.
  static AuthConfig? fromEnvironment({required bool allowLocalHttp}) => parse(
    supabaseUrl: const String.fromEnvironment('SUPABASE_URL'),
    publishableKey: const String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY'),
    apiUrl: const String.fromEnvironment('API_URL'),
    allowLocalHttp: allowLocalHttp,
  );

  /// Checks the settings. Plain http is accepted only for a server on this
  /// computer or the Android emulator's host, and only when [allowLocalHttp].
  static AuthConfig? parse({
    required String supabaseUrl,
    required String publishableKey,
    required String apiUrl,
    required bool allowLocalHttp,
  }) {
    if (supabaseUrl.isEmpty && publishableKey.isEmpty && apiUrl.isEmpty) {
      return null;
    }
    final key = publishableKey.trim();
    if (key.isEmpty) {
      throw const FormatException('SUPABASE_PUBLISHABLE_KEY is not set');
    }
    if (_isSecretKey(key)) {
      // A secret or service-role key bypasses row-level security. Anyone can
      // pull it out of an app, so a build that carries one must not run.
      throw const FormatException(
        'SUPABASE_PUBLISHABLE_KEY holds a secret key; use the publishable key',
      );
    }
    return AuthConfig._(
      supabaseUrl: checkOrigin('SUPABASE_URL', supabaseUrl, allowLocalHttp),
      publishableKey: key,
      apiUrl: checkOrigin('API_URL', apiUrl, allowLocalHttp),
    );
  }

  static const _localHosts = {'localhost', '127.0.0.1', '10.0.2.2'};

  /// [value] as an https origin (no path, query or credentials), or plain
  /// http to this computer or the Android emulator's host when
  /// [allowLocalHttp]. Throws a [FormatException] naming [name] otherwise.
  static Uri checkOrigin(String name, String value, bool allowLocalHttp) {
    final uri = Uri.tryParse(value.trim());
    final plain =
        uri != null &&
        uri.host.isNotEmpty &&
        uri.userInfo.isEmpty &&
        !uri.hasQuery &&
        !uri.hasFragment &&
        (uri.path.isEmpty || uri.path == '/');
    if (!plain) {
      throw FormatException('$name must be an origin such as https://host');
    }
    final secure =
        uri.scheme == 'https' ||
        (uri.scheme == 'http' &&
            allowLocalHttp &&
            _localHosts.contains(uri.host));
    if (!secure) throw FormatException('$name must use https');
    return uri.replace(path: '');
  }

  static bool _isSecretKey(String key) {
    if (key.startsWith('sb_secret_')) return true;
    // Legacy keys are JWTs; the service-role one says so in its payload.
    final parts = key.split('.');
    if (parts.length != 3) return false;
    try {
      final payload = utf8.decode(
        base64Url.decode(base64Url.normalize(parts[1])),
      );
      final claims = jsonDecode(payload);
      return claims is Map && claims['role'] != 'anon';
    } on FormatException {
      return false;
    }
  }
}
