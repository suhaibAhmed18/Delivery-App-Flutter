import 'dart:io';

import 'package:flutter/services.dart';

/// Loads the brand fonts under the family names the text styles use, so tests
/// measure real glyphs instead of the test font.
Future<void> loadBrandFonts() async {
  for (final (family, file) in const [
    ('packages/design_system/Manrope', 'fonts/Manrope-Variable.ttf'),
    (
      'packages/design_system/BricolageGrotesque',
      'fonts/BricolageGrotesque-Variable.ttf',
    ),
  ]) {
    final bytes = File(file).readAsBytesSync();
    final loader = FontLoader(family)
      ..addFont(Future.syncValue(ByteData.sublistView(bytes)));
    await loader.load();
  }
}
