import 'package:design_system/src/glass/glass_scope.dart';
import 'package:design_system/src/theme/app_colors.dart';
import 'package:design_system/src/theme/app_materials.dart';
import 'package:design_system/src/tokens/tokens.g.dart';
import 'package:material_ui/material_ui.dart';

/// Small glass for controls; large glass for sheets and bars, which is
/// frostier and casts a deeper shadow.
enum GlassThickness { thin, thick }

/// The brand's frosted material, for the floating layer only: bars, pills,
/// round buttons, chips over imagery and sheets. Lists, prices, fees, legal
/// text and codes always sit on solid surfaces, and glass never sits on glass.
///
/// Put a [BackdropGroup] at the top of each screen so its glass shares one
/// backdrop capture.
class GlassSurface extends StatelessWidget {
  const new({
    required this.child,
    this.borderRadius = const BorderRadius.all(Radius.circular(AppRadius.pill)),
    this.thickness = GlassThickness.thin,
    this.overPhoto = false,
    this.padding = EdgeInsets.zero,
    super.key,
  });

  final Widget child;
  final BorderRadius borderRadius;
  final GlassThickness thickness;

  /// Whether this can sit over a merchant photo, which we do not control.
  /// Dark small glass then uses a heavier tint to keep text at 4.5:1.
  final bool overPhoto;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final mode = GlassScope.of(context);
    final c = AppColors.of(context);
    final m = AppMaterials.of(context);
    final thick = thickness == GlassThickness.thick;
    final shape = RoundedSuperellipseBorder(borderRadius: borderRadius);
    final shadows = thick ? m.shadowThick : m.shadowThin;

    if (mode == GlassMode.solid) {
      return DecoratedBox(
        decoration: ShapeDecoration(
          color: c.surface,
          shape: shape.copyWith(
            side: BorderSide(color: c.border.withValues(alpha: 0.55)),
          ),
          shadows: shadows,
        ),
        child: _Content(color: c.text, padding: padding, child: child),
      );
    }

    final fill = switch ((mode, thick, overPhoto)) {
      (GlassMode.reduced, _, _) => m.fillReduced,
      (_, true, _) => m.fillThick,
      (_, false, true) => m.fillThinOverPhoto,
      _ => m.fillThin,
    };
    final tinted = DecoratedBox(
      decoration: BoxDecoration(color: fill),
      child: _Content(color: m.onGlass, padding: padding, child: child),
    );
    final blur = thick ? m.blurThick : m.blurThin;
    final saturation = thick ? m.saturationThick : m.saturationThin;

    return CustomPaint(
      painter: _OuterShadowPainter(shape: shape, shadows: shadows),
      foregroundPainter: _EdgePainter(
        shape: shape,
        rim: m.rim,
        highlight: m.highlight,
        outline: m.outline,
      ),
      child: ClipRSuperellipse(
        borderRadius: borderRadius,
        child: mode == GlassMode.full
            ? BackdropFilter.grouped(
                filterConfig: ImageFilterConfig.compose(
                  outer: ImageFilterConfig(
                    ColorFilter.matrix(_saturate(saturation)),
                  ),
                  inner: ImageFilterConfig.blur(
                    sigmaX: blur,
                    sigmaY: blur,
                    bounded: true,
                  ),
                ),
                child: tinted,
              )
            : tinted,
      ),
    );
  }
}

class _Content extends StatelessWidget {
  const new({required this.color, required this.padding, required this.child});

  final Color color;
  final EdgeInsetsGeometry padding;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return DefaultTextStyle.merge(
      style: TextStyle(color: color),
      child: IconTheme.merge(
        data: IconThemeData(color: color),
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}

/// The CSS `saturate()` matrix (Filter Effects spec, Rec. 709 weights).
List<double> _saturate(double s) => [
  0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0, 0, //
  0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0, 0, //
  0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0, 0, //
  0, 0, 0, 1, 0, //
];

/// Paints shadows outside the shape only. A shadow painted under translucent
/// glass would show through it and darken the tint.
class _OuterShadowPainter extends CustomPainter {
  const new({required this.shape, required this.shadows});

  final ShapeBorder shape;
  final List<BoxShadow> shadows;

  @override
  void paint(Canvas canvas, Size size) {
    if (shadows.isEmpty) return;
    final bounds = Offset.zero & size;
    final outside = Path()
      ..fillType = PathFillType.evenOdd
      ..addRect(bounds.inflate(200))
      ..addPath(shape.getOuterPath(bounds), Offset.zero);
    canvas
      ..save()
      ..clipPath(outside);
    for (final shadow in shadows) {
      final rect = bounds.shift(shadow.offset).inflate(shadow.spreadRadius);
      canvas.drawPath(shape.getOuterPath(rect), shadow.toPaint());
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_OuterShadowPainter old) =>
      old.shape != shape || old.shadows != shadows;
}

/// The 1 px band of light along the inside of a shape's top edge.
class TopLightPainter extends CustomPainter {
  const new({required this.shape, required this.color});

  final ShapeBorder shape;
  final Color color;

  static void paintTopLight(Canvas canvas, Path edge, Color color) {
    final band = Path.combine(
      PathOperation.difference,
      edge,
      edge.shift(const Offset(0, 1)),
    );
    canvas.drawPath(band, Paint()..color = color);
  }

  @override
  void paint(Canvas canvas, Size size) =>
      paintTopLight(canvas, shape.getOuterPath(Offset.zero & size), color);

  @override
  bool shouldRepaint(TopLightPainter old) =>
      old.shape != shape || old.color != color;
}

/// The colour of text and icons on glass in the current mode.
Color glassForeground(BuildContext context) =>
    GlassScope.of(context) == GlassMode.solid
    ? AppColors.of(context).text
    : AppMaterials.of(context).onGlass;

/// The rim (a 1 px gradient just inside the edge, lit from the top left), the
/// top light, and in light theme a hairline just outside the edge.
class _EdgePainter extends CustomPainter {
  const new({
    required this.shape,
    required this.rim,
    required this.highlight,
    required this.outline,
  });

  final ShapeBorder shape;
  final List<Color> rim;
  final Color highlight;
  final Color outline;

  @override
  void paint(Canvas canvas, Size size) {
    final bounds = Offset.zero & size;
    final edge = shape.getOuterPath(bounds);

    if (outline.a > 0) {
      canvas.drawPath(
        shape.getOuterPath(bounds.inflate(0.5)),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1
          ..color = outline,
      );
    }

    TopLightPainter.paintTopLight(canvas, edge, highlight);
    canvas.drawPath(
      shape.getOuterPath(bounds.deflate(0.5)),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1
        // The CSS 150-degree rim: top left to bottom right.
        ..shader = LinearGradient(
          begin: const Alignment(-0.5, -0.87),
          end: const Alignment(0.5, 0.87),
          colors: rim,
          stops: const [0, 0.3, 0.62, 1],
        ).createShader(bounds),
    );
  }

  @override
  bool shouldRepaint(_EdgePainter old) =>
      old.shape != shape ||
      old.rim != rim ||
      old.highlight != highlight ||
      old.outline != outline;
}
