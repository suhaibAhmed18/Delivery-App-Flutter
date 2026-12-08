import 'package:core/core.dart';
import 'package:test/test.dart';

void main() {
  group('Money', () {
    test('adds, subtracts and multiplies in cents', () {
      final price = Money.cents(1299);
      expect(price + Money.cents(1), Money.cents(1300));
      expect(price - Money.cents(1300), Money.cents(-1));
      expect(price.times(3), Money.cents(3897));
      expect(-price, Money.cents(-1299));
    });

    test('refuses to combine currencies', () {
      expect(
        () => Money.cents(100) + Money.cents(100, currency: 'CAD'),
        throwsArgumentError,
      );
      expect(
        () => Money.cents(1).compareTo(Money.cents(1, currency: 'EUR')),
        throwsArgumentError,
      );
    });

    test('refuses malformed currency codes', () {
      expect(() => Money.cents(1, currency: 'usd'), throwsArgumentError);
      expect(() => Money.cents(1, currency: 'US'), throwsArgumentError);
    });

    test(
      'takes a percentage in basis points, rounding half away from zero',
      () {
        // 15% of $25.00.
        expect(Money.cents(2500).percentOf(1500), Money.cents(375));
        // 18% of $12.34 = 222.12 cents.
        expect(Money.cents(1234).percentOf(1800), Money.cents(222));
        // 10% of $0.05 = 0.5 cents, rounds up.
        expect(Money.cents(5).percentOf(1000), Money.cents(1));
        // 10% of $0.04 = 0.4 cents, rounds down.
        expect(Money.cents(4).percentOf(1000), Money.cents(0));
        // Negative amounts round away from zero too.
        expect(Money.cents(-5).percentOf(1000), Money.cents(-1));
      },
    );

    test('compares by value and currency', () {
      expect(Money.cents(5), Money.cents(5));
      expect(Money.cents(5), isNot(Money.cents(5, currency: 'CAD')));
      expect(Money.cents(4).compareTo(Money.cents(5)), lessThan(0));
      expect(Money.zero().isZero, isTrue);
      expect(Money.cents(-1).isNegative, isTrue);
    });
  });
}
