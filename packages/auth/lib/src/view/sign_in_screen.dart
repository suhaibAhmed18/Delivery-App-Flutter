import 'dart:async';

import 'package:auth/l10n/auth_localizations.dart';
import 'package:auth/src/auth_repository.dart';
import 'package:auth/src/sign_in_cubit.dart';
import 'package:auth/src/view/auth_frame.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

/// Sign-in by email and password, with account creation (where the app
/// allows it) and password reset, each confirmed by an emailed code.
class SignInScreen extends StatelessWidget {
  const new({required this.appName, super.key});

  /// Shown above the form so the user knows which app they are signing in to.
  final String appName;

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    return BlocBuilder<SignInCubit, SignInState>(
      buildWhen: (a, b) => a.step != b.step,
      builder: (context, state) => AuthFrame(
        title: switch (state.step) {
          SignInStep.signIn => l10n.signInTitle,
          SignInStep.signUp => l10n.signUpTitle,
          SignInStep.confirmEmail => l10n.confirmTitle,
          SignInStep.forgotPassword => l10n.forgotTitle,
          SignInStep.resetPassword => l10n.resetTitle,
        },
        children: [
          Text(appName, style: AppText.label),
          const SizedBox(height: AppSpace.s16),
          switch (state.step) {
            SignInStep.signIn => const _SignInStep(),
            SignInStep.signUp => const _SignUpStep(),
            SignInStep.confirmEmail => const _ConfirmStep(),
            SignInStep.forgotPassword => const _ForgotStep(),
            SignInStep.resetPassword => const _ResetStep(),
          },
        ],
      ),
    );
  }
}

String failureText(AuthLocalizations l10n, AuthFailure failure) =>
    switch (failure) {
      AuthFailure.invalidEmail => l10n.errorInvalidEmail,
      AuthFailure.invalidCode => l10n.errorInvalidCode,
      AuthFailure.wrongPassword => l10n.errorWrongPassword,
      AuthFailure.passwordRequired => l10n.errorPasswordRequired,
      AuthFailure.weakPassword => l10n.errorWeakPassword,
      AuthFailure.samePassword => l10n.errorSamePassword,
      AuthFailure.emailNotConfirmed => l10n.errorEmailNotConfirmed,
      AuthFailure.tooManyAttempts => l10n.errorTooManyAttempts,
      AuthFailure.network => l10n.errorNetwork,
      AuthFailure.unknown => l10n.errorUnknown,
    };

class _SignInStep extends StatefulWidget {
  const new();

  @override
  State<_SignInStep> createState() => _SignInStepState();
}

class _SignInStepState extends State<_SignInStep> {
  late final _email = TextEditingController(
    text: context.read<SignInCubit>().state.email,
  );
  final _password = TextEditingController();

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  void _submit() => context.read<SignInCubit>().signIn(
    email: _email.text,
    password: _password.text,
  );

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    final cubit = context.watch<SignInCubit>();
    final busy = cubit.state.submitting;
    return AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _EmailField(controller: _email, enabled: !busy),
          const SizedBox(height: AppSpace.s12),
          PasswordField(
            controller: _password,
            label: l10n.passwordLabel,
            autofillHints: const [AutofillHints.password],
            enabled: !busy,
            onSubmitted: _submit,
          ),
          Align(
            alignment: AlignmentDirectional.centerEnd,
            child: AuthTextAction(
              label: l10n.forgotPassword,
              onPressed: busy ? null : cubit.showForgotPassword,
            ),
          ),
          _Failure(cubit.state.failure),
          const SizedBox(height: AppSpace.s8),
          AppButton(label: l10n.signInButton, onPressed: busy ? null : _submit),
          if (cubit.allowSignUp) ...[
            const SizedBox(height: AppSpace.s12),
            AppButton(
              label: l10n.createAccount,
              kind: AppButtonKind.ghost,
              onPressed: busy ? null : cubit.showSignUp,
            ),
          ],
        ],
      ),
    );
  }
}

class _SignUpStep extends StatefulWidget {
  const new();

  @override
  State<_SignUpStep> createState() => _SignUpStepState();
}

