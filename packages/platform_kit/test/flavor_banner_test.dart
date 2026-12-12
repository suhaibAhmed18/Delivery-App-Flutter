import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:platform_kit/platform_kit.dart';

Widget _wrap(Flavor flavor) => Directionality(
  textDirection: TextDirection.ltr,
  child: FlavorBanner(flavor: flavor, child: const SizedBox.expand()),
);

void main() {
  for (final (flavor, label) in [
    (Flavor.dev, 'DEV'),
    (Flavor.staging, 'STAGING'),
  ]) {
    testWidgets('labels a ${flavor.name} build $label', (tester) async {
      await tester.pumpWidget(_wrap(flavor));
      final banner = tester.widget<Banner>(find.byType(Banner));
      expect(banner.message, label);
      expect(banner.location, BannerLocation.topStart);
    });
  }

  testWidgets('shows nothing on a production build', (tester) async {
    await tester.pumpWidget(_wrap(Flavor.prod));
    expect(find.byType(Banner), findsNothing);
    expect(find.byType(SizedBox), findsOneWidget);
  });
}
