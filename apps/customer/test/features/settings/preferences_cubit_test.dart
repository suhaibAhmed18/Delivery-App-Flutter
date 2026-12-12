import 'package:bloc_test/bloc_test.dart';
import 'package:customer_app/features/settings/cubit/preferences_cubit.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../../helpers/settings_fakes.dart';

void main() {
  group('load', () {
    test('follows the phone when nothing was saved', () async {
      expect(
        await PreferencesCubit.load(MemoryPreferencesStore()),
        const Preferences(),
      );
    });

    test('reads back what was saved', () async {
      final store = MemoryPreferencesStore({
        'preferences.appearance': 'dark',
        'preferences.language': 'spanish',
      });

      expect(
        await PreferencesCubit.load(store),
        const Preferences(
          appearance: Appearance.dark,
          language: AppLanguage.spanish,
        ),
      );
    });

    test('ignores values it does not know', () async {
      final store = MemoryPreferencesStore({
        'preferences.appearance': 'sepia',
        'preferences.language': 'klingon',
      });

      expect(await PreferencesCubit.load(store), const Preferences());
    });

    test('falls back to the phone when the store fails', () async {
      final store = MemoryPreferencesStore()..failing = true;

      expect(await PreferencesCubit.load(store), const Preferences());
    });
  });

  group('changes', () {
    late MemoryPreferencesStore store;
    setUp(() => store = MemoryPreferencesStore());

    blocTest<PreferencesCubit, Preferences>(
      'saves the appearance',
      build: () => PreferencesCubit(store),
      act: (cubit) => cubit.setAppearance(Appearance.light),
      expect: () => [const Preferences(appearance: Appearance.light)],
      verify: (_) => expect(store.values, {'preferences.appearance': 'light'}),
    );

    blocTest<PreferencesCubit, Preferences>(
      'saves the language and keeps the appearance',
      build: () => PreferencesCubit(
        store,
        const Preferences(appearance: Appearance.dark),
      ),
      act: (cubit) => cubit.setLanguage(AppLanguage.english),
      expect: () => [
        const Preferences(
          appearance: Appearance.dark,
          language: AppLanguage.english,
        ),
      ],
      verify: (_) => expect(store.values, {'preferences.language': 'english'}),
    );

    blocTest<PreferencesCubit, Preferences>(
      'still applies a choice the store could not save',
      build: () => PreferencesCubit(store..failing = true),
      act: (cubit) => cubit.setAppearance(Appearance.dark),
      expect: () => [const Preferences(appearance: Appearance.dark)],
    );
  });

  test('maps choices to the theme mode and locale', () {
    expect(Appearance.system.themeMode, ThemeMode.system);
    expect(Appearance.light.themeMode, ThemeMode.light);
    expect(Appearance.dark.themeMode, ThemeMode.dark);
    expect(AppLanguage.system.locale, isNull);
    expect(AppLanguage.english.locale, const Locale('en'));
    expect(AppLanguage.spanish.locale, const Locale('es'));
  });
}
