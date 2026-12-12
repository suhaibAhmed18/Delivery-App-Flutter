import 'package:design_preview/src/parts.dart';
import 'package:design_preview/src/sample_data.dart';
import 'package:design_system/design_system.dart';
import 'package:material_ui/material_ui.dart';

/// A grocery aisle: a glass title bar and category strip float over a solid
/// product grid. Tapping a product opens a glass sheet over the dimmed aisle.
class AisleScreen extends StatefulWidget {
  const new({required this.basket, required this.onBack, super.key});

  final Basket basket;
  final VoidCallback onBack;

  @override
  State<AisleScreen> createState() => _AisleScreenState();
}

class _AisleScreenState extends State<AisleScreen> {
  String _category = 'all';
  String? _openId;
  double _topBars = 112;
  double _bottomBars = 56;

  void _close() => setState(() => _openId = null);

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final pad = MediaQuery.paddingOf(context);
    final open = _openId;
    final basket = widget.basket;

    final aisle = Stack(
      children: [
        Positioned.fill(child: ColoredBox(color: c.bg)),
        ListView(
          padding: EdgeInsets.fromLTRB(
            14,
            pad.top + 8 + _topBars + 10,
            14,
            pad.bottom + 16 + _bottomBars + 16,
          ),
          children: [
            for (var i = 0; i < aisleIds.length; i += 2)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: _card(aisleIds[i])),
                    const SizedBox(width: 10),
                    Expanded(
                      child: i + 1 < aisleIds.length
                          ? _card(aisleIds[i + 1])
                          : const SizedBox(),
                    ),
                  ],
                ),
              ),
          ],
        ),
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          child: EdgeFade(atTop: true, height: pad.top + _topBars + 24),
        ),
        const Positioned(
          left: 0,
          right: 0,
          bottom: 0,
          child: EdgeFade(atTop: false, height: 120),
        ),
        Positioned(
          top: pad.top + 8,
          left: 0,
          right: 0,
          child: MeasureSize(
            onChange: (size) => setState(() => _topBars = size.height),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  child: TopBar(
                    leading: GlassIconButton(
                      icon: AppIcons.back,
                      semanticLabel: 'Back',
                      onPressed: widget.onBack,
                    ),
                    title: 'Fruit & vegetables',
                    trailing: [
                      GlassIconButton(
                        icon: AppIcons.filter,
                        semanticLabel: 'Filter',
                        onPressed: () {},
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 6),
                AppChoiceChips<String>(
                  glass: true,
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  options: const [
                    ('all', 'All'),
                    ('fruit', 'Fruit'),
                    ('vegetables', 'Vegetables'),
                    ('herbs', 'Herbs'),
                    ('organic', 'Organic'),
                  ],
                  selected: _category,
                  onChanged: (value) => setState(() => _category = value),
                ),
              ],
            ),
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
    );

    return BackdropGroup(
      child: Stack(
        children: [
          Positioned.fill(
            child: ExcludeSemantics(excluding: open != null, child: aisle),
          ),
          if (open != null) ...[
            Positioned.fill(child: _Scrim(onDismiss: _close)),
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
                      72,
                ),
                child: _SlideUp(
                  child: _ProductSheet(
                    key: ValueKey(open),
                    item: basket.items[open]!,
                    inCart: basket.quantityOf(open),
                    onSave: (quantity) {
                      basket.setQuantity(open, quantity);
                      _close();
                    },
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _card(String id) {
    final basket = widget.basket;
    return ListenableBuilder(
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
          onOpen: () => setState(() => _openId = id),
        );
      },
    );
  }
}

/// Dims the aisle behind the sheet; tapping it closes the sheet.
class _Scrim extends StatelessWidget {
  const new({required this.onDismiss});

  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Close',
      button: true,
      onTap: onDismiss,
      child: GestureDetector(
        excludeFromSemantics: true,
        onTap: onDismiss,
        child: _FadeIn(child: ColoredBox(color: AppColors.of(context).scrim)),
      ),
    );
  }
}

class _FadeIn extends StatelessWidget {
  const new({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final still =
        MediaQuery.reduceMotionOf(context) ||
        MediaQuery.disableAnimationsOf(context);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: still ? Duration.zero : AppMotion.base,
      builder: (context, t, child) => Opacity(opacity: t, child: child),
      child: child,
    );
  }
}

class _SlideUp extends StatelessWidget {
  const new({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final still =
        MediaQuery.reduceMotionOf(context) ||
        MediaQuery.disableAnimationsOf(context);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 1, end: 0),
      duration: still ? Duration.zero : AppMotion.slow,
      curve: const Cubic(0.2, 0, 0, 1),
      builder: (context, t, child) =>
          FractionalTranslation(translation: Offset(0, t), child: child),
      child: child,
    );
  }
}

