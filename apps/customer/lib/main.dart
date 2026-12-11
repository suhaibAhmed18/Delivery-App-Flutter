import 'package:api_client/api_client.dart';
import 'package:auth/auth.dart';
import 'package:customer_app/app/app.dart';
import 'package:customer_app/features/home/data/home_repository.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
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
  runApp(
    CustomerApp(
      flavor: flavor,
      auth: auth,
      homeRepository: apiUrl == null
          ? null
          : HomeRepository(ApiClient(baseUrl: apiUrl)),
    ),
  );
}
