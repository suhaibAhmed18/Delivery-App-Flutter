import 'package:flutter/widgets.dart';

/// How glass is drawn. Every glass element has the same geometry in all three,
/// so switching never moves anything.
enum GlassMode {
  /// Blurs what is behind: the customer app's default.
  full,

  /// A near-opaque tint with the same edge and shadow, no blur: the courier
  /// app's default and the fallback for weak GPUs.
  reduced,

  /// An opaque surface with a hairline: the merchant app's default, and what
  /// everyone gets when the system asks for higher contrast.
  solid,
}

/// Sets the glass mode for everything below it.
class GlassScope extends InheritedWidget {
  const new({required this.mode, required super.child, super.key});

  final GlassMode mode;

  /// The mode to draw with: the nearest scope's choice (full if none), forced
  /// to [GlassMode.solid] when the system asks for higher contrast.
  static GlassMode of(BuildContext context) {
    final chosen =
        context.dependOnInheritedWidgetOfExactType<GlassScope>()?.mode ??
        GlassMode.full;
    return MediaQuery.highContrastOf(context) ? GlassMode.solid : chosen;
  }

  @override
  bool updateShouldNotify(GlassScope oldWidget) => mode != oldWidget.mode;
}

/// Wraps screens with a map. Glass over a map is tinted, never blurred: the
/// map moves, and a blur above it would be redrawn on every frame. Full glass
/// becomes reduced; reduced and solid stay as they are.
class MapGlassScope extends StatelessWidget {
  const new({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final mode = GlassScope.of(context);
    return GlassScope(
      mode: mode == GlassMode.full ? GlassMode.reduced : mode,
      child: child,
    );
  }
}