class _SignUpStepState extends State<_SignUpStep> {
  late final _email = TextEditingController(
    text: context.read<SignInCubit>().state.email,
  );
  final _password = TextEditingController();

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  void _submit() => context.read<SignInCubit>().signUp(
    email: _email.text,
    password: _password.text,
  );

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    final cubit = context.watch<SignInCubit>();
    final busy = cubit.state.submitting;
    return AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _EmailField(controller: _email, enabled: !busy),
          const SizedBox(height: AppSpace.s12),
          PasswordField(
            controller: _password,
            label: l10n.passwordLabel,
            autofillHints: const [AutofillHints.newPassword],
            helper: l10n.passwordRules,
            enabled: !busy,
            onSubmitted: _submit,
          ),
          _Failure(cubit.state.failure),
          const SizedBox(height: AppSpace.s20),
          AppButton(label: l10n.signUpButton, onPressed: busy ? null : _submit),
          const SizedBox(height: AppSpace.s8),
          AuthTextAction(
            label: l10n.haveAccount,
            onPressed: busy ? null : cubit.showSignIn,
          ),
        ],
      ),
    );
  }
}

class _ConfirmStep extends StatefulWidget {
  const new();

  @override
  State<_ConfirmStep> createState() => _ConfirmStepState();
}

class _ConfirmStepState extends State<_ConfirmStep> {
  final _code = TextEditingController();

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  void _submit() => context.read<SignInCubit>().confirmEmail(_code.text);

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    final cubit = context.watch<SignInCubit>();
    final busy = cubit.state.submitting;
    return AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l10n.confirmIntro(cubit.state.email), style: AppText.body),
          const SizedBox(height: AppSpace.s20),
          _CodeField(controller: _code, enabled: !busy, onSubmitted: _submit),
          _Failure(cubit.state.failure),
          const SizedBox(height: AppSpace.s20),
          AppButton(
            label: l10n.confirmButton,
            onPressed: busy ? null : _submit,
          ),
          const SizedBox(height: AppSpace.s8),
          const _ResendAction(),
          AuthTextAction(
            label: l10n.backToSignIn,
            onPressed: busy ? null : cubit.showSignIn,
          ),
        ],
      ),
    );
  }
}

class _ForgotStep extends StatefulWidget {
  const new();

  @override
  State<_ForgotStep> createState() => _ForgotStepState();
}

class _ForgotStepState extends State<_ForgotStep> {
  late final _email = TextEditingController(
    text: context.read<SignInCubit>().state.email,
  );

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  void _submit() => context.read<SignInCubit>().forgotPassword(_email.text);

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    final cubit = context.watch<SignInCubit>();
    final busy = cubit.state.submitting;
    return AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l10n.forgotIntro, style: AppText.body),
          const SizedBox(height: AppSpace.s20),
          _EmailField(
            controller: _email,
            enabled: !busy,
            action: TextInputAction.send,
            onSubmitted: _submit,
          ),
          _Failure(cubit.state.failure),
          const SizedBox(height: AppSpace.s20),
          AppButton(label: l10n.sendCode, onPressed: busy ? null : _submit),
          const SizedBox(height: AppSpace.s8),
          AuthTextAction(
            label: l10n.backToSignIn,
            onPressed: busy ? null : cubit.showSignIn,
          ),
        ],
      ),
    );
  }
}

class _ResetStep extends StatefulWidget {
  const new();

  @override
  State<_ResetStep> createState() => _ResetStepState();
}

class _ResetStepState extends State<_ResetStep> {
  final _code = TextEditingController();
  final _password = TextEditingController();

  @override
  void dispose() {
    _code.dispose();
    _password.dispose();
    super.dispose();
  }

  void _submit() => context.read<SignInCubit>().resetPassword(
    code: _code.text,
    password: _password.text,
  );

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    final cubit = context.watch<SignInCubit>();
    final state = cubit.state;
    final busy = state.submitting;
    return AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            state.codeAccepted
                ? l10n.resetIntroCodeAccepted
                : l10n.resetIntro(state.email),
            style: AppText.body,
          ),
          const SizedBox(height: AppSpace.s20),
          if (!state.codeAccepted) ...[
            _CodeField(
              controller: _code,
              enabled: !busy,
              action: TextInputAction.next,
            ),
            const SizedBox(height: AppSpace.s12),
          ],
          PasswordField(
            controller: _password,
            label: l10n.newPasswordLabel,
            autofillHints: const [AutofillHints.newPassword],
            helper: l10n.passwordRules,
            enabled: !busy,
            onSubmitted: _submit,
          ),
          _Failure(state.failure),
          const SizedBox(height: AppSpace.s20),
          AppButton(
            label: l10n.saveNewPassword,
            onPressed: busy ? null : _submit,
          ),
          const SizedBox(height: AppSpace.s8),
          if (!state.codeAccepted) const _ResendAction(),
          AuthTextAction(
            label: l10n.backToSignIn,
            onPressed: busy ? null : cubit.showSignIn,
          ),
        ],
      ),
    );
  }
}

