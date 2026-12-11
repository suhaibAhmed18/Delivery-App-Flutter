import 'package:auth/auth.dart';
import 'package:auth/testing.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:customer_app/features/settings/cubit/delete_account_cubit.dart';
import 'package:flutter_test/flutter_test.dart';

const _email = 'sam@example.com';
const _password = 'Correct-Horse-9';

void main() {
  late FakeAuthRepository auth;
  setUp(() => auth = FakeAuthRepository(signedInAs: 'user-$_email'));

  blocTest<DeleteAccountCubit, DeleteAccountState>(
    'asks for the password before calling the server',
    build: () => DeleteAccountCubit(auth),
    act: (cubit) => cubit.delete(''),
    expect: () => [const DeleteAccountReady(passwordMissing: true)],
    verify: (_) => expect(auth.deleted, isEmpty),
  );

  blocTest<DeleteAccountCubit, DeleteAccountState>(
    'deletes the account with the right password',
    build: () => DeleteAccountCubit(auth),
    act: (cubit) async => expect(await cubit.delete(_password), isTrue),
    expect: () => [const DeleteAccountWorking(), const DeleteAccountDone()],
    verify: (_) {
      expect(auth.deleted, [_email]);
      expect(auth.email, isNull);
    },
  );

  blocTest<DeleteAccountCubit, DeleteAccountState>(
    'keeps the account on a wrong password',
    build: () => DeleteAccountCubit(auth),
    act: (cubit) async => expect(await cubit.delete('wrong'), isFalse),
    expect: () => [
      const DeleteAccountWorking(),
      const DeleteAccountReady(failure: DeleteAccountFailure.wrongPassword),
    ],
    verify: (_) {
      expect(auth.deleted, isEmpty);
      expect(auth.email, _email);
    },
  );

  for (final refusal in [
    DeleteAccountFailure.openOrders,
    DeleteAccountFailure.staffAccount,
  ]) {
    blocTest<DeleteAccountCubit, DeleteAccountState>(
      'says why the server refused: ${refusal.name}',
      build: () => DeleteAccountCubit(auth..refuseDeletion = refusal),
      act: (cubit) => cubit.delete(_password),
      expect: () => [
        const DeleteAccountWorking(),
        DeleteAccountReady(failure: refusal),
      ],
      verify: (_) => expect(auth.email, _email),
    );
  }

  blocTest<DeleteAccountCubit, DeleteAccountState>(
    'reports a lost connection',
    build: () => DeleteAccountCubit(auth..failNext = AuthFailure.network),
    act: (cubit) => cubit.delete(_password),
    expect: () => [
      const DeleteAccountWorking(),
      const DeleteAccountReady(failure: DeleteAccountFailure.network),
    ],
  );

  blocTest<DeleteAccountCubit, DeleteAccountState>(
    'ignores a second tap while working',
    build: () => DeleteAccountCubit(auth),
    seed: () => const DeleteAccountWorking(),
    act: (cubit) async => expect(await cubit.delete(_password), isFalse),
    expect: () => <DeleteAccountState>[],
    verify: (_) => expect(auth.deleted, isEmpty),
  );
}
