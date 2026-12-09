import 'package:design_system/src/components/buttons.dart';
import 'package:design_system/src/components/money.dart';
import 'package:design_system/src/components/pressable.dart';
import 'package:design_system/src/theme/app_colors.dart';
import 'package:design_system/src/theme/app_icons.dart';
import 'package:design_system/src/theme/app_materials.dart';
import 'package:design_system/src/tokens/tokens.g.dart';
import 'package:material_ui/material_ui.dart';

const _cardRadius = BorderRadius.all(Radius.circular(AppRadius.lg));
const _imageRadius = BorderRadius.all(Radius.circular(AppRadius.sm));

/// The product photo ratio: wider than tall, with a safe centre square.
const double productImageAspect = 1 / 0.86;

/// A product or dish photo. Without one, or while it fails to load, a tinted
/// field with the category glyph stands in, so a grid of mixed photos never
/// shows grey boxes. Decorative: the name is read out instead.
class ProductImage extends StatelessWidget {
  const new({
    this.image,
    this.placeholderIcon = AppIcons.grocery,
    this.borderRadius = _imageRadius,
    super.key,
  });

  final ImageProvider? image;
  final IconData placeholderIcon;
  final BorderRadius borderRadius;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final placeholder = Center(
      child: Icon(
        placeholderIcon,
        size: 28,
        color: c.primary.withValues(alpha: 0.55),
      ),
    );
    final picture = image;
    return ExcludeSemantics(
      child: ClipRSuperellipse(
        borderRadius: borderRadius,
        child: ColoredBox(
          color: c.tintPrimary,
          child: picture == null
              ? placeholder
              : Image(
                  image: picture,
                  fit: BoxFit.cover,
                  width: double.infinity,
                  height: double.infinity,
                  errorBuilder: (_, _, _) => placeholder,
                  frameBuilder: (context, child, frame, synchronous) =>
                      synchronous
                      ? child
                      : AnimatedOpacity(
                          opacity: frame == null ? 0 : 1,
                          duration: AppMotion.quick,
                          child: child,
                        ),
                ),
        ),
      ),
    );
  }
}

/// What the quantity buttons say to a screen reader, localised by the app.
class QuantityLabels {
  const new({
    required this.add,
    required this.increase,
    required this.decrease,
  });

  /// For example "Add Hass avocados to cart".
  final String add;
  final String increase;
  final String decrease;
}

/// Add, then a stepper in place once the item is in the cart.
class QuantityControl extends StatelessWidget {
  const new({
    required this.quantity,
    required this.labels,
    required this.onAdd,
    required this.onRemove,
    super.key,
  });

  final int quantity;
  final QuantityLabels labels;
  final VoidCallback onAdd;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final still =
        MediaQuery.reduceMotionOf(context) ||
        MediaQuery.disableAnimationsOf(context);
    return AnimatedSwitcher(
      duration: still ? Duration.zero : AppMotion.base,
      switchInCurve: Curves.easeOutBack,
      switchOutCurve: Curves.easeIn,
      transitionBuilder: (child, animation) => FadeTransition(
        opacity: animation,
        child: ScaleTransition(
          scale: Tween<double>(begin: 0.6, end: 1).animate(animation),
          alignment: Alignment.centerRight,
          child: child,
        ),
      ),
      layoutBuilder: (current, previous) => Stack(
        alignment: Alignment.centerRight,
        children: [...previous, ?current],
      ),
      child: quantity == 0
          ? _AddButton(
              key: const ValueKey('add'),
              label: labels.add,
              onAdd: onAdd,
            )
          : _Stepper(
              key: const ValueKey('stepper'),
              quantity: quantity,
              labels: labels,
              onAdd: onAdd,
              onRemove: onRemove,
            ),
    );
  }
}

class _AddButton extends StatelessWidget {
  const new({required this.label, required this.onAdd, super.key});

  final String label;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final light = Theme.of(context).brightness == Brightness.light;
    return Pressable(
      onPressed: onAdd,
      semanticLabel: label,
      haptic: PressHaptic.light,
      borderRadius: const BorderRadius.all(Radius.circular(20)),
      child: Container(
        width: 40,
        height: 40,
        decoration: ShapeDecoration(
          color: light ? c.surface : c.bg,
          shape: CircleBorder(
            side: light
                ? BorderSide.none
                : BorderSide(color: c.border.withValues(alpha: 0.4)),
          ),
          shadows: [
            BoxShadow(
              color: c.text.withValues(alpha: light ? 0.3 : 0.6),
              offset: const Offset(0, 6),
              blurRadius: 14,
              spreadRadius: -6,
            ),
          ],
        ),
        child: Icon(AppIcons.add, size: 20, color: c.primary),
      ),
    );
  }
}

