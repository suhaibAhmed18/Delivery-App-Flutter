import 'package:customer_app/features/settings/cubit/preferences_cubit.dart';
import 'package:customer_app/features/settings/data/preferences_store.dart';

/// Preferences kept in memory. Set [failing] to make every read and write
/// throw, as a broken platform store would.
class MemoryPreferencesStore implements PreferencesStore {
  new([Map<String, String>? values]) : values = values ?? {};

  final Map<String, String> values;
  bool failing = false;

  @override
  Future<String?> read(String key) async {
    if (failing) throw StateError('store unavailable');
    return values[key];
  }

  @override
  Future<void> write(String key, String value) async {
    if (failing) throw StateError('store unavailable');
    values[key] = value;
  }
}

/// A cubit over an empty in-memory store, starting at the phone's defaults.
PreferencesCubit memoryPreferences([
  Preferences initial = const Preferences(),
]) => PreferencesCubit(MemoryPreferencesStore(), initial);
