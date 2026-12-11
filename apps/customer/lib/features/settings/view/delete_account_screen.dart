import 'package:auth/auth.dart';
import 'package:customer_app/features/settings/cubit/delete_account_cubit.dart';
import 'package:customer_app/features/settings/view/settings_parts.dart';
import 'package:customer_app/l10n/app_localizations.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

/// Says what deleting the account removes and keeps, then deletes it once
/// the customer types their password.
class DeleteAccountScreen extends StatelessWidget {
  const new({super.key});

  @override
  Widget build(BuildContext context) => BlocProvider(
    create: (context) => DeleteAccountCubit(context.read<AuthRepository>()),
    child: const DeleteAccountView(),
  );
}

/// [DeleteAccountScreen] for the [DeleteAccountCubit] above it.
class DeleteAccountView extends StatefulWidget {
  const new({super.key});

  @override
  State<DeleteAccountView> createState() => _DeleteAccountViewState();
}

class _DeleteAccountViewState extends State<DeleteAccountView> {
  final _password = TextEditingController();

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _delete() async {
    // Captured first: once the account is gone the app signs out and this
    // screen closes, but the confirmation still has to reach the user.
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    final done = AppLocalizations.of(context).accountDeleted;
    final deleted = await context.read<DeleteAccountCubit>().delete(
      _password.text,
    );
    if (!deleted) return;
    navigator.popUntil((route) => route.isFirst);
    messenger.showSnackBar(SnackBar(content: Text(done)));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final c = AppColors.of(context);
    final state = context.watch<DeleteAccountCubit>().state;
    final working = state is DeleteAccountWorking;
    final error = switch (state) {
      DeleteAccountReady(passwordMissing: true) =>
        l10n.deleteErrorPasswordMissing,
      DeleteAccountReady(:final failure?) => _failureText(l10n, failure),
      _ => null,
    };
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
              ScreenHeader(title: l10n.deleteAccount),
              const SizedBox(height: AppSpace.s24),
              DecoratedBox(
                decoration: ShapeDecoration(
                  color: c.surface,
                  shape: const RoundedSuperellipseBorder(
                    borderRadius: BorderRadius.all(
                      Radius.circular(AppRadius.lg),
                    ),
                  ),
                  shadows: AppMaterials.of(context).cardShadows,
                ),
                child: Padding(
                  padding: const EdgeInsets.all(AppSpace.s20),
                  child: AutofillGroup(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Icon(AppIcons.delete, size: 28, color: c.danger),
                        const SizedBox(height: AppSpace.s12),
                        Semantics(
                          header: true,
                          child: Text(
                            l10n.deleteAccountTitle,
                            style: AppText.title3.copyWith(color: c.text),
                          ),
                        ),
                        const SizedBox(height: AppSpace.s8),
                        Text(
                          l10n.deleteAccountBody,
                          style: AppText.body.copyWith(color: c.text),
                        ),
                        const SizedBox(height: AppSpace.s12),
                        Text(
                          l10n.deleteAccountKept,
                          style: AppText.body.copyWith(color: c.textMuted),
                        ),
                        const SizedBox(height: AppSpace.s20),
                        Text(
                          l10n.deleteAccountPassword,
                          style: AppText.label.copyWith(color: c.text),
                        ),
                        const SizedBox(height: AppSpace.s8),
                        PasswordField(
                          controller: _password,
                          label: l10n.password,
                          autofillHints: const [AutofillHints.password],
                          enabled: !working,
                          onSubmitted: _delete,
                        ),
                        if (error != null) ...[
                          const SizedBox(height: AppSpace.s12),
                          Semantics(
                            liveRegion: true,
                            child: Text(
                              error,
                              style: AppText.callout.copyWith(color: c.danger),
                            ),
                          ),
                        ],
                        const SizedBox(height: AppSpace.s20),
                        // On the card, not the backdrop, so the red keeps
                        // its contrast wherever the screen puts it.
                        DefaultTextStyle.merge(
                          style: TextStyle(color: c.danger),
                          child: AppButton(
                            label: l10n.deleteAccountConfirm,
                            kind: AppButtonKind.ghost,
                            onPressed: working ? null : _delete,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(height: AppSpace.s16),
              AppButton(
                label: MaterialLocalizations.of(context).cancelButtonLabel,
                kind: AppButtonKind.ghost,
                onPressed: working ? null : () => Navigator.of(context).pop(),
              ),
            ],
          ),
        ),
      ),
    );
  }

  static String _failureText(
    AppLocalizations l10n,
    DeleteAccountFailure failure,
  ) => switch (failure) {
    DeleteAccountFailure.wrongPassword => l10n.deleteErrorWrongPassword,
    DeleteAccountFailure.openOrders => l10n.deleteErrorOpenOrders,
    DeleteAccountFailure.staffAccount => l10n.deleteErrorStaff,
    DeleteAccountFailure.tooManyAttempts => l10n.deleteErrorTooManyAttempts,
    DeleteAccountFailure.network => l10n.deleteErrorNetwork,
    DeleteAccountFailure.unknown => l10n.deleteErrorUnknown,
  };
}
