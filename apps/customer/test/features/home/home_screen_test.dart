import 'package:auth/testing.dart';
import 'package:customer_app/app/app.dart';
import 'package:customer_app/features/home/data/device_location.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:platform_kit/platform_kit.dart';

import '../../helpers/home_fakes.dart';
import '../../helpers/settings_fakes.dart';

/// Signs in, then opens home on a phone-sized screen.
Future<void> _pumpHome(
  WidgetTester tester, {
  FakeLocation? location,
  FakeHomeServer? server,
}) async {
  tester.view
    ..physicalSize = const Size(1170, 2532)
    ..devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    CustomerApp(
      flavor: Flavor.prod,
      preferences: memoryPreferences(),
      auth: FakeAuthRepository(signedInAs: 'u1'),
      homeRepository: (server ?? FakeHomeServer()).repository,
      location: location ?? FakeLocation(),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('lists restaurants with time, distance and every fee', (
    tester,
  ) async {
    await _pumpHome(tester);

    expect(find.text('Restaurants near you'), findsOneWidget);
    expect(find.text('Osteria Lucia'), findsOneWidget);
    expect(find.text('25–35 min · 0.8 mi'), findsOneWidget);
    expect(find.text(r'$2.99 delivery · 10% service fee'), findsOneWidget);
    expect(find.text('Deliver to · Current location'), findsOneWidget);
  });

  testWidgets('marks a closed restaurant and one not taking orders', (
    tester,
  ) async {
    await _pumpHome(
      tester,
      server: FakeHomeServer(
        (_) => FakeHomeServer.ok(
          feedJson(
            stores: [
              storeJson(id: 'a', name: 'Paused Place', acceptingOrders: false),
              storeJson(id: 'b', name: 'Late Kitchen', isOpen: false),
            ],
          ),
        ),
      ),
    );

    expect(find.text('Not taking orders'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Closed'), 200);
    expect(find.text('Closed'), findsOneWidget);
  });

  testWidgets('offers restaurants now and the other services as coming soon', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await _pumpHome(tester);

    expect(find.text('Soon'), findsNWidgets(5));
    // Disabled: no tap action and not enabled.
    expect(
      tester.getSemantics(find.bySemanticsLabel('Grocery, coming soon')),
      matchesSemantics(
        label: 'Grocery, coming soon',
        isButton: true,
        hasEnabledState: true,
      ),
    );
    expect(
      tester.getSemantics(find.bySemanticsLabel('Restaurants')),
      matchesSemantics(
        label: 'Restaurants',
        isButton: true,
        hasEnabledState: true,
        isEnabled: true,
        isFocusable: true,
        hasTapAction: true,
        hasFocusAction: true,
      ),
    );
    semantics.dispose();
  });

  testWidgets('says so where we do not deliver yet', (tester) async {
    await _pumpHome(
      tester,
      server: FakeHomeServer(
        (_) => FakeHomeServer.ok(feedJson(deliverable: false)),
      ),
    );

    expect(find.text("We're not delivering here yet"), findsOneWidget);
    expect(find.text('Restaurants near you'), findsNothing);
    expect(find.text('Soon'), findsNWidgets(6));
  });

  testWidgets('says so when no restaurant reaches the spot', (tester) async {
    await _pumpHome(
      tester,
      server: FakeHomeServer((_) => FakeHomeServer.ok(feedJson(stores: []))),
    );

    expect(find.text('No restaurants nearby right now'), findsOneWidget);
  });

  testWidgets('explains location first, and asks only on the tap', (
    tester,
  ) async {
    final location = FakeLocation(
      status: LocationAccess.denied,
      afterRequest: LocationAccess.granted,
    );
    await _pumpHome(tester, location: location);

    expect(find.text('See restaurants near you'), findsOneWidget);
    expect(location.requests, 0);

    await tester.tap(find.text('Use my location'));
    await tester.pumpAndSettle();

    expect(location.requests, 1);
    expect(find.text('Osteria Lucia'), findsOneWidget);
  });

  testWidgets('sends a refused location to Settings', (tester) async {
    final location = FakeLocation(status: LocationAccess.blocked);
    await _pumpHome(tester, location: location);

    expect(find.text('Location is off for this app'), findsOneWidget);
    await tester.tap(find.text('Open Settings'));
    await tester.pumpAndSettle();

    expect(location.settingsOpened, [LocationAccess.blocked]);
  });

  testWidgets('carries on when location is turned on in Settings', (
    tester,
  ) async {
    final location = FakeLocation(status: LocationAccess.off);
    await _pumpHome(tester, location: location);
    expect(find.text("Your phone's location is off"), findsOneWidget);

    location.status = LocationAccess.granted;
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpAndSettle();

    expect(find.text('Osteria Lucia'), findsOneWidget);
  });

  testWidgets('does not reload when a system dialog closes', (tester) async {
    final server = FakeHomeServer();
    final location = FakeLocation(point: null);
    await _pumpHome(tester, location: location, server: server);
    expect(find.text("We couldn't find you"), findsOneWidget);

    location.point = austin;
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpAndSettle();

    expect(find.text("We couldn't find you"), findsOneWidget);
    expect(server.asked, isEmpty);
  });

  testWidgets('tells a lost connection apart, and tries again', (tester) async {
    final server = FakeHomeServer((_) => throw http.ClientException('offline'));
    await _pumpHome(tester, server: server);

    expect(find.text('Check your connection and try again.'), findsOneWidget);

    server.respond = (_) => FakeHomeServer.ok(feedJson());
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();

    expect(find.text('Osteria Lucia'), findsOneWidget);
  });

  testWidgets('blames the server when it answers with an error', (
    tester,
  ) async {
    await _pumpHome(
      tester,
      server: FakeHomeServer((_) => FakeHomeServer.error(503, 'internal')),
    );

    expect(
      find.text('Something went wrong on our side. Try again in a moment.'),
      findsOneWidget,
    );
  });

  testWidgets('opens the account screen from the account button', (
    tester,
  ) async {
    await _pumpHome(tester);

    await tester.tap(find.bySemanticsLabel('Account'));
    await tester.pumpAndSettle();

    expect(find.text('Your details'), findsOneWidget);
  });

  testWidgets('follows a Spanish-language device', (tester) async {
    tester.platformDispatcher.localesTestValue = const [Locale('es', 'US')];
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);
    await _pumpHome(tester);

    expect(find.text('Restaurantes cerca de ti'), findsOneWidget);
    expect(find.text('25–35 min · 0.8 mi'), findsOneWidget);
    expect(find.text(r'Envío $2.99 · Tarifa de servicio 10%'), findsOneWidget);
  });

  for (final dark in [false, true]) {
    testWidgets('meets the contrast and tap target guidelines (dark: $dark)', (
      tester,
    ) async {
      tester.platformDispatcher.platformBrightnessTestValue = dark
          ? Brightness.dark
          : Brightness.light;
      addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
      final semantics = tester.ensureSemantics();
      await _pumpHome(
        tester,
        server: FakeHomeServer(
          (_) => FakeHomeServer.ok(
            feedJson(
              stores: [
                storeJson(),
                storeJson(id: 'b', isOpen: false),
              ],
            ),
          ),
        ),
      );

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
    tester.view
      ..physicalSize = const Size(640, 1136)
      ..devicePixelRatio = 2;
    addTearDown(tester.view.reset);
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

    expect(tester.takeException(), isNull);
    await tester.scrollUntilVisible(find.text('Osteria Lucia'), 300);
    expect(tester.takeException(), isNull);
  });
}
