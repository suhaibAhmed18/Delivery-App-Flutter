import 'package:flutter/widgets.dart';
import 'package:platform_kit/src/flavor.dart';

/// Marks a dev or staging build with a corner ribbon, so a tester (or a
/// screenshot) always shows which backend the build talks to. Production
/// builds show nothing.
///
/// The ribbon sits top-start so it never covers Flutter's own debug banner.
class FlavorBanner extends StatelessWidget {
  const new({required this.flavor, required this.child, super.key});

  final Flavor flavor;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (flavor.isProduction) return child;
    return Banner(
      message: flavor.name.toUpperCase(),
      location: BannerLocation.topStart,
      child: child,
    );
  }
}
