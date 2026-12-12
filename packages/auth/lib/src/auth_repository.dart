import 'dart:async';
import 'dart:convert';

import 'package:auth/src/auth_config.dart';
import 'package:auth/src/roles.dart';
import 'package:auth/src/secure_session_storage.dart';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';

/// Why an auth step failed, in terms the screen can explain.
enum AuthFailure {
  invalidEmail,
  invalidCode,

  /// The email or the password is wrong. Never says which.
  wrongPassword,
  passwordRequired,

  /// Too short, or missing a lower or upper case letter or a digit.
  weakPassword,

  /// The new password is the one the account already has.
  samePassword,

  /// The password was right but the email is not confirmed yet.
  emailNotConfirmed,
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

/// Why deleting the account failed, in terms the screen can explain.
enum DeleteAccountFailure {
  /// The password typed to confirm is wrong.
  wrongPassword,

  /// An order is still on its way; deleting waits until it ends.
  openOrders,

  /// The account has worked for a store or as a courier, so an admin
  /// closes it instead.
  staffAccount,
  tooManyAttempts,
  network,
  unknown,
}

/// A failed account deletion. [failure] picks the copy.
final class DeleteAccountError implements Exception {
  const new(this.failure);

  final DeleteAccountFailure failure;

  @override
  String toString() => 'DeleteAccountError(${failure.name})';
}

/// Sign-in by email and password, the session and the caller's roles.
///
/// Answers never show whether an email has an account: creating an account
/// for a taken email and resetting the password of an unknown one both
/// succeed without sending anything.
abstract interface class AuthRepository {
  /// The signed-in user's id, or null. Emits the current value first and
  /// then every change, including a sign-out forced by an expired session.
  Stream<String?> get userIdChanges;

  /// Whether this app offers to create accounts. Off in the courier and
  /// merchant apps: those accounts are set up by staff.
  bool get allowSignUp;

  Future<void> signIn({required String email, required String password});

  /// Creates an account and emails a code that confirms the address.
  Future<void> signUp({required String email, required String password});

  /// Emails a new code confirming [email].
  Future<void> resendConfirmation(String email);

  /// Confirms [email] with its code, which signs the user in, then makes
  /// [password] (the one typed at sign-up, if any) the account's password.
  Future<void> confirmEmail({
    required String email,
    required String code,
    String? password,
  });

  /// Emails a code that lets the account's owner set a new password.
  Future<void> sendPasswordReset(String email);

  /// Checks the reset code. The user is signed in for [setNewPassword] but
  /// [userIdChanges] reports it only once the new password is set. A session
  /// left without a new password (the app was closed) is still a fair
  /// sign-in: the code proves the email, as an emailed sign-in code does.
  Future<void> verifyResetCode({required String email, required String code});

  /// Sets the password of the signed-in user.
  Future<void> setNewPassword(String password);

  /// The caller's roles, read fresh from the service.
  Future<List<RoleGrant>> loadRoles();

  /// Ends the session on this device and deletes its tokens.
  Future<void> signOut();

  /// The signed-in user's email address, or null.
  String? get email;

  /// Deletes the signed-in customer's account for good, then signs out on
  /// this device. [password] is checked again first, so the server sees a
  /// sign-in made moments ago. Throws [DeleteAccountError].
  Future<void> deleteAccount(String password);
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
      // Codes are typed into the app; links that open it are not sessions.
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

  @override
  final bool allowSignUp;
  final http.Client _client;

  static const _timeout = Duration(seconds: 15);

  /// From an accepted reset code until the new password is saved or the
  /// user signs out. The user has a session but stays on the reset screen,
  /// even when that session's token is refreshed meanwhile.
  bool _resetting = false;

  @override
  Stream<String?> get userIdChanges async* {
    yield auth.currentUser?.id;
    yield* auth.onAuthStateChange
        // A refresh token that no longer works signs the user out; the
        // signedOut event carries that, so stream errors add nothing here.
        .handleError((Object _) {})
        .where((state) {
          final event = state.event;
          // A reset code signs the user in before the new password is set.
          if (event == AuthChangeEvent.passwordRecovery) return false;
          // The new password is saved, or the session ended.
          if (event == AuthChangeEvent.userUpdated ||
              event == AuthChangeEvent.signedOut) {
            _resetting = false;
            return true;
          }
          return !_resetting;
        })
        .map((state) => state.session?.user.id);
  }

  @override
  Future<void> signIn({required String email, required String password}) =>
      _call(() => auth.signInWithPassword(email: email, password: password));

