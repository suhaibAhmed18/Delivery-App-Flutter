import 'package:design_system/design_system.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'helpers/harness.dart';

void main() {
  const probe = GlassSurface(child: Text('Glass'));

  Color? fillOf(WidgetTester tester) => tester
      .widgetList<DecoratedBox>(
        find.descendant(
          of: find.byType(GlassSurface),
          matching: find.byType(DecoratedBox),
        ),
      )
      .map((box) => box.decoration)
      .whereType<BoxDecoration>()
      .first
      .color;

  testWidgets('full glass blurs what is behind it', (tester) async {
    await pumpThemed(tester, probe);
    expect(find.byType(BackdropFilter), findsOneWidget);
    expect(fillOf(tester), greenhouseLightMaterials.fillThin);
  });

  testWidgets('reduced glass keeps the tint and drops the blur', (
    tester,
  ) async {
    await pumpThemed(tester, probe, mode: GlassMode.reduced);
    expect(find.byType(BackdropFilter), findsNothing);
    expect(fillOf(tester), greenhouseLightMaterials.fillReduced);
  });

  testWidgets('solid glass is an opaque surface with body text', (
    tester,
  ) async {
    await pumpThemed(tester, probe, mode: GlassMode.solid, dark: true);
    expect(find.byType(BackdropFilter), findsNothing);
    final decoration = tester
        .widget<DecoratedBox>(
          find
              .descendant(
                of: find.byType(GlassSurface),
                matching: find.byType(DecoratedBox),
              )
              .first,
        )
        .decoration;
    expect((decoration as ShapeDecoration).color, greenhouseDarkColors.surface);
    expect(
      DefaultTextStyle.of(tester.element(find.text('Glass'))).style.color,
      greenhouseDarkColors.text,
    );
  });

  testWidgets('higher contrast forces solid glass in every app', (
    tester,
  ) async {
    await pumpThemed(tester, probe, highContrast: true);
    expect(find.byType(BackdropFilter), findsNothing);
    expect(GlassScope.of(tester.element(find.text('Glass'))), GlassMode.solid);
  });

  testWidgets('glass over a map is tinted, not blurred', (tester) async {
    await pumpThemed(tester, const MapGlassScope(child: probe));
    expect(find.byType(BackdropFilter), findsNothing);
    expect(fillOf(tester), greenhouseLightMaterials.fillReduced);
  });

  testWidgets('a map keeps solid glass solid', (tester) async {
    await pumpThemed(
      tester,
      const MapGlassScope(child: probe),
      mode: GlassMode.solid,
    );
    expect(GlassScope.of(tester.element(find.text('Glass'))), GlassMode.solid);
  });

  testWidgets('dark small glass over a photo uses the heavier tint', (
    tester,
  ) async {
    await pumpThemed(
      tester,
      const GlassSurface(overPhoto: true, child: Text('Glass')),
      dark: true,
    );
    expect(fillOf(tester), greenhouseDarkMaterials.fillThinOverPhoto);
  });

  for (final mode in [GlassMode.full, GlassMode.solid]) {
    testWidgets('the ambient backdrop fills its space ($mode)', (tester) async {
      await pumpThemed(
        tester,
        mode: mode,
        const SizedBox(
          width: 300,
          height: 200,
          child: Align(
            alignment: Alignment.topLeft,
            child: AmbientBackdrop(child: SizedBox.square(dimension: 10)),
          ),
        ),
      );
      expect(
        tester.getSize(find.byType(AmbientBackdrop)),
        const Size(300, 200),
      );
    });
  }

  testWidgets('the ambient backdrop is plain in solid mode', (tester) async {
    await pumpThemed(
      tester,
      const SizedBox(width: 200, height: 200, child: AmbientBackdrop()),
      mode: GlassMode.solid,
    );
    final box = tester.widget<ColoredBox>(
      find.descendant(
        of: find.byType(AmbientBackdrop),
        matching: find.byType(ColoredBox),
      ),
    );
    expect(box.color, greenhouseLightColors.bg);
  });
}
