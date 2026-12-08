import 'package:meta/meta.dart';

/// An amount of money in integer minor units (cents for USD).
///
/// Never use doubles for money. Arithmetic across currencies is an error.
@immutable
final class Money implements Comparable<Money> {
  /// Creates an amount of [cents] in [currency] (ISO 4217, upper case).
  new cents(this.cents, {this.currency = 'USD'}) {
    if (!_currencyPattern.hasMatch(currency)) {
      throw ArgumentError.value(currency, 'currency', 'Not an ISO 4217 code');
    }
  }

  /// Zero in [currency].
  new zero({String currency = 'USD'}) : this.cents(0, currency: currency);

  static final _currencyPattern = RegExp(r'^[A-Z]{3}$');

  /// The amount in minor units.
  final int cents;

  /// The ISO 4217 currency code.
  final String currency;

  /// Whether the amount is below zero.
  bool get isNegative => cents < 0;

  /// Whether the amount is exactly zero.
  bool get isZero => cents == 0;

  /// The sum of this and [other], in the same currency.
  Money operator +(Money other) =>
      Money.cents(cents + _same(other).cents, currency: currency);

  /// This minus [other], in the same currency.
  Money operator -(Money other) =>
      Money.cents(cents - _same(other).cents, currency: currency);

  /// The amount negated.
  Money operator -() => Money.cents(-cents, currency: currency);

  /// The amount multiplied by a whole [quantity].
  Money times(int quantity) =>
      Money.cents(cents * quantity, currency: currency);

  /// [basisPoints] of this amount (100 bps = 1%), rounded half away from
  /// zero to the nearest cent.
  Money percentOf(int basisPoints) {
    final scaled = cents * basisPoints;
    final whole = scaled ~/ 10000;
    final remainder = scaled.remainder(10000);
    final rounded = remainder.abs() * 2 >= 10000 ? whole + scaled.sign : whole;
    return Money.cents(rounded, currency: currency);
  }

  Money _same(Money other) {
    if (other.currency != currency) {
      throw ArgumentError('Cannot combine $currency with ${other.currency}');
    }
    return other;
  }

  @override
  int compareTo(Money other) => cents.compareTo(_same(other).cents);

  @override
  bool operator ==(Object other) =>
      other is Money && other.cents == cents && other.currency == currency;

  @override
  int get hashCode => Object.hash(cents, currency);

  @override
  String toString() => 'Money($cents $currency)';
}
