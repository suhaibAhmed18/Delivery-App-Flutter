import 'package:design_system/src/theme/app_colors.dart';
import 'package:design_system/src/theme/app_materials.dart';
import 'package:design_system/src/tokens/tokens.g.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// The Greenhouse theme. Apps pass [light] and [dark] to `MaterialApp` and
/// follow the system setting; there is no in-app toggle.
abstract final class AppTheme {
  static ThemeData light() =>
      _build(Brightness.light, greenhouseLightColors, greenhouseLightMaterials);

  static ThemeData dark() =>
      _build(Brightness.dark, greenhouseDarkColors, greenhouseDarkMaterials);

  static ThemeData _build(Brightness brightness, AppColors c, AppMaterials m) {
    final scheme = ColorScheme(
      brightness: brightness,
      primary: c.primary,
      onPrimary: c.onPrimary,
      secondary: c.accent,
      onSecondary: c.onAccent,
      error: c.danger,
      onError: c.bg,
      surface: c.surface,
      onSurface: c.text,
      onSurfaceVariant: c.textMuted,
      surfaceContainerHighest: c.surfaceRaised,
      outline: c.border,
      outlineVariant: c.border.withValues(alpha: 0.3),
      scrim: c.scrim,
    );
    final text = TextTheme(
      displayLarge: AppText.display,
      displayMedium: AppText.display,
      displaySmall: AppText.display,
      headlineLarge: AppText.title1,
      headlineMedium: AppText.title1,
      headlineSmall: AppText.title2,
      titleLarge: AppText.title3,
      titleMedium: AppText.callout.copyWith(fontWeight: FontWeight.w700),
      titleSmall: AppText.label,
      bodyLarge: AppText.body,
      bodyMedium: AppText.callout,
      bodySmall: AppText.caption,
      labelLarge: AppText.button,
      labelMedium: AppText.label,
      labelSmall: AppText.caption,
    ).apply(bodyColor: c.text, displayColor: c.text);

    return ThemeData(
      brightness: brightness,
      colorScheme: scheme,
      scaffoldBackgroundColor: c.bg,
      canvasColor: c.bg,
      fontFamily: 'packages/design_system/Manrope',
      textTheme: text,
      iconTheme: IconThemeData(color: c.text, size: AppSize.icon),
      dividerTheme: DividerThemeData(
        color: c.border.withValues(alpha: 0.26),
        thickness: 1,
        space: 1,
      ),
      inputDecorationTheme: _fields(c),
      textSelectionTheme: TextSelectionThemeData(
        cursorColor: c.primary,
        selectionColor: c.primary.withValues(alpha: 0.3),
        selectionHandleColor: c.primary,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: c.bg,
        foregroundColor: c.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        systemOverlayStyle: brightness == Brightness.dark
            ? SystemUiOverlayStyle.light
            : SystemUiOverlayStyle.dark,
      ),
      extensions: [c, m],
    );
  }

  /// Text fields: an opaque surface fill, so they read the same on glass and
  /// on plain backgrounds, and a border that reaches 3:1 (tested). Labels
  /// use the text colour, which also holds on the glass a floated label
  /// overlaps. Errors are shown by the screen on a solid surface, not here.
  static InputDecorationThemeData _fields(AppColors c) {
    OutlineInputBorder edge(Color color, double width) => OutlineInputBorder(
      borderRadius: const BorderRadius.all(Radius.circular(AppRadius.md)),
      borderSide: BorderSide(color: color, width: width),
    );
    return InputDecorationThemeData(
      filled: true,
      fillColor: c.surface,
      labelStyle: AppText.body.copyWith(color: c.textMuted),
      floatingLabelStyle: AppText.label.copyWith(color: c.text),
      hintStyle: AppText.body.copyWith(color: c.textMuted),
      contentPadding: const EdgeInsets.symmetric(
        horizontal: AppSpace.s16,
        vertical: AppSpace.s16,
      ),
      border: edge(c.border, 1),
      enabledBorder: edge(c.border, 1),
      focusedBorder: edge(c.primary, 2),
      errorBorder: edge(c.danger, 1),
      focusedErrorBorder: edge(c.danger, 2),
      disabledBorder: edge(c.border.withValues(alpha: 0.4), 1),
    );
  }
}
