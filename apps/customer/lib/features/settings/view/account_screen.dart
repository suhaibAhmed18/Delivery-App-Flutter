import 'dart:async';

import 'package:auth/auth.dart';
import 'package:customer_app/app/app_info.dart';
import 'package:customer_app/features/home/data/device_location.dart';
import 'package:customer_app/features/settings/cubit/preferences_cubit.dart';
import 'package:customer_app/features/settings/view/delete_account_screen.dart';
import 'package:customer_app/features/settings/view/settings_parts.dart';
import 'package:customer_app/l10n/app_localizations.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

/// The signed-in customer's account: their details, theme and language,
/// location access, the legal pages, signing out and deleting the account.
class AccountScreen extends StatefulWidget {
  const new({super.key});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  late final AppLifecycleListener _lifecycle;
  LocationAccess? _location;

  @override
  void initState() {
    super.initState();
    // Back from the phone's Settings: show what the user changed there.
    _lifecycle = AppLifecycleListener(onResume: _readLocation);
    _readLocation();
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  void _readLocation() {
    unawaited(() async {
      final access = await context.read<DeviceLocation>().access();
      if (mounted) setState(() => _location = access);
    }());
  }

  Future<void> _changeLocation() async {
    final location = context.read<DeviceLocation>();
    final access = _location;
    if (access == null) return;
    if (access == LocationAccess.denied) {
      // Not asked yet, or asked once: the phone can still ask.
      final answer = await location.request();
      if (mounted) setState(() => _location = answer);
    } else {
      await location.openSettings(access);
    }
  }

  Future<void> _open(Uri url) async {
    final messenger = ScaffoldMessenger.of(context);
    final failed = AppLocalizations.of(context).linkFailed;
    final opened = await context.read<AppInfo>().openLink(url);
    if (!opened) {
      messenger.showSnackBar(SnackBar(content: Text(failed)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final auth = context.read<AuthRepository>();
    final info = context.read<AppInfo>();
    final preferences = context.watch<PreferencesCubit>();
    final chosen = preferences.state;
    final pad = MediaQuery.paddingOf(context);

    return Scaffold(
      body: BackdropGroup(
        child: AmbientBackdrop(
          child: ListView(
            padding: EdgeInsets.fromLTRB(
              AppSpace.s16,
              pad.top + AppSpace.s16,
              AppSpace.s16,
              pad.bottom + AppSpace.s24,
            ),
            children: [
              ScreenHeader(title: l10n.account),
              const SizedBox(height: AppSpace.s24),
              SettingsSection(
                title: l10n.yourDetails,
                children: [
                  SettingsRow(
                    icon: AppIcons.email,
                    label: l10n.email,
                    value: auth.email ?? '',
                  ),
                ],
              ),
              SettingsSection(
                title: l10n.preferences,
                children: [
                  SettingsChoice<Appearance>(
                    icon: AppIcons.appearance,
                    label: l10n.appearance,
                    selected: chosen.appearance,
                    onChanged: preferences.setAppearance,
                    options: [
                      (Appearance.system, l10n.appearanceSystem),
                      (Appearance.light, l10n.appearanceLight),
                      (Appearance.dark, l10n.appearanceDark),
                    ],
                  ),
                  SettingsChoice<AppLanguage>(
                    icon: AppIcons.language,
                    label: l10n.language,
                    selected: chosen.language,
                    onChanged: preferences.setLanguage,
                    options: [
                      (AppLanguage.system, l10n.languageSystem),
                      (AppLanguage.english, l10n.languageEnglish),
                      (AppLanguage.spanish, l10n.languageSpanish),
                    ],
                  ),
                ],
              ),
              SettingsSection(
                title: l10n.privacy,
                children: [
                  SettingsRow(
                    icon: AppIcons.location,
                    label: l10n.location,
                    value: switch (_location) {
                      null => '',
                      LocationAccess.granted => l10n.locationAllowed,
                      LocationAccess.denied ||
                      LocationAccess.blocked => l10n.locationNotAllowed,
                      LocationAccess.off => l10n.locationTurnedOff,
                    },
                    onPressed: _location == null ? null : _changeLocation,
                  ),
                ],
              ),
              SettingsSection(
                title: l10n.about,
                children: [
                  if (info.termsUrl case final url?)
                    SettingsRow(
                      icon: AppIcons.document,
                      label: l10n.termsOfService,
                      trailing: AppIcons.external,
                      onPressed: () => _open(url),
                    ),
                  if (info.privacyUrl case final url?)
                    SettingsRow(
                      icon: AppIcons.privacy,
                      label: l10n.privacyPolicy,
                      trailing: AppIcons.external,
                      onPressed: () => _open(url),
                    ),
                  SettingsRow(
                    icon: AppIcons.licences,
                    label: l10n.openSourceLicenses,
                    onPressed: () => showLicensePage(
                      context: context,
                      applicationName: l10n.appTitle,
                      applicationVersion: info.version,
                    ),
                  ),
                  SettingsRow(
                    icon: AppIcons.info,
                    label: l10n.appVersion(info.version),
                  ),
                ],
              ),
              SettingsSection(
                children: [
                  SettingsRow(
                    icon: AppIcons.signOut,
                    label: AuthLocalizations.of(context).signOut,
                    action: true,
                    // The app returns to its first screen when the session
                    // ends, so this screen closes on its own.
                    onPressed: () => unawaited(auth.signOut()),
                  ),
                  SettingsRow(
                    icon: AppIcons.delete,
                    label: l10n.deleteAccount,
                    destructive: true,
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const DeleteAccountScreen(),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