class _Stepper extends StatelessWidget {
  const new({
    required this.quantity,
    required this.labels,
    required this.onAdd,
    required this.onRemove,
    super.key,
  });

  final int quantity;
  final QuantityLabels labels;
  final VoidCallback onAdd;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final fg = AppColors.of(context).onPrimary;
    Widget step(IconData icon, String label, VoidCallback onPressed) =>
        Pressable(
          onPressed: onPressed,
          semanticLabel: label,
          haptic: PressHaptic.selection,
          borderRadius: const BorderRadius.all(Radius.circular(20)),
          child: Icon(icon, size: AppSize.iconSmall, color: fg),
        );
    // The fill is 40 tall; the buttons' targets extend to 48 around it.
    return Stack(
      alignment: Alignment.center,
      children: [
        const Positioned.fill(
          top: 4,
          bottom: 4,
          child: PrimaryFill(
            borderRadius: BorderRadius.all(Radius.circular(AppRadius.pill)),
            child: SizedBox.expand(),
          ),
        ),
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            step(AppIcons.remove, labels.decrease, onRemove),
            Text('$quantity', style: AppText.price.copyWith(color: fg)),
            step(AppIcons.add, labels.increase, onAdd),
          ],
        ),
      ],
    );
  }
}

/// A product in a grid or row: photo, name, unit and price on a solid card,
/// with the quantity control over the photo's corner. Tapping the card opens
/// the item; the control is a separate target.
class ProductCard extends StatelessWidget {
  const new({
    required this.name,
    required this.detail,
    required this.priceCents,
    required this.quantity,
    required this.labels,
    required this.onAdd,
    required this.onRemove,
    this.image,
    this.tag,
    this.onOpen,
    super.key,
  });

  final String name;

  /// Unit and unit price, for example "1 lb · $4.99/lb".
  final String detail;
  final int priceCents;
  final int quantity;
  final QuantityLabels labels;
  final VoidCallback onAdd;
  final VoidCallback onRemove;
  final ImageProvider? image;

  /// An offer such as "2 for $5", on the accent.
  final String? tag;
  final VoidCallback? onOpen;

  static const double _pad = AppSpace.s8;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final light = Theme.of(context).brightness == Brightness.light;
    final offer = tag;
    final card = DecoratedBox(
      decoration: ShapeDecoration(
        color: c.surface,
        shape: RoundedSuperellipseBorder(
          borderRadius: _cardRadius,
          side: light
              ? BorderSide.none
              : BorderSide(color: c.border.withValues(alpha: 0.24)),
        ),
        shadows: AppMaterials.of(context).cardShadows,
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(_pad, _pad, _pad, 11),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            AspectRatio(
              aspectRatio: productImageAspect,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  ProductImage(image: image),
                  if (offer != null)
                    Positioned(
                      left: 6,
                      top: 6,
                      child: DecoratedBox(
                        decoration: ShapeDecoration(
                          color: c.accent,
                          shape: const StadiumBorder(),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          child: Text(
                            offer,
                            style: AppText.caption.copyWith(
                              color: c.onAccent,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: AppSpace.s8),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 3),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    name,
                    style: AppText.label.copyWith(color: c.text),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                  Text(
                    detail,
                    style: AppText.caption.copyWith(
                      color: c.textMuted,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                  const SizedBox(height: 3),
                  MoneyText(
                    priceCents,
                    style: AppText.price.copyWith(color: c.text),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );

    return LayoutBuilder(
      builder: (context, box) {
        final imageHeight = (box.maxWidth - 2 * _pad) / productImageAspect;
        return Stack(
          children: [
            if (onOpen == null)
              MergeSemantics(child: card)
            else
              Pressable(
                onPressed: onOpen,
                borderRadius: _cardRadius,
                child: card,
              ),
            // The control's 48-pt target sits 2 pt in from the photo corner,
            // which puts its 40-pt circle 6 pt in.
            Positioned(
              right: _pad + 2,
              top: _pad + imageHeight - 2 - AppSize.minTarget,
              child: QuantityControl(
                quantity: quantity,
                labels: labels,
                onAdd: onAdd,
                onRemove: onRemove,
              ),
            ),
          ],
        );
      },
    );
  }
}
