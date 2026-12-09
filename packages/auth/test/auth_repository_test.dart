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

void main() {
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

  void sendFails(Object error) => when(
    () => auth.signInWithOtp(
      email: any(named: 'email'),
      shouldCreateUser: any(named: 'shouldCreateUser'),
    ),
  ).thenThrow(error);

  setUp(() {
    auth = _GoTrue();
    requests = [];
    final session = _Session();
    when(() => session.accessToken).thenReturn('access-token');
    when(() => auth.getSession()).thenAnswer((_) async => session);
    when(() => auth.signOut()).thenAnswer((_) async {});
  });

  group('sendCode', () {
    test('creates accounts only where sign-up is allowed', () async {
      when(
        () => auth.signInWithOtp(
          email: any(named: 'email'),
          shouldCreateUser: any(named: 'shouldCreateUser'),
        ),
      ).thenAnswer((_) async {});

      await repository(allowSignUp: false).sendCode('a@example.com');
      verify(
        () =>
            auth.signInWithOtp(email: 'a@example.com', shouldCreateUser: false),
      ).called(1);
    });

    test('does not reveal that an email has no account', () async {
      sendFails(
        const AuthApiException(
          'Signups not allowed for otp',
          statusCode: '422',
          code: 'otp_disabled',
        ),
      );
      await expectLater(
        repository(allowSignUp: false).sendCode('nobody@example.com'),
        completes,
      );
    });

    test('reports rate limits and network failures', () async {
      sendFails(const AuthApiException('slow down', statusCode: '429'));
      await expectLater(
        repository().sendCode('a@example.com'),
        throwsA(
          isA<AuthError>().having(
            (e) => e.failure,
            'failure',
            AuthFailure.tooManyAttempts,
          ),
        ),
      );
      sendFails(AuthRetryableFetchException());
      await expectLater(
        repository().sendCode('a@example.com'),
        throwsA(
          isA<AuthError>().having(
            (e) => e.failure,
            'failure',
            AuthFailure.network,
          ),
        ),
      );
    });
  });

  test('a wrong or expired code is invalidCode', () async {
    when(
      () => auth.verifyOTP(
        email: any(named: 'email'),
        token: any(named: 'token'),
        type: OtpType.email,
      ),
    ).thenThrow(
      const AuthApiException(
        'Token has expired or is invalid',
        statusCode: '403',
        code: 'otp_expired',
      ),
    );
    await expectLater(
      repository().verifyCode(email: 'a@example.com', code: '000000'),
      throwsA(
        isA<AuthError>().having(
          (e) => e.failure,
          'failure',
          AuthFailure.invalidCode,
        ),
      ),
    );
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
}
