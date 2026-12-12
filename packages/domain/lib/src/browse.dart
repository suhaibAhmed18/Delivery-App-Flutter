import 'package:domain/src/wire.dart';

/// A service on the home screen.
enum Vertical implements WireValue {
  restaurants('restaurants'),
  pickup('pickup'),
  shops('shops'),
  grocery('grocery'),
  parcel('parcel'),
  dineIn('dine_in');

  new(this.wire);

  @override
  final String wire;

  /// Parses a wire value, or returns null for an unknown one.
  static Vertical? fromWire(String value) => fromWireValue(values, value);
}
