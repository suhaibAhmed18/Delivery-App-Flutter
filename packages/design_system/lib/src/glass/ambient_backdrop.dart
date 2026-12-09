import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:design_system/src/glass/glass_scope.dart';
import 'package:design_system/src/theme/app_colors.dart';
import 'package:design_system/src/theme/app_materials.dart';
import 'package:material_ui/material_ui.dart';

/// The soft colour fields and grain that give glass something to show on
/// screens without a photo or a map. Glass over a flat colour reads as a grey
/// card. Static by design: a moving backdrop would re-blur every glass surface
/// on every frame. Plain [AppColors.bg] in solid glass mode. Fills the space
/// it is given, whatever the size of [child].
class AmbientBackdrop extends StatefulWidget {
  const new({this.child, super.key});

  final Widget? child;

  @override
  State<AmbientBackdrop> createState() => _AmbientBackdropState();
}

class _AmbientBackdropState extends State<AmbientBackdrop> {
  ui.Image? _grain;

  @override
  void initState() {
    super.initState();
    unawaited(
      _grainImage.then((image) {
        if (mounted) setState(() => _grain = image);
      }, onError: (Object _) {}),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (GlassScope.of(context) == GlassMode.solid) {
      return ColoredBox(
        color: AppColors.of(context).bg,
        child: SizedBox.expand(child: widget.child),
      );
    }
    final m = AppMaterials.of(context);
    return CustomPaint(
      painter: _AmbientPainter(
        base: m.ambientBase,
        fields: m.ambientFields,
        fieldOpacity: m.ambientFieldOpacity,
        grain: _grain,
        grainOpacity: m.grain,
      ),
      child: SizedBox.expand(child: widget.child),
    );
  }
}

/// A tile of soft, neutral noise, made once per process. Values cluster around
/// mid-grey, like film grain, so the overlay never reads as speckle.
final Future<ui.Image> _grainImage = () {
  const size = 128;
  final random = math.Random(7);
  final pixels = Uint8List(size * size * 4);
  for (var i = 0; i < pixels.length; i += 4) {
    final spread =
        (random.nextDouble() + random.nextDouble() + random.nextDouble()) / 3 -
        0.5;
    final v = (128 + spread * 128).round();
    pixels
      ..[i] = v
      ..[i + 1] = v
      ..[i + 2] = v
      ..[i + 3] = 255;
  }
  final done = Completer<ui.Image>();
  ui.decodeImageFromPixels(
    pixels,
    size,
    size,
    ui.PixelFormat.rgba8888,
    done.complete,
  );
  return done.future;
}();

class _AmbientPainter extends CustomPainter {
  const new({
    required this.base,
    required this.fields,
    required this.fieldOpacity,
    required this.grain,
    required this.grainOpacity,
  });

  final List<Color> base;
  final List<Color> fields;
  final double fieldOpacity;
  final ui.Image? grain;
  final double grainOpacity;

  /// Field centres and radii as fractions of the width: top left, right
  /// third, bottom centre, as in the approved mock-ups.
  static const _placement = [
    (Alignment(-0.68, -0.86), 0.62),
    (Alignment(0.86, -0.32), 0.5),
    (Alignment(0.08, 0.98), 0.68),
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    // The colour fields are larger than the box; keep them inside it.
    canvas
      ..save()
      ..clipRect(rect)
      ..drawRect(
        rect,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: base,
            stops: const [0, 0.55, 1],
          ).createShader(rect),
      );
    for (var i = 0; i < fields.length && i < _placement.length; i++) {
      final (align, radiusFraction) = _placement[i];
      final center = align.withinRect(rect);
      final radius = size.width * radiusFraction;
      final color = fields[i];
      canvas.drawCircle(
        center,
        radius,
        Paint()
          ..shader = RadialGradient(
            colors: [
              color.withValues(alpha: fieldOpacity),
              color.withValues(alpha: fieldOpacity * 0.45),
              color.withValues(alpha: 0),
            ],
            stops: const [0, 0.5, 1],
          ).createShader(Rect.fromCircle(center: center, radius: radius)),
      );
    }
    final noise = grain;
    if (noise != null && grainOpacity > 0) {
      canvas.drawRect(
        rect,
        Paint()
          ..blendMode = BlendMode.overlay
          ..color = Color.fromRGBO(255, 255, 255, grainOpacity)
          ..shader = ImageShader(
            noise,
            TileMode.repeated,
            TileMode.repeated,
            // Half-size noise pixels keep the grain fine on dense screens.
            Float64List.fromList(const [
              0.5, 0, 0, 0, //
              0, 0.5, 0, 0, //
              0, 0, 1, 0, //
              0, 0, 0, 1, //
            ]),
          ),
      );
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_AmbientPainter old) =>
      old.base != base ||
      old.fields != fields ||
      old.fieldOpacity != fieldOpacity ||
      old.grain != grain ||
      old.grainOpacity != grainOpacity;
}
