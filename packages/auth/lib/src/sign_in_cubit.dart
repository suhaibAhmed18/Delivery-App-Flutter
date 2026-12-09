import 'package:auth/src/auth_repository.dart';
import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

enum SignInStep { email, code }

final class SignInState extends Equatable {
  const new({
    this.step = SignInStep.email,
    this.email = '',
    this.submitting = false,
    this.failure,
    this.resendAt,
  });

  final SignInStep step;

  /// The address the code went to, as sent (trimmed, lower case).
  final String email;
  final bool submitting;
  final AuthFailure? failure;

  /// When a new code may be requested. The server allows one a minute.
  final DateTime? resendAt;

  SignInState copyWith({
    SignInStep? step,
    String? email,
    bool? submitting,
    AuthFailure? Function()? failure,
    DateTime? Function()? resendAt,
  }) => SignInState(
    step: step ?? this.step,
    email: email ?? this.email,
    submitting: submitting ?? this.submitting,
    failure: failure != null ? failure() : this.failure,
    resendAt: resendAt != null ? resendAt() : this.resendAt,
  );

  @override
  List<Object?> get props => [step, email, submitting, failure, resendAt];
}

/// The two sign-in steps: an email, then the 6-digit code sent to it.
/// Input is checked here before anything is sent.
class SignInCubit extends Cubit<SignInState> {
  new(this._repository, {DateTime Function()? now})
    : _now = now ?? DateTime.now,
      super(const SignInState());

  final AuthRepository _repository;
  final DateTime Function() _now;

  /// When each address may be sent another code.
  final _resendAt = <String, DateTime>{};

  /// Matches the auth server's minimum gap between emails.
  static const resendGap = Duration(seconds: 60);

  static const codeLength = 6;

  // Deliberately simple: one @, a dot in the domain, no spaces. The emailed
  // code proves the address; this only catches typos early.
  static final _email = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');
  static final _code = RegExp('^[0-9]{$codeLength}\$');

  Future<void> submitEmail(String input) async {
    if (state.submitting) return;
    final email = input.trim().toLowerCase();
    if (email.length > 254 || !_email.hasMatch(email)) {
      emit(state.copyWith(failure: () => AuthFailure.invalidEmail));
      return;
    }
    // The code sent to this address a moment ago still works. Asking again
    // now would be refused for existing accounts only, which would show
    // whether the address has one.
    if (_resendAt[email] case final resendAt? when _now().isBefore(resendAt)) {
      emit(
        SignInState(step: SignInStep.code, email: email, resendAt: resendAt),
      );
      return;
    }
    await _send(email);
  }

  Future<void> resendCode() async {
    final resendAt = state.resendAt;
    if (state.submitting || (resendAt != null && _now().isBefore(resendAt))) {
      return;
    }
    await _send(state.email);
  }

  Future<void> _send(String email) async {
    emit(state.copyWith(submitting: true, failure: () => null));
    try {
      await _repository.sendCode(email);
      final resendAt = _resendAt[email] = _now().add(resendGap);
      emit(
        SignInState(step: SignInStep.code, email: email, resendAt: resendAt),
      );
    } on AuthError catch (e) {
      emit(state.copyWith(submitting: false, failure: () => e.failure));
    }
  }

  Future<void> submitCode(String input) async {
    if (state.submitting) return;
    final code = input.replaceAll(RegExp(r'\s'), '');
    if (!_code.hasMatch(code)) {
      emit(state.copyWith(failure: () => AuthFailure.invalidCode));
      return;
    }
    emit(state.copyWith(submitting: true, failure: () => null));
    try {
      await _repository.verifyCode(email: state.email, code: code);
      // The session cubit sees the new session and moves the app on.
      if (!isClosed) emit(state.copyWith(submitting: false));
    } on AuthError catch (e) {
      if (!isClosed) {
        emit(state.copyWith(submitting: false, failure: () => e.failure));
      }
    }
  }

  void changeEmail() => emit(SignInState(email: state.email));
}
