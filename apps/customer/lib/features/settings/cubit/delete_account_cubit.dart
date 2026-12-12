import 'package:auth/auth.dart';
import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

sealed class DeleteAccountState extends Equatable {
  const new();

  @override
  List<Object?> get props => [];
}

/// Waiting for the password, after a failed try when [failure] is set.
final class DeleteAccountReady extends DeleteAccountState {
  const new({this.failure, this.passwordMissing = false});

  final DeleteAccountFailure? failure;
  final bool passwordMissing;

  @override
  List<Object?> get props => [failure, passwordMissing];
}

final class DeleteAccountWorking extends DeleteAccountState {
  const new();
}

/// The account is gone and this device is signed out.
final class DeleteAccountDone extends DeleteAccountState {
  const new();
}

/// Deletes the signed-in customer's account once they confirm with their
/// password.
class DeleteAccountCubit extends Cubit<DeleteAccountState> {
  new(this._auth) : super(const DeleteAccountReady());

  final AuthRepository _auth;

  /// True once the account is deleted.
  Future<bool> delete(String password) async {
    if (state is DeleteAccountWorking) return false;
    if (password.isEmpty) {
      emit(const DeleteAccountReady(passwordMissing: true));
      return false;
    }
    emit(const DeleteAccountWorking());
    try {
      await _auth.deleteAccount(password);
    } on DeleteAccountError catch (e) {
      if (!isClosed) emit(DeleteAccountReady(failure: e.failure));
      return false;
    }
    // Signing out may already have closed this screen.
    if (!isClosed) emit(const DeleteAccountDone());
    return true;
  }
}
