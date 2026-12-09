import 'package:auth/l10n/auth_localizations.dart';
import 'package:auth/src/auth_repository.dart';
import 'package:auth/src/roles.dart';
import 'package:auth/src/session_cubit.dart';
import 'package:auth/src/sign_in_cubit.dart';
import 'package:auth/src/view/auth_frame.dart';
import 'package:auth/src/view/sign_in_screen.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

/// Shows [home] only to a signed-in user who meets [requirement]; everyone
/// else sees sign-in or a screen that explains what is missing.
class AuthGate extends StatelessWidget {
  const new({
    required this.repository,
    required this.requirement,
    required this.appName,
    required this.home,
    super.key,
  });

  /// Null when the build has no server settings.
  final AuthRepository? repository;
  final RoleRequirement requirement;
  final String appName;
  final WidgetBuilder home;

  @override
  Widget build(BuildContext context) {
    final repository = this.repository;
    if (repository == null) return const _NotConfigured();
    return RepositoryProvider.value(
      value: repository,
      child: BlocProvider(
        create: (_) => SessionCubit(repository),
        child: BlocBuilder<SessionCubit, SessionState>(
          builder: (context, state) => switch (state) {
            SessionLoading() => const _Loading(),
            SessionSignedOut() => BlocProvider(
              create: (_) => SignInCubit(repository),
              child: SignInScreen(appName: appName),
            ),
            SessionRolesUnavailable(:final failure) => _RolesUnavailable(
              failure: failure,
            ),
            SessionReady(:final roles) when requirement.isMetBy(roles) => home(
              context,
            ),
            SessionReady() => const _NoAccess(),
          },
        ),
      ),
    );
  }
}

/// Ends the session on this device. Place it inside an [AuthGate].
class SignOutButton extends StatelessWidget {
  const new({this.kind = AppButtonKind.ghost, super.key});

  final AppButtonKind kind;

  @override
  Widget build(BuildContext context) => AppButton(
    label: AuthLocalizations.of(context).signOut,
    kind: kind,
    onPressed: context.read<SessionCubit>().signOut,
  );
}

class _Loading extends StatelessWidget {
  const new();

  @override
  Widget build(BuildContext context) => Scaffold(
    body: AmbientBackdrop(
      child: Center(
        child: CircularProgressIndicator(
          semanticsLabel: AuthLocalizations.of(context).loading,
          color: AppColors.of(context).primary,
        ),
      ),
    ),
  );
}

class _NoAccess extends StatelessWidget {
  const new();

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    return AuthFrame(
      title: l10n.noAccessTitle,
      children: [
        Text(l10n.noAccessBody, style: AppText.body),
        const SizedBox(height: AppSpace.s24),
        const SignOutButton(kind: AppButtonKind.primary),
      ],
    );
  }
}

class _RolesUnavailable extends StatelessWidget {
  const new({required this.failure});

  final AuthFailure failure;

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    return AuthFrame(
      title: l10n.rolesUnavailableTitle,
      children: [
        AuthAlert(failureText(l10n, failure)),
        const SizedBox(height: AppSpace.s12),
        Text(l10n.rolesUnavailableBody, style: AppText.body),
        const SizedBox(height: AppSpace.s24),
        AppButton(
          label: l10n.retry,
          onPressed: context.read<SessionCubit>().retry,
        ),
        const SizedBox(height: AppSpace.s12),
        const SignOutButton(),
      ],
    );
  }
}

class _NotConfigured extends StatelessWidget {
  const new();

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    return AuthFrame(
      title: l10n.notConfiguredTitle,
      children: [Text(l10n.notConfiguredBody, style: AppText.body)],
    );
  }
}
