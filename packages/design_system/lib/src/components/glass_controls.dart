import 'package:design_system/src/components/pressable.dart';
import 'package:design_system/src/glass/glass_surface.dart';
import 'package:design_system/src/theme/app_colors.dart';
import 'package:design_system/src/theme/app_icons.dart';
import 'package:design_system/src/tokens/tokens.g.dart';
import 'package:material_ui/material_ui.dart';

const _pill = BorderRadius.all(Radius.circular(AppRadius.pill));

/// A screen title floating over content.
class GlassPill extends StatelessWidget {
  const new(this.label, {this.overPhoto = false, super.key});

  final String label;
  final bool overPhoto;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      header: true,
      child: GlassSurface(
        overPhoto: overPhoto,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Text(
          label,
          style: AppText.label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
      ),
    );
  }
}

/// The search entry on home: opens search, it is not itself a text field.
class GlassSearchButton extends StatelessWidget {
  const new({required this.label, required this.onPressed, super.key});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Pressable(
      onPressed: onPressed,
      borderRadius: _pill,
      child: GlassSurface(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          children: [
            const Icon(AppIcons.search, size: 20),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                label,
                style: AppText.callout,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Two or three exclusive choices on glass, such as Delivery and Pick-up.
/// Hugs its labels; when space runs short, as at large text sizes, each
/// option takes an equal share and its label wraps rather than truncating.
class GlassSegmentedSwitch<T> extends StatelessWidget {
  const new({
    required this.options,
    required this.selected,
    required this.onChanged,
    super.key,
  });

  final List<(T, String)> options;
  final T selected;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    final fg = glassForeground(context);
    final bg = AppColors.of(context).bg;
    Widget option(T value, String label) => Pressable(
      selected: value == selected,
      haptic: PressHaptic.selection,
      borderRadius: _pill,
      onPressed: () => onChanged(value),
      child: Padding(
        padding: const EdgeInsets.all(3),
        child: AnimatedContainer(
          duration: AppMotion.quick,
          curve: const Cubic(0.2, 0, 0, 1),
          constraints: const BoxConstraints(minHeight: 42),
          padding: const EdgeInsets.symmetric(horizontal: 16),
          decoration: ShapeDecoration(
            shape: const StadiumBorder(),
            color: value == selected ? fg : fg.withValues(alpha: 0),
          ),
          child: Align(
            widthFactor: 1,
            heightFactor: 1,
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: AppText.label.copyWith(color: value == selected ? bg : fg),
            ),
          ),
        ),
      ),
    );
    return LayoutBuilder(
      builder: (context, box) => GlassSurface(
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final (value, label) in options)
              if (box.hasBoundedWidth)
                Flexible(child: option(value, label))
              else
                option(value, label),
          ],
        ),
      ),
    );
  }
}

/// A scrolling row of exclusive filter chips. Glass chips float over imagery
/// or a scrolling grid; solid chips sit inside content such as a menu.
///
/// With [wrap] the chips run onto more lines instead of scrolling, so every
/// choice stays in view at any width and text size: for settings, where a
/// hidden choice would go unnoticed.
class AppChoiceChips<T> extends StatelessWidget {
  const new({
    required this.options,
    required this.selected,
    required this.onChanged,
    this.glass = false,
    this.wrap = false,
    this.padding = EdgeInsets.zero,
    super.key,
  });

  final List<(T, String)> options;
  final T selected;
  final ValueChanged<T> onChanged;
  final bool glass;
  final bool wrap;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final fg = glass ? glassForeground(context) : c.text;
    const inner = EdgeInsets.symmetric(horizontal: 14, vertical: 10);
    Widget chip(T value, String label) => Pressable(
      selected: value == selected,
      haptic: PressHaptic.selection,
      borderRadius: _pill,
      onPressed: () => onChanged(value),
      child: value != selected && glass
          ? GlassSurface(
              padding: inner,
              child: Text(label, style: AppText.label),
            )
          : DecoratedBox(
              decoration: ShapeDecoration(
                color: value == selected ? fg : null,
                shape: StadiumBorder(
                  side: value == selected
                      ? BorderSide.none
                      : BorderSide(color: c.border.withValues(alpha: 0.45)),
                ),
              ),
              child: Padding(
                padding: inner,
                child: Text(
                  label,
                  style: AppText.label.copyWith(
                    color: value == selected ? c.bg : fg,
                  ),
                ),
              ),
            ),
    );
    if (wrap) {
      return Padding(
        padding: padding,
        child: Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [for (final (value, label) in options) chip(value, label)],
        ),
      );
    }
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      clipBehavior: Clip.none,
      padding: padding,
      child: Row(
        children: [
          for (final (value, label) in options)
            Padding(
              padding: const EdgeInsets.only(right: 6),
              child: chip(value, label),
            ),
        ],
      ),
    );
  }
}

/// One destination in [GlassTabBar].
class GlassTab {
  const new({required this.icon, required this.label});

  final IconData icon;
  final String label;
}

/// The floating tab bar: navigation only, five tabs or fewer. Like the system
/// tab bars, its labels stop growing at 135% text so they stay whole; each
/// tab's full name is always read out.
class GlassTabBar extends StatelessWidget {
  const new({
    required this.tabs,
    required this.currentIndex,
    required this.onSelected,
    super.key,
  });

  final List<GlassTab> tabs;
  final int currentIndex;
  final ValueChanged<int> onSelected;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final fg = glassForeground(context);
    final light = Theme.of(context).brightness == Brightness.light;
    final bar = GlassSurface(
      // Light glass needs the frostier fill to hold its shape on pale screens.
      thickness: light ? GlassThickness.thick : GlassThickness.thin,
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      child: Row(
        children: [
          for (final (i, tab) in tabs.indexed)
            Expanded(
              child: Pressable(
                selected: i == currentIndex,
                haptic: PressHaptic.selection,
                borderRadius: _pill,
                onPressed: () => onSelected(i),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        tab.icon,
                        size: AppSize.icon,
                        color: i == currentIndex
                            ? c.primary
                            : fg.withValues(alpha: 0.72),
                      ),
                      const SizedBox(height: 2),
                      // The label stays in the glass ink: green text on light
                      // glass over dark content would fall under 4.5:1.
                      Text(
                        tab.label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppText.caption.copyWith(
                          fontWeight: i == currentIndex
                              ? FontWeight.w800
                              : FontWeight.w600,
                          color: i == currentIndex
                              ? fg
                              : fg.withValues(alpha: 0.72),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
    return MediaQuery.withClampedTextScaling(maxScaleFactor: 1.35, child: bar);
  }
}

/// A large glass sheet with a grab handle, for item details and the live
/// order. Its buttons and figures inside stay solid.
class GlassSheet extends StatelessWidget {
  const new({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final fg = glassForeground(context);
    return GlassSurface(
      thickness: GlassThickness.thick,
      borderRadius: const BorderRadius.all(Radius.circular(AppRadius.sheet)),
      padding: const EdgeInsets.fromLTRB(18, 10, 18, 18),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 38,
              height: 4,
              decoration: ShapeDecoration(
                shape: const StadiumBorder(),
                color: fg.withValues(alpha: 0.35),
              ),
            ),
          ),
          const SizedBox(height: AppSpace.s12),
          child,
        ],
      ),
    );
  }
}
