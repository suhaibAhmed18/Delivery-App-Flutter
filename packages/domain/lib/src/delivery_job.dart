import 'package:domain/src/wire.dart';

/// Where a delivery job (one trip) is.
enum DeliveryJobState implements WireValue {
  unassigned('unassigned'),
  offered('offered'),
  assigned('assigned'),
  atPickup('at_pickup'),
  pickedUp('picked_up'),
  atDropoff('at_dropoff'),
  delivered('delivered'),
  failed('failed'),
  cancelled('cancelled');

  new(this.wire);

  @override
  final String wire;

  /// No further transitions are possible.
  bool get isTerminal => switch (this) {
    delivered || failed || cancelled => true,
    _ => false,
  };

  /// Parses a wire value, or returns null for an unknown one.
  static DeliveryJobState? fromWire(String value) =>
      fromWireValue(values, value);
}

/// Who carries the delivery.
enum DeliveryProvider implements WireValue {
  ownFleet('own_fleet'),
  uberDirect('uber_direct'),
  doordashDrive('doordash_drive');

  new(this.wire);

  @override
  final String wire;

  /// Parses a wire value, or returns null for an unknown one.
  static DeliveryProvider? fromWire(String value) =>
      fromWireValue(values, value);
}
