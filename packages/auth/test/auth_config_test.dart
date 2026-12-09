import 'dart:convert';

import 'package:auth/auth.dart';
import 'package:flutter_test/flutter_test.dart';

String _jwt(Map<String, Object> claims) {
  String part(Object value) =>
      base64Url.encode(utf8.encode(jsonEncode(value))).replaceAll('=', '');
  return '${part({'alg': 'HS256'})}.${part(claims)}.signature';
}

AuthConfig? _parse({
  String supabaseUrl = 'https://abcd.supabase.co',
  String key = 'sb_publishable_abc123',
  String apiUrl = 'https://api.example.com',
  bool allowLocalHttp = false,
}) => AuthConfig.parse(
  supabaseUrl: supabaseUrl,
  publishableKey: key,
  apiUrl: apiUrl,
  allowLocalHttp: allowLocalHttp,
);

void main() {
  test('a build without settings has no config', () {
    expect(_parse(supabaseUrl: '', key: '', apiUrl: ''), isNull);
  });

  test('reads valid settings as origins', () {
    final config = _parse(apiUrl: 'https://api.example.com/')!;
    expect(config.supabaseUrl, Uri.parse('https://abcd.supabase.co'));
    expect(
      config.apiUrl.resolve('/v1/me').toString(),
      'https://api.example.com/v1/me',
    );
    expect(config.publishableKey, 'sb_publishable_abc123');
  });

  test('accepts the legacy anon key', () {
    expect(_parse(key: _jwt({'role': 'anon'})), isNotNull);
  });

  test('refuses a secret or service-role key, which bypasses row security', () {
    expect(() => _parse(key: 'sb_secret_abc123'), throwsFormatException);
    expect(
      () => _parse(key: _jwt({'role': 'service_role'})),
      throwsFormatException,
    );
  });

  test('refuses half-configured builds', () {
    expect(() => _parse(key: ''), throwsFormatException);
    expect(() => _parse(apiUrl: ''), throwsFormatException);
  });

  test('requires https, except for a local server in a debug build', () {
    expect(
      () => _parse(supabaseUrl: 'http://abcd.supabase.co'),
      throwsFormatException,
    );
    expect(
      () => _parse(supabaseUrl: 'http://10.0.2.2:54321'),
      throwsFormatException,
    );
    expect(
      _parse(supabaseUrl: 'http://10.0.2.2:54321', allowLocalHttp: true),
      isNotNull,
    );
    expect(
      () =>
          _parse(supabaseUrl: 'http://192.168.1.5:54321', allowLocalHttp: true),
      throwsFormatException,
    );
  });

  test('refuses URLs carrying credentials, paths or queries', () {
    for (final url in [
      'https://user:pass@abcd.supabase.co',
      'https://abcd.supabase.co/rest',
      'https://abcd.supabase.co?x=1',
      'https://abcd.supabase.co#x',
      'not a url',
    ]) {
      expect(
        () => _parse(supabaseUrl: url),
        throwsFormatException,
        reason: url,
      );
    }
  });
}
