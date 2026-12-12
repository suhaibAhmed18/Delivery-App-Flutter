import 'package:auth/testing.dart';
import 'package:customer_app/app/app.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:platform_kit/platform_kit.dart';

import 'helpers/home_fakes.dart';
import 'helpers/settings_fakes.dart';

Finder _flavorRibbon(String label) =>
    find.byWidgetPredicate((w) => w is Banner && w.message == label);

Future<void> _pumpSignedOut(WidgetTester tester) async {
  await tester.pumpWidget(
    CustomerApp(
      flavor: Flavor.prod,
      preferences: memoryPreferences(),
      auth: FakeAuthRepository(),
      homeRepository: FakeHomeServer().repository,
      location: FakeLocation(),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('starts on sign-in, in English', (tester) async {
    await _pumpSignedOut(tester);

    expect(find.text('Customer'), findsOneWidget);
    expect(find.text('Sign in'), findsWidgets);
    expect(find.text('Forgot password?'), findsOneWidget);
  });

  testWidgets('wears the Greenhouse theme with full glass', (tester) async {
    await _pumpSignedOut(tester);
    final context = tester.element(find.text('Customer'));

    expect(AppColors.of(context).primary, isNotNull);
    expect(GlassScope.of(context), GlassMode.full);
  });

  testWidgets('follows a Spanish-language device', (tester) async {
    tester.platformDispatcher.localesTestValue = const [Locale('es', 'US')];
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);

    await _pumpSignedOut(tester);

    expect(find.text('Cliente'), findsOneWidget);
    expect(find.text('Inicia sesión'), findsOneWidget);
  });

  testWidgets('sign-in meets the text contrast and tap target guidelines', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await _pumpSignedOut(tester);

    await expectLater(tester, meetsGuideline(textContrastGuideline));
    await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
    await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
    semantics.dispose();
  });

  testWidgets('opens the home screen for a signed-in user with access', (
    tester,
  ) async {
    await tester.pumpWidget(
      CustomerApp(
        flavor: Flavor.prod,
        preferences: memoryPreferences(),
        auth: FakeAuthRepository(signedInAs: 'u1'),
        homeRepository: FakeHomeServer().repository,
        location: FakeLocation(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Good food, close by.'), findsOneWidget);
  });

  testWidgets('says so when built without server settings', (tester) async {
    await tester.pumpWidget(
      CustomerApp(flavor: Flavor.dev, preferences: memoryPreferences()),
    );
    await tester.pumpAndSettle();

    expect(find.text("This build isn't connected"), findsOneWidget);
  });

  testWidgets('marks a staging build, and not a production one', (
    tester,
  ) async {
    await tester.pumpWidget(
      CustomerApp(flavor: Flavor.staging, preferences: memoryPreferences()),
    );
    expect(_flavorRibbon('STAGING'), findsOneWidget);

    await tester.pumpWidget(
      CustomerApp(flavor: Flavor.prod, preferences: memoryPreferences()),
    );
    expect(_flavorRibbon('PROD'), findsNothing);
  });
}
