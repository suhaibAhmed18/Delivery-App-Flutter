import 'dart:async';
import 'dart:convert';

import 'package:auth/src/auth_repository.dart';
import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

enum SignInStep {
  /// Email and password.
  signIn,

  /// A new account: email and a new password.
  signUp,

  /// The code that confirms a new account's email.
  confirmEmail,

  /// The email to send a password reset code to.
  forgotPassword,

  /// The reset code and the new password.
  resetPassword,
}

final class SignInState extends Equatable {
  const new({
    this.step = SignInStep.signIn,
    this.email = '',
    this.submitting = false,
    this.failure,
    this.resendAt,
    this.codeAccepted = false,
  });

  final SignInStep step;

  /// The address in use, as sent (trimmed, lower case).
  final String email;
  final bool submitting;
  final AuthFailure? failure;

  /// When a new code may be requested. The server allows one a minute.
  final DateTime? resendAt;

  /// On the reset step: the code worked and only the new password is left.
  final bool codeAccepted;

  SignInState copyWith({
    bool? submitting,
    AuthFailure? Function()? failure,
    bool? codeAccepted,
  }) => SignInState(
    step: step,
    email: email,
    submitting: submitting ?? this.submitting,
    failure: failure != null ? failure() : this.failure,
    resendAt: resendAt,
    codeAccepted: codeAccepted ?? this.codeAccepted,
  );

  @override
  List<Object?> get props => [
    step,
    email,
    submitting,
    failure,
    resendAt,
    codeAccepted,
  ];
}

/// Sign-in, new accounts and password resets. Input is checked here before
/// anything is sent; the server checks it again.
class SignInCubit extends Cubit<SignInState> {
  new(this._repository, {DateTime Function()? now})
    : _now = now ?? DateTime.now,
      super(const SignInState());

  final AuthRepository _repository;
  final DateTime Function() _now;

  /// Whether the screen offers to create an account.
  bool get allowSignUp => _repository.allowSignUp;

  /// When each address may be sent another reset code.
  final _resetResendAt = <String, DateTime>{};

  /// The password typed at sign-up, kept only until the email is confirmed
  /// and never in the state. See [confirmEmail].
  String? _signUpPassword;

  /// Matches the auth server's minimum gap between emails.
  static const resendGap = Duration(seconds: 60);

  static const codeLength = 6;

  /// The auth server's rules (config.toml): at least 12 characters with a
  /// lower and upper case letter and a digit. Bcrypt reads 72 bytes at most.
  static const minPasswordLength = 12;
  static const maxPasswordBytes = 72;

  // Deliberately simple: one @, a dot in the domain, no spaces. The emailed
  // code proves the address; this only catches typos early.
  static final _email = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');
  static final _code = RegExp('^[0-9]{$codeLength}\$');

  static bool isStrongPassword(String password) =>
      password.length >= minPasswordLength &&
      utf8.encode(password).length <= maxPasswordBytes &&
      password.contains(RegExp('[a-z]')) &&
      password.contains(RegExp('[A-Z]')) &&
      password.contains(RegExp('[0-9]'));

  /// The address, trimmed and lower case, or null with the failure shown.
  String? _checkEmail(String input) {
    final email = input.trim().toLowerCase();
    if (email.length > 254 || !_email.hasMatch(email)) {
      emit(state.copyWith(failure: () => AuthFailure.invalidEmail));
      return null;
    }
    return email;
  }

  /// The code without spaces, or null with the failure shown.
  String? _checkCode(String input) {
    final code = input.replaceAll(RegExp(r'\s'), '');
    if (!_code.hasMatch(code)) {
      emit(state.copyWith(failure: () => AuthFailure.invalidCode));
      return null;
    }
    return code;
  }

  bool _checkNewPassword(String password) {
    if (isStrongPassword(password)) return true;
    emit(state.copyWith(failure: () => AuthFailure.weakPassword));
    return false;
  }

  /// Runs one request with the form disabled; returns whether it worked.
  /// A failure is shown on the current step, except one in [okIf], which
  /// counts as success.
  Future<bool> _run(
    Future<void> Function() request, {
    Set<AuthFailure> okIf = const {},
  }) async {
    emit(state.copyWith(submitting: true, failure: () => null));
    try {
      await request();
      return true;
    } on AuthError catch (e) {
      if (okIf.contains(e.failure)) return true;
      if (!isClosed) {
        emit(state.copyWith(submitting: false, failure: () => e.failure));
      }
      return false;
    }
  }

  void _go(SignInStep step, String email, {DateTime? resendAt}) {
    if (!isClosed) {
      emit(SignInState(step: step, email: email, resendAt: resendAt));
    }
  }

  Future<void> signIn({required String email, required String password}) async {
    if (state.submitting) return;
    final address = _checkEmail(email);
    if (address == null) return;
    if (password.isEmpty) {
      emit(state.copyWith(failure: () => AuthFailure.passwordRequired));
      return;
    }
    emit(SignInState(email: address, submitting: true));
    try {
      await _repository.signIn(email: address, password: password);
      // The session cubit sees the new session and moves the app on.
      if (!isClosed) emit(state.copyWith(submitting: false));
    } on AuthError catch (e) {
      if (e.failure == AuthFailure.emailNotConfirmed) {
        await _sendConfirmation(address);
      } else if (!isClosed) {
        emit(state.copyWith(submitting: false, failure: () => e.failure));
      }
    }
  }

