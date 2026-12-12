import 'package:api_client/api_client.dart';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

/// Whether the app may read where the phone is.
enum LocationAccess {
  /// Allowed while the app is open.
  granted,

  /// Not asked yet, or refused once: the app may ask.
  denied,

  /// Refused for good: only Settings can change it.
  blocked,

  /// The phone's location is switched off.
  off,
}

/// Where the phone is. The permission is asked only when the user taps.
abstract interface class DeviceLocation {
  /// The current access, without asking.
  Future<LocationAccess> access();

  /// Shows the system prompt, if the phone still allows one.
  Future<LocationAccess> request();

  /// The phone's position, or null when it cannot find one in time.
  Future<GeoPoint?> current();

  /// Opens what can fix [access]: the phone's location switch when it is
  /// [LocationAccess.off], otherwise this app's permissions.
  Future<void> openSettings(LocationAccess access);
}

/// [DeviceLocation] from the phone, through the geolocator plugin.
final class GeolocatorLocation implements DeviceLocation {
  const new();

  @override
  Future<LocationAccess> access() async {
    if (!await Geolocator.isLocationServiceEnabled()) return LocationAccess.off;
    return _accessOf(await Geolocator.checkPermission());
  }

  @override
  Future<LocationAccess> request() async {
    if (!await Geolocator.isLocationServiceEnabled()) return LocationAccess.off;
    return _accessOf(await Geolocator.requestPermission());
  }

  @override
  Future<GeoPoint?> current() async {
    // High lets the phone use GPS. Balanced accuracy uses only network
    // location, which is missing when Google's Location Accuracy is off.
    const accuracy = LocationAccuracy.high;
    const timeLimit = Duration(seconds: 10);
    try {
      final position = await Geolocator.getCurrentPosition(
        locationSettings: defaultTargetPlatform == TargetPlatform.android
            // Android's own location service. Through Google Play services
            // the plugin first demands Google's Location Accuracy setting,
            // and fails when the user declines that dialog.
            ? AndroidSettings(
                accuracy: accuracy,
                timeLimit: timeLimit,
                forceLocationManager: true,
              )
            : const LocationSettings(accuracy: accuracy, timeLimit: timeLimit),
      );
      return GeoPoint(lat: position.latitude, lng: position.longitude);
    } on Exception {
      // No fix in time, or access changed meanwhile. An old cached position
      // could list stores for somewhere else, so none is better.
      return null;
    }
  }

  @override
  Future<void> openSettings(LocationAccess access) async {
    if (access == LocationAccess.off) {
      await Geolocator.openLocationSettings();
    } else {
      await Geolocator.openAppSettings();
    }
  }

  static LocationAccess _accessOf(LocationPermission permission) =>
      switch (permission) {
        LocationPermission.whileInUse ||
        LocationPermission.always => LocationAccess.granted,
        LocationPermission.deniedForever => LocationAccess.blocked,
        LocationPermission.denied ||
        LocationPermission.unableToDetermine => LocationAccess.denied,
      };
}
