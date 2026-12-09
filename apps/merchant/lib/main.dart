import 'package:design_system/design_system.dart';
import 'package:flutter/widgets.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:merchant_app/app/app.dart';
import 'package:platform_kit/platform_kit.dart';

void main() {
  LucideIcons.forceCompileTimeTreeShaking();
  registerFontLicenses();
  // Reading the flavor first makes a mislabelled build fail at launch.
  runApp(MerchantApp(flavor: Flavor.current));
}
