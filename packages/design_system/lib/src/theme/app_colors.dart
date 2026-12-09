import 'package:material_ui/material_ui.dart';

/// Semantic colour roles. Light and dark are two mappings of the same roles;
/// the values come from `tokens/tokens.json` through the generated file.
@immutable
class AppColors extends ThemeExtension<AppColors> {
  const new({
    required this.bg,
    required this.surface,
    required this.surfaceRaised,
    required this.text,
    required this.textMuted,
    required this.border,
    required this.primary,
    required this.onPrimary,
    required this.primaryFillTop,
    required this.primaryFillBottom,
    required this.accent,
    required this.onAccent,
    required this.accentGlyph,
    required this.alertEdge,
    required this.success,
    required this.warning,
    required this.danger,
    required this.info,
    required this.scrim,
    required this.codeSurface,
    required this.tintPrimary,
    required this.tintAccent,
  });

  /// Screen background.
  final Color bg;

  /// Solid cards, rows and panels.
  final Color surface;

  /// Surfaces that sit above [surface], such as menus.
  final Color surfaceRaised;
  final Color text;
  final Color textMuted;

  /// Input outlines and focus boundaries (3:1 or better). Decorative dividers
  /// use this at reduced opacity and are never relied on.
  final Color border;

  /// The one filled action per screen, selection and live status.
  final Color primary;
  final Color onPrimary;

  /// The filled primary button's gradient (flat in dark).
  final Color primaryFillTop;
  final Color primaryFillBottom;

  /// Offers and the in-cart mark only.
  final Color accent;
  final Color onAccent;

  /// The accent as a glyph on [surface]; the plain accent is too pale on white.
  final Color accentGlyph;

  /// A new order's edge on the merchant board.
  final Color alertEdge;
  final Color success;
  final Color warning;
  final Color danger;
  final Color info;

  /// Dims content under a sheet.
  final Color scrim;

  /// QR codes and barcodes stay on white in both themes.
  final Color codeSurface;

  /// Soft fills behind service tiles and selected cards: the primary and the
  /// accent at low strength on [surface].
  final Color tintPrimary;
  final Color tintAccent;

  static AppColors of(BuildContext context) =>
      Theme.of(context).extension<AppColors>()!;

  @override
  AppColors copyWith({
    Color? bg,
    Color? surface,
    Color? surfaceRaised,
    Color? text,
    Color? textMuted,
    Color? border,
    Color? primary,
    Color? onPrimary,
    Color? primaryFillTop,
    Color? primaryFillBottom,
    Color? accent,
    Color? onAccent,
    Color? accentGlyph,
    Color? alertEdge,
    Color? success,
    Color? warning,
    Color? danger,
    Color? info,
    Color? scrim,
    Color? codeSurface,
    Color? tintPrimary,
    Color? tintAccent,
  }) {
    return AppColors(
      bg: bg ?? this.bg,
      surface: surface ?? this.surface,
      surfaceRaised: surfaceRaised ?? this.surfaceRaised,
      text: text ?? this.text,
      textMuted: textMuted ?? this.textMuted,
      border: border ?? this.border,
      primary: primary ?? this.primary,
      onPrimary: onPrimary ?? this.onPrimary,
      primaryFillTop: primaryFillTop ?? this.primaryFillTop,
      primaryFillBottom: primaryFillBottom ?? this.primaryFillBottom,
      accent: accent ?? this.accent,
      onAccent: onAccent ?? this.onAccent,
      accentGlyph: accentGlyph ?? this.accentGlyph,
      alertEdge: alertEdge ?? this.alertEdge,
      success: success ?? this.success,
      warning: warning ?? this.warning,
      danger: danger ?? this.danger,
      info: info ?? this.info,
      scrim: scrim ?? this.scrim,
      codeSurface: codeSurface ?? this.codeSurface,
      tintPrimary: tintPrimary ?? this.tintPrimary,
      tintAccent: tintAccent ?? this.tintAccent,
    );
  }

  @override
  AppColors lerp(AppColors? other, double t) {
    if (other == null) return this;
    Color mix(Color a, Color b) => Color.lerp(a, b, t)!;
    return AppColors(
      bg: mix(bg, other.bg),
      surface: mix(surface, other.surface),
      surfaceRaised: mix(surfaceRaised, other.surfaceRaised),
      text: mix(text, other.text),
      textMuted: mix(textMuted, other.textMuted),
      border: mix(border, other.border),
      primary: mix(primary, other.primary),
      onPrimary: mix(onPrimary, other.onPrimary),
      primaryFillTop: mix(primaryFillTop, other.primaryFillTop),
      primaryFillBottom: mix(primaryFillBottom, other.primaryFillBottom),
      accent: mix(accent, other.accent),
      onAccent: mix(onAccent, other.onAccent),
      accentGlyph: mix(accentGlyph, other.accentGlyph),
      alertEdge: mix(alertEdge, other.alertEdge),
      success: mix(success, other.success),
      warning: mix(warning, other.warning),
      danger: mix(danger, other.danger),
      info: mix(info, other.info),
      scrim: mix(scrim, other.scrim),
      codeSurface: mix(codeSurface, other.codeSurface),
      tintPrimary: mix(tintPrimary, other.tintPrimary),
      tintAccent: mix(tintAccent, other.tintAccent),
    );
  }
}
