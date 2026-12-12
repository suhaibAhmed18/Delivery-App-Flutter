import 'package:design_system/src/components/pressable.dart';
import 'package:design_system/src/theme/app_colors.dart';
import 'package:design_system/src/theme/app_materials.dart';
import 'package:design_system/src/tokens/tokens.g.dart';
import 'package:material_ui/material_ui.dart';

const _tileRadius = BorderRadius.all(Radius.circular(AppRadius.md));

/// One of the six service tiles on home, solid and softly tinted. [accent]
/// marks the lead service. A service that is not open yet has no
/// [onPressed] and shows a [badge], such as "Soon".
class ServiceTile extends StatelessWidget {
  const new({
    required this.icon,
    required this.label,
    required this.onPressed,
    this.accent = false,
    this.badge,
    this.semanticLabel,
    super.key,
  });

  final IconData icon;
  final String label;

  /// Null for a service that is not open yet.
  final VoidCallback? onPressed;
  final bool accent;

  /// A short word in the corner, such as "Soon".
  final String? badge;

  /// Read out in place of [label] and [badge], for example "Grocery, coming
  /// soon".
  final String? semanticLabel;

  /// Inner padding on every side.
  static const double padding = AppSpace.s12;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final light = Theme.of(context).brightness == Brightness.light;
    return Pressable(
      onPressed: onPressed,
      semanticLabel: semanticLabel,
      expand: true,
      child: Container(
        constraints: const BoxConstraints(minHeight: 76),
        padding: const EdgeInsets.all(padding),
        decoration: ShapeDecoration(
          shape: RoundedSuperellipseBorder(
            borderRadius: _tileRadius,
            side: light
                ? BorderSide.none
                : BorderSide(color: c.border.withValues(alpha: 0.26)),
          ),
          gradient: LinearGradient(
            begin: const Alignment(-0.34, -0.94),
            end: const Alignment(0.34, 0.94),
            colors: [if (accent) c.tintAccent else c.tintPrimary, c.surface],
            stops: [0, if (light) 0.75 else 1],
          ),
          shadows: AppMaterials.of(context).cardShadows,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  icon,
                  size: AppSize.icon,
                  color: onPressed == null
                      ? c.textMuted
                      : accent
                      ? c.accentGlyph
                      : c.primary,
                ),
                const Spacer(),
                if (badge case final badge?)
                  DecoratedBox(
                    decoration: ShapeDecoration(
                      shape: StadiumBorder(
                        side: BorderSide(
                          color: c.textMuted.withValues(alpha: 0.4),
                        ),
                      ),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 7,
                        vertical: 1,
                      ),
                      child: Text(
                        badge,
                        style: AppText.caption.copyWith(color: c.textMuted),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: AppSpace.s8),
            Text(label, style: AppText.label.copyWith(color: c.text)),
          ],
        ),
      ),
    );
  }
}

/// Service tiles in rows of up to [columns]. At large text sizes, or with
/// long words in another language, it drops to fewer columns so no label
/// breaks inside a word. Tiles in a row share one height.
class ServiceTileGrid extends StatelessWidget {
  const new({
    required this.tiles,
    this.columns = 3,
    this.spacing = AppSpace.s8,
    super.key,
  });

  final List<ServiceTile> tiles;
  final int columns;
  final double spacing;

  /// The most columns, up to [columns], in which the longest word of every
  /// label fits on one line.
  int _columnsFor(BuildContext context, double width) {
    final scaler = MediaQuery.textScalerOf(context);
    final direction = Directionality.maybeOf(context) ?? TextDirection.ltr;
    final style = DefaultTextStyle.of(context).style.merge(AppText.label);
    var longest = 0.0;
    for (final tile in tiles) {
      for (final word in tile.label.split(' ')) {
        final painter = TextPainter(
          text: TextSpan(text: word, style: style),
          textDirection: direction,
          textScaler: scaler,
        )..layout();
        if (painter.width > longest) longest = painter.width;
        painter.dispose();
      }
    }
    for (var n = columns; n > 1; n--) {
      final inner = (width - spacing * (n - 1)) / n - 2 * ServiceTile.padding;
      if (longest <= inner) return n;
    }
    return 1;
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, box) {
        final perRow = _columnsFor(context, box.maxWidth);
        return Column(
          children: [
            for (var start = 0; start < tiles.length; start += perRow)
              Padding(
                padding: EdgeInsets.only(top: start == 0 ? 0 : spacing),
                child: IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (var i = start; i < start + perRow; i++) ...[
                        if (i > start) SizedBox(width: spacing),
                        Expanded(
                          child: i < tiles.length ? tiles[i] : const SizedBox(),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}
