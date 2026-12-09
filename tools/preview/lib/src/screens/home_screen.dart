import 'package:design_preview/src/parts.dart';
import 'package:design_preview/src/sample_data.dart';
import 'package:design_system/design_system.dart';
import 'package:material_ui/material_ui.dart';

/// Customer home: grocery leads the six service tiles; search, the mode
/// switch, the market caption and the tab bar are glass.
class HomeScreen extends StatefulWidget {
  const new({
    required this.basket,
    required this.onOpenAisle,
    required this.onOpenRestaurant,
    super.key,
  });

  final Basket basket;
  final VoidCallback onOpenAisle;
  final VoidCallback onOpenRestaurant;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  bool _pickUp = false;
  int _tab = 0;
  double _bottomBars = 140;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final pad = MediaQuery.paddingOf(context);
    const side = EdgeInsets.symmetric(horizontal: AppSpace.s16);
    Widget padded(Widget child) => Padding(padding: side, child: child);

    return BackdropGroup(
      child: AmbientBackdrop(
        child: Stack(
          children: [
            ListView(
              padding: EdgeInsets.only(
                top: pad.top + 22,
                bottom: pad.bottom + _bottomBars + AppSpace.s24,
              ),
              children: [
                padded(
                  Text(
                    'Deliver to · 214 Maple St',
                    style: AppText.caption.copyWith(color: c.text),
                  ),
                ),
                const SizedBox(height: 6),
                padded(
                  Semantics(
                    header: true,
                    child: Text(
                      'Picked today, at your door tonight.',
                      style: AppText.title1.copyWith(color: c.text),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                padded(
                  GlassSearchButton(
                    label: 'Search groceries, dishes, shops',
                    onPressed: () {},
                  ),
                ),
                const SizedBox(height: 10),
                padded(
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: GlassSegmentedSwitch<bool>(
                      options: const [(false, 'Delivery'), (true, 'Pick-up')],
                      selected: _pickUp,
                      onChanged: (value) => setState(() => _pickUp = value),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                padded(
                  ServiceTileGrid(
                    tiles: [
                      ServiceTile(
                        icon: AppIcons.grocery,
                        label: 'Grocery',
                        accent: true,
                        onPressed: widget.onOpenAisle,
                      ),
                      ServiceTile(
                        icon: AppIcons.restaurants,
                        label: 'Restaurants',
                        onPressed: widget.onOpenRestaurant,
                      ),
                      ServiceTile(
                        icon: AppIcons.shops,
                        label: 'Shops',
                        onPressed: () {},
                      ),
                      ServiceTile(
                        icon: AppIcons.pickUp,
                        label: 'Pick-up',
                        onPressed: () {},
                      ),
                      ServiceTile(
                        icon: AppIcons.parcels,
                        label: 'Parcels',
                        onPressed: () {},
                      ),
                      ServiceTile(
                        icon: AppIcons.dineIn,
                        label: 'Dine-in deals',
                        onPressed: () {},
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpace.s16),
                padded(_MarketCard(onPressed: widget.onOpenAisle)),
                padded(
                  SectionHeader('Your usuals', onSeeAll: widget.onOpenAisle),
                ),
                _ProductRow(ids: usualIds, basket: widget.basket),
                padded(
                  SectionHeader('Fresh in today', onSeeAll: widget.onOpenAisle),
                ),
                _ProductRow(ids: freshIds, basket: widget.basket),
              ],
            ),
            const Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: EdgeFade(atTop: false, height: 120),
            ),
            Positioned(
              left: 14,
              right: 14,
              bottom: pad.bottom + 12,
              child: MeasureSize(
                onChange: (size) => setState(() => _bottomBars = size.height),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ListenableBuilder(
                      listenable: widget.basket,
                      builder: (context, _) => widget.basket.count == 0
                          ? const SizedBox.shrink()
                          : Padding(
                              padding: const EdgeInsets.only(
                                bottom: AppSpace.s8,
                              ),
                              child: CartBar(
                                label: widget.basket.label,
                                totalCents: widget.basket.totalCents,
                                onPressed: () {},
                              ),
                            ),
                    ),
                    GlassTabBar(
                      tabs: const [
                        GlassTab(icon: AppIcons.home, label: 'Home'),
                        GlassTab(icon: AppIcons.search, label: 'Search'),
                        GlassTab(icon: AppIcons.orders, label: 'Orders'),
                        GlassTab(icon: AppIcons.account, label: 'Account'),
                      ],
                      currentIndex: _tab,
                      onSelected: (i) => setState(() => _tab = i),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// This week's market: a photo with a glass caption.
class _MarketCard extends StatelessWidget {
  const new({required this.onPressed});

  final VoidCallback onPressed;

  static const _radius = BorderRadius.all(Radius.circular(AppRadius.lg));

  @override
  Widget build(BuildContext context) {
    final light = Theme.of(context).brightness == Brightness.light;
    return Pressable(
      onPressed: onPressed,
      expand: true,
      borderRadius: _radius,
      child: Stack(
        children: [
          Positioned.fill(
            child: ProductImage(
              image: photo(marketPhotoId, width: 900),
              borderRadius: _radius,
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 80, 10, 10),
            child: GlassSurface(
              overPhoto: true,
              thickness: light ? GlassThickness.thick : GlassThickness.thin,
              borderRadius: const BorderRadius.all(
                Radius.circular(AppRadius.md),
              ),
              padding: const EdgeInsets.fromLTRB(14, 10, 12, 10),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text("This week's market", style: AppText.title3),
                        Text(
                          'Arrives 6:10 to 6:30 pm',
                          style: AppText.caption.copyWith(
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const Icon(AppIcons.forward, size: 20),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// A sideways row of product cards that bleeds to the screen edges.
class _ProductRow extends StatelessWidget {
  const new({required this.ids, required this.basket});

  final List<String> ids;
  final Basket basket;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      clipBehavior: Clip.none,
      padding: const EdgeInsets.fromLTRB(16, AppSpace.s8, 6, AppSpace.s8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final id in ids)
            Padding(
              padding: const EdgeInsets.only(right: 10),
              child: SizedBox(
                width: 140,
                child: ListenableBuilder(
                  listenable: basket,
                  builder: (context, _) {
                    final item = basket.items[id]!;
                    return ProductCard(
                      name: item.name,
                      detail: item.detail,
                      priceCents: item.priceCents,
                      image: photo(item.photoId),
                      tag: item.tag,
                      quantity: basket.quantityOf(id),
                      labels: quantityLabels(item),
                      onAdd: () => basket.add(id),
                      onRemove: () => basket.remove(id),
                    );
                  },
                ),
              ),
            ),
        ],
      ),
    );
  }
}
