import 'dart:async';

import 'package:auth/src/auth_repository.dart';
import 'package:auth/src/roles.dart';
import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

sealed class SessionState extends Equatable {
  const new();

  @override
  List<Object?> get props => [];
}

/// Restoring a saved session, or loading the roles of a new one.
final class SessionLoading extends SessionState {
  const new();
}

final class SessionSignedOut extends SessionState {
  const new();
}

/// Signed in, with the roles the service reported just now.
final class SessionReady extends SessionState {
  const new({required this.userId, required this.roles});

  final String userId;
  final List<RoleGrant> roles;

  @override
  List<Object?> get props => [userId, roles];
}

/// Signed in, but the roles could not be loaded. The user can retry or sign
/// out; nothing role-gated is shown meanwhile.
final class SessionRolesUnavailable extends SessionState {
  const new(this.failure);

  final AuthFailure failure;

  @override
  List<Object?> get props => [failure];
}

/// Follows the session and loads the user's roles whenever someone signs in.
class SessionCubit extends Cubit<SessionState> {
  new(this._repository) : super(const SessionLoading()) {
    _subscription = _repository.userIdChanges.distinct().listen(_onUser);
  }

  final AuthRepository _repository;
  late final StreamSubscription<String?> _subscription;
  String? _userId;

  Future<void> _onUser(String? userId) async {
    _userId = userId;
    if (userId == null) {
      emit(const SessionSignedOut());
      return;
    }
    await _loadRoles(userId);
  }

  Future<void> _loadRoles(String userId) async {
    emit(const SessionLoading());
    try {
      final roles = await _repository.loadRoles();
      // A different user may have signed in while the roles loaded.
      if (!isClosed && _userId == userId) {
        emit(SessionReady(userId: userId, roles: roles));
      }
    } on AuthError catch (e) {
      if (!isClosed && _userId == userId) {
        emit(SessionRolesUnavailable(e.failure));
      }
    }
  }

  Future<void> retry() async {
    if (_userId case final userId?) await _loadRoles(userId);
  }

  Future<void> signOut() => _repository.signOut();

  @override
  Future<void> close() async {
    await _subscription.cancel();
    await super.close();
  }
}