/// The product sheet: ripeness, what to do if it is out of stock, quantity.
class _ProductSheet extends StatefulWidget {
  const new({
    required this.item,
    required this.inCart,
    required this.onSave,
    super.key,
  });

  final Item item;
  final int inCart;
  final ValueChanged<int> onSave;

  @override
  State<_ProductSheet> createState() => _ProductSheetState();
}

class _ProductSheetState extends State<_ProductSheet> {
  late int _quantity = widget.inCart < 1 ? 1 : widget.inCart;
  String _ripeness = 'ready';
  String _outOfStock = 'best';

  @override
  Widget build(BuildContext context) {
    final item = widget.item;
    final fg = DefaultTextStyle.of(context).style.color;
    return Semantics(
      scopesRoute: true,
      namesRoute: true,
      explicitChildNodes: true,
      label: item.name,
      child: GlassSheet(
        child: Flexible(
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SizedBox(
                  height: 168,
                  child: ProductImage(
                    image: photo(item.photoId, width: 900),
                    borderRadius: const BorderRadius.all(Radius.circular(22)),
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Semantics(
                            header: true,
                            child: Text(item.name, style: AppText.title2),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            '${item.detail} · sold by the store',
                            style: AppText.caption.copyWith(
                              color: fg?.withValues(alpha: 0.82),
                              fontFeatures: const [
                                FontFeature.tabularFigures(),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    SheetRoundButton(
                      icon: AppIcons.favourite,
                      semanticLabel: 'Save to favourites',
                      onPressed: () {},
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                const SheetLabel('Ripeness'),
                const SizedBox(height: 8),
                AppChoiceChips<String>(
                  options: const [
                    ('ready', 'Ready to eat'),
                    ('later', 'Ripe in 2 to 3 days'),
                  ],
                  selected: _ripeness,
                  onChanged: (value) => setState(() => _ripeness = value),
                ),
                const SizedBox(height: 14),
                const SheetLabel("If it's out of stock"),
                const SizedBox(height: 8),
                AppChoiceChips<String>(
                  options: const [
                    ('best', 'Best match'),
                    ('choose', 'Choose item'),
                    ('refund', 'Refund'),
                    ('ask', 'Ask me'),
                  ],
                  selected: _outOfStock,
                  onChanged: (value) => setState(() => _outOfStock = value),
                ),
                const SizedBox(height: 18),
                Row(
                  children: [
                    _SheetStepper(
                      quantity: _quantity,
                      onChanged: (n) => setState(() => _quantity = n),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: AppButton(
                        label: widget.inCart > 0 ? 'Update' : 'Add to cart',
                        trailing: MoneyText(item.priceCents * _quantity),
                        onPressed: () => widget.onSave(_quantity),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// An outlined minus, count, plus control; the count never drops below one.
class _SheetStepper extends StatelessWidget {
  const new({required this.quantity, required this.onChanged});

  final int quantity;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final fg =
        DefaultTextStyle.of(context).style.color ?? AppColors.of(context).text;
    Widget step(IconData icon, String label, VoidCallback? onPressed) =>
        Pressable(
          onPressed: onPressed,
          semanticLabel: label,
          haptic: PressHaptic.selection,
          minSize: const Size(44, 52),
          child: Opacity(
            opacity: onPressed == null ? 0.4 : 1,
            child: Icon(icon, size: AppSize.iconSmall, color: fg),
          ),
        );
    return DecoratedBox(
      decoration: ShapeDecoration(
        shape: RoundedSuperellipseBorder(
          borderRadius: const BorderRadius.all(Radius.circular(AppRadius.md)),
          side: BorderSide(color: fg.withValues(alpha: 0.36)),
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          step(
            AppIcons.remove,
            'Decrease quantity',
            quantity > 1 ? () => onChanged(quantity - 1) : null,
          ),
          Semantics(
            label: 'Quantity $quantity',
            excludeSemantics: true,
            child: Text('$quantity', style: AppText.price),
          ),
          step(
            AppIcons.add,
            'Increase quantity',
            () => onChanged(quantity + 1),
          ),
        ],
      ),
    );
  }
}
