import 'package:flutter/widgets.dart';
import 'package:merchant_app/app/app.dart';
import 'package:platform_kit/platform_kit.dart';

void main() {
  // Reading the flavor first makes a mislabelled build fail at launch.
  runApp(MerchantApp(flavor: Flavor.current));
}
