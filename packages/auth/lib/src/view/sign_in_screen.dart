import 'dart:async';

import 'package:auth/l10n/auth_localizations.dart';
import 'package:auth/src/auth_repository.dart';
import 'package:auth/src/sign_in_cubit.dart';
import 'package:auth/src/view/auth_frame.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

/// Sign-in by emailed code: the email step, then the code step.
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
        title: l10n.signInTitle,
        children: [
          Text(appName, style: AppText.label),
          const SizedBox(height: AppSpace.s16),
          switch (state.step) {
            SignInStep.email => const _EmailStep(),
            SignInStep.code => const _CodeStep(),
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
      AuthFailure.tooManyAttempts => l10n.errorTooManyAttempts,
      AuthFailure.network => l10n.errorNetwork,
      AuthFailure.unknown => l10n.errorUnknown,
    };

class _EmailStep extends StatefulWidget {
  const new();

  @override
  State<_EmailStep> createState() => _EmailStepState();
}

class _EmailStepState extends State<_EmailStep> {
  late final _email = TextEditingController(
    text: context.read<SignInCubit>().state.email,
  );

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  void _submit() => context.read<SignInCubit>().submitEmail(_email.text);

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    final state = context.watch<SignInCubit>().state;
    return AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l10n.emailIntro, style: AppText.body),
          const SizedBox(height: AppSpace.s20),
          TextField(
            controller: _email,
            enabled: !state.submitting,
            autofocus: true,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.send,
            autofillHints: const [AutofillHints.email],
            autocorrect: false,
            enableSuggestions: false,
            maxLength: 254,
            maxLengthEnforcement: MaxLengthEnforcement.enforced,
            decoration: InputDecoration(
              labelText: l10n.emailLabel,
              counterText: '',
            ),
            onSubmitted: (_) => _submit(),
          ),
          if (state.failure case final failure?) ...[
            const SizedBox(height: AppSpace.s12),
            AuthAlert(failureText(l10n, failure)),
          ],
          const SizedBox(height: AppSpace.s20),
          AppButton(
            label: l10n.sendCode,
            onPressed: state.submitting ? null : _submit,
          ),
        ],
      ),
    );
  }
}

class _CodeStep extends StatefulWidget {
  const new();

  @override
  State<_CodeStep> createState() => _CodeStepState();
}

class _CodeStepState extends State<_CodeStep> {
  final _code = TextEditingController();
  Timer? _tick;

  @override
  void initState() {
    super.initState();
    // Redraws the resend countdown once a second until it reaches zero.
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      final resendAt = context.read<SignInCubit>().state.resendAt;
      if (resendAt == null || !DateTime.now().isBefore(resendAt)) {
        _tick?.cancel();
      }
      setState(() {});
    });
  }

  @override
  void dispose() {
    _tick?.cancel();
    _code.dispose();
    super.dispose();
  }

  void _submit() => context.read<SignInCubit>().submitCode(_code.text);

  @override
  Widget build(BuildContext context) {
    final l10n = AuthLocalizations.of(context);
    final cubit = context.watch<SignInCubit>();
    final state = cubit.state;
    final wait = state.resendAt?.difference(DateTime.now()).inSeconds ?? 0;
    return AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l10n.codeIntro(state.email), style: AppText.body),
          const SizedBox(height: AppSpace.s20),
          TextField(
            controller: _code,
            enabled: !state.submitting,
            autofocus: true,
            keyboardType: TextInputType.number,
            textInputAction: TextInputAction.done,
            autofillHints: const [AutofillHints.oneTimeCode],
            autocorrect: false,
            enableSuggestions: false,
            maxLength: SignInCubit.codeLength,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            style: AppText.title2.copyWith(letterSpacing: 6),
            decoration: InputDecoration(
              labelText: l10n.codeLabel,
              counterText: '',
            ),
            onSubmitted: (_) => _submit(),
          ),
          if (state.failure case final failure?) ...[
            const SizedBox(height: AppSpace.s12),
            AuthAlert(failureText(l10n, failure)),
          ],
          const SizedBox(height: AppSpace.s20),
          AppButton(
            label: l10n.verifyCode,
            onPressed: state.submitting ? null : _submit,
          ),
          const SizedBox(height: AppSpace.s8),
          AuthTextAction(
            label: wait > 0 ? l10n.resendCodeIn(wait) : l10n.resendCode,
            onPressed: state.submitting || wait > 0 ? null : cubit.resendCode,
          ),
          AuthTextAction(
            label: l10n.useDifferentEmail,
            onPressed: state.submitting ? null : cubit.changeEmail,
          ),
        ],
      ),
    );
  }
}
