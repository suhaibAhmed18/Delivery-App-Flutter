import 'package:auth/auth.dart';
import 'package:auth/testing.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:merchant_app/app/app.dart';
import 'package:platform_kit/platform_kit.dart';

const _signedIn = "You're signed in. Incoming orders arrive in the next build.";

Finder _flavorRibbon(String label) =>
    find.byWidgetPredicate((w) => w is Banner && w.message == label);

Future<void> _pumpSignedOut(WidgetTester tester) async {
  await tester.pumpWidget(
    MerchantApp(flavor: Flavor.prod, auth: FakeAuthRepository()),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('starts on sign-in, in English', (tester) async {
    await _pumpSignedOut(tester);

    expect(find.text('Merchant'), findsOneWidget);
    expect(find.text('Sign in'), findsWidgets);
    expect(find.text('Forgot password?'), findsOneWidget);
  });

  testWidgets('wears the Greenhouse theme with solid glass', (tester) async {
    await _pumpSignedOut(tester);
    final context = tester.element(find.text('Merchant'));

    expect(AppColors.of(context).primary, isNotNull);
    expect(GlassScope.of(context), GlassMode.solid);
  });

  testWidgets('follows a Spanish-language device', (tester) async {
    tester.platformDispatcher.localesTestValue = const [Locale('es', 'US')];
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);

    await _pumpSignedOut(tester);

    expect(find.text('Comercio'), findsOneWidget);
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
      MerchantApp(
        flavor: Flavor.prod,
        auth: FakeAuthRepository(
          signedInAs: 'u1',
          roles: const [RoleGrant(AppRole.merchantStaff, storeId: 's1')],
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text(_signedIn), findsOneWidget);
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(find.text('Forgot password?'), findsOneWidget);
  });

  testWidgets('keeps out an account without the merchant role', (tester) async {
    await tester.pumpWidget(
      MerchantApp(
        flavor: Flavor.prod,
        auth: FakeAuthRepository(signedInAs: 'u1'),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text("This account can't use this app"), findsOneWidget);
    expect(find.text(_signedIn), findsNothing);
  });

  testWidgets('says so when built without server settings', (tester) async {
    await tester.pumpWidget(const MerchantApp(flavor: Flavor.dev));
    await tester.pumpAndSettle();

    expect(find.text("This build isn't connected"), findsOneWidget);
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
