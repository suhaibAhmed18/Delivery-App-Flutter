import 'package:auth/auth.dart';
import 'package:design_system/design_system.dart';
import 'package:material_ui/material_ui.dart';
import 'package:merchant_app/l10n/app_localizations.dart';
import 'package:platform_kit/platform_kit.dart';

/// The merchant app's root widget, in the Greenhouse theme with solid glass,
/// for kitchen screens.
class MerchantApp extends StatelessWidget {
  const new({required this.flavor, this.auth, super.key});

  final Flavor flavor;

  /// Null when the build has no server settings.
  final AuthRepository? auth;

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
        mode: GlassMode.solid,
        child: FlavorBanner(flavor: flavor, child: child!),
      ),
      home: Builder(
        builder: (context) => AuthGate(
          repository: auth,
          requirement: const RoleRequirement.anyOf({
            AppRole.merchantOwner,
            AppRole.merchantStaff,
          }),
          appName: AppLocalizations.of(context).appTitle,
          home: (_) => const _Home(),
        ),
      ),
    );
  }
}

class _Home extends StatelessWidget {
  const new();

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final textTheme = Theme.of(context).textTheme;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Semantics(
                  header: true,
                  child: Text(l10n.appTitle, style: textTheme.headlineMedium),
                ),
                const SizedBox(height: 12),
                Text(
                  l10n.nextStep,
                  style: textTheme.bodyLarge,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 24),
                const SignOutButton(),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
