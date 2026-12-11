import 'package:design_system/design_system.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'helpers/harness.dart';

const _labels = QuantityLabels(
  add: 'Add avocados to cart',
  increase: 'One more avocado',
  decrease: 'One less avocado',
);

void main() {
  group('formatMoney', () {
    test('formats cents as US dollars', () {
      expect(formatMoney(123456, locale: 'en_US'), r'$1,234.56');
      expect(formatMoney(5, locale: 'en_US'), r'$0.05');
    });

    test('formats US dollars for Spanish speakers in the US', () {
      expect(formatMoney(123456, locale: 'es_US'), contains('1,234.56'));
    });
  });

  group('Pressable', () {
    testWidgets('is one labelled button with a 48 target', (tester) async {
      var taps = 0;
      await pumpThemed(
        tester,
        Pressable(
          onPressed: () => taps++,
          semanticLabel: 'Close',
          child: const Icon(AppIcons.close, size: 20),
        ),
      );
      final size = tester.getSize(find.byType(Pressable));
      expect(size.width, greaterThanOrEqualTo(48));
      expect(size.height, greaterThanOrEqualTo(48));
      expect(
        tester.getSemantics(find.byType(Pressable)),
        matchesSemantics(
          label: 'Close',
          isButton: true,
          hasEnabledState: true,
          isEnabled: true,
          isFocusable: true,
          hasTapAction: true,
          hasFocusAction: true,
        ),
      );
      await tester.tap(find.byType(Pressable));
      expect(taps, 1);
    });

    testWidgets('activates from the keyboard', (tester) async {
      var taps = 0;
      await pumpThemed(
        tester,
        Pressable(onPressed: () => taps++, child: const Text('Go')),
      );
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(taps, 1);
    });

    testWidgets('does nothing when disabled', (tester) async {
      await pumpThemed(
        tester,
        const Pressable(onPressed: null, child: Text('Go')),
      );
      await tester.tap(find.text('Go'));
      expect(
        tester.getSemantics(find.byType(Pressable)),
        matchesSemantics(label: 'Go', isButton: true, hasEnabledState: true),
      );
    });
  });

  group('QuantityControl', () {
    testWidgets('adds, then steps up and down', (tester) async {
      var quantity = 0;
      await pumpThemed(
        tester,
        StatefulBuilder(
          builder: (context, setState) => QuantityControl(
            quantity: quantity,
            labels: _labels,
            onAdd: () => setState(() => quantity++),
            onRemove: () => setState(() => quantity--),
          ),
        ),
      );
      expect(find.bySemanticsLabel('Add avocados to cart'), findsOneWidget);

      await tester.tap(find.bySemanticsLabel('Add avocados to cart'));
      await tester.pumpAndSettle();
      expect(quantity, 1);
      expect(find.text('1'), findsOneWidget);

      await tester.tap(find.bySemanticsLabel('One more avocado'));
      await tester.pumpAndSettle();
      expect(find.text('2'), findsOneWidget);

      await tester.tap(find.bySemanticsLabel('One less avocado'));
      await tester.tap(find.bySemanticsLabel('One less avocado'));
      await tester.pumpAndSettle();
      expect(quantity, 0);
      expect(find.bySemanticsLabel('Add avocados to cart'), findsOneWidget);
    });
  });

  testWidgets('the cart bar shows the total in dollars', (tester) async {
    await pumpThemed(
      tester,
      CartBar(label: 'View cart', totalCents: 2497, onPressed: () {}),
    );
    expect(find.text(r'$24.97'), findsOneWidget);
  });

  testWidgets('segmented switch marks the chosen option', (tester) async {
    var chosen = 'delivery';
    await pumpThemed(
      tester,
      StatefulBuilder(
        builder: (context, setState) => GlassSegmentedSwitch<String>(
          options: const [('delivery', 'Delivery'), ('pickup', 'Pick-up')],
          selected: chosen,
          onChanged: (value) => setState(() => chosen = value),
        ),
      ),
    );
    await tester.tap(find.text('Pick-up'));
    await tester.pumpAndSettle();
    expect(chosen, 'pickup');
    expect(
      tester.getSemantics(find.text('Pick-up')),
      matchesSemantics(
        label: 'Pick-up',
        isButton: true,
        hasSelectedState: true,
        isSelected: true,
        hasEnabledState: true,
        isEnabled: true,
        isFocusable: true,
        hasTapAction: true,
        hasFocusAction: true,
      ),
    );
  });

  for (final dark in [false, true]) {
    testWidgets('components meet the guidelines (dark: $dark)', (tester) async {
      final handle = tester.ensureSemantics();
      await pumpThemed(
        tester,
        dark: dark,
        mode: GlassMode.solid,
        SizedBox(
          width: 360,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ServiceTileGrid(
                tiles: [
                  ServiceTile(
                    icon: AppIcons.restaurants,
                    label: 'Food',
                    accent: true,
                    onPressed: () {},
                  ),
                  ServiceTile(
                    icon: AppIcons.grocery,
                    label: 'Grocery',
                    onPressed: () {},
                  ),
                  const ServiceTile(
                    icon: AppIcons.shops,
                    label: 'Shops',
                    onPressed: null,
                    badge: 'Soon',
                    semanticLabel: 'Shops, coming soon',
                  ),
                ],
              ),
              Row(
                children: [
                  for (final quantity in [0, 2])
                    SizedBox(
                      width: 170,
                      child: ProductCard(
                        name: 'Hass avocados',
                        detail: r'Bag of 4 · $1.25/ea',
                        priceCents: 499,
                        quantity: quantity,
                        labels: _labels,
                        onAdd: () {},
                        onRemove: () {},
                      ),
                    ),
                ],
              ),
              AppButton(label: 'Place order', onPressed: () {}),
            ],
          ),
        ),
      );
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      await expectLater(tester, meetsGuideline(textContrastGuideline));
      handle.dispose();
    });
  }

  testWidgets('the segmented switch wraps instead of overflowing', (
    tester,
  ) async {
    await pumpThemed(
      tester,
      textScale: 2,
      SizedBox(
        width: 300,
        child: GlassSegmentedSwitch<int>(
          options: const [(0, 'Delivery'), (1, 'Pick-up')],
          selected: 0,
          onChanged: (_) {},
        ),
      ),
    );
    expect(tester.takeException(), isNull);
    expect(tester.getSize(find.byType(GlassSurface)).width, lessThan(301));
  });

  testWidgets('wrapping chips keep every choice in view', (tester) async {
    String? picked;
    await pumpThemed(
      tester,
      textScale: 2,
      SizedBox(
        width: 240,
        child: AppChoiceChips<String>(
          wrap: true,
          options: const [
            ('auto', 'Automatic'),
            ('en', 'English'),
            ('es', 'Español'),
          ],
          selected: 'auto',
          onChanged: (value) => picked = value,
        ),
      ),
    );

    expect(tester.takeException(), isNull);
    expect(find.byType(Scrollable), findsNothing);
    for (final label in ['Automatic', 'English', 'Español']) {
      final rect = tester.getRect(find.text(label));
      expect(
        rect.right,
        lessThanOrEqualTo(tester.getRect(find.byType(Wrap)).right),
      );
    }
    await tester.tap(find.text('Español'));
    expect(picked, 'es');
  });

  testWidgets('a service that is not open yet says so and does nothing', (
    tester,
  ) async {
    final handle = tester.ensureSemantics();
    await pumpThemed(
      tester,
      const SizedBox(
        width: 160,
        child: ServiceTile(
          icon: AppIcons.parcels,
          label: 'Parcels',
          onPressed: null,
          badge: 'Soon',
          semanticLabel: 'Parcels, coming soon',
        ),
      ),
    );

    expect(find.text('Soon'), findsOneWidget);
    expect(
      tester.getSemantics(find.byType(ServiceTile)),
      matchesSemantics(
        label: 'Parcels, coming soon',
        isButton: true,
        // Disabled: no tap action, and focus skips it.
        hasEnabledState: true,
      ),
    );
    handle.dispose();
  });

  testWidgets('service tiles drop columns so words never break', (
    tester,
  ) async {
    final tiles = [
      for (final label in ['Grocery', 'Restaurants', 'Shops'])
        ServiceTile(icon: AppIcons.grocery, label: label, onPressed: () {}),
    ];
    Future<double> widthAt(double scale) async {
      await pumpThemed(
        tester,
        textScale: scale,
        SizedBox(width: 360, child: ServiceTileGrid(tiles: tiles)),
      );
      return tester.getSize(find.byType(ServiceTile).first).width;
    }

    final normal = await widthAt(0.5);
    final large = await widthAt(2);
    expect(normal, lessThan(120), reason: 'three to a row at small text');
    expect(large, greaterThan(normal));
    // One line: a word broken in two would double the label's height.
    final line = AppText.label.fontSize! * AppText.label.height! * 2;
    expect(
      tester.getSize(find.text('Restaurants')).height,
      lessThan(line * 1.5),
    );
  });

  testWidgets('tab labels stop growing at 135% text', (tester) async {
    await pumpThemed(
      tester,
      textScale: 2,
      SizedBox(
        width: 360,
        child: GlassTabBar(
          tabs: const [
            GlassTab(icon: AppIcons.home, label: 'Home'),
            GlassTab(icon: AppIcons.account, label: 'Account'),
          ],
          currentIndex: 0,
          onSelected: (_) {},
        ),
      ),
    );
    expect(
      MediaQuery.textScalerOf(tester.element(find.text('Account'))).scale(10),
      closeTo(13.5, 0.01),
    );
  });

  test('text fields use the tested border and fill in both themes', () {
    for (final (theme, c) in [
      (AppTheme.light(), greenhouseLightColors),
      (AppTheme.dark(), greenhouseDarkColors),
    ]) {
      final fields = theme.inputDecorationTheme;
      expect(fields.filled, isTrue);
      expect(fields.fillColor, c.surface);
      expect(fields.enabledBorder?.borderSide.color, c.border);
      expect(fields.focusedBorder?.borderSide.color, c.primary);
      expect(fields.floatingLabelStyle?.color, c.text);
    }
  });

  testWidgets('a product card does not overflow at 200% text', (tester) async {
    await pumpThemed(
      tester,
      textScale: 2,
      SizedBox(
        width: 170,
        child: ProductCard(
          name: 'Organic Hass avocados, ripe and ready',
          detail: r'Bag of 4 · $1.25/ea',
          priceCents: 129999,
          quantity: 3,
          labels: _labels,
          onAdd: () {},
          onRemove: () {},
        ),
      ),
    );
    expect(tester.takeException(), isNull);
    expect(find.text(r'$1,299.99'), findsOneWidget);
  });
}
