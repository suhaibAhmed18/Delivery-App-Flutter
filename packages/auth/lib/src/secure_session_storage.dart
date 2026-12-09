import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// The Keychain (iOS) or Keystore-encrypted storage (Android) holding the
/// session. On iOS the items stay on this device: they are not synced to
/// iCloud or restored onto another phone, and are readable after the first
/// unlock so the session can refresh in the background.
const sessionVault = FlutterSecureStorage(
  iOptions: IOSOptions(
    accessibility: KeychainAccessibility.first_unlock_this_device,
  ),
);

/// Keychain items outlive the app on iOS, so reinstalling would bring back
/// the last session, on a shared courier phone or store tablet too. On the
/// first launch of an install, whatever an earlier install left is deleted.
/// The marker sits in shared preferences, which uninstalling removes.
Future<void> forgetEarlierInstall({
  FlutterSecureStorage storage = sessionVault,
}) async {
  const marker = 'auth.installed';
  final preferences = await SharedPreferences.getInstance();
  if (preferences.getBool(marker) ?? false) return;
  await storage.deleteAll();
  await preferences.setBool(marker, true);
}

/// Keeps the Supabase session (access and refresh tokens) in [sessionVault]
/// instead of the library's default, plain shared preferences.
final class SecureSessionStorage extends LocalStorage {
  const new({this.storage = sessionVault});

  final FlutterSecureStorage storage;

  static const key = 'auth.session';

  @override
  Future<void> initialize() async {}

  @override
  Future<bool> hasAccessToken() => storage.containsKey(key: key);

  @override
  Future<String?> accessToken() => storage.read(key: key);

  @override
  Future<void> persistSession(String persistSessionString) =>
      storage.write(key: key, value: persistSessionString);

  @override
  Future<void> removePersistedSession() => storage.delete(key: key);
}

/// Keeps the one-time sign-in verifier in [sessionVault] too, so no part of
/// the sign-in sits in plain storage.
final class SecureVerifierStorage extends GotrueAsyncStorage {
  const new({this.storage = sessionVault});

  final FlutterSecureStorage storage;

  static const _prefix = 'auth.verifier.';

  @override
  Future<String?> getItem({required String key}) =>
      storage.read(key: '$_prefix$key');

  @override
  Future<void> setItem({required String key, required String value}) =>
      storage.write(key: '$_prefix$key', value: value);

  @override
  Future<void> removeItem({required String key}) =>
      storage.delete(key: '$_prefix$key');
}
