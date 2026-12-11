import 'package:customer_app/features/settings/data/preferences_store.dart';
import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

/// Light or dark, or whatever the phone uses.
enum Appearance {
  system,
  light,
  dark;

  ThemeMode get themeMode => switch (this) {
    Appearance.system => ThemeMode.system,
    Appearance.light => ThemeMode.light,
    Appearance.dark => ThemeMode.dark,
  };
}

/// The app's language, or the phone's when the app supports it.
enum AppLanguage {
  system,
  english,
  spanish;

  /// Null follows the phone.
  Locale? get locale => switch (this) {
    AppLanguage.system => null,
    AppLanguage.english => const Locale('en'),
    AppLanguage.spanish => const Locale('es'),
  };
}

final class Preferences extends Equatable {
  const new({
    this.appearance = Appearance.system,
    this.language = AppLanguage.system,
  });

  final Appearance appearance;
  final AppLanguage language;

  Preferences copyWith({Appearance? appearance, AppLanguage? language}) =>
      Preferences(
        appearance: appearance ?? this.appearance,
        language: language ?? this.language,
      );

  @override
  List<Object?> get props => [appearance, language];
}

/// The theme and language the user picked, kept on this device.
class PreferencesCubit extends Cubit<Preferences> {
  new(this._store, [Preferences initial = const Preferences()])
    : super(initial);

  final PreferencesStore _store;

  static const _appearanceKey = 'preferences.appearance';
  static const _languageKey = 'preferences.language';

  /// What was saved, read before the first frame so the app never opens in
  /// the wrong theme. Anything unreadable falls back to the phone's own.
  static Future<Preferences> load(PreferencesStore store) async {
    try {
      final appearance = await store.read(_appearanceKey);
      final language = await store.read(_languageKey);
      return Preferences(
        appearance:
            Appearance.values.asNameMap()[appearance] ?? Appearance.system,
        language:
            AppLanguage.values.asNameMap()[language] ?? AppLanguage.system,
      );
    } on Object {
      return const Preferences();
    }
  }

  Future<void> setAppearance(Appearance appearance) async {
    emit(state.copyWith(appearance: appearance));
    await _save(_appearanceKey, appearance.name);
  }

  Future<void> setLanguage(AppLanguage language) async {
    emit(state.copyWith(language: language));
    await _save(_languageKey, language.name);
  }

  Future<void> _save(String key, String value) async {
    try {
      await _store.write(key, value);
    } on Object {
      // The choice still holds until the app closes; nothing to tell the
      // user that they could act on.
    }
  }
}
