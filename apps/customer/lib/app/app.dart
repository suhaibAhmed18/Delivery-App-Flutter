import 'dart:async';

import 'package:auth/auth.dart';
import 'package:customer_app/app/app_info.dart';
import 'package:customer_app/features/home/data/device_location.dart';
import 'package:customer_app/features/home/data/home_repository.dart';
import 'package:customer_app/features/home/view/home_screen.dart';
import 'package:customer_app/features/settings/cubit/preferences_cubit.dart';
import 'package:customer_app/l10n/app_localizations.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';
import 'package:platform_kit/platform_kit.dart';

/// The customer app's root widget, in the Greenhouse theme with full glass,
/// in the theme and language the customer picked.
class CustomerApp extends StatefulWidget {
  const new({
    required this.flavor,
    required this.preferences,
    this.auth,
    this.homeRepository,
    this.location = const GeolocatorLocation(),
    this.info = const AppInfo(version: ''),
    super.key,
  });

  final Flavor flavor;
  final PreferencesCubit preferences;

  /// Null when the build has no server settings.
  final AuthRepository? auth;

  /// Null when the build has no server settings.
  final HomeRepository? homeRepository;

  final DeviceLocation location;
  final AppInfo info;

  @override
  State<CustomerApp> createState() => _CustomerAppState();
}

class _CustomerAppState extends State<CustomerApp> {
  final _navigator = GlobalKey<NavigatorState>();
  StreamSubscription<String?>? _session;

  @override
  void initState() {
    super.initState();
    // When the session ends (signed out, account deleted, session expired)
    // the first screen turns into sign-in; nothing opened above it may stay.
    _session = widget.auth?.userIdChanges.listen((userId) {
      if (userId == null) {
        _navigator.currentState?.popUntil((route) => route.isFirst);
      }
    });
  }

  @override
  void dispose() {
    unawaited(_session?.cancel());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final auth = widget.auth;
    return BlocProvider.value(
      value: widget.preferences,
      child: MultiRepositoryProvider(
        providers: [
          RepositoryProvider<AppInfo>.value(value: widget.info),
          RepositoryProvider<DeviceLocation>.value(value: widget.location),
          if (auth != null)
            RepositoryProvider<AuthRepository>.value(value: auth),
        ],
        child: BlocBuilder<PreferencesCubit, Preferences>(
          builder: (context, preferences) => MaterialApp(
            navigatorKey: _navigator,
            onGenerateTitle: (context) => AppLocalizations.of(context).appTitle,
            theme: AppTheme.light(),
            darkTheme: AppTheme.dark(),
            themeMode: preferences.appearance.themeMode,
            locale: preferences.language.locale,
            localizationsDelegates: const [
              ...AppLocalizations.localizationsDelegates,
              AuthLocalizations.delegate,
            ],
            supportedLocales: AppLocalizations.supportedLocales,
            builder: (context, child) => GlassScope(
              mode: GlassMode.full,
              child: FlavorBanner(flavor: widget.flavor, child: child!),
            ),
            home: Builder(
              builder: (context) {
                final appName = AppLocalizations.of(context).appTitle;
                const requirement = RoleRequirement.anySignedIn();
                return switch ((auth, widget.homeRepository)) {
                  (final auth?, final home?) => AuthGate(
                    repository: auth,
                    requirement: requirement,
                    appName: appName,
                    home: (_) =>
                        HomeScreen(repository: home, location: widget.location),
                  ),
                  // Without server settings the gate says so, and nothing
                  // loads.
                  _ => AuthGate(
                    repository: null,
                    requirement: requirement,
                    appName: appName,
                    home: (_) => const SizedBox.shrink(),
                  ),
                };
              },
            ),
          ),
        ),
      ),
    );
  }
}
