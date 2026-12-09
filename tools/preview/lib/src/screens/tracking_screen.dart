import 'package:design_preview/src/parts.dart';
import 'package:design_system/design_system.dart';
import 'package:material_ui/material_ui.dart';

/// Live tracking: glass controls and the arrival sheet over the map. Glass
/// over a map is tinted rather than blurred, which [MapGlassScope] enforces.
class TrackingScreen extends StatelessWidget {
  const new({required this.onBack, super.key});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final pad = MediaQuery.paddingOf(context);
    return MapGlassScope(
      child: Stack(
        children: [
          const Positioned.fill(child: RepaintBoundary(child: _Map())),
          Positioned(
            top: pad.top + 8,
            left: 14,
            right: 14,
            child: TopBar(
              leading: GlassIconButton(
                icon: AppIcons.back,
                semanticLabel: 'Back',
                onPressed: onBack,
              ),
              title: 'Greenhouse Market · #2841',
              trailing: [
                GlassIconButton(
                  icon: AppIcons.orders,
                  semanticLabel: 'Order details',
                  onPressed: () {},
                ),
              ],
            ),
          ),
          Positioned(
            left: 8,
            right: 8,
            bottom: pad.bottom + 8,
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxHeight:
                    MediaQuery.sizeOf(context).height -
                    pad.top -
                    pad.bottom -
                    80,
              ),
              child: const GlassSheet(
                child: Flexible(
                  child: SingleChildScrollView(child: _ArrivalDetails()),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ArrivalDetails extends StatelessWidget {
  const new();

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final fg = DefaultTextStyle.of(context).style.color ?? c.text;
    final soft = AppText.caption.copyWith(
      color: fg.withValues(alpha: 0.82),
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Sam is on the way with your groceries', style: soft),
        Semantics(
          label: 'Arriving between 6:12 and 6:20 pm',
          excludeSemantics: true,
          child: const Text('6:12 to 6:20', style: AppText.eta),
        ),
        Text('Latest arrival by 6:30 pm', style: soft),
        const SizedBox(height: 14),
        Semantics(
          label: 'Step 4 of 5, on the way',
          excludeSemantics: true,
          child: Row(
            children: [
              for (var i = 0; i < 5; i++) ...[
                if (i > 0) const SizedBox(width: 4),
                Expanded(
                  child: Container(
                    height: 5,
                    decoration: ShapeDecoration(
                      shape: const StadiumBorder(),
                      color: switch (i) {
                        < 3 => fg,
                        3 => c.alertEdge,
                        _ => fg.withValues(alpha: 0.22),
                      },
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            SizedBox.square(
              dimension: 44,
              child: PrimaryFill(
                borderRadius: const BorderRadius.all(Radius.circular(22)),
                child: Center(
                  child: Text(
                    'S',
                    style: AppText.button.copyWith(color: c.onPrimary),
                  ),
                ),
              ),
            ),
            const SizedBox(width: AppSpace.s12),
            Expanded(
              child: MergeSemantics(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Sam',
                      style: AppText.callout.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    Semantics(
                      label: 'Grey Civic, rated 4.9',
                      excludeSemantics: true,
                      child: Row(
                        children: [
                          Flexible(child: Text('Grey Civic · ', style: soft)),
                          Icon(
                            AppIcons.rating,
                            size: 12,
                            color: fg.withValues(alpha: 0.82),
                          ),
                          Text(' 4.9', style: soft),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            SheetRoundButton(
              icon: AppIcons.chat,
              semanticLabel: 'Chat with Sam',
              onPressed: () {},
            ),
            const SizedBox(width: AppSpace.s4),
            SheetRoundButton(
              icon: AppIcons.call,
              semanticLabel: 'Call Sam',
              onPressed: () {},
            ),
          ],
        ),
      ],
    );
  }
}

/// A drawn stand-in for the map: streets, a park, the river, the route from
/// the store, the courier and the drop-off pin.
class _Map extends StatefulWidget {
  const new();

  @override
  State<_Map> createState() => _MapState();
}

class _MapState extends State<_Map> with SingleTickerProviderStateMixin {
  late final AnimationController _pulse = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1800),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final still =
        MediaQuery.reduceMotionOf(context) ||
        MediaQuery.disableAnimationsOf(context);
    if (still) {
      _pulse.stop();
    } else if (!_pulse.isAnimating) {
      _pulse.repeat();
    }
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: CustomPaint(
        painter: _MapPainter(
          colors: AppColors.of(context),
          light: Theme.of(context).brightness == Brightness.light,
          pulse: _pulse,
        ),
        child: const SizedBox.expand(),
      ),
    );
  }
}

class _MapPainter extends CustomPainter {
  new({required this.colors, required this.light, required this.pulse})
    : super(repaint: pulse);

  final AppColors colors;
  final bool light;
  final Animation<double> pulse;

  @override
  void paint(Canvas canvas, Size size) {
    final c = colors;
    Color mix(Color a, double amount) => Color.lerp(c.bg, a, amount)!;
    final land = light ? const Color(0xFFE3EADD) : mix(c.primary, 0.07);
    final park = light ? const Color(0xFFC9E6CF) : mix(c.primary, 0.2);
    final water = light
        ? const Color(0xFFB7DAF4)
        : mix(const Color(0xFF5AA9FF), 0.26);
    final road = light ? const Color(0xFFFFFFFF) : mix(c.text, 0.13);

    canvas.drawRect(Offset.zero & size, Paint()..color = land);

    // The drawing is 320 by 700, scaled to cover the screen.
    const art = Size(320, 700);
    final scale = size.width / art.width > size.height / art.height
        ? size.width / art.width
        : size.height / art.height;
    canvas
      ..save()
      ..translate(
        (size.width - art.width * scale) / 2,
        (size.height - art.height * scale) / 2,
      )
      ..scale(scale)
      ..drawPath(
        Path()
          ..moveTo(-20, 420)
          ..cubicTo(60, 380, 90, 470, 170, 440)
          ..cubicTo(250, 410, 300, 380, 340, 430)
          ..lineTo(340, 560)
          ..cubicTo(280, 520, 230, 590, 150, 570)
          ..cubicTo(70, 550, 40, 520, -20, 560)
          ..close(),
        Paint()..color = park,
      )
      ..drawPath(
        Path()
          ..moveTo(210, -10)
          ..cubicTo(250, 120, 170, 190, 250, 300)
          ..cubicTo(330, 410, 330, 420, 300, 560),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 30
          ..color = water,
      );

    Paint roadPaint(double width) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = width
      ..color = road;
    final major = roadPaint(9);
    final minor = roadPaint(4);
    for (final y in const [90.0, 190.0, 300.0, 400.0]) {
      canvas.drawLine(Offset(-10, y), Offset(330, y), major);
    }
    for (final x in const [60.0, 140.0, 250.0]) {
      canvas.drawLine(Offset(x, -10), Offset(x, 710), major);
    }
    for (final y in const [140.0, 245.0, 350.0]) {
      canvas.drawLine(Offset(-10, y), Offset(330, y), minor);
    }
    for (final x in const [100.0, 195.0, 290.0]) {
      canvas.drawLine(Offset(x, -10), Offset(x, 420), minor);
    }
    canvas.drawLine(
      const Offset(-10, 20),
      const Offset(330, 160),
      roadPaint(6),
    );

    final route = Path()
      ..moveTo(60, 90)
      ..lineTo(60, 190)
      ..lineTo(250, 190)
      ..lineTo(250, 300)
      ..lineTo(140, 300)
      ..lineTo(140, 400);
    Paint routePaint(double width, double alpha) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..strokeWidth = width
      ..color = c.primary.withValues(alpha: alpha);
    canvas
      ..drawPath(route, routePaint(13, 0.22))
      ..drawPath(route, routePaint(5, 1))
      // The store.
      ..drawCircle(const Offset(60, 90), 8, Paint()..color = c.bg)
      ..drawCircle(
        const Offset(60, 90),
        8,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 4
          ..color = c.primary,
      );

    // The courier, with a ring that pulses out from it.
    const courier = Offset(200, 300);
    final t = pulse.value;
    if (pulse.isAnimating) {
      canvas.drawCircle(
        courier,
        9 * (1 + 2.6 * t),
        Paint()..color = c.accent.withValues(alpha: 0.7 * (1 - t)),
      );
    }
    canvas
      ..drawCircle(courier, 10.5, Paint()..color = c.bg)
      ..drawCircle(courier, 9, Paint()..color = c.accent)
      // The drop-off pin.
      ..drawPath(
        Path()
          ..moveTo(140, 372)
          ..cubicTo(130, 372, 123, 380, 123, 388)
          ..cubicTo(123, 400, 140, 413, 140, 413)
          ..cubicTo(140, 413, 157, 400, 157, 388)
          ..cubicTo(157, 380, 150, 372, 140, 372)
          ..close(),
        Paint()..color = c.text,
      )
      ..drawCircle(const Offset(140, 388), 5.5, Paint()..color = c.bg)
      ..restore();
  }

  @override
  bool shouldRepaint(_MapPainter old) =>
      old.colors != colors || old.light != light || old.pulse != pulse;
}
