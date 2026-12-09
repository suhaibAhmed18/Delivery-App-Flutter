import 'package:design_system/src/components/money.dart';
import 'package:design_system/src/components/pressable.dart';
import 'package:design_system/src/glass/glass_surface.dart';
import 'package:design_system/src/theme/app_colors.dart';
import 'package:design_system/src/tokens/tokens.g.dart';
import 'package:material_ui/material_ui.dart';

const _buttonRadius = BorderRadius.all(Radius.circular(AppRadius.md));

/// The filled primary look: a green gradient with a green shadow in light, a
/// flat mint in dark, and a 1 px top light in both.
class PrimaryFill extends StatelessWidget {
  const new({
    required this.child,
    this.borderRadius = _buttonRadius,
    super.key,
  });

  final Widget child;
  final BorderRadius borderRadius;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final light = Theme.of(context).brightness == Brightness.light;
    final shape = RoundedSuperellipseBorder(borderRadius: borderRadius);
    return DecoratedBox(
      decoration: ShapeDecoration(
        shape: shape,
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [c.primaryFillTop, c.primaryFillBottom],
        ),
        shadows: [
          BoxShadow(
            color: c.primary.withValues(alpha: light ? 0.7 : 0.45),
            offset: const Offset(0, 12),
            blurRadius: 24,
            spreadRadius: -12,
          ),
        ],
      ),
      child: CustomPaint(
        foregroundPainter: TopLightPainter(
          shape: shape,
          color: Colors.white.withValues(alpha: light ? 0.28 : 0.33),
        ),
        child: child,
      ),
    );
  }
}

enum AppButtonKind {
  /// The one filled action on a screen.
  primary,

  /// A secondary action beside a primary one.
  ghost,
}

/// A full-width action. [trailing] holds a figure such as the total, set at
/// the far end in tabular figures.
class AppButton extends StatelessWidget {
  const new({
    required this.label,
    required this.onPressed,
    this.trailing,
    this.kind = AppButtonKind.primary,
    super.key,
  });

  final String label;
  final VoidCallback? onPressed;
  final Widget? trailing;
  final AppButtonKind kind;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final primary = kind == AppButtonKind.primary;
    final fg = primary
        ? c.onPrimary
        : DefaultTextStyle.of(context).style.color ?? c.text;
    final style = AppText.button.copyWith(color: fg);
    final content = ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 52),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
        child: Row(
          mainAxisAlignment: trailing == null
              ? MainAxisAlignment.center
              : MainAxisAlignment.spaceBetween,
          children: [
            Flexible(
              child: Text(label, style: style, textAlign: TextAlign.center),
            ),
            if (trailing case final trailing?) ...[
              const SizedBox(width: AppSpace.s12),
              DefaultTextStyle.merge(style: style, child: trailing),
            ],
          ],
        ),
      ),
    );
    return Opacity(
      opacity: onPressed == null ? 0.4 : 1,
      child: Pressable(
        onPressed: onPressed,
        child: primary
            ? PrimaryFill(child: content)
            : DecoratedBox(
                decoration: ShapeDecoration(
                  shape: RoundedSuperellipseBorder(
                    borderRadius: _buttonRadius,
                    side: BorderSide(color: fg.withValues(alpha: 0.36)),
                  ),
                ),
                child: content,
              ),
      ),
    );
  }
}

/// A round glass button for the floating layer: back, search, favourite and
/// map controls. Set [overPhoto] when it sits over a merchant photo.
class GlassIconButton extends StatelessWidget {
  const new({
    required this.icon,
    required this.semanticLabel,
    required this.onPressed,
    this.overPhoto = false,
    super.key,
  });

  final IconData icon;
  final String semanticLabel;
  final VoidCallback? onPressed;
  final bool overPhoto;

  static const _radius = BorderRadius.all(Radius.circular(22));

  @override
  Widget build(BuildContext context) {
    return Pressable(
      onPressed: onPressed,
      semanticLabel: semanticLabel,
      borderRadius: _radius,
      child: SizedBox.square(
        dimension: 44,
        child: GlassSurface(
          borderRadius: _radius,
          overPhoto: overPhoto,
          child: Center(child: Icon(icon, size: 20)),
        ),
      ),
    );
  }
}

/// The cart's floating bar: item count and the running total. It gives a
/// small bump when the total changes, except under reduced motion.
class CartBar extends StatefulWidget {
  const new({
    required this.label,
    required this.totalCents,
    required this.onPressed,
    super.key,
  });

  /// For example "View cart · 4 items", localised by the app.
  final String label;
  final int totalCents;
  final VoidCallback onPressed;

  @override
  State<CartBar> createState() => _CartBarState();
}

class _CartBarState extends State<CartBar> with SingleTickerProviderStateMixin {
  static const _radius = BorderRadius.all(Radius.circular(18));

  late final AnimationController _bump = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 360),
  );
  late final Animation<double> _scale = TweenSequence<double>([
    TweenSequenceItem(tween: Tween(begin: 1, end: 1.045), weight: 40),
    TweenSequenceItem(tween: Tween(begin: 1.045, end: 1), weight: 60),
  ]).animate(CurvedAnimation(parent: _bump, curve: Curves.easeOut));

  @override
  void didUpdateWidget(CartBar old) {
    super.didUpdateWidget(old);
    final still =
        MediaQuery.reduceMotionOf(context) ||
        MediaQuery.disableAnimationsOf(context);
    if (old.totalCents != widget.totalCents && !still) {
      _bump.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _bump.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final style = AppText.button.copyWith(
      color: AppColors.of(context).onPrimary,
    );
    return Pressable(
      onPressed: widget.onPressed,
      borderRadius: _radius,
      child: ScaleTransition(
        scale: _scale,
        child: PrimaryFill(
          borderRadius: _radius,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
            child: Row(
              children: [
                Expanded(child: Text(widget.label, style: style)),
                const SizedBox(width: AppSpace.s12),
                MoneyText(widget.totalCents, style: style),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
