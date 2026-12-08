import 'package:domain/src/wire.dart';

/// What is being ordered.
enum OrderKind implements WireValue {
  restaurant('restaurant'),
  retail('retail'),
  parcel('parcel');

  new(this.wire);

  @override
  final String wire;

  /// Parses a wire value, or returns null for an unknown one.
  static OrderKind? fromWire(String value) => fromWireValue(values, value);
}

/// How the order reaches the customer.
enum Fulfilment implements WireValue {
  delivery('delivery'),
  pickup('pickup');

  new(this.wire);

  @override
  final String wire;

  /// Parses a wire value, or returns null for an unknown one.
  static Fulfilment? fromWire(String value) => fromWireValue(values, value);
}

/// Where an order is in its life.
enum OrderState implements WireValue {
  pendingPayment('pending_payment'),
  placed('placed'),
  accepted('accepted'),
  picking('picking'),
  packed('packed'),
  ready('ready'),
  courierAssigned('courier_assigned'),
  pickedUp('picked_up'),
  delivered('delivered'),
  collected('collected'),
  undeliverable('undeliverable'),
  returning('returning'),
  returned('returned'),
  completed('completed'),
  cancelled('cancelled'),
  rejected('rejected'),
  expired('expired');

  new(this.wire);

  @override
  final String wire;

  /// No further transitions are possible.
  bool get isTerminal => switch (this) {
    completed || cancelled || rejected || expired || returned => true,
    _ => false,
  };

  /// Parses a wire value, or returns null for an unknown one.
  static OrderState? fromWire(String value) => fromWireValue(values, value);
}

/// Who made a change.
enum ActorRole implements WireValue {
  customer('customer'),
  merchant('merchant'),
  courier('courier'),
  provider('provider'),
  system('system'),
  admin('admin');

  new(this.wire);

  @override
  final String wire;

  /// Parses a wire value, or returns null for an unknown one.
  static ActorRole? fromWire(String value) => fromWireValue(values, value);
}
