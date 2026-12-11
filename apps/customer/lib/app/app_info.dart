import 'package:auth/auth.dart';
import 'package:url_launcher/url_launcher.dart';

/// Opens a web page; false when nothing could show it.
typedef LinkOpener = Future<bool> Function(Uri url);

/// What the app says about itself: its version and where its legal pages
/// live.
final class AppInfo {
  const new({required this.version, this.website, this.openLink = openInApp});

  /// For example `1.4.0 (37)`.
  final String version;

  /// The public website, which hosts the terms and privacy policy. Null in
  /// development builds made without one.
  final Uri? website;

  final LinkOpener openLink;

  Uri? get termsUrl => website?.resolve('/legal/terms');
  Uri? get privacyUrl => website?.resolve('/legal/privacy');

  /// The website this build was made with (`WEB_URL`), or null.
  static Uri? websiteFromEnvironment({required bool allowLocalHttp}) {
    const value = String.fromEnvironment('WEB_URL');
    if (value.isEmpty) return null;
    return AuthConfig.checkOrigin('WEB_URL', value, allowLocalHttp);
  }

  /// In a browser sheet over the app (Safari View Controller, Custom Tabs),
  /// so the user comes straight back.
  static Future<bool> openInApp(Uri url) async {
    try {
      return await launchUrl(url, mode: LaunchMode.inAppBrowserView);
    } on Object {
      return false;
    }
  }
}
