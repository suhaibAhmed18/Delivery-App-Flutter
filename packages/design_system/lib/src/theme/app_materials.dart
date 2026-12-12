import 'package:material_ui/material_ui.dart';

/// The glass material, the ambient backdrop behind it, and the lift of solid
/// cards. Values come from `tokens/tokens.json` through the generated file.
@immutable
class AppMaterials extends ThemeExtension<AppMaterials> {
  const new({
    required this.onGlass,
    required this.fillThin,
    required this.fillThinOverPhoto,
    required this.fillThick,
    required this.fillReduced,
    required this.highlight,
    required this.outline,
    required this.rim,
    required this.shadowThin,
    required this.shadowThick,
    required this.blurThin,
    required this.blurThick,
    required this.saturationThin,
    required this.saturationThick,
    required this.ambientBase,
    required this.ambientFields,
    required this.ambientFieldOpacity,
    required this.grain,
    required this.cardShadows,
  });

  /// Text and icons on glass.
  final Color onGlass;

  /// Tint of small glass (pills, chips, round buttons).
  final Color fillThin;

  /// Tint of small glass that can sit over a merchant photo. Dark glass needs
  /// 68% here so white text keeps 4.5:1 even over a pure white photo.
  final Color fillThinOverPhoto;

  /// Tint of large glass (sheets, bars).
  final Color fillThick;

  /// Tint used in reduced glass mode, where nothing behind is blurred.
  final Color fillReduced;

  /// The 1 px top light inside the edge.
  final Color highlight;

  /// A hairline just outside the edge (light theme only).
  final Color outline;

  /// The 1 px rim gradient, top-left to bottom-right.
  final List<Color> rim;
  final List<BoxShadow> shadowThin;
  final List<BoxShadow> shadowThick;

  /// Gaussian standard deviation, in logical pixels.
  final double blurThin;
  final double blurThick;

  /// Saturation boost of what shows through (1 is unchanged).
  final double saturationThin;
  final double saturationThick;

  /// Background gradient of the ambient backdrop, top-left to bottom-right.
  final List<Color> ambientBase;

  /// The three soft colour fields of the ambient backdrop.
  final List<Color> ambientFields;
  final double ambientFieldOpacity;

  /// Film grain opacity over the ambient backdrop.
  final double grain;

  /// Lift of solid cards on the background. Empty in dark, which uses an
  /// inner outline instead.
  final List<BoxShadow> cardShadows;

  static AppMaterials of(BuildContext context) =>
      Theme.of(context).extension<AppMaterials>()!;

  @override
  AppMaterials copyWith({
    Color? onGlass,
    Color? fillThin,
    Color? fillThinOverPhoto,
    Color? fillThick,
    Color? fillReduced,
    Color? highlight,
    Color? outline,
    List<Color>? rim,
    List<BoxShadow>? shadowThin,
    List<BoxShadow>? shadowThick,
    double? blurThin,
    double? blurThick,
    double? saturationThin,
    double? saturationThick,
    List<Color>? ambientBase,
    List<Color>? ambientFields,
    double? ambientFieldOpacity,
    double? grain,
    List<BoxShadow>? cardShadows,
  }) {
    return AppMaterials(
      onGlass: onGlass ?? this.onGlass,
      fillThin: fillThin ?? this.fillThin,
      fillThinOverPhoto: fillThinOverPhoto ?? this.fillThinOverPhoto,
      fillThick: fillThick ?? this.fillThick,
      fillReduced: fillReduced ?? this.fillReduced,
      highlight: highlight ?? this.highlight,
      outline: outline ?? this.outline,
      rim: rim ?? this.rim,
      shadowThin: shadowThin ?? this.shadowThin,
      shadowThick: shadowThick ?? this.shadowThick,
      blurThin: blurThin ?? this.blurThin,
      blurThick: blurThick ?? this.blurThick,
      saturationThin: saturationThin ?? this.saturationThin,
      saturationThick: saturationThick ?? this.saturationThick,
      ambientBase: ambientBase ?? this.ambientBase,
      ambientFields: ambientFields ?? this.ambientFields,
      ambientFieldOpacity: ambientFieldOpacity ?? this.ambientFieldOpacity,
      grain: grain ?? this.grain,
      cardShadows: cardShadows ?? this.cardShadows,
    );
  }

  /// Materials switch at the midpoint of a theme change; blending blurs and
  /// shadow lists would cost more than it shows.
  @override
  AppMaterials lerp(AppMaterials? other, double t) =>
      other == null || t < 0.5 ? this : other;
}
