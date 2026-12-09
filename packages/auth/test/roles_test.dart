import 'dart:io';

import 'package:auth/auth.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:yaml/yaml.dart';

void main() {
  group('parseRoles', () {
    test('reads the roles from GET /v1/me', () {
      expect(
        parseRoles(
          '{"userId":"u1","roles":['
          '{"role":"courier","storeId":null},'
          '{"role":"merchant_owner","storeId":"s1"}]}',
        ),
        const [
          RoleGrant(AppRole.courier),
          RoleGrant(AppRole.merchantOwner, storeId: 's1'),
        ],
      );
    });

    test('skips roles a newer server knows and this app does not', () {
      expect(
        parseRoles('{"roles":[{"role":"dispatcher","storeId":null}]}'),
        isEmpty,
      );
    });

    test('refuses a malformed body', () {
      for (final body in ['', 'not json', '[]', '{"roles":"admin"}']) {
        expect(() => parseRoles(body), throwsA(isA<AuthError>()), reason: body);
      }
    });
  });

  group('RoleRequirement', () {
    const customer = [RoleGrant(AppRole.customer)];
    const courier = [RoleGrant(AppRole.customer), RoleGrant(AppRole.courier)];

    test('anySignedIn lets in every signed-in user', () {
      expect(const RoleRequirement.anySignedIn().isMetBy(customer), isTrue);
      expect(const RoleRequirement.anySignedIn().isMetBy(const []), isTrue);
    });

    test('anyOf needs one of its roles', () {
      const couriers = RoleRequirement.anyOf({AppRole.courier});
      expect(couriers.isMetBy(customer), isFalse);
      expect(couriers.isMetBy(courier), isTrue);
    });
  });

  test('roles match the API contract', () {
    final contract = loadYaml(
      File('../../backend/contracts/openapi.yaml').readAsStringSync(),
    ) as YamlMap;
    final schemas = (contract['components'] as YamlMap)['schemas'] as YamlMap;
    final roles = ((schemas['AppRole'] as YamlMap)['enum'] as YamlList)
        .cast<String>();
    expect(AppRole.values.map((r) => r.wire), roles);
  });
}
