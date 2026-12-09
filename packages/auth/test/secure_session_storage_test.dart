import 'package:auth/src/secure_session_storage.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  test(
    'keeps the session in secure storage and removes it on sign-out',
    () async {
      const storage = SecureSessionStorage();
      expect(await storage.hasAccessToken(), isFalse);

      await storage.persistSession('{"access_token":"t"}');
      expect(await storage.hasAccessToken(), isTrue);
      expect(await storage.accessToken(), '{"access_token":"t"}');
      expect(await sessionVault.read(key: SecureSessionStorage.key), isNotNull);

      await storage.removePersistedSession();
      expect(await storage.hasAccessToken(), isFalse);
      expect(await sessionVault.readAll(), isEmpty);
    },
  );

  test('keeps the sign-in verifier there too', () async {
    const storage = SecureVerifierStorage();
    await storage.setItem(key: 'sb-code-verifier', value: 'v');
    expect(await storage.getItem(key: 'sb-code-verifier'), 'v');
    await storage.removeItem(key: 'sb-code-verifier');
    expect(await storage.getItem(key: 'sb-code-verifier'), isNull);
  });

  test('forgets a session left by an earlier install, once', () async {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({
      SecureSessionStorage.key: '{"access_token":"old"}',
      'auth.verifier.sb-code-verifier': 'v',
    });

    await forgetEarlierInstall();
    expect(await sessionVault.readAll(), isEmpty);

    await const SecureSessionStorage().persistSession('{"access_token":"t"}');
    await forgetEarlierInstall();
    expect(await sessionVault.read(key: SecureSessionStorage.key), isNotNull);
  });

  test('never lets iOS sync the session to iCloud or another device', () {
    final ios = sessionVault.iOptions;
    expect(ios.accessibility, KeychainAccessibility.first_unlock_this_device);
    expect(ios.synchronizable, isFalse);
  });
}
