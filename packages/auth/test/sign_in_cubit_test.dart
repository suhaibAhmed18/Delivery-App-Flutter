import 'package:auth/auth.dart';
import 'package:auth/testing.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:flutter_test/flutter_test.dart';

const _password = 'Correct-Horse-9';
const _newPassword = 'Brand-New-Pass-42';

void main() {
  late FakeAuthRepository repository;
  late List<String?> users;
  var now = DateTime.utc(2026, 12, 9, 12);

  SignInCubit build() => SignInCubit(repository, now: () => now);

  setUp(() {
    repository = FakeAuthRepository();
    users = [];
    repository.userIdChanges.listen(users.add);
    now = DateTime.utc(2026, 12, 9, 12);
  });

  test('password rules match the auth server', () {
    expect(SignInCubit.isStrongPassword('Abcdefghij12'), isTrue);
    for (final weak in [
      'Abcdefghi12', // 11 characters
      'abcdefghij12', // no upper case
      'ABCDEFGHIJ12', // no lower case
      'Abcdefghijkl', // no digit
      'Aa1${'é' * 35}', // 73 bytes
    ]) {
      expect(SignInCubit.isStrongPassword(weak), isFalse, reason: weak);
    }
  });

  group('sign in', () {
    blocTest<SignInCubit, SignInState>(
      'signs in with the trimmed, lower-case email',
      build: build,
      act: (cubit) =>
          cubit.signIn(email: '  Sam@Example.COM ', password: _password),
      expect: () => [
        const SignInState(email: 'sam@example.com', submitting: true),
        const SignInState(email: 'sam@example.com'),
      ],
      verify: (_) => expect(users.last, 'user-sam@example.com'),
    );

    blocTest<SignInCubit, SignInState>(
      'checks the email and that a password was typed, sending nothing',
      build: build,
      act: (cubit) async {
        for (final email in ['', 'sam', 'sam@example', 'a@b@c.com']) {
          await cubit.signIn(email: email, password: _password);
        }
        await cubit.signIn(email: 'sam@example.com', password: '');
      },
      expect: () => [
        const SignInState(failure: AuthFailure.invalidEmail),
        const SignInState(failure: AuthFailure.passwordRequired),
      ],
      verify: (_) => expect(users, [null]),
    );

    blocTest<SignInCubit, SignInState>(
      'says the email or password is wrong, not which',
      build: build,
      act: (cubit) async {
        await cubit.signIn(email: 'sam@example.com', password: 'Wrong-Pass-1');
        await cubit.signIn(email: 'nobody@example.com', password: _password);
      },
      skip: 2,
      expect: () => [
        const SignInState(email: 'nobody@example.com', submitting: true),
        const SignInState(
          email: 'nobody@example.com',
          failure: AuthFailure.wrongPassword,
        ),
      ],
    );

    blocTest<SignInCubit, SignInState>(
      'sends a confirmation code when the email is not confirmed yet',
      build: build,
      setUp: () => repository.unconfirmed['new@example.com'] = _password,
      act: (cubit) =>
          cubit.signIn(email: 'new@example.com', password: _password),
      skip: 1,
      expect: () => [
        SignInState(
          step: SignInStep.confirmEmail,
          email: 'new@example.com',
          resendAt: now.add(SignInCubit.resendGap),
        ),
      ],
      verify: (_) => expect(repository.sentCodes, ['new@example.com']),
    );
  });

  group('create an account', () {
    blocTest<SignInCubit, SignInState>(
      'refuses a weak password before sending anything',
      build: build,
      seed: () => const SignInState(step: SignInStep.signUp),
      act: (cubit) =>
          cubit.signUp(email: 'new@example.com', password: 'short1A'),
      expect: () => [
        const SignInState(
          step: SignInStep.signUp,
          failure: AuthFailure.weakPassword,
        ),
      ],
      verify: (_) => expect(repository.unconfirmed, isEmpty),
    );

    blocTest<SignInCubit, SignInState>(
      'creates the account, then asks for the emailed code',
      build: build,
      seed: () => const SignInState(step: SignInStep.signUp),
      act: (cubit) =>
          cubit.signUp(email: 'New@Example.com', password: _newPassword),
      skip: 2,
      expect: () => [
        SignInState(
          step: SignInStep.confirmEmail,
          email: 'new@example.com',
          resendAt: now.add(SignInCubit.resendGap),
        ),
      ],
      verify: (_) => expect(repository.sentCodes, ['new@example.com']),
    );

    blocTest<SignInCubit, SignInState>(
      'answers a taken email exactly like a new one',
      build: build,
      seed: () => const SignInState(step: SignInStep.signUp),
      act: (cubit) =>
          cubit.signUp(email: 'sam@example.com', password: _newPassword),
      skip: 2,
      expect: () => [
        SignInState(
          step: SignInStep.confirmEmail,
          email: 'sam@example.com',
          resendAt: now.add(SignInCubit.resendGap),
        ),
      ],
      verify: (_) {
        expect(repository.sentCodes, isEmpty);
        expect(repository.accounts['sam@example.com'], _password);
      },
    );

    blocTest<SignInCubit, SignInState>(
      'a refused repeat sign-up looks like any other',
      build: build,
      setUp: () => repository.failNext = AuthFailure.tooManyAttempts,
      seed: () => const SignInState(step: SignInStep.signUp),
      act: (cubit) =>
          cubit.signUp(email: 'new@example.com', password: _newPassword),
      verify: (cubit) {
        expect(cubit.state.step, SignInStep.confirmEmail);
        expect(cubit.state.failure, isNull);
      },
    );

    blocTest<SignInCubit, SignInState>(
      'whoever registered the email first does not keep their password',
      build: build,
      setUp: () =>
          repository.unconfirmed['new@example.com'] = 'Someone-Else-77',
      seed: () => const SignInState(step: SignInStep.signUp),
      act: (cubit) async {
        await cubit.signUp(email: 'new@example.com', password: _newPassword);
        await cubit.confirmEmail('123456');
      },
      verify: (_) {
        expect(repository.accounts['new@example.com'], _newPassword);
        expect(users.last, 'user-new@example.com');
      },
    );

    blocTest<SignInCubit, SignInState>(
      'is not offered where the app does not allow it',
      build: () => SignInCubit(FakeAuthRepository(allowSignUp: false)),
      act: (cubit) async {
        cubit.showSignUp();
        await cubit.signUp(email: 'new@example.com', password: _newPassword);
      },
      expect: () => <SignInState>[],
    );

    blocTest<SignInCubit, SignInState>(
      'confirms the email with the right code, which signs in',
      build: build,
      setUp: () => repository.unconfirmed['new@example.com'] = _newPassword,
      seed: () => const SignInState(
        step: SignInStep.confirmEmail,
        email: 'new@example.com',
      ),
      act: (cubit) async {
        await cubit.confirmEmail('000000');
        await cubit.confirmEmail(' 123 456 ');
      },
      verify: (cubit) {
        expect(users.last, 'user-new@example.com');
        expect(cubit.state.failure, isNull);
      },
    );
  });

  group('reset a password', () {
    const resetStep = SignInState(
      step: SignInStep.resetPassword,
      email: 'sam@example.com',
    );

    blocTest<SignInCubit, SignInState>(
      'emails a code and asks for it, whether or not the email has an account',
      build: build,
      act: (cubit) async {
        await cubit.forgotPassword('sam@example.com');
        expect(cubit.state.step, SignInStep.resetPassword);
        cubit.showForgotPassword();
        await cubit.forgotPassword('nobody@example.com');
        expect(cubit.state.step, SignInStep.resetPassword);
      },
      verify: (_) => expect(repository.sentCodes, ['sam@example.com']),
    );

    blocTest<SignInCubit, SignInState>(
      'does not send again within a minute to the same email',
      build: build,
      act: (cubit) async {
        await cubit.forgotPassword('sam@example.com');
        cubit.showForgotPassword();
        now = now.add(const Duration(seconds: 30));
        await cubit.forgotPassword('Sam@Example.com');
        expect(cubit.state.step, SignInStep.resetPassword);
        now = now.add(const Duration(seconds: 30));
        await cubit.resendCode();
      },
      verify: (_) =>
          expect(repository.sentCodes, ['sam@example.com', 'sam@example.com']),
    );

    blocTest<SignInCubit, SignInState>(
      'a refused repeat request looks like any other',
      build: build,
      setUp: () => repository.failNext = AuthFailure.tooManyAttempts,
      act: (cubit) => cubit.forgotPassword('sam@example.com'),
      verify: (cubit) {
        expect(cubit.state.step, SignInStep.resetPassword);
        expect(cubit.state.failure, isNull);
      },
    );

    blocTest<SignInCubit, SignInState>(
      'checks the code, sets the new password and signs in',
      build: build,
      seed: () => resetStep,
      act: (cubit) =>
          cubit.resetPassword(code: '123456', password: _newPassword),
      verify: (_) {
        expect(repository.accounts['sam@example.com'], _newPassword);
        expect(users.last, 'user-sam@example.com');
      },
    );

    blocTest<SignInCubit, SignInState>(
      'refuses a wrong code and a weak password before setting anything',
      build: build,
      seed: () => resetStep,
      act: (cubit) async {
        await cubit.resetPassword(code: '12345', password: _newPassword);
        await cubit.resetPassword(code: '123456', password: 'weak');
        await cubit.resetPassword(code: '654321', password: _newPassword);
      },
      expect: () => [
        resetStep.copyWith(failure: () => AuthFailure.invalidCode),
        resetStep.copyWith(failure: () => AuthFailure.weakPassword),
        resetStep.copyWith(submitting: true, failure: () => null),
        resetStep.copyWith(failure: () => AuthFailure.invalidCode),
      ],
      verify: (_) => expect(repository.accounts['sam@example.com'], _password),
    );

    blocTest<SignInCubit, SignInState>(
      'after a refused password, sends only the new one',
      build: build,
      seed: () => resetStep,
      act: (cubit) async {
        await cubit.resetPassword(code: '123456', password: _password);
        expect(cubit.state.codeAccepted, isTrue);
        expect(cubit.state.failure, AuthFailure.samePassword);
        // The code is spent; only the password goes this time.
        await cubit.resetPassword(code: '', password: _newPassword);
      },
      verify: (_) {
        expect(repository.accounts['sam@example.com'], _newPassword);
        expect(users.last, 'user-sam@example.com');
      },
    );

    blocTest<SignInCubit, SignInState>(
      'leaving after the code was accepted ends that session',
      build: build,
      seed: () => resetStep,
      act: (cubit) async {
        await cubit.resetPassword(code: '123456', password: _password);
        cubit.showSignIn();
        // The session from the code is gone: setting a password now fails.
        await expectLater(
          repository.setNewPassword(_newPassword),
          throwsA(isA<AuthError>()),
        );
      },
      verify: (cubit) => expect(cubit.state.step, SignInStep.signIn),
    );
  });

  blocTest<SignInCubit, SignInState>(
    'allows a new confirmation code only after the server gap',
    build: build,
    setUp: () => repository.unconfirmed['new@example.com'] = _newPassword,
    seed: () => SignInState(
      step: SignInStep.confirmEmail,
      email: 'new@example.com',
      resendAt: DateTime.utc(2026, 12, 9, 12, 1),
    ),
    act: (cubit) async {
      now = DateTime.utc(2026, 12, 9, 12, 0, 59);
      await cubit.resendCode();
      now = DateTime.utc(2026, 12, 9, 12, 1);
      await cubit.resendCode();
    },
    verify: (_) => expect(repository.sentCodes, ['new@example.com']),
  );

  blocTest<SignInCubit, SignInState>(
    'shows a failed request on the step it came from',
    build: build,
    setUp: () => repository.failNext = AuthFailure.network,
    act: (cubit) => cubit.signIn(email: 'sam@example.com', password: _password),
    skip: 1,
    expect: () => [
      const SignInState(email: 'sam@example.com', failure: AuthFailure.network),
    ],
  );
}
