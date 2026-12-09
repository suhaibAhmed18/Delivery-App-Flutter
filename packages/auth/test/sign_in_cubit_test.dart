import 'package:auth/auth.dart';
import 'package:auth/testing.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late FakeAuthRepository repository;
  var now = DateTime.utc(2026, 12, 9, 12);

  SignInCubit build() => SignInCubit(repository, now: () => now);

  setUp(() {
    repository = FakeAuthRepository();
    now = DateTime.utc(2026, 12, 9, 12);
  });

  blocTest<SignInCubit, SignInState>(
    'sends a code to the trimmed, lower-case address, then asks for it',
    build: build,
    act: (cubit) => cubit.submitEmail('  Sam@Example.COM '),
    expect: () => [
      const SignInState(submitting: true),
      SignInState(
        step: SignInStep.code,
        email: 'sam@example.com',
        resendAt: now.add(SignInCubit.resendGap),
      ),
    ],
    verify: (_) => expect(repository.sentCodes, ['sam@example.com']),
  );

  blocTest<SignInCubit, SignInState>(
    'refuses an address that is not one, without sending anything',
    build: build,
    act: (cubit) async {
      for (final input in [
        '',
        'sam',
        'sam@example',
        'sam @example.com',
        'a@b@c.com',
      ]) {
        await cubit.submitEmail(input);
      }
    },
    expect: () => [const SignInState(failure: AuthFailure.invalidEmail)],
    verify: (_) => expect(repository.sentCodes, isEmpty),
  );

  blocTest<SignInCubit, SignInState>(
    'shows why sending failed and stays on the email step',
    build: build,
    setUp: () => repository.failNext = AuthFailure.tooManyAttempts,
    act: (cubit) => cubit.submitEmail('sam@example.com'),
    expect: () => [
      const SignInState(submitting: true),
      const SignInState(failure: AuthFailure.tooManyAttempts),
    ],
  );

  blocTest<SignInCubit, SignInState>(
    'does not send again to an address that just got a code',
    build: build,
    act: (cubit) async {
      await cubit.submitEmail('sam@example.com');
      cubit.changeEmail();
      now = now.add(const Duration(seconds: 30));
      await cubit.submitEmail('Sam@Example.com');
      expect(cubit.state.step, SignInStep.code);
      cubit.changeEmail();
      now = now.add(const Duration(seconds: 30));
      await cubit.submitEmail('sam@example.com');
    },
    verify: (_) =>
        expect(repository.sentCodes, ['sam@example.com', 'sam@example.com']),
  );

  group('code step', () {
    final codeStep = SignInState(
      step: SignInStep.code,
      email: 'sam@example.com',
      resendAt: DateTime.utc(2026, 12, 9, 12, 1),
    );

    blocTest<SignInCubit, SignInState>(
      'signs in with the right code',
      build: build,
      seed: () => codeStep,
      act: (cubit) => cubit.submitCode(' 123 456 '),
      expect: () => [codeStep.copyWith(submitting: true), codeStep],
    );

    blocTest<SignInCubit, SignInState>(
      'checks the code is six digits before sending it',
      build: build,
      seed: () => codeStep,
      act: (cubit) => cubit.submitCode('12345'),
      expect: () => [codeStep.copyWith(failure: () => AuthFailure.invalidCode)],
    );

    blocTest<SignInCubit, SignInState>(
      'says when the code is wrong',
      build: build,
      seed: () => codeStep,
      act: (cubit) => cubit.submitCode('654321'),
      expect: () => [
        codeStep.copyWith(submitting: true),
        codeStep.copyWith(failure: () => AuthFailure.invalidCode),
      ],
    );

    blocTest<SignInCubit, SignInState>(
      'allows a new code only after the server gap',
      build: build,
      seed: () => codeStep,
      act: (cubit) async {
        now = DateTime.utc(2026, 12, 9, 12, 0, 59);
        await cubit.resendCode();
        now = DateTime.utc(2026, 12, 9, 12, 1);
        await cubit.resendCode();
      },
      verify: (_) => expect(repository.sentCodes, ['sam@example.com']),
    );

    blocTest<SignInCubit, SignInState>(
      'goes back to the email step keeping the address',
      build: build,
      seed: () => codeStep,
      act: (cubit) => cubit.changeEmail(),
      expect: () => [const SignInState(email: 'sam@example.com')],
    );
  });
}
