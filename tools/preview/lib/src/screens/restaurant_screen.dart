import 'package:design_preview/src/parts.dart';
import 'package:design_preview/src/sample_data.dart';
import 'package:design_system/design_system.dart';
import 'package:material_ui/material_ui.dart';

/// A restaurant: glass buttons and chips over the merchant's photo, which we
/// do not control, so dark glass uses the heavier tint. The menu is solid.
class RestaurantScreen extends StatefulWidget {
  const new({required this.basket, required this.onBack, super.key});

  final Basket basket;
  final VoidCallback onBack;

  @override
  State<RestaurantScreen> createState() => _RestaurantScreenState();
}

class _RestaurantScreenState extends State<RestaurantScreen> {
  static const _heroHeight = 300.0;

  String _category = 'popular';
  double _bottomBars = 56;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final pad = MediaQuery.paddingOf(context);
    final basket = widget.basket;
    final chipStyle = AppText.caption.copyWith(
      fontWeight: FontWeight.w700,
      fontFeatures: const [FontFeature.tabularFigures()],
    );

    return BackdropGroup(
      child: Stack(
        children: [
          Positioned.fill(child: ColoredBox(color: c.bg)),
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            height: _heroHeight,
            child: Stack(
              fit: StackFit.expand,
              children: [
                ProductImage(
                  image: photo(restaurantPhotoId, width: 900),
                  placeholderIcon: AppIcons.restaurants,
                  borderRadius: BorderRadius.zero,
                ),
                const DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        Color(0x66000000),
                        Color(0x00000000),
                        Color(0x00000000),
                        Color(0x88000000),
                      ],
                      stops: [0, 0.35, 0.6, 1],
                    ),
                  ),
                ),
              ],
            ),
          ),
          ListView(
            padding: EdgeInsets.only(
              bottom: pad.bottom + 16 + _bottomBars + 16,
            ),
            children: [
              SizedBox(
                height: _heroHeight - 28,
                child: Align(
                  alignment: AlignmentDirectional.bottomStart,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                    child: Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        Semantics(
                          label: 'Rated 4.8 from 1,240 reviews',
                          excludeSemantics: true,
                          child: GlassSurface(
                            overPhoto: true,
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 7,
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(AppIcons.rating, size: 14),
                                const SizedBox(width: 4),
                                Text('4.8 (1,240)', style: chipStyle),
                              ],
                            ),
                          ),
                        ),
                        GlassSurface(
                          overPhoto: true,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 7,
                          ),
                          child: Text('25 to 35 min', style: chipStyle),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              DecoratedBox(
                decoration: ShapeDecoration(
                  color: c.bg,
                  shape: const RoundedSuperellipseBorder(
                    borderRadius: BorderRadius.vertical(
                      top: Radius.circular(AppRadius.xl),
                    ),
                  ),
                ),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 18, 16, 0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Semantics(
                        header: true,
                        child: Text(
                          'Osteria Lucia',
                          style: AppText.title1.copyWith(color: c.text),
                        ),
                      ),
                      const SizedBox(height: 5),
                      Text(
                        r'Italian · 0.8 mi · $2.99 delivery · '
                        r'$1.80 service fee',
                        style: AppText.caption.copyWith(
                          color: c.textMuted,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                      const SizedBox(height: AppSpace.s12),
                      AppChoiceChips<String>(
                        options: const [
                          ('popular', 'Popular'),
                          ('pasta', 'Pasta'),
                          ('mains', 'Mains'),
                          ('dessert', 'Dessert'),
                        ],
                        selected: _category,
                        onChanged: (value) => setState(() => _category = value),
                      ),
                      const SizedBox(height: 4),
                      for (final item in menu)
                        _MenuItem(item: item, basket: basket),
                    ],
                  ),
                ),
              ),
            ],
          ),
          Positioned(
            top: pad.top + 8,
            left: 14,
            right: 14,
            child: TopBar(
              overPhoto: true,
              leading: GlassIconButton(
                icon: AppIcons.back,
                semanticLabel: 'Back',
                overPhoto: true,
                onPressed: widget.onBack,
              ),
              trailing: [
                GlassIconButton(
                  icon: AppIcons.search,
                  semanticLabel: 'Search the menu',
                  overPhoto: true,
                  onPressed: () {},
                ),
                GlassIconButton(
                  icon: AppIcons.favourite,
                  semanticLabel: 'Save to favourites',
                  overPhoto: true,
                  onPressed: () {},
                ),
              ],
            ),
          ),
          Positioned(
            left: 14,
            right: 14,
            bottom: pad.bottom + 16,
            child: MeasureSize(
              onChange: (size) => setState(() => _bottomBars = size.height),
              child: ListenableBuilder(
                listenable: basket,
                builder: (context, _) => basket.count == 0
                    ? const SizedBox(width: double.infinity)
                    : CartBar(
                        label: basket.label,
                        totalCents: basket.totalCents,
                        onPressed: () {},
                      ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MenuItem extends StatelessWidget {
  const new({required this.item, required this.basket});

  final Item item;
  final Basket basket;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(
          bottom: BorderSide(color: c.border.withValues(alpha: 0.26)),
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: MergeSemantics(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.name,
                      style: AppText.callout.copyWith(
                        color: c.text,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      item.detail,
                      style: AppText.caption.copyWith(color: c.textMuted),
                    ),
                    const SizedBox(height: 3),
                    MoneyText(
                      item.priceCents,
                      style: AppText.price.copyWith(color: c.text),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: AppSpace.s12),
            // The control sits under the photo, never over the dish.
            Column(
              mainAxisSize: MainAxisSize.min,
              // Right edges line up, so photos align from row to row
              // whether the row shows Add or the wider stepper.
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                SizedBox.square(
                  dimension: 96,
                  child: ProductImage(
                    image: photo(item.photoId),
                    placeholderIcon: AppIcons.restaurants,
                    borderRadius: const BorderRadius.all(
                      Radius.circular(AppRadius.md),
                    ),
                  ),
                ),
                const SizedBox(height: AppSpace.s8),
                // Fixed height, so the row does not jump when Add becomes
                // the stepper.
                SizedBox(
                  height: AppSize.minTarget,
                  child: ListenableBuilder(
                    listenable: basket,
                    builder: (context, _) => QuantityControl(
                      quantity: basket.quantityOf(item.id),
                      labels: quantityLabels(item),
                      onAdd: () => basket.add(item.id),
                      onRemove: () => basket.remove(item.id),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
