import 'package:auth/auth.dart';
import 'package:customer_app/features/home/data/device_location.dart';
import 'package:customer_app/features/home/data/home_repository.dart';
import 'package:customer_app/features/home/view/home_screen.dart';
import 'package:customer_app/l10n/app_localizations.dart';
import 'package:design_system/design_system.dart';
import 'package:material_ui/material_ui.dart';
import 'package:platform_kit/platform_kit.dart';

/// The customer app's root widget, in the Greenhouse theme with full glass.
class CustomerApp extends StatelessWidget {
  const new({
    required this.flavor,
    this.auth,
    this.homeRepository,
    this.location = const GeolocatorLocation(),
    super.key,
  });

  final Flavor flavor;

  /// Null when the build has no server settings.
  final AuthRepository? auth;

  /// Null when the build has no server settings.
  final HomeRepository? homeRepository;

  final DeviceLocation location;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      onGenerateTitle: (context) => AppLocalizations.of(context).appTitle,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      localizationsDelegates: const [
        ...AppLocalizations.localizationsDelegates,
        AuthLocalizations.delegate,
      ],
      supportedLocales: AppLocalizations.supportedLocales,
      builder: (context, child) => GlassScope(
        mode: GlassMode.full,
        child: FlavorBanner(flavor: flavor, child: child!),
      ),
      home: Builder(
        builder: (context) {
          final appName = AppLocalizations.of(context).appTitle;
          const requirement = RoleRequirement.anySignedIn();
          return switch ((auth, homeRepository)) {
            (final auth?, final home?) => AuthGate(
              repository: auth,
              requirement: requirement,
              appName: appName,
              home: (_) => HomeScreen(repository: home, location: location),
            ),
            // Without server settings the gate says so, and nothing loads.
            _ => AuthGate(
              repository: null,
              requirement: requirement,
              appName: appName,
              home: (_) => const SizedBox.shrink(),
            ),
          };
        },
      ),
    );
  }
}
