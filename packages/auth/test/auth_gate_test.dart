import 'package:auth/auth.dart';
import 'package:auth/testing.dart';
import 'package:design_system/design_system.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

Future<void> _pump(
  WidgetTester tester, {
  required AuthRepository? repository,
  RoleRequirement requirement = const RoleRequirement.anySignedIn(),
}) async {
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.light(),
      localizationsDelegates: AuthLocalizations.localizationsDelegates,
      supportedLocales: AuthLocalizations.supportedLocales,
      builder: (context, child) =>
          GlassScope(mode: GlassMode.full, child: child!),
      home: AuthGate(
        repository: repository,
        requirement: requirement,
        appName: 'Courier',
        home: (context) => const Scaffold(
          body: Column(children: [Text('Home'), SignOutButton()]),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> _signIn(WidgetTester tester, {String code = '123456'}) async {
  await tester.enterText(find.byType(TextField), 'sam@example.com');
  await tester.tap(find.text('Email me a code'));
  await tester.pumpAndSettle();
  await tester.enterText(find.byType(TextField), code);
  await tester.tap(find.text('Sign in').last);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('a build without server settings says so', (tester) async {
    await _pump(tester, repository: null);
    expect(find.text("This build isn't connected"), findsOneWidget);
  });

  testWidgets('signs in by emailed code and opens the home screen', (
    tester,
  ) async {
    final repository = FakeAuthRepository();
    await _pump(tester, repository: repository);
    expect(find.text('Courier'), findsOneWidget);

    await _signIn(tester);

    expect(repository.sentCodes, ['sam@example.com']);
    expect(find.text('Home'), findsOneWidget);

    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(find.text('Email me a code'), findsOneWidget);
  });

  testWidgets('explains a wrong code without leaving the code step', (
    tester,
  ) async {
    await _pump(tester, repository: FakeAuthRepository());
    await _signIn(tester, code: '000000');

    expect(find.textContaining('That code is wrong'), findsOneWidget);
    expect(find.text('Home'), findsNothing);
    expect(find.textContaining('Send a new code in'), findsOneWidget);
  });

  testWidgets('keeps out users without the role this app needs', (
    tester,
  ) async {
    await _pump(
      tester,
      repository: FakeAuthRepository(signedInAs: 'u1'),
      requirement: const RoleRequirement.anyOf({AppRole.courier}),
    );
    expect(find.text("This account can't use this app"), findsOneWidget);
    expect(find.text('Home'), findsNothing);

    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(find.text('Email me a code'), findsOneWidget);
  });

  testWidgets('offers a retry when the account cannot load', (tester) async {
    final repository = FakeAuthRepository(signedInAs: 'u1')
      ..failNext = AuthFailure.network;
    await _pump(tester, repository: repository);
    expect(find.text("We couldn't load your account"), findsOneWidget);

    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Home'), findsOneWidget);
  });

  testWidgets('both sign-in steps meet contrast and tap target guidelines', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await _pump(tester, repository: FakeAuthRepository());
    Future<void> check() async {
      await expectLater(tester, meetsGuideline(textContrastGuideline));
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
    }

    await check();
    await tester.enterText(find.byType(TextField), 'not an email');
    await tester.tap(find.text('Email me a code'));
    await tester.pumpAndSettle();
    expect(find.text('Enter a valid email address.'), findsOneWidget);
    await check();

    await tester.enterText(find.byType(TextField), 'sam@example.com');
    await tester.tap(find.text('Email me a code'));
    await tester.pumpAndSettle();
    await check();
    semantics.dispose();
  });

  testWidgets('fits a small phone at 200% text without overflow', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

    await _pump(tester, repository: FakeAuthRepository());
    expect(tester.takeException(), isNull);
  });

  testWidgets('speaks Spanish on a Spanish-language device', (tester) async {
    tester.platformDispatcher.localesTestValue = const [Locale('es', 'US')];
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);

    await _pump(tester, repository: FakeAuthRepository());
    expect(find.text('Inicia sesión'), findsOneWidget);
    expect(find.text('Envíame un código'), findsOneWidget);
  });
}
