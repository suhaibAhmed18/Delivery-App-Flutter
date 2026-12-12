import 'package:design_preview/src/preview_app.dart';
import 'package:design_system/design_system.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  LucideIcons.forceCompileTimeTreeShaking();
  registerFontLicenses();
  runApp(const PreviewApp());
}
