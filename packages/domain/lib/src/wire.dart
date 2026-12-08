/// A value with a fixed spelling on the wire and in the database.
abstract interface class WireValue {
  /// The spelling used by the API and the database.
  String get wire;
}

/// The member of [values] spelled [wire], or null if there is none.
///
/// Unknown values can arrive when the server is newer than the app; callers
/// show a neutral status instead of crashing.
T? fromWireValue<T extends WireValue>(Iterable<T> values, String wire) {
  for (final value in values) {
    if (value.wire == wire) return value;
  }
  return null;
}
