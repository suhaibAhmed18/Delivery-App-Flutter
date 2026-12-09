import 'dart:async';
import 'dart:convert';

import 'package:auth/src/auth_config.dart';
import 'package:auth/src/roles.dart';
import 'package:auth/src/secure_session_storage.dart';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';

/// Why a sign-in step failed, in terms the screen can explain.
enum AuthFailure {
  invalidEmail,
  invalidCode,
  tooManyAttempts,
  network,
  unknown,
}

/// A failed auth step. [failure] picks the copy; nothing else reaches the UI.
final class AuthError implements Exception {
  const new(this.failure);

  final AuthFailure failure;

  @override
  String toString() => 'AuthError(${failure.name})';
}

/// Sign-in, the session and the caller's roles.
abstract interface class AuthRepository {
  /// The signed-in user's id, or null. Emits the current value first and
  /// then every change, including a sign-out forced by an expired session.
  Stream<String?> get userIdChanges;

  /// Emails a one-time code to [email].
  Future<void> sendCode(String email);

  /// Signs in with the code sent to [email].
  Future<void> verifyCode({required String email, required String code});

  /// The caller's roles, read fresh from the service.
  Future<List<RoleGrant>> loadRoles();

  /// Ends the session on this device and deletes its tokens.
  Future<void> signOut();
}

/// Connects to Supabase with the session kept in the Keychain or Keystore.
/// Returns null when the build has no server settings; a production build
/// without them refuses to start.
Future<AuthRepository?> startAuth({
  required bool allowSignUp,
  required bool requireConfig,
  required bool allowLocalHttp,
}) async {
  final config = AuthConfig.fromEnvironment(allowLocalHttp: allowLocalHttp);
  if (config == null) {
    if (requireConfig) {
      throw StateError('This build has no server settings (SUPABASE_URL)');
    }
    return null;
  }
  try {
    await forgetEarlierInstall();
  } on Object {
    // Not worth failing the launch over: at worst a session from an earlier
    // install survives, and the next launch tries again.
  }
  final supabase = await Supabase.initialize(
    url: config.supabaseUrl.toString(),
    publishableKey: config.publishableKey,
    // Library logs can include request details; keep them off in every build.
    debug: false,
    authOptions: const FlutterAuthClientOptions(
      localStorage: SecureSessionStorage(),
      pkceAsyncStorage: SecureVerifierStorage(),
      // Sign-in is by code only; links that open the app are not sessions.
      detectSessionInUri: false,
    ),
  );
  return SupabaseAuthRepository(
    auth: supabase.client.auth,
    apiUrl: config.apiUrl,
    allowSignUp: allowSignUp,
  );
}

final class SupabaseAuthRepository implements AuthRepository {
  new({
    required this.auth,
    required this.apiUrl,
    required this.allowSignUp,
    http.Client? client,
  }) : _client = client ?? http.Client();

  final GoTrueClient auth;
  final Uri apiUrl;

  /// Whether a new email becomes a customer account. Off in the courier and
  /// merchant apps: those accounts are created by staff.
  final bool allowSignUp;
  final http.Client _client;

  static const _timeout = Duration(seconds: 15);

  @override
  Stream<String?> get userIdChanges async* {
    yield auth.currentUser?.id;
    yield* auth.onAuthStateChange
        // A refresh token that no longer works signs the user out; the
        // signedOut event carries that, so stream errors add nothing here.
        .handleError((Object _) {})
        .map((state) => state.session?.user.id);
  }

  @override
  Future<void> sendCode(String email) async {
    try {
      await auth
          .signInWithOtp(email: email, shouldCreateUser: allowSignUp)
          .timeout(_timeout);
    } on AuthException catch (e) {
      // Without sign-up, an unknown email is refused. Answer as if a code was
      // sent, so the screen does not reveal which emails have accounts.
      if (e.code == 'otp_disabled' || e.code == 'signup_disabled') return;
      throw AuthError(_failureOf(e));
    } on Object catch (e) {
      throw AuthError(_failureOf(e));
    }
  }

  @override
  Future<void> verifyCode({required String email, required String code}) async {
    try {
      await auth
          .verifyOTP(email: email, token: code, type: OtpType.email)
          .timeout(_timeout);
    } on Object catch (e) {
      throw AuthError(_failureOf(e));
    }
  }

  @override
  Future<List<RoleGrant>> loadRoles() async {
    var response = await _getMe(await _accessToken());
    if (response.statusCode == 401) {
      // The token expired on the way or was revoked: refresh once and ask
      // again. A refresh token that no longer works signs the user out (the
      // auth client does that itself); anything else leaves the session be,
      // and the screen offers to retry.
      response = await _getMe(await _accessToken(refresh: true));
    }
    if (response.statusCode != 200) throw const AuthError(AuthFailure.unknown);
    return parseRoles(response.body);
  }

  /// A current access token. A stored session is restored at startup
  /// without a refresh, so its token has often expired;
  /// [GoTrueClient.getSession] refreshes it first.
  Future<String> _accessToken({bool refresh = false}) async {
    final Session? session;
    try {
      session = refresh
          ? (await auth.refreshSession().timeout(_timeout)).session
          : await auth.getSession().timeout(_timeout);
    } on Object catch (e) {
      throw AuthError(_failureOf(e));
    }
    if (session == null) throw const AuthError(AuthFailure.unknown);
    return session.accessToken;
  }

  Future<http.Response> _getMe(String token) async {
    try {
      return await _client
          .get(
            apiUrl.resolve('/v1/me'),
            headers: {
              'Authorization': 'Bearer $token',
              'Accept': 'application/json',
            },
          )
          .timeout(_timeout);
    } on Object {
      throw const AuthError(AuthFailure.network);
    }
  }

  @override
  Future<void> signOut() async {
    try {
      await auth.signOut().timeout(_timeout);
    } on Object {
      // The local session is removed before the server is told, so the
      // device is signed out even when the server cannot be reached.
    }
  }

  static AuthFailure _failureOf(Object error) => switch (error) {
    AuthRetryableFetchException() ||
    TimeoutException() ||
    http.ClientException() => AuthFailure.network,
    AuthException(statusCode: '429') => AuthFailure.tooManyAttempts,
    AuthException(
      code: 'over_email_send_rate_limit' || 'over_request_rate_limit',
    ) =>
      AuthFailure.tooManyAttempts,
    AuthException(code: 'otp_expired') => AuthFailure.invalidCode,
    AuthException(code: 'validation_failed' || 'email_address_invalid') =>
      AuthFailure.invalidEmail,
    _ => AuthFailure.unknown,
  };
}

/// Reads the roles from a `GET /v1/me` body. Roles this app does not know
/// (the server is newer) are skipped; anything malformed is an error.
List<RoleGrant> parseRoles(String body) {
  try {
    final json = jsonDecode(body);
    if (json case {'roles': final List<Object?> roles}) {
      return [
        for (final entry in roles)
          if (entry case {
            'role': final String wire,
            'storeId': final String? storeId,
          })
            if (AppRole.fromWire(wire) case final role?)
              RoleGrant(role, storeId: storeId),
      ];
    }
  } on FormatException {
    // Falls through to the error below.
  }
  throw const AuthError(AuthFailure.unknown);
}
