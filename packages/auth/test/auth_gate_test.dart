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

Finder _field(String label) => find.widgetWithText(TextField, label);

Future<void> _tapText(WidgetTester tester, String text) async {
  await tester.ensureVisible(find.text(text).last);
  await tester.tap(find.text(text).last);
  await tester.pumpAndSettle();
}

Future<void> _signIn(
  WidgetTester tester, {
  String password = 'Correct-Horse-9',
}) async {
  await tester.enterText(_field('Email'), 'sam@example.com');
  await tester.enterText(_field('Password'), password);
  await _tapText(tester, 'Sign in');
}

void main() {
  testWidgets('a build without server settings says so', (tester) async {
    await _pump(tester, repository: null);
    expect(find.text("This build isn't connected"), findsOneWidget);
  });

  testWidgets('signs in with email and password and opens home', (
    tester,
  ) async {
    await _pump(tester, repository: FakeAuthRepository());
    expect(find.text('Courier'), findsOneWidget);

    await _signIn(tester);
    expect(find.text('Home'), findsOneWidget);

    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(find.text('Forgot password?'), findsOneWidget);
  });

  testWidgets('a wrong password does not say which part is wrong', (
    tester,
  ) async {
    await _pump(tester, repository: FakeAuthRepository());
    await _signIn(tester, password: 'Wrong-Horse-9');

    expect(find.text('Email or password is wrong.'), findsOneWidget);
    expect(find.text('Home'), findsNothing);
  });

  testWidgets('shows and hides the password', (tester) async {
    await _pump(tester, repository: FakeAuthRepository());
    bool hidden() =>
        tester.widget<EditableText>(find.byType(EditableText).last).obscureText;

    expect(hidden(), isTrue);
    await tester.tap(find.byTooltip('Show password'));
    await tester.pump();
    expect(hidden(), isFalse);
    await tester.tap(find.byTooltip('Hide password'));
    await tester.pump();
    expect(hidden(), isTrue);
  });

  testWidgets('creates an account, confirmed by the emailed code', (
    tester,
  ) async {
    final repository = FakeAuthRepository();
    await _pump(tester, repository: repository);

    await _tapText(tester, 'Create an account');
    expect(find.text('Create your account'), findsOneWidget);
    await tester.enterText(_field('Email'), 'new@example.com');
    await tester.enterText(_field('Password'), 'weak');
    await _tapText(tester, 'Create account');
    expect(find.textContaining('Use at least 12 characters'), findsOneWidget);

    await tester.enterText(_field('Password'), 'Brand-New-Pass-42');
    await _tapText(tester, 'Create account');
    expect(find.text('Confirm your email'), findsOneWidget);
    expect(find.textContaining('Send a new code in'), findsOneWidget);

    await tester.enterText(_field('6-digit code'), '123456');
    await _tapText(tester, 'Confirm email');
    expect(find.text('Home'), findsOneWidget);
    expect(repository.accounts['new@example.com'], 'Brand-New-Pass-42');
  });

  testWidgets('apps for staff do not offer to create an account', (
    tester,
  ) async {
    await _pump(tester, repository: FakeAuthRepository(allowSignUp: false));
    expect(find.text('Create an account'), findsNothing);
    expect(find.text('Forgot password?'), findsOneWidget);
  });

  testWidgets('resets a forgotten password by emailed code', (tester) async {
    final repository = FakeAuthRepository();
    await _pump(tester, repository: repository);

    await _tapText(tester, 'Forgot password?');
    expect(find.text('Reset your password'), findsOneWidget);
    await tester.enterText(_field('Email'), 'sam@example.com');
    await _tapText(tester, 'Email me a code');

    expect(find.text('Set a new password'), findsOneWidget);
    await tester.enterText(_field('6-digit code'), '123456');
    await tester.enterText(_field('New password'), 'Brand-New-Pass-42');
    await _tapText(tester, 'Save new password');

    expect(find.text('Home'), findsOneWidget);
    expect(repository.accounts['sam@example.com'], 'Brand-New-Pass-42');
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
    expect(find.text('Forgot password?'), findsOneWidget);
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

  testWidgets('every step meets contrast and tap target guidelines', (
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
    await tester.enterText(_field('Email'), 'not an email');
    await _tapText(tester, 'Sign in');
    expect(find.text('Enter a valid email address.'), findsOneWidget);
    await check();

    await _tapText(tester, 'Create an account');
    await check();
    await tester.enterText(_field('Email'), 'new@example.com');
    await tester.enterText(_field('Password'), 'Brand-New-Pass-42');
    await _tapText(tester, 'Create account');
    await check();

    await _tapText(tester, 'Back to sign in');
    await _tapText(tester, 'Forgot password?');
    await check();
    await tester.enterText(_field('Email'), 'sam@example.com');
    await _tapText(tester, 'Email me a code');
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
    await _tapText(tester, 'Create an account');
    expect(tester.takeException(), isNull);
  });

  testWidgets('speaks Spanish on a Spanish-language device', (tester) async {
    tester.platformDispatcher.localesTestValue = const [Locale('es', 'US')];
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);

    await _pump(tester, repository: FakeAuthRepository());
    expect(find.text('Inicia sesión'), findsOneWidget);
    expect(find.text('¿Olvidaste tu contraseña?'), findsOneWidget);
  });
}
