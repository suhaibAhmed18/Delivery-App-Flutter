/// A stand-in for the auth server, for app and widget tests.
library;

import 'dart:async';

import 'package:auth/src/auth_repository.dart';
import 'package:auth/src/roles.dart';

/// Behaves like the auth server: [accounts] (email to password) can sign
/// in, new accounts wait for [validCode], and nothing reveals whether an
/// email has an account. [roles] are what the service reports.
class FakeAuthRepository implements AuthRepository {
  new({
    this.roles = const [RoleGrant(AppRole.customer)],
    String? signedInAs,
    this.allowSignUp = true,
    this.validCode = '123456',
    Map<String, String>? accounts,
  }) : _userId = signedInAs,
       accounts = accounts ?? {'sam@example.com': 'Correct-Horse-9'};

  List<RoleGrant> roles;
  final String validCode;

  @override
  final bool allowSignUp;

  /// Confirmed accounts: email to password.
  final Map<String, String> accounts;

  /// Accounts waiting for their email to be confirmed.
  final unconfirmed = <String, String>{};

  /// Every email a code went to, in order.
  final sentCodes = <String>[];

  /// When set, the next call fails with it.
  AuthFailure? failNext;

  String? _userId;
  String? _resetting;
  final _changes = StreamController<String?>.broadcast();

  @override
  Stream<String?> get userIdChanges async* {
    yield _userId;
    yield* _changes.stream;
  }

  void _maybeFail() {
    if (failNext case final failure?) {
      failNext = null;
      throw AuthError(failure);
    }
  }

  void _signInAs(String email) {
    _userId = 'user-$email';
    _changes.add(_userId);
  }

  @override
  Future<void> signIn({required String email, required String password}) async {
    _maybeFail();
    if (accounts[email] == password) return _signInAs(email);
    if (unconfirmed[email] == password) {
      throw const AuthError(AuthFailure.emailNotConfirmed);
    }
    throw const AuthError(AuthFailure.wrongPassword);
  }

  @override
  Future<void> signUp({required String email, required String password}) async {
    _maybeFail();
    if (accounts.containsKey(email)) return;
    // Like the server: a repeat sign-up keeps the first password.
    unconfirmed.putIfAbsent(email, () => password);
    sentCodes.add(email);
  }

  @override
  Future<void> resendConfirmation(String email) async {
    _maybeFail();
    if (unconfirmed.containsKey(email)) sentCodes.add(email);
  }

  @override
  Future<void> confirmEmail({
    required String email,
    required String code,
    String? password,
  }) async {
    _maybeFail();
    final first = unconfirmed[email];
    if (first == null || code != validCode) {
      throw const AuthError(AuthFailure.invalidCode);
    }
    unconfirmed.remove(email);
    accounts[email] = password ?? first;
    _signInAs(email);
  }

  @override
  Future<void> sendPasswordReset(String email) async {
    _maybeFail();
    if (accounts.containsKey(email)) sentCodes.add(email);
  }

  @override
  Future<void> verifyResetCode({
    required String email,
    required String code,
  }) async {
    _maybeFail();
    if (!accounts.containsKey(email) || code != validCode) {
      throw const AuthError(AuthFailure.invalidCode);
    }
    _resetting = email;
  }

  @override
  Future<void> setNewPassword(String password) async {
    _maybeFail();
    final email = _resetting;
    if (email == null) throw const AuthError(AuthFailure.unknown);
    if (accounts[email] == password) {
      throw const AuthError(AuthFailure.samePassword);
    }
    accounts[email] = password;
    _resetting = null;
    _signInAs(email);
  }

  @override
  Future<List<RoleGrant>> loadRoles() async {
    _maybeFail();
    return roles;
  }

  @override
  Future<void> signOut() async {
    _resetting = null;
    _userId = null;
    _changes.add(null);
  }

  /// When set, the server refuses the next deletion with this.
  DeleteAccountFailure? refuseDeletion;

  /// Every email whose account was deleted.
  final deleted = <String>[];

  @override
  String? get email => switch (_userId) {
    final id? when id.startsWith('user-') => id.substring(5),
    _ => null,
  };

  @override
  Future<void> deleteAccount(String password) async {
    if (failNext case final failure?) {
      failNext = null;
      throw DeleteAccountError(switch (failure) {
        AuthFailure.network => DeleteAccountFailure.network,
        AuthFailure.tooManyAttempts => DeleteAccountFailure.tooManyAttempts,
        _ => DeleteAccountFailure.unknown,
      });
    }
    final email = this.email;
    if (email == null) {
      throw const DeleteAccountError(DeleteAccountFailure.unknown);
    }
    if (accounts[email] != password) {
      throw const DeleteAccountError(DeleteAccountFailure.wrongPassword);
    }
    if (refuseDeletion case final failure?) {
      refuseDeletion = null;
      throw DeleteAccountError(failure);
    }
    accounts.remove(email);
    deleted.add(email);
    await signOut();
  }
}
