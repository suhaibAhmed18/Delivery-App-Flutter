import 'package:customer_app/app/app.dart';
import 'package:flutter/widgets.dart';
import 'package:platform_kit/platform_kit.dart';

void main() {
  // Reading the flavor first makes a mislabelled build fail at launch.
  runApp(CustomerApp(flavor: Flavor.current));
}
