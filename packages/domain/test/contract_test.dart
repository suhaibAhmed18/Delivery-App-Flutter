import 'dart:io';

import 'package:domain/domain.dart';
import 'package:test/test.dart';
import 'package:yaml/yaml.dart';

/// The API contract is the shared vocabulary. If the service and the apps
/// disagree, these tests fail before anything ships.
void main() {
  final contract = loadYaml(
    File('../../backend/contracts/openapi.yaml').readAsStringSync(),
  ) as YamlMap;
  final schemas = (contract['components'] as YamlMap)['schemas'] as YamlMap;

  List<String> enumOf(String name) =>
      ((schemas[name] as YamlMap)['enum'] as YamlList).cast<String>().toList();

  List<String> wires(Iterable<WireValue> values) =>
      values.map((v) => v.wire).toList();

  test('order vocabulary matches the contract', () {
    expect(wires(OrderKind.values), enumOf('OrderKind'));
    expect(wires(Fulfilment.values), enumOf('Fulfilment'));
    expect(wires(OrderState.values), enumOf('OrderState'));
    expect(wires(ActorRole.values), enumOf('ActorRole'));
  });

  test('delivery vocabulary matches the contract', () {
    expect(wires(DeliveryJobState.values), enumOf('DeliveryJobState'));
    expect(wires(DeliveryProvider.values), enumOf('DeliveryProvider'));
  });

  test('home services match the contract', () {
    expect(wires(Vertical.values), enumOf('Vertical'));
    expect(Vertical.fromWire('dine_in'), Vertical.dineIn);
  });

  test('parses known values and returns null for unknown ones', () {
    expect(OrderState.fromWire('picked_up'), OrderState.pickedUp);
    expect(OrderState.fromWire('teleported'), isNull);
    expect(DeliveryJobState.fromWire('at_dropoff'), DeliveryJobState.atDropoff);
    expect(
      DeliveryProvider.fromWire('uber_direct'),
      DeliveryProvider.uberDirect,
    );
  });

  test('marks the same terminal states as the service', () {
    expect(
      OrderState.values.where((s) => s.isTerminal).map((s) => s.wire).toSet(),
      {'completed', 'cancelled', 'rejected', 'expired', 'returned'},
    );
    expect(
      DeliveryJobState.values
          .where((s) => s.isTerminal)
          .map((s) => s.wire)
          .toSet(),
      {'delivered', 'failed', 'cancelled'},
    );
  });
}
