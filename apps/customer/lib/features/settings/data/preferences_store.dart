import 'package:shared_preferences/shared_preferences.dart';

/// A few small settings kept on this device, such as the theme.
abstract interface class PreferencesStore {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
}

/// [PreferencesStore] on the platform's own store (UserDefaults on iOS,
/// DataStore on Android). Not backed up: the apps turn backups off.
final class DevicePreferencesStore implements PreferencesStore {
  new() : _preferences = SharedPreferencesAsync();

  final SharedPreferencesAsync _preferences;

  @override
  Future<String?> read(String key) => _preferences.getString(key);

  @override
  Future<void> write(String key, String value) =>
      _preferences.setString(key, value);
}
