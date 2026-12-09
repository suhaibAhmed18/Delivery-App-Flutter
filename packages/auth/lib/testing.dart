/// A stand-in for the auth server, for app and widget tests.
library;

import 'dart:async';

import 'package:auth/src/auth_repository.dart';
import 'package:auth/src/roles.dart';

/// Signs in whoever enters [validCode]; [roles] are what the service reports.
class FakeAuthRepository implements AuthRepository {
  new({
    this.roles = const [RoleGrant(AppRole.customer)],
    String? signedInAs,
    this.validCode = '123456',
  }) : _userId = signedInAs;

  List<RoleGrant> roles;
  final String validCode;

  /// When set, the next call fails with it.
  AuthFailure? failNext;

  final sentCodes = <String>[];
  String? _userId;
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

  @override
  Future<void> sendCode(String email) async {
    _maybeFail();
    sentCodes.add(email);
  }

  @override
  Future<void> verifyCode({required String email, required String code}) async {
    _maybeFail();
    if (code != validCode) throw const AuthError(AuthFailure.invalidCode);
    _userId = 'user-$email';
    _changes.add(_userId);
  }

  @override
  Future<List<RoleGrant>> loadRoles() async {
    _maybeFail();
    return roles;
  }

  @override
  Future<void> signOut() async {
    _userId = null;
    _changes.add(null);
  }
}
