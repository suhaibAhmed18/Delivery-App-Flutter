import 'dart:async';

import 'package:design_system/src/theme/app_colors.dart';
import 'package:design_system/src/tokens/tokens.g.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// The haptic a press gives, matched to its meaning.
enum PressHaptic {
  none,

  /// Steppers, toggles and option pickers.
  selection,

  /// Add to cart.
  light,
}

/// Everything tappable in the design system: a press that scales down a
/// little (no ripple), a visible focus ring for keyboard and switch users, a
/// target of at least 48 by 48, and one button node for screen readers.
class Pressable extends StatefulWidget {
  const new({
    required this.onPressed,
    required this.child,
    this.semanticLabel,
    this.selected,
    this.borderRadius = const BorderRadius.all(Radius.circular(AppRadius.md)),
    this.haptic = PressHaptic.none,
    this.minSize = const Size.square(AppSize.minTarget),
    this.expand = false,
    super.key,
  });

  /// Null disables the control.
  final VoidCallback? onPressed;
  final Widget child;

  /// Replaces the text read out for the child; required for icon-only
  /// controls.
  final String? semanticLabel;

  /// For choices in a group: whether this one is chosen.
  final bool? selected;

  /// Shape of the focus ring.
  final BorderRadius borderRadius;
  final PressHaptic haptic;
  final Size minSize;

  /// Fill the space given (tiles in an equal-height row) instead of centring
  /// a smaller child inside the minimum target.
  final bool expand;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _pressed = false;
  bool _focused = false;

  bool get _enabled => widget.onPressed != null;

  void _activate() {
    if (!_enabled) return;
    switch (widget.haptic) {
      case PressHaptic.selection:
        unawaited(HapticFeedback.selectionClick());
      case PressHaptic.light:
        unawaited(HapticFeedback.lightImpact());
      case PressHaptic.none:
        break;
    }
    widget.onPressed!();
  }

  void _setPressed(bool value) {
    if (_pressed != value && mounted) setState(() => _pressed = value);
  }

  @override
  Widget build(BuildContext context) {
    final still =
        MediaQuery.reduceMotionOf(context) ||
        MediaQuery.disableAnimationsOf(context);
    Widget body = AnimatedScale(
      scale: _pressed && !still ? AppMotion.pressScale : 1,
      duration: AppMotion.press,
      curve: const Cubic(0.2, 0, 0, 1),
      child: widget.child,
    );
    if (_focused) {
      body = DecoratedBox(
        position: DecorationPosition.foreground,
        decoration: ShapeDecoration(
          shape: RoundedSuperellipseBorder(
            borderRadius: widget.borderRadius,
            side: BorderSide(
              color: AppColors.of(context).text,
              width: 2,
              strokeAlign: BorderSide.strokeAlignOutside,
            ),
          ),
        ),
        child: body,
      );
    }

    // The label sits inside the focus detector, so excluding the child's own
    // text never hides the focus node from assistive technology.
    return MergeSemantics(
      child: FocusableActionDetector(
        enabled: _enabled,
        mouseCursor: _enabled
            ? SystemMouseCursors.click
            : SystemMouseCursors.basic,
        onShowFocusHighlight: (value) => setState(() => _focused = value),
        actions: {
          ActivateIntent: CallbackAction<ActivateIntent>(
            onInvoke: (_) => _activate(),
          ),
        },
        child: Semantics(
          button: true,
          enabled: _enabled,
          selected: widget.selected,
          label: widget.semanticLabel,
          excludeSemantics: widget.semanticLabel != null,
          onTap: _enabled ? _activate : null,
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            excludeFromSemantics: true,
            onTapDown: _enabled ? (_) => _setPressed(true) : null,
            onTapUp: _enabled ? (_) => _setPressed(false) : null,
            onTapCancel: _enabled ? () => _setPressed(false) : null,
            onTap: _enabled ? _activate : null,
            child: ConstrainedBox(
              constraints: BoxConstraints(
                minWidth: widget.minSize.width,
                minHeight: widget.minSize.height,
              ),
              child: widget.expand
                  ? body
                  : Align(widthFactor: 1, heightFactor: 1, child: body),
            ),
          ),
        ),
      ),
    );
  }
}
