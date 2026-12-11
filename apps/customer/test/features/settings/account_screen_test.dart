import 'package:auth/auth.dart';
import 'package:auth/testing.dart';
import 'package:customer_app/app/app.dart';
import 'package:customer_app/app/app_info.dart';
import 'package:customer_app/features/home/data/device_location.dart';
import 'package:customer_app/features/settings/cubit/preferences_cubit.dart';
import 'package:customer_app/features/settings/data/preferences_store.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:platform_kit/platform_kit.dart';

import '../../helpers/home_fakes.dart';
import '../../helpers/settings_fakes.dart';

const _email = 'sam@example.com';
const _password = 'Correct-Horse-9';
final Uri _website = Uri.parse('https://shop.example');

/// Records the links the app asked to open.
class _Links {
  new({this.opens = true});

  final bool opens;
  final opened = <Uri>[];

  Future<bool> open(Uri url) async {
    opened.add(url);
    return opens;
  }
}

/// Signs Sam in, then opens the account screen from home on a phone.
Future<void> _openAccount(
  WidgetTester tester, {
  FakeAuthRepository? auth,
  FakeLocation? location,
  _Links? links,
  Uri? website,
  bool withWebsite = true,
  PreferencesStore? store,
}) async {
  tester.view
    ..physicalSize = const Size(1170, 2532)
    ..devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  final opener = links ?? _Links();
  await tester.pumpWidget(
    CustomerApp(
      flavor: Flavor.prod,
      preferences: PreferencesCubit(store ?? MemoryPreferencesStore()),
      auth: auth ?? FakeAuthRepository(signedInAs: 'user-$_email'),
      homeRepository: FakeHomeServer().repository,
      location: location ?? FakeLocation(),
      info: AppInfo(
        version: '1.4.0 (37)',
        website: withWebsite ? (website ?? _website) : null,
        openLink: opener.open,
      ),
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.bySemanticsLabel('Account'));
  await tester.pumpAndSettle();
}

/// Scrolls the screen's list until [finder] is fully in view.
Future<void> _scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    200,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Brightness _brightness(WidgetTester tester) =>
    Theme.of(tester.element(find.byType(Scaffold).last)).brightness;

void main() {
  testWidgets('shows the email and the app version', (tester) async {
    await _openAccount(tester);

    expect(find.text('Your details'), findsOneWidget);
    expect(find.text(_email), findsOneWidget);
    await _scrollTo(tester, find.text('Version 1.4.0 (37)'));
    expect(find.text('Version 1.4.0 (37)'), findsOneWidget);
  });

  group('appearance', () {
    testWidgets('switches to dark and back to light, and saves it', (
      tester,
    ) async {
      final store = MemoryPreferencesStore();
      await _openAccount(tester, store: store);
      expect(_brightness(tester), Brightness.light);

      await tester.tap(find.text('Dark'));
      await tester.pumpAndSettle();
      expect(_brightness(tester), Brightness.dark);
      expect(store.values['preferences.appearance'], 'dark');

      await tester.tap(find.text('Light'));
      await tester.pumpAndSettle();
      expect(_brightness(tester), Brightness.light);
    });

    testWidgets('automatic follows the phone', (tester) async {
      tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark;
      addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
      await _openAccount(tester);

      expect(_brightness(tester), Brightness.dark);
    });
  });

  testWidgets('switches the language to Spanish and saves it', (tester) async {
    final store = MemoryPreferencesStore();
    await _openAccount(tester, store: store);

    await tester.tap(find.text('Español'));
    await tester.pumpAndSettle();

    expect(find.text('Tus datos'), findsOneWidget);
    expect(find.text('Oscura'), findsOneWidget);
    expect(store.values['preferences.language'], 'spanish');
  });

  group('location', () {
    testWidgets('asks the phone when it has not been allowed yet', (
      tester,
    ) async {
      final location = FakeLocation(
        status: LocationAccess.denied,
        afterRequest: LocationAccess.granted,
      );
      await _openAccount(tester, location: location);
      expect(find.text('Not allowed'), findsOneWidget);

      await tester.tap(find.text('Location'));
      await tester.pumpAndSettle();

      expect(location.requests, 1);
      expect(find.text('Allowed while you use the app'), findsOneWidget);
    });

    testWidgets('sends a blocked permission to the phone settings', (
      tester,
    ) async {
      final location = FakeLocation(status: LocationAccess.blocked);
      await _openAccount(tester, location: location);

      await tester.tap(find.text('Location'));
      await tester.pumpAndSettle();

      expect(location.requests, 0);
      expect(location.settingsOpened, [LocationAccess.blocked]);
    });

    testWidgets('says when location is off for the whole phone', (
      tester,
    ) async {
      await _openAccount(
        tester,
        location: FakeLocation(status: LocationAccess.off),
      );

      expect(find.text('Turned off on this phone'), findsOneWidget);
    });
  });

  group('legal pages', () {
    testWidgets('opens the terms and privacy policy on the website', (
      tester,
    ) async {
      final links = _Links();
      await _openAccount(tester, links: links);

      await _scrollTo(tester, find.text('Privacy Policy'));
      await tester.tap(find.text('Terms of Service'));
      await tester.tap(find.text('Privacy Policy'));
      await tester.pumpAndSettle();

      expect(links.opened, [
        Uri.parse('https://shop.example/legal/terms'),
        Uri.parse('https://shop.example/legal/privacy'),
      ]);
    });

    testWidgets('says so when a page cannot open', (tester) async {
      await _openAccount(tester, links: _Links(opens: false));

      await _scrollTo(tester, find.text('Terms of Service'));
      await tester.tap(find.text('Terms of Service'));
      await tester.pumpAndSettle();

      expect(
        find.text(
          "That page couldn't open. Check your connection and try again.",
        ),
        findsOneWidget,
      );
    });

    testWidgets('leaves the links out of a build without a website', (
      tester,
    ) async {
      await _openAccount(tester, withWebsite: false);
      await _scrollTo(tester, find.text('Open-source licenses'));

      expect(find.text('Terms of Service'), findsNothing);
      expect(find.text('Privacy Policy'), findsNothing);
    });

    testWidgets('lists the open-source licenses', (tester) async {
      await _openAccount(tester);

      await _scrollTo(tester, find.text('Open-source licenses'));
      await tester.tap(find.text('Open-source licenses'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));

      expect(find.byType(LicensePage), findsOneWidget);
    });
  });

  testWidgets('signs out and returns to sign-in', (tester) async {
    await _openAccount(tester);

    await _scrollTo(tester, find.text('Sign out'));
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();

    expect(find.text('Forgot password?'), findsOneWidget);
    expect(find.text('Your details'), findsNothing);
  });

  group('delete account', () {
    Future<void> openDelete(
      WidgetTester tester,
      FakeAuthRepository auth,
    ) async {
      await _openAccount(tester, auth: auth);
      await _scrollTo(tester, find.text('Delete account'));
      await tester.tap(find.text('Delete account'));
      await tester.pumpAndSettle();
    }

    Future<void> confirm(WidgetTester tester, String password) async {
      await tester.enterText(find.byType(TextField), password);
      await _scrollTo(tester, find.text('Delete my account'));
      await tester.tap(find.text('Delete my account'));
      await tester.pumpAndSettle();
    }

    testWidgets('says what is deleted and what is kept', (tester) async {
      await openDelete(tester, FakeAuthRepository(signedInAs: 'user-$_email'));

      expect(find.text('Delete your account?'), findsOneWidget);
      expect(find.textContaining('without your name, email'), findsOneWidget);
    });

    testWidgets('asks for the password first', (tester) async {
      final auth = FakeAuthRepository(signedInAs: 'user-$_email');
      await openDelete(tester, auth);

      await confirm(tester, '');

      expect(find.text('Enter your password.'), findsOneWidget);
      expect(auth.deleted, isEmpty);
    });

    testWidgets('keeps the account on a wrong password', (tester) async {
      final auth = FakeAuthRepository(signedInAs: 'user-$_email');
      await openDelete(tester, auth);

      await confirm(tester, 'not-it');

      expect(find.text("That password isn't right."), findsOneWidget);
      expect(auth.deleted, isEmpty);
    });

    testWidgets('explains an order still on its way', (tester) async {
      final auth = FakeAuthRepository(signedInAs: 'user-$_email')
        ..refuseDeletion = DeleteAccountFailure.openOrders;
      await openDelete(tester, auth);

      await confirm(tester, _password);

      expect(
        find.textContaining('You have an order on its way.'),
        findsOneWidget,
      );
      expect(auth.email, _email);
    });

    testWidgets('deletes the account and returns to sign-in', (tester) async {
      final auth = FakeAuthRepository(signedInAs: 'user-$_email');
      await openDelete(tester, auth);

      await confirm(tester, _password);

      expect(auth.deleted, [_email]);
      expect(find.text('Forgot password?'), findsOneWidget);
      expect(find.text('Your account has been deleted.'), findsOneWidget);
    });

    testWidgets('cancel goes back without deleting', (tester) async {
      final auth = FakeAuthRepository(signedInAs: 'user-$_email');
      await openDelete(tester, auth);

      await _scrollTo(tester, find.text('Cancel'));
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();

      expect(find.text('Delete your account?'), findsNothing);
      expect(find.text('Delete account'), findsOneWidget);
      expect(auth.deleted, isEmpty);
    });
  });

  for (final dark in [false, true]) {
    final theme = dark ? 'dark' : 'light';

    testWidgets('account meets the a11y guidelines in $theme', (tester) async {
      final semantics = tester.ensureSemantics();
      tester.platformDispatcher.platformBrightnessTestValue = dark
          ? Brightness.dark
          : Brightness.light;
      addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
      await _openAccount(tester);

      await expectLater(tester, meetsGuideline(textContrastGuideline));
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      semantics.dispose();
    });

    testWidgets('delete account meets the a11y guidelines in $theme', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      tester.platformDispatcher.platformBrightnessTestValue = dark
          ? Brightness.dark
          : Brightness.light;
      addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
      await _openAccount(tester);
      await _scrollTo(tester, find.text('Delete account'));
      await tester.tap(find.text('Delete account'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'not-it');
      await _scrollTo(tester, find.text('Delete my account'));
      await tester.tap(find.text('Delete my account'));
      await tester.pumpAndSettle();

      await expectLater(tester, meetsGuideline(textContrastGuideline));
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      semantics.dispose();
    });
  }

  testWidgets('fits a small phone at 200% text', (tester) async {
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await _openAccount(tester);
    tester.view
      ..physicalSize = const Size(640, 1136)
      ..devicePixelRatio = 2;
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    await _scrollTo(tester, find.text('Delete account'));
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('Delete account'));
    await tester.pumpAndSettle();
    await _scrollTo(tester, find.text('Cancel'));
    expect(tester.takeException(), isNull);
  });
}
