import 'package:design_system/design_system.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:merchant_app/app/app.dart';
import 'package:platform_kit/platform_kit.dart';

Finder _flavorRibbon(String label) =>
    find.byWidgetPredicate((w) => w is Banner && w.message == label);

void main() {
  testWidgets('starts in English', (tester) async {
    await tester.pumpWidget(const MerchantApp(flavor: Flavor.prod));
    await tester.pumpAndSettle();

    expect(find.text('Merchant'), findsOneWidget);
    expect(find.text('Sign-in arrives in the next build.'), findsOneWidget);
  });

  testWidgets('wears the Greenhouse theme with solid glass', (tester) async {
    await tester.pumpWidget(const MerchantApp(flavor: Flavor.prod));
    final context = tester.element(find.text('Merchant'));

    expect(AppColors.of(context).primary, isNotNull);
    expect(GlassScope.of(context), GlassMode.solid);
  });

  testWidgets('follows a Spanish-language device', (tester) async {
    tester.platformDispatcher.localesTestValue = const [Locale('es', 'US')];
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);

    await tester.pumpWidget(const MerchantApp(flavor: Flavor.prod));
    await tester.pumpAndSettle();

    expect(find.text('Comercio'), findsOneWidget);
    expect(
      find.text('El inicio de sesión llegará en la próxima versión.'),
      findsOneWidget,
    );
  });

  testWidgets('meets the text contrast and tap target guidelines', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(const MerchantApp(flavor: Flavor.prod));
    await tester.pumpAndSettle();

    await expectLater(tester, meetsGuideline(textContrastGuideline));
    await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
    await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
    semantics.dispose();
  });

  testWidgets('marks a staging build, and not a production one', (
    tester,
  ) async {
    await tester.pumpWidget(const MerchantApp(flavor: Flavor.staging));
    expect(_flavorRibbon('STAGING'), findsOneWidget);

    await tester.pumpWidget(const MerchantApp(flavor: Flavor.prod));
    expect(_flavorRibbon('PROD'), findsNothing);
  });
}
