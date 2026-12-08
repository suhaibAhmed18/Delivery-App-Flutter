import 'package:courier_app/app/app.dart';
import 'package:flutter/widgets.dart';
import 'package:platform_kit/platform_kit.dart';

void main() {
  // Reading the flavor first makes a mislabelled build fail at launch.
  runApp(CourierApp(flavor: Flavor.current));
}