  @override
  Future<void> signUp({required String email, required String password}) async {
    if (!allowSignUp) throw const AuthError(AuthFailure.unknown);
    await _call(
      () => auth.signUp(email: email, password: password),
      // Only a server with email confirmation off says the email is taken.
      // Answer as if it worked, as the server does when it is on.
      ignore: const {'user_already_exists', 'email_exists'},
    );
  }

  @override
  Future<void> resendConfirmation(String email) =>
      _call(() => auth.resend(type: OtpType.signup, email: email));

  @override
  Future<void> confirmEmail({
    required String email,
    required String code,
    String? password,
  }) async {
    await _call(
      () => auth.verifyOTP(email: email, token: code, type: OtpType.signup),
    );
    if (password == null) return;
    try {
      await _call(
        () => auth.updateUser(UserAttributes(password: password)),
        // Usual case: one sign-up, so the password is already this one.
        ignore: const {'same_password'},
      );
    } on AuthError {
      // Do not stay signed in to an account whose password may be someone
      // else's. Signing in again, or a reset, sorts it out.
      await signOut();
      rethrow;
    }
  }

  @override
  Future<void> sendPasswordReset(String email) =>
      _call(() => auth.resetPasswordForEmail(email));

  @override
  Future<void> verifyResetCode({
    required String email,
    required String code,
  }) async {
    await _call(
      () => auth.verifyOTP(email: email, token: code, type: OtpType.recovery),
    );
    _resetting = true;
  }

  @override
  Future<void> setNewPassword(String password) async {
    await _call(() => auth.updateUser(UserAttributes(password: password)));
    _resetting = false;
  }

  /// Runs one auth call with a timeout and turns its failure into an
  /// [AuthError]. Error codes in [ignore] count as success.
  Future<void> _call(
    Future<Object?> Function() request, {
    Set<String> ignore = const {},
  }) async {
    try {
      await request().timeout(_timeout);
    } on AuthException catch (e) {
      if (ignore.contains(e.code)) return;
      throw AuthError(_failureOf(e));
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
    _resetting = false;
    try {
      await auth.signOut().timeout(_timeout);
    } on Object {
      // The local session is removed before the server is told, so the
      // device is signed out even when the server cannot be reached.
    }
  }

  @override
  String? get email => auth.currentUser?.email;

  @override
  Future<void> deleteAccount(String password) async {
    final email = auth.currentUser?.email;
    if (email == null) {
      throw const DeleteAccountError(DeleteAccountFailure.unknown);
    }
    // Signing in again proves the person and gives a token whose sign-in
    // time is now; the server refuses deletion with an older one.
    final String token;
    try {
      final response = await auth
          .signInWithPassword(email: email, password: password)
          .timeout(_timeout);
      final session = response.session;
      if (session == null) {
        throw const DeleteAccountError(DeleteAccountFailure.unknown);
      }
      token = session.accessToken;
    } on DeleteAccountError {
      rethrow;
    } on Object catch (e) {
      throw DeleteAccountError(switch (_failureOf(e)) {
        AuthFailure.wrongPassword => DeleteAccountFailure.wrongPassword,
        AuthFailure.tooManyAttempts => DeleteAccountFailure.tooManyAttempts,
        AuthFailure.network => DeleteAccountFailure.network,
        _ => DeleteAccountFailure.unknown,
      });
    }

    final http.Response response;
    try {
      response = await _client
          .delete(
            apiUrl.resolve('/v1/me'),
            headers: {
              'Authorization': 'Bearer $token',
              'Accept': 'application/json',
            },
          )
          .timeout(_timeout);
    } on Object {
      throw const DeleteAccountError(DeleteAccountFailure.network);
    }
    if (response.statusCode == 204) {
      // The account is gone; only this device's copy of the session is left.
      await signOut();
      return;
    }
    throw DeleteAccountError(switch (_errorCodeOf(response.body)) {
      'open_orders' => DeleteAccountFailure.openOrders,
      'staff_account' => DeleteAccountFailure.staffAccount,
      'rate_limited' => DeleteAccountFailure.tooManyAttempts,
      _ => DeleteAccountFailure.unknown,
    });
  }

  static String? _errorCodeOf(String body) {
    try {
      if (jsonDecode(body) case {'code': final String code}) return code;
    } on FormatException {
      // Not the service's error shape.
    }
    return null;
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
    // A banned account answers like a wrong password, so neither shows
    // that the email has an account.
    AuthException(code: 'invalid_credentials' || 'user_banned') =>
      AuthFailure.wrongPassword,
    AuthException(code: 'email_not_confirmed') => AuthFailure.emailNotConfirmed,
    AuthWeakPasswordException() ||
    AuthException(code: 'weak_password') => AuthFailure.weakPassword,
    AuthException(code: 'same_password') => AuthFailure.samePassword,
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
