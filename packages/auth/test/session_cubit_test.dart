import 'package:auth/auth.dart';
import 'package:auth/testing.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const courier = [RoleGrant(AppRole.courier)];

  blocTest<SessionCubit, SessionState>(
    'starts signed out when there is no saved session',
    build: () => SessionCubit(FakeAuthRepository()),
    expect: () => [const SessionSignedOut()],
  );

  blocTest<SessionCubit, SessionState>(
    'restores a saved session and loads its roles',
    build: () =>
        SessionCubit(FakeAuthRepository(signedInAs: 'u1', roles: courier)),
    expect: () => [
      const SessionLoading(),
      const SessionReady(userId: 'u1', roles: courier),
    ],
  );

  group('with a repository', () {
    late FakeAuthRepository repository;
    setUp(() => repository = FakeAuthRepository(roles: courier));

    blocTest<SessionCubit, SessionState>(
      'loads roles after sign-in and returns to sign-in after sign-out',
      build: () => SessionCubit(repository),
      act: (cubit) async {
        await Future<void>.delayed(Duration.zero);
        await repository.signIn(
          email: 'sam@example.com',
          password: 'Correct-Horse-9',
        );
        await Future<void>.delayed(Duration.zero);
        await cubit.signOut();
      },
      expect: () => [
        const SessionSignedOut(),
        const SessionLoading(),
        const SessionReady(userId: 'user-sam@example.com', roles: courier),
        const SessionSignedOut(),
      ],
    );

    blocTest<SessionCubit, SessionState>(
      'shows nothing role-gated when roles fail to load, and retries',
      build: () {
        repository = FakeAuthRepository(signedInAs: 'u1', roles: courier)
          ..failNext = AuthFailure.network;
        return SessionCubit(repository);
      },
      act: (cubit) async {
        await Future<void>.delayed(Duration.zero);
        await cubit.retry();
      },
      expect: () => [
        const SessionLoading(),
        const SessionRolesUnavailable(AuthFailure.network),
        const SessionLoading(),
        const SessionReady(userId: 'u1', roles: courier),
      ],
    );
  });
}