/// The step's failure, if any, under its fields.
class _Failure extends StatelessWidget {
  const new(this.failure);

  final AuthFailure? failure;

  @override
  Widget build(BuildContext context) {
    final failure = this.failure;
    if (failure == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: AppSpace.s12),
      child: AuthAlert(failureText(AuthLocalizations.of(context), failure)),
    );
  }
}

class _EmailField extends StatelessWidget {
  const new({
    required this.controller,
    required this.enabled,
    this.action = TextInputAction.next,
    this.onSubmitted,
  });

  final TextEditingController controller;
  final bool enabled;
  final TextInputAction action;
  final VoidCallback? onSubmitted;

  @override
  Widget build(BuildContext context) => TextField(
    controller: controller,
    enabled: enabled,
    autofocus: controller.text.isEmpty,
    keyboardType: TextInputType.emailAddress,
    textInputAction: action,
    autofillHints: const [AutofillHints.email],
    autocorrect: false,
    enableSuggestions: false,
    maxLength: 254,
    maxLengthEnforcement: MaxLengthEnforcement.enforced,
    decoration: InputDecoration(
      labelText: AuthLocalizations.of(context).emailLabel,
      counterText: '',
    ),
    onSubmitted: onSubmitted == null ? null : (_) => onSubmitted!(),
  );
}

/// A password with a button that shows or hides it, styled like every
/// other field in the apps.
class PasswordField extends StatefulWidget {
  const new({
    super.key,
    required this.controller,
    required this.label,
    required this.autofillHints,
    required this.enabled,
    required this.onSubmitted,
    this.helper,
  });

  final TextEditingController controller;
  final String label;
  final List<String> autofillHints;
  final bool enabled;
  final VoidCallback onSubmitted;

  /// The password rules, for a new password.
  final String? helper;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  var _hidden = true;

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    final c = AppColors.of(context);
    return TextField(
      controller: widget.controller,
      enabled: widget.enabled,
      obscureText: _hidden,
      textInputAction: TextInputAction.done,
      autofillHints: widget.autofillHints,
      autocorrect: false,
      enableSuggestions: false,
      // Characters, not bytes: the cubit checks the byte limit.
      maxLength: SignInCubit.maxPasswordBytes,
      maxLengthEnforcement: MaxLengthEnforcement.enforced,
      decoration: InputDecoration(
        labelText: widget.label,
        counterText: '',
        helperText: widget.helper,
        helperMaxLines: 3,
        helperStyle: AppText.caption.copyWith(color: c.text),
        suffixIcon: IconButton(
          tooltip: _hidden ? l10n.showPassword : l10n.hidePassword,
          onPressed: () => setState(() => _hidden = !_hidden),
          icon: Icon(
            _hidden ? AppIcons.show : AppIcons.hide,
            size: AppSize.icon,
            color: c.textMuted,
          ),
        ),
      ),
      onSubmitted: (_) => widget.onSubmitted(),
    );
  }
}

class _CodeField extends StatelessWidget {
  const new({
    required this.controller,
    required this.enabled,
    this.action = TextInputAction.done,
    this.onSubmitted,
  });

  final TextEditingController controller;
  final bool enabled;
  final TextInputAction action;
  final VoidCallback? onSubmitted;

  @override
  Widget build(BuildContext context) => TextField(
    controller: controller,
    enabled: enabled,
    autofocus: true,
    keyboardType: TextInputType.number,
    textInputAction: action,
    autofillHints: const [AutofillHints.oneTimeCode],
    autocorrect: false,
    enableSuggestions: false,
    maxLength: SignInCubit.codeLength,
    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
    style: AppText.title2.copyWith(letterSpacing: 6),
    decoration: InputDecoration(
      labelText: AuthLocalizations.of(context).codeLabel,
      counterText: '',
    ),
    onSubmitted: onSubmitted == null ? null : (_) => onSubmitted!(),
  );
}

/// "Send a new code", counting down while the server would refuse one.
class _ResendAction extends StatefulWidget {
  const new();

  @override
  State<_ResendAction> createState() => _ResendActionState();
}

class _ResendActionState extends State<_ResendAction> {
  Timer? _tick;

  @override
  void initState() {
    super.initState();
    // Redraws the countdown once a second, including after a resend.
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    final cubit = context.watch<SignInCubit>();
    final state = cubit.state;
    final wait = state.resendAt?.difference(DateTime.now()).inSeconds ?? 0;
    return AuthTextAction(
      label: wait > 0 ? l10n.resendCodeIn(wait) : l10n.resendCode,
      onPressed: state.submitting || wait > 0 ? null : cubit.resendCode,
    );
  }
}
