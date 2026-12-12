import 'package:domain/domain.dart';
import 'package:meta/meta.dart';

/// A point on the map, in decimal degrees.
@immutable
final class GeoPoint {
  const new({required this.lat, required this.lng});

  final double lat;
  final double lng;

  /// Five decimals is about a metre: plenty to find nearby stores.
  Map<String, String> toQuery() => {
    'lat': lat.toStringAsFixed(5),
    'lng': lng.toStringAsFixed(5),
  };

  @override
  bool operator ==(Object other) =>
      other is GeoPoint && other.lat == lat && other.lng == lng;

  @override
  int get hashCode => Object.hash(lat, lng);

  @override
  String toString() => 'GeoPoint($lat, $lng)';
}

/// The home screen for a point: `GET /v1/home`.
@immutable
final class HomeFeed {
  const new({
    required this.deliverable,
    required this.verticals,
    required this.stores,
  });

  /// Reads the service's answer, or throws a [FormatException].
  factory fromJson(Object? json) {
    if (json case {
      'deliverable': final bool deliverable,
      'verticals': final List<Object?> verticals,
      'stores': final List<Object?> stores,
    }) {
      return HomeFeed(
        deliverable: deliverable,
        // A service this version of the app does not know is left out.
        verticals: [for (final tile in verticals) ?VerticalTile._tryRead(tile)],
        stores: [for (final store in stores) StoreCard.fromJson(store)],
      );
    }
    throw const FormatException('Not a home feed');
  }

  /// False when no delivery zone covers the point.
  final bool deliverable;

  /// The services, in the order to show them.
  final List<VerticalTile> verticals;

  /// Stores that deliver to the point: open ones first, then the closest.
  final List<StoreCard> stores;
}

/// A service tile, and whether it takes orders here yet.
@immutable
final class VerticalTile {
  const new({required this.vertical, required this.live});

  static VerticalTile? _tryRead(Object? json) {
    if (json case {
      'vertical': final String wire,
      'status': final String status,
    }) {
      final vertical = Vertical.fromWire(wire);
      if (vertical == null) return null;
      return VerticalTile(vertical: vertical, live: status == 'live');
    }
    throw const FormatException('Not a service tile');
  }

  final Vertical vertical;
  final bool live;

  @override
  bool operator ==(Object other) =>
      other is VerticalTile && other.vertical == vertical && other.live == live;

  @override
  int get hashCode => Object.hash(vertical, live);
}

/// A store as the home list shows it.
@immutable
final class StoreCard {
  const new({
    required this.id,
    required this.name,
    required this.imageUrl,
    required this.isOpen,
    required this.acceptingOrders,
    required this.distanceM,
    required this.deliveryFeeCents,
    required this.serviceFeeBps,
    required this.etaMinutes,
  });

  /// Reads one store, or throws a [FormatException].
  factory fromJson(Object? json) {
    if (json case {
      'id': final String id,
      'name': final String name,
      'imageUrl': final String? imageUrl,
      'isOpen': final bool isOpen,
      'acceptingOrders': final bool acceptingOrders,
      'distanceM': final int distanceM,
      'deliveryFeeCents': final int deliveryFeeCents,
      'serviceFeeBps': final int serviceFeeBps,
      'eta': {'min': final int etaMin, 'max': final int etaMax},
    }) {
      return StoreCard(
        id: id,
        name: name,
        imageUrl: imageUrl == null ? null : Uri.tryParse(imageUrl),
        isOpen: isOpen,
        acceptingOrders: acceptingOrders,
        distanceM: distanceM,
        deliveryFeeCents: deliveryFeeCents,
        serviceFeeBps: serviceFeeBps,
        etaMinutes: (min: etaMin, max: etaMax),
      );
    }
    throw const FormatException('Not a store card');
  }

  final String id;
  final String name;
  final Uri? imageUrl;

  /// Inside its opening hours now.
  final bool isOpen;

  /// False while the restaurant has paused new orders.
  final bool acceptingOrders;

  /// Straight-line distance from the point.
  final int distanceM;

  final int deliveryFeeCents;

  /// The service fee rate: 1000 is 10%.
  final int serviceFeeBps;

  /// Minutes from now until delivery.
  final ({int min, int max}) etaMinutes;

  /// Whether an order can be placed now.
  bool get canOrder => isOpen && acceptingOrders;
}