  /// The right password for an account whose email is not confirmed: send
  /// a code. If one went out under a minute ago, that one still works.
  Future<void> _sendConfirmation(String email) async {
    try {
      await _repository.resendConfirmation(email);
    } on AuthError catch (e) {
      if (e.failure != AuthFailure.tooManyAttempts) {
        if (!isClosed) {
          emit(state.copyWith(submitting: false, failure: () => e.failure));
        }
        return;
      }
    }
    _go(SignInStep.confirmEmail, email, resendAt: _now().add(resendGap));
  }

  Future<void> signUp({required String email, required String password}) async {
    if (state.submitting || !_repository.allowSignUp) return;
    final address = _checkEmail(email);
    if (address == null || !_checkNewPassword(password)) return;
    emit(SignInState(step: SignInStep.signUp, email: address));
    if (await _run(
      () => _repository.signUp(email: address, password: password),
      // A second try within the minute is refused only for an email the
      // first try just registered; answer as for any other email.
      okIf: const {AuthFailure.tooManyAttempts},
    )) {
      _signUpPassword = password;
      _go(SignInStep.confirmEmail, address, resendAt: _now().add(resendGap));
    }
  }

  Future<void> confirmEmail(String input) async {
    if (state.submitting) return;
    final code = _checkCode(input);
    if (code == null) return;
    // The server keeps the password of the first, unconfirmed sign-up for
    // an email. Sending the one typed here makes it the account's password,
    // so whoever registered the email first cannot keep a way in.
    if (await _run(
      () => _repository.confirmEmail(
        email: state.email,
        code: code,
        password: _signUpPassword,
      ),
    )) {
      _signUpPassword = null;
      if (!isClosed) emit(state.copyWith(submitting: false));
    }
  }

  Future<void> forgotPassword(String input) async {
    if (state.submitting) return;
    final email = _checkEmail(input);
    if (email == null) return;
    // The code sent to this address a moment ago still works. Asking again
    // now would be refused for existing accounts only, which would show
    // whether the address has one.
    if (_resetResendAt[email] case final at? when _now().isBefore(at)) {
      _go(SignInStep.resetPassword, email, resendAt: at);
      return;
    }
    emit(SignInState(step: SignInStep.forgotPassword, email: email));
    if (await _run(
      () => _repository.sendPasswordReset(email),
      // Refused only for an email with an account; answer as for any other.
      okIf: const {AuthFailure.tooManyAttempts},
    )) {
      final at = _resetResendAt[email] = _now().add(resendGap);
      _go(SignInStep.resetPassword, email, resendAt: at);
    }
  }

  /// Checks the code once, then sets the password. If only the password is
  /// refused, the next try sends the password alone.
  Future<void> resetPassword({
    required String code,
    required String password,
  }) async {
    if (state.submitting) return;
    final accepted = state.codeAccepted;
    final checked = accepted ? '' : _checkCode(code);
    if (checked == null || !_checkNewPassword(password)) return;
    if (!accepted) {
      if (!await _run(
        () => _repository.verifyResetCode(email: state.email, code: checked),
      )) {
        return;
      }
      if (isClosed) return;
      emit(state.copyWith(codeAccepted: true));
    }
    if (await _run(() => _repository.setNewPassword(password))) {
      if (!isClosed) emit(state.copyWith(submitting: false));
    }
  }

  /// Sends a new code for the confirm or reset step, once the gap is over.
  Future<void> resendCode() async {
    final resendAt = state.resendAt;
    if (state.submitting || (resendAt != null && _now().isBefore(resendAt))) {
      return;
    }
    final email = state.email;
    final step = state.step;
    if (step == SignInStep.confirmEmail) {
      if (await _run(() => _repository.resendConfirmation(email))) {
        _go(step, email, resendAt: _now().add(resendGap));
      }
    } else if (step == SignInStep.resetPassword && !state.codeAccepted) {
      if (await _run(() => _repository.sendPasswordReset(email))) {
        final at = _resetResendAt[email] = _now().add(resendGap);
        _go(step, email, resendAt: at);
      }
    }
  }

  void showSignIn() => _leaveTo(SignInStep.signIn);

  void showSignUp() {
    if (_repository.allowSignUp) _leaveTo(SignInStep.signUp);
  }

  void showForgotPassword() => _leaveTo(SignInStep.forgotPassword);

  void _leaveTo(SignInStep step) {
    if (state.submitting) return;
    // An accepted reset code signed the user in without a new password;
    // leaving the reset step ends that session.
    if (state.codeAccepted) unawaited(_repository.signOut());
    if (step != SignInStep.confirmEmail) _signUpPassword = null;
    _go(step, state.email);
  }
}
