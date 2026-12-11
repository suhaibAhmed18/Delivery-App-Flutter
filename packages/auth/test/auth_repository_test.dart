import 'dart:async';
import 'dart:convert';

import 'package:auth/auth.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mocktail/mocktail.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class _GoTrue extends Mock implements GoTrueClient;

class _Session extends Mock implements Session;

class _Refreshed extends Mock implements AuthResponse;

class _User extends Mock implements User;

class _Updated extends Mock implements UserResponse;

void main() {
  setUpAll(() => registerFallbackValue(UserAttributes()));

  late _GoTrue auth;
  late List<http.Request> requests;

  SupabaseAuthRepository repository({
    bool allowSignUp = true,
    Future<http.Response> Function(http.Request)? handler,
  }) => SupabaseAuthRepository(
    auth: auth,
    apiUrl: Uri.parse('https://api.example.com'),
    allowSignUp: allowSignUp,
    client: MockClient((request) async {
      requests.add(request);
      return await handler?.call(request) ?? http.Response('{"roles":[]}', 200);
    }),
  );

  setUp(() {
    auth = _GoTrue();
    requests = [];
    final session = _Session();
    when(() => session.accessToken).thenReturn('access-token');
    when(() => auth.getSession()).thenAnswer((_) async => session);
    when(() => auth.signOut()).thenAnswer((_) async {});
  });

  Matcher fails(AuthFailure failure) =>
      throwsA(isA<AuthError>().having((e) => e.failure, 'failure', failure));

  group('sign in', () {
    void signInFails(Object error) => when(
      () => auth.signInWithPassword(
        email: any(named: 'email'),
        password: any(named: 'password'),
      ),
    ).thenThrow(error);

    test('a wrong email or password is one failure', () async {
      signInFails(
        const AuthApiException(
          'Invalid login credentials',
          statusCode: '400',
          code: 'invalid_credentials',
        ),
      );
      await expectLater(
        repository().signIn(email: 'a@example.com', password: 'x'),
        fails(AuthFailure.wrongPassword),
      );
    });

    test('a banned account answers like a wrong password', () async {
      signInFails(
        const AuthApiException(
          'User is banned',
          statusCode: '400',
          code: 'user_banned',
        ),
      );
      await expectLater(
        repository().signIn(email: 'a@example.com', password: 'x'),
        fails(AuthFailure.wrongPassword),
      );
    });

    test('says when the email is not confirmed yet', () async {
      signInFails(
        const AuthApiException(
          'Email not confirmed',
          statusCode: '400',
          code: 'email_not_confirmed',
        ),
      );
      await expectLater(
        repository().signIn(email: 'a@example.com', password: 'x'),
        fails(AuthFailure.emailNotConfirmed),
      );
    });

    test('reports rate limits and network failures', () async {
      signInFails(const AuthApiException('slow down', statusCode: '429'));
      await expectLater(
        repository().signIn(email: 'a@example.com', password: 'x'),
        fails(AuthFailure.tooManyAttempts),
      );
      signInFails(AuthRetryableFetchException());
      await expectLater(
        repository().signIn(email: 'a@example.com', password: 'x'),
        fails(AuthFailure.network),
      );
    });
  });

  group('sign up', () {
    void signUpFails(Object error) => when(
      () => auth.signUp(
        email: any(named: 'email'),
        password: any(named: 'password'),
      ),
    ).thenThrow(error);

    test('does not reveal that an email is taken', () async {
      signUpFails(
        const AuthApiException(
          'User already registered',
          statusCode: '422',
          code: 'user_already_exists',
        ),
      );
      await expectLater(
        repository().signUp(email: 'a@example.com', password: 'x'),
        completes,
      );
    });

    test('reports a password the server finds weak', () async {
      signUpFails(
        const AuthApiException(
          'Password is too weak',
          statusCode: '422',
          code: 'weak_password',
        ),
      );
      await expectLater(
        repository().signUp(email: 'a@example.com', password: 'x'),
        fails(AuthFailure.weakPassword),
      );
    });

    test('is refused where the app does not allow it', () async {
      await expectLater(
        repository(allowSignUp: false)
            .signUp(email: 'a@example.com', password: 'x'),
        fails(AuthFailure.unknown),
      );
      verifyNever(
        () => auth.signUp(
          email: any(named: 'email'),
          password: any(named: 'password'),
        ),
      );
    });
  });

  group('codes', () {
    void verifyFails(OtpType type) =>
        when(
          () => auth.verifyOTP(
            email: any(named: 'email'),
            token: any(named: 'token'),
            type: type,
          ),
        ).thenThrow(
          const AuthApiException(
            'Token has expired or is invalid',
            statusCode: '403',
            code: 'otp_expired',
          ),
        );

    void verifyWorks(OtpType type) => when(
      () => auth.verifyOTP(
        email: any(named: 'email'),
        token: any(named: 'token'),
        type: type,
      ),
    ).thenAnswer((_) async => AuthResponse());

    Future<void> confirm() => repository().confirmEmail(
      email: 'a@example.com',
      code: '123456',
      password: 'Brand-New-Pass-42',
    );

    test('confirming makes the password typed at sign-up the one', () async {
      verifyWorks(OtpType.signup);
      when(() => auth.updateUser(any())).thenAnswer((_) async => _Updated());
      await confirm();
      final sent =
          verify(() => auth.updateUser(captureAny())).captured.single
              as UserAttributes;
      expect(sent.password, 'Brand-New-Pass-42');
      verifyNever(() => auth.signOut());
    });

    test('confirming is fine when the password is already that one', () async {
      verifyWorks(OtpType.signup);
      when(() => auth.updateUser(any())).thenThrow(
        const AuthApiException(
          'New password should be different from the old password.',
          statusCode: '422',
          code: 'same_password',
        ),
      );
      await confirm();
      verifyNever(() => auth.signOut());
    });

    test('confirming signs out when the password could not be set', () async {
      verifyWorks(OtpType.signup);
      when(() => auth.updateUser(any()))
          .thenThrow(AuthRetryableFetchException());
      await expectLater(confirm(), fails(AuthFailure.network));
      verify(() => auth.signOut()).called(1);
    });

    test('a confirmation code is checked as a sign-up code', () async {
      verifyFails(OtpType.signup);
      await expectLater(
        repository().confirmEmail(email: 'a@example.com', code: '000000'),
        fails(AuthFailure.invalidCode),
      );
    });

    test('a reset code is checked as a recovery code', () async {
      verifyFails(OtpType.recovery);
      await expectLater(
        repository().verifyResetCode(email: 'a@example.com', code: '000000'),
        fails(AuthFailure.invalidCode),
      );
    });

    test('the new password must differ from the old one', () async {
      when(() => auth.updateUser(any())).thenThrow(
        const AuthApiException(
          'New password should be different from the old password.',
          statusCode: '422',
          code: 'same_password',
        ),
      );
      await expectLater(
        repository().setNewPassword('Same-Old-Pass-1'),
        fails(AuthFailure.samePassword),
      );
    });
  });

  test('a reset session reaches the app once the password is saved', () async {
    final user = _User();
    when(() => user.id).thenReturn('u1');
    final session = _Session();
    when(() => session.user).thenReturn(user);
    when(() => auth.currentUser).thenReturn(null);
    final events = StreamController<AuthState>.broadcast();
    addTearDown(events.close);
    when(() => auth.onAuthStateChange).thenAnswer((_) => events.stream);
    when(
      () => auth.verifyOTP(
        email: any(named: 'email'),
        token: any(named: 'token'),
        type: OtpType.recovery,
      ),
    ).thenAnswer((_) async => AuthResponse());
    when(() => auth.updateUser(any())).thenAnswer((_) async => _Updated());

    final repo = repository();
    final ids = <String?>[];
    final subscription = repo.userIdChanges.listen(ids.add);
    addTearDown(subscription.cancel);
    Future<void> settle() => Future<void>.delayed(Duration.zero);
    await settle();

    await repo.verifyResetCode(email: 'a@example.com', code: '123456');
    events
      ..add(AuthState(AuthChangeEvent.passwordRecovery, session))
      // A token refresh while the new password is still being typed.
      ..add(AuthState(AuthChangeEvent.tokenRefreshed, session));
    await settle();
    expect(ids, [null]);

    await repo.setNewPassword('Brand-New-Pass-42');
    events.add(AuthState(AuthChangeEvent.userUpdated, session));
    await settle();
    expect(ids, [null, 'u1']);

    events.add(AuthState(AuthChangeEvent.tokenRefreshed, session));
    await settle();
    expect(ids, [null, 'u1', 'u1']);
  });

  test('a reset session ends with a sign-out', () async {
    final events = StreamController<AuthState>.broadcast();
    addTearDown(events.close);
    when(() => auth.currentUser).thenReturn(null);
    when(() => auth.onAuthStateChange).thenAnswer((_) => events.stream);
    when(
      () => auth.verifyOTP(
        email: any(named: 'email'),
        token: any(named: 'token'),
        type: OtpType.recovery,
      ),
    ).thenAnswer((_) async => AuthResponse());
    final user = _User();
    when(() => user.id).thenReturn('u1');
    final session = _Session();
    when(() => session.user).thenReturn(user);

    final repo = repository();
    final ids = <String?>[];
    final subscription = repo.userIdChanges.listen(ids.add);
    addTearDown(subscription.cancel);
    Future<void> settle() => Future<void>.delayed(Duration.zero);
    await settle();

    await repo.verifyResetCode(email: 'a@example.com', code: '123456');
    // The session expires before a new password is saved.
    events.add(const AuthState(AuthChangeEvent.signedOut, null));
    await settle();
    // A later sign-in is not mistaken for the reset.
    events.add(AuthState(AuthChangeEvent.signedIn, session));
    await settle();
    expect(ids, [null, null, 'u1']);
  });

  group('loadRoles', () {
    test(
      'asks the service with the access token over the configured origin',
      () async {
        final roles = await repository(
          handler: (_) async => http.Response(
            jsonEncode({
              'userId': 'u1',
              'roles': [
                {'role': 'courier', 'storeId': null},
              ],
            }),
            200,
          ),
        ).loadRoles();

        expect(roles, const [RoleGrant(AppRole.courier)]);
        expect(requests.single.url.toString(), 'https://api.example.com/v1/me');
        expect(requests.single.headers['Authorization'], 'Bearer access-token');
      },
    );

    test('refreshes the token once when the service refuses it', () async {
      final fresh = _Session();
      when(() => fresh.accessToken).thenReturn('fresh-token');
      final refreshed = _Refreshed();
      when(() => refreshed.session).thenReturn(fresh);
      when(() => auth.refreshSession()).thenAnswer((_) async => refreshed);

      final roles = await repository(
        handler: (request) async =>
            request.headers['Authorization'] == 'Bearer fresh-token'
            ? http.Response(
                '{"roles":[{"role":"customer","storeId":null}]}',
                200,
              )
            : http.Response('{"code":"unauthenticated"}', 401),
      ).loadRoles();

      expect(roles, const [RoleGrant(AppRole.customer)]);
      expect(requests, hasLength(2));
      verifyNever(() => auth.signOut());
    });

    test('keeps the session when the service still refuses it', () async {
      final fresh = _Session();
      when(() => fresh.accessToken).thenReturn('fresh-token');
      final refreshed = _Refreshed();
      when(() => refreshed.session).thenReturn(fresh);
      when(() => auth.refreshSession()).thenAnswer((_) async => refreshed);

      await expectLater(
        repository(
          handler: (_) async =>
              http.Response('{"code":"unauthenticated"}', 401),
        ).loadRoles(),
        throwsA(
          isA<AuthError>().having(
            (e) => e.failure,
            'failure',
            AuthFailure.unknown,
          ),
        ),
      );
      expect(requests, hasLength(2));
      // A sign-out here would loop the user through sign-in; the screen
      // offers a retry and a sign-out instead.
      verifyNever(() => auth.signOut());
    });

    test(
      'reports a network failure when the token cannot be refreshed',
      () async {
        when(() => auth.getSession())
            .thenThrow(AuthRetryableFetchException(message: 'offline'));
        await expectLater(
          repository().loadRoles(),
          throwsA(
            isA<AuthError>().having(
              (e) => e.failure,
              'failure',
              AuthFailure.network,
            ),
          ),
        );
        expect(requests, isEmpty);
      },
    );

    test('reports a network failure, and a server error as unknown', () async {
      await expectLater(
        repository(handler: (_) async => throw http.ClientException('offline'))
            .loadRoles(),
        throwsA(
          isA<AuthError>().having(
            (e) => e.failure,
            'failure',
            AuthFailure.network,
          ),
        ),
      );
      await expectLater(
        repository(
          handler: (_) async => http.Response('{"code":"internal"}', 500),
        ).loadRoles(),
        throwsA(
          isA<AuthError>().having(
            (e) => e.failure,
            'failure',
            AuthFailure.unknown,
          ),
        ),
      );
    });

    test('never calls the service without a session', () async {
      when(() => auth.getSession()).thenAnswer((_) async => null);
      await expectLater(repository().loadRoles(), throwsA(isA<AuthError>()));
      expect(requests, isEmpty);
    });
  });

  group('deleteAccount', () {
    late _User user;

    Matcher deletionFails(DeleteAccountFailure failure) => throwsA(
      isA<DeleteAccountError>().having((e) => e.failure, 'failure', failure),
    );

    setUp(() {
      user = _User();
      when(() => user.email).thenReturn('sam@example.com');
      when(() => auth.currentUser).thenReturn(user);
      final fresh = _Session();
      when(() => fresh.accessToken).thenReturn('fresh-token');
      final signedIn = _Refreshed();
      when(() => signedIn.session).thenReturn(fresh);
      when(
        () => auth.signInWithPassword(
          email: any(named: 'email'),
          password: any(named: 'password'),
        ),
      ).thenAnswer((_) async => signedIn);
    });

    test('checks the password again, deletes with the fresh token, then '
        'signs out', () async {
      await repository(handler: (_) async => http.Response('', 204))
          .deleteAccount('Correct-Horse-9');

      verify(
        () => auth.signInWithPassword(
          email: 'sam@example.com',
          password: 'Correct-Horse-9',
        ),
      ).called(1);
      expect(requests.single.method, 'DELETE');
      expect(requests.single.url.toString(), 'https://api.example.com/v1/me');
      expect(requests.single.headers['Authorization'], 'Bearer fresh-token');
      verify(() => auth.signOut()).called(1);
    });

    test('a wrong password deletes nothing', () async {
      when(
        () => auth.signInWithPassword(
          email: any(named: 'email'),
          password: any(named: 'password'),
        ),
      ).thenThrow(
        const AuthApiException(
          'Invalid login credentials',
          statusCode: '400',
          code: 'invalid_credentials',
        ),
      );
      await expectLater(
        repository().deleteAccount('wrong'),
        deletionFails(DeleteAccountFailure.wrongPassword),
      );
      expect(requests, isEmpty);
      verifyNever(() => auth.signOut());
    });

    for (final (code, failure) in [
      ('open_orders', DeleteAccountFailure.openOrders),
      ('staff_account', DeleteAccountFailure.staffAccount),
      ('rate_limited', DeleteAccountFailure.tooManyAttempts),
      ('internal', DeleteAccountFailure.unknown),
    ]) {
      test('the server refusing with $code keeps the session', () async {
        await expectLater(
          repository(
            handler: (_) async => http.Response('{"code":"$code"}', 409),
          ).deleteAccount('Correct-Horse-9'),
          deletionFails(failure),
        );
        verifyNever(() => auth.signOut());
      });
    }

    test('a lost connection is a network failure', () async {
      await expectLater(
        repository(handler: (_) async => throw http.ClientException('offline'))
            .deleteAccount('Correct-Horse-9'),
        deletionFails(DeleteAccountFailure.network),
      );
    });

    test('needs a signed-in user', () async {
      when(() => auth.currentUser).thenReturn(null);
      await expectLater(
        repository().deleteAccount('Correct-Horse-9'),
        deletionFails(DeleteAccountFailure.unknown),
      );
      expect(requests, isEmpty);
    });
  });
}
