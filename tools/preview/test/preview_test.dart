import 'package:design_preview/src/preview_app.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

/// A 390 by 844 phone.
void usePhone(WidgetTester tester) {
  tester.view
    ..physicalSize = const Size(1170, 2532)
    ..devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

/// Lets the bars report their size and entrance animations finish. The map's
/// pulse repeats forever, so this never waits for everything to settle.
Future<void> settle(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(const Duration(seconds: 1));
}

void main() {
  for (final screen in PreviewScreen.values) {
    for (final dark in [false, true]) {
      testWidgets(
        '${screen.label} meets the guidelines (${dark ? 'dark' : 'light'})',
        (tester) async {
          usePhone(tester);
          final handle = tester.ensureSemantics();
          await tester.pumpWidget(
            PreviewApp(screen: screen, dark: dark, glass: GlassMode.solid),
          );
          await settle(tester);
          await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
          await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
          await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
          await expectLater(tester, meetsGuideline(textContrastGuideline));
          handle.dispose();
        },
      );
    }

    for (final scale in [1.3, 2.0]) {
      testWidgets('${screen.label} lays out at ${scale * 100}% text', (
        tester,
      ) async {
        usePhone(tester);
        await tester.pumpWidget(PreviewApp(screen: screen, textScale: scale));
        await settle(tester);
        expect(tester.takeException(), isNull);
      });
    }
  }

  testWidgets('wide windows show the screen in a phone frame', (tester) async {
    tester.view
      ..physicalSize = const Size(1440, 1000)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(const PreviewApp());
    await settle(tester);
    expect(tester.takeException(), isNull);
    expect(find.text('Picked today, at your door tonight.'), findsOneWidget);
  });

  testWidgets('the product sheet adds to the cart', (tester) async {
    usePhone(tester);
    await tester.pumpWidget(const PreviewApp(screen: PreviewScreen.aisle));
    await settle(tester);
    expect(find.text(r'$18.48'), findsOneWidget);

    await tester.tap(find.text('Navel oranges'));
    await settle(tester);
    expect(find.text('Add to cart'), findsOneWidget);

    await tester.tap(find.text('Add to cart'));
    await settle(tester);
    expect(find.text('Add to cart'), findsNothing);
    expect(find.text(r'$23.97'), findsOneWidget);
  });

  testWidgets('the controls switch screens', (tester) async {
    usePhone(tester);
    await tester.pumpWidget(const PreviewApp());
    await settle(tester);
    await tester.ensureVisible(find.text('Restaurant'));
    await tester.tap(find.text('Restaurant'));
    await settle(tester);
    expect(find.text('Osteria Lucia'), findsOneWidget);
    expect(find.text(r'$29.50'), findsOneWidget);
  });
}
