import 'package:design_system/src/tokens/tokens.g.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

/// Formats integer cents for display, for example `$1,234.56`. Money is never
/// held as a double; the division here is for formatting only.
String formatMoney(int cents, {String currency = 'USD', String? locale}) =>
    NumberFormat.simpleCurrency(
      locale: locale,
      name: currency,
    ).format(cents / 100);

/// An amount in the device's locale with tabular figures, so digits do not
/// shift as a total changes.
class MoneyText extends StatelessWidget {
  const new(this.cents, {this.currency = 'USD', this.style, super.key});

  final int cents;
  final String currency;

  /// Defaults to [AppText.price].
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final base = style ?? AppText.price;
    return Text(
      formatMoney(
        cents,
        currency: currency,
        locale: Localizations.maybeLocaleOf(context)?.toString(),
      ),
      style: base.copyWith(
        fontFeatures: [
          ...?base.fontFeatures,
          const FontFeature.tabularFigures(),
        ],
      ),
    );
  }
}
