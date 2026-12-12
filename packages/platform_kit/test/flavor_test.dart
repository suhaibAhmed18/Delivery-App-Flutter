import 'package:flutter_test/flutter_test.dart';
import 'package:platform_kit/platform_kit.dart';

void main() {
  test('resolves the three flavors', () {
    expect(Flavor.fromName('dev'), Flavor.dev);
    expect(Flavor.fromName('staging'), Flavor.staging);
    expect(Flavor.fromName('prod'), Flavor.prod);
  });

  test('treats a build without a flavor as dev', () {
    expect(Flavor.fromName(null), Flavor.dev);
  });

  test('fails on an unknown flavor instead of guessing', () {
    expect(() => Flavor.fromName('production'), throwsStateError);
  });

  test('only prod is production', () {
    expect(Flavor.values.where((f) => f.isProduction), [Flavor.prod]);
  });
}
