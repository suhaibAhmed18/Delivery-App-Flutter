import 'dart:ui';

import 'package:design_system/src/theme/app_colors.dart';
import 'package:design_system/src/theme/app_materials.dart';
import 'package:design_system/src/tokens/tokens.g.dart';
import 'package:flutter_test/flutter_test.dart';

/// WCAG 2.x contrast ratio.
double contrast(Color a, Color b) {
  final la = a.computeLuminance();
  final lb = b.computeLuminance();
  final hi = la > lb ? la : lb;
  final lo = la > lb ? lb : la;
  return (hi + 0.05) / (lo + 0.05);
}

/// Translucent [top] over an opaque [under], blended in sRGB as browsers and
/// Flutter do.
Color over(Color top, Color under) => Color.alphaBlend(top, under);

const white = Color(0xFFFFFFFF);
const black = Color(0xFF000000);

void main() {
  for (final (name, c, m) in [
    ('light', greenhouseLightColors, greenhouseLightMaterials),
    ('dark', greenhouseDarkColors, greenhouseDarkMaterials),
  ]) {
    group('$name theme', () {
      void meets(String pair, Color fg, Color bg, double min) {
        expect(
          contrast(fg, bg),
          greaterThanOrEqualTo(min),
          reason: '$pair is ${contrast(fg, bg).toStringAsFixed(2)}:1',
        );
      }

      test('text roles reach 4.5:1 on every background', () {
        for (final bg in [c.bg, c.surface, c.surfaceRaised]) {
          meets('text', c.text, bg, 4.5);
          meets('textMuted', c.textMuted, bg, 4.5);
          for (final status in [c.success, c.warning, c.danger, c.info]) {
            meets('status text', status, bg, 4.5);
          }
        }
        meets('onPrimary on primary', c.onPrimary, c.primary, 4.5);
        meets('onPrimary on fill top', c.onPrimary, c.primaryFillTop, 4.5);
        meets(
          'onPrimary on fill bottom',
          c.onPrimary,
          c.primaryFillBottom,
          4.5,
        );
        meets('onAccent on accent', c.onAccent, c.accent, 4.5);
        meets('text on primary tint', c.text, c.tintPrimary, 4.5);
        meets('text on accent tint', c.text, c.tintAccent, 4.5);
      });

      test('tile glyphs reach 3:1 on their tints', () {
        meets('primary on its tint', c.primary, c.tintPrimary, 3);
        meets('accent glyph on its tint', c.accentGlyph, c.tintAccent, 3);
      });

      test('controls and boundaries reach 3:1', () {
        for (final bg in [c.bg, c.surface]) {
          meets('primary', c.primary, bg, 3);
          meets('border', c.border, bg, 3);
          meets('accent glyph', c.accentGlyph, bg, 3);
          meets('alert edge', c.alertEdge, bg, 3);
        }
      });

      test('text on glass holds 4.5:1 over the worst backdrop it can meet', () {
        // Large glass and reduced glass can sit over anything.
        for (final fill in [m.fillThick, m.fillReduced, m.fillThinOverPhoto]) {
          for (final backdrop in [white, black]) {
            meets('onGlass', m.onGlass, over(fill, backdrop), 4.5);
          }
        }
        // Small glass sits only over backdrops we control (ambient, map) in
        // dark, and over anything in light.
        final backdrops = name == 'light'
            ? [white, black]
            : [
                for (final field in m.ambientFields)
                  over(field.withValues(alpha: m.ambientFieldOpacity), c.bg),
                c.bg,
              ];
        for (final backdrop in backdrops) {
          meets(
            'onGlass on thin glass',
            m.onGlass,
            over(m.fillThin, backdrop),
            4.5,
          );
        }
      });
    });
  }

  test('the 68% rule: dark small glass over a white photo holds 4.5:1', () {
    const m = greenhouseDarkMaterials;
    expect(
      contrast(m.onGlass, over(m.fillThinOverPhoto, white)),
      greaterThan(4.5),
    );
    // And the plain 44% fill would not, which is why the rule exists.
    expect(contrast(m.onGlass, over(m.fillThin, white)), lessThan(4.5));
  });

  test('both themes define every role', () {
    // A missing role would not compile; this guards accidental duplicates
    // that make light and dark identical.
    expect(greenhouseLightColors.bg, isNot(greenhouseDarkColors.bg));
    expect(greenhouseLightColors.copyWith(), isA<AppColors>());
    expect(
      greenhouseDarkMaterials.lerp(greenhouseLightMaterials, 1),
      isA<AppMaterials>(),
    );
  });
}
