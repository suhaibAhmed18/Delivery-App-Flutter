import 'package:design_system/design_system.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

/// Pumps [child] in a themed app with the given glass mode and display
/// settings.
Future<void> pumpThemed(
  WidgetTester tester,
  Widget child, {
  bool dark = false,
  GlassMode mode = GlassMode.full,
  bool highContrast = false,
  double textScale = 1,
}) {
  return tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: dark ? ThemeMode.dark : ThemeMode.light,
      builder: (context, app) => MediaQuery(
        data: MediaQuery.of(context).copyWith(
          highContrast: highContrast,
          textScaler: TextScaler.linear(textScale),
        ),
        child: GlassScope(mode: mode, child: app!),
      ),
      home: Scaffold(body: Center(child: child)),
    ),
  );
}
