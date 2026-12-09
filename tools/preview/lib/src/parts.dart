import 'package:design_system/design_system.dart';
import 'package:flutter/rendering.dart';
import 'package:material_ui/material_ui.dart';

/// Reports its child's size after layout, so a screen can pad its scrolling
/// content to clear the glass bars floating over it at any text size.
class MeasureSize extends SingleChildRenderObjectWidget {
  const new({required this.onChange, super.child, super.key});

  final ValueChanged<Size> onChange;

  @override
  RenderMeasureSize createRenderObject(BuildContext context) =>
      RenderMeasureSize(onChange);

  @override
  void updateRenderObject(
    BuildContext context,
    RenderMeasureSize renderObject,
  ) {
    renderObject.onChange = onChange;
  }
}

class RenderMeasureSize extends RenderProxyBox {
  new(this.onChange);

  ValueChanged<Size> onChange;
  Size? _reported;

  @override
  void performLayout() {
    super.performLayout();
    final measured = size;
    if (measured == _reported) return;
    _reported = measured;
    WidgetsBinding.instance.addPostFrameCallback((_) => onChange(measured));
  }
}

/// The floating row at the top of a screen: round buttons either side of a
/// title pill.
class TopBar extends StatelessWidget {
  const new({
    required this.leading,
    this.title,
    this.trailing = const [],
    this.overPhoto = false,
    super.key,
  });

  final Widget leading;
  final String? title;
  final List<Widget> trailing;
  final bool overPhoto;

  @override
  Widget build(BuildContext context) {
    final label = title;
    return Row(
      children: [
        leading,
        const SizedBox(width: AppSpace.s8),
        Expanded(
          child: label == null
              ? const SizedBox()
              : Center(child: GlassPill(label, overPhoto: overPhoto)),
        ),
        const SizedBox(width: AppSpace.s8),
        if (trailing.isEmpty) const SizedBox(width: AppSize.minTarget),
        for (final (i, button) in trailing.indexed) ...[
          if (i > 0) const SizedBox(width: AppSpace.s4),
          button,
        ],
      ],
    );
  }
}

/// A gradient into the background at the top or bottom edge, so content
/// passing under the floating bars does not end in a hard line.
class EdgeFade extends StatelessWidget {
  const new({required this.atTop, required this.height, super.key});

  final bool atTop;
  final double height;

  @override
  Widget build(BuildContext context) {
    final bg = AppColors.of(context).bg;
    final light = Theme.of(context).brightness == Brightness.light;
    return IgnorePointer(
      child: SizedBox(
        height: height,
        child: DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: atTop ? Alignment.topCenter : Alignment.bottomCenter,
              end: atTop ? Alignment.bottomCenter : Alignment.topCenter,
              colors: atTop
                  ? [bg, bg.withValues(alpha: 0.7), bg.withValues(alpha: 0)]
                  : [
                      bg.withValues(alpha: light ? 0.92 : 0.88),
                      bg.withValues(alpha: 0),
                    ],
              stops: atTop ? const [0, 0.55, 1] : null,
            ),
          ),
        ),
      ),
    );
  }
}

/// A section title with a "See all" link.
class SectionHeader extends StatelessWidget {
  const new(this.title, {required this.onSeeAll, super.key});

  final String title;
  final VoidCallback onSeeAll;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: AppSpace.s12),
      child: Row(
        children: [
          Expanded(
            child: Semantics(
              header: true,
              child: Text(title, style: AppText.title3.copyWith(color: c.text)),
            ),
          ),
          Pressable(
            onPressed: onSeeAll,
            semanticLabel: 'See all $title',
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4),
              child: Text(
                'See all',
                style: AppText.label.copyWith(color: c.primary),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// A small uppercase heading inside a sheet.
class SheetLabel extends StatelessWidget {
  const new(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) {
    final color = DefaultTextStyle.of(context).style.color;
    return Semantics(
      header: true,
      child: Text(
        text.toUpperCase(),
        style: AppText.caption.copyWith(
          fontWeight: FontWeight.w800,
          letterSpacing: 0.84,
          color: color?.withValues(alpha: 0.78),
        ),
      ),
    );
  }
}

/// A round outlined button for use inside a glass sheet, where another glass
/// layer is not allowed.
class SheetRoundButton extends StatelessWidget {
  const new({
    required this.icon,
    required this.semanticLabel,
    required this.onPressed,
    super.key,
  });

  final IconData icon;
  final String semanticLabel;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final fg =
        DefaultTextStyle.of(context).style.color ?? AppColors.of(context).text;
    return Pressable(
      onPressed: onPressed,
      semanticLabel: semanticLabel,
      borderRadius: const BorderRadius.all(Radius.circular(22)),
      child: Container(
        width: 44,
        height: 44,
        decoration: ShapeDecoration(
          color: fg.withValues(alpha: 0.1),
          shape: CircleBorder(
            side: BorderSide(color: fg.withValues(alpha: 0.34)),
          ),
        ),
        child: Icon(icon, size: 20, color: fg),
      ),
    );
  }
}

/// The screen's text scale as a factor of 1.
double textScaleOf(BuildContext context) =>
    MediaQuery.textScalerOf(context).scale(100) / 100;
