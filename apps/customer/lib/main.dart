import 'package:api_client/api_client.dart';
import 'package:auth/auth.dart';
import 'package:customer_app/app/app.dart';
import 'package:customer_app/app/app_info.dart';
import 'package:customer_app/features/home/data/home_repository.dart';
import 'package:customer_app/features/settings/cubit/preferences_cubit.dart';
import 'package:customer_app/features/settings/data/preferences_store.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:platform_kit/platform_kit.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  LucideIcons.forceCompileTimeTreeShaking();
  registerFontLicenses();
  // Reading the flavor first makes a mislabelled build fail at launch.
  final flavor = Flavor.current;
  // A production build without server settings refuses to start.
  final auth = await startAuth(
    allowSignUp: true,
    requireConfig: flavor.isProduction,
    allowLocalHttp: kDebugMode,
  );
  final apiUrl = AuthConfig.fromEnvironment(allowLocalHttp: kDebugMode)?.apiUrl;
  // The stores require the terms and privacy policy inside the app.
  final website = AppInfo.websiteFromEnvironment(allowLocalHttp: kDebugMode);
  if (website == null && flavor.isProduction) {
    throw StateError('This build has no website (WEB_URL)');
  }
  final package = await PackageInfo.fromPlatform();
  // Read before the first frame, so the app never opens in the wrong theme.
  final store = DevicePreferencesStore();
  final preferences = PreferencesCubit(
    store,
    await PreferencesCubit.load(store),
  );
  runApp(
    CustomerApp(
      flavor: flavor,
      preferences: preferences,
      auth: auth,
      homeRepository: apiUrl == null
          ? null
          : HomeRepository(ApiClient(baseUrl: apiUrl)),
      info: AppInfo(
        version: '${package.version} (${package.buildNumber})',
        website: website,
      ),
    ),
  );
}
