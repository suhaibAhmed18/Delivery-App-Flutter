import 'package:api_client/api_client.dart';
import 'package:customer_app/l10n/app_localizations.dart';
import 'package:design_system/design_system.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

const _radius = BorderRadius.all(Radius.circular(AppRadius.lg));
const _metresPerMile = 1609.344;

/// A restaurant in the home list: its photo, then how long, how far and
/// what delivery costs, so no fee first appears at checkout.
class RestaurantCard extends StatelessWidget {
  const new({required this.store, super.key});

  final StoreCard store;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final c = AppColors.of(context);
    // US figures in either language: Spanish in the US writes $2.99, not
    // 2,99 US$.
    final locale = '${Localizations.localeOf(context).languageCode}_US';
    final miles = NumberFormat.decimalPatternDigits(
      locale: locale,
      decimalDigits: 1,
    ).format((store.distanceM / _metresPerMile).clamp(0.1, double.infinity));
    final deliveryFee = formatMoney(store.deliveryFeeCents, locale: locale);
    final serviceFee = (NumberFormat.percentPattern(
      locale,
    )..maximumFractionDigits = 2).format(store.serviceFeeBps / 10000);
    final status = !store.isOpen
        ? l10n.storeClosed
        : !store.acceptingOrders
        ? l10n.storePaused
        : null;
    final meta = AppText.caption.copyWith(
      color: c.textMuted,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    final spoken = l10n.storeSpoken(
      store.name,
      store.etaMinutes.min,
      store.etaMinutes.max,
      miles,
      deliveryFee,
      serviceFee,
    );

    return Semantics(
      container: true,
      label: status == null ? spoken : '$spoken $status.',
      excludeSemantics: true,
      child: DecoratedBox(
        decoration: ShapeDecoration(
          color: c.surface,
          shape: const RoundedSuperellipseBorder(borderRadius: _radius),
          shadows: AppMaterials.of(context).cardShadows,
        ),
        // Clips the photo and the closed-store shade to the card's corners.
        child: ClipRSuperellipse(
          borderRadius: _radius,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AspectRatio(
                aspectRatio: 16 / 9,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    ProductImage(
                      image: switch (store.imageUrl) {
                        final url? => ResizeImage(
                          NetworkImage(url.toString()),
                          width: 900,
                        ),
                        null => null,
                      },
                      placeholderIcon: AppIcons.restaurants,
                      borderRadius: BorderRadius.zero,
                    ),
                    if (status != null) ...[
                      const ColoredBox(color: Color(0x66000000)),
                      PositionedDirectional(
                        start: 10,
                        top: 10,
                        child: GlassSurface(
                          overPhoto: true,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 7,
                          ),
                          child: Text(
                            status,
                            style: AppText.caption.copyWith(
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      store.name,
                      style: AppText.title3.copyWith(color: c.text),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: AppSpace.s4),
                    Text(
                      l10n.storeTimes(
                        store.etaMinutes.min,
                        store.etaMinutes.max,
                        miles,
                      ),
                      style: meta,
                    ),
                    const SizedBox(height: 2),
                    Text(l10n.storeFees(deliveryFee, serviceFee), style: meta),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
