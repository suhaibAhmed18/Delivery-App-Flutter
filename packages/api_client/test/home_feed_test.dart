import 'package:api_client/api_client.dart';
import 'package:domain/domain.dart';
import 'package:test/test.dart';

Map<String, Object?> _store({
  Object? imageUrl = 'https://img.example.com/a.jpg',
}) => {
  'id': 'b3a1c1d2-0000-4000-8000-000000000001',
  'name': 'Osteria Lucia',
  'imageUrl': imageUrl,
  'isOpen': true,
  'acceptingOrders': false,
  'distanceM': 1287,
  'deliveryFeeCents': 299,
  'serviceFeeBps': 1000,
  'eta': {'min': 25, 'max': 35},
};

void main() {
  test('reads the home feed the service sends', () {
    final feed = HomeFeed.fromJson({
      'deliverable': true,
      'verticals': const [
        {'vertical': 'restaurants', 'status': 'live'},
        {'vertical': 'dine_in', 'status': 'coming_soon'},
      ],
      'stores': [_store(), _store(imageUrl: null)],
    });

    expect(feed.deliverable, isTrue);
    expect(feed.verticals, const [
      VerticalTile(vertical: Vertical.restaurants, live: true),
      VerticalTile(vertical: Vertical.dineIn, live: false),
    ]);
    final store = feed.stores.first;
    expect(store.name, 'Osteria Lucia');
    expect(store.imageUrl, Uri.parse('https://img.example.com/a.jpg'));
    expect(store.distanceM, 1287);
    expect(store.deliveryFeeCents, 299);
    expect(store.serviceFeeBps, 1000);
    expect(store.etaMinutes, (min: 25, max: 35));
    expect(store.canOrder, isFalse);
    expect(feed.stores.last.imageUrl, isNull);
  });

  test('skips a service this app does not know yet', () {
    final feed = HomeFeed.fromJson(const {
      'deliverable': true,
      'verticals': [
        {'vertical': 'pharmacy', 'status': 'live'},
        {'vertical': 'restaurants', 'status': 'live'},
      ],
      'stores': <Object?>[],
    });

    expect(feed.verticals.map((t) => t.vertical), [Vertical.restaurants]);
  });

  test('refuses an answer that breaks the contract', () {
    expect(
      () => HomeFeed.fromJson(const {'deliverable': 'yes'}),
      throwsFormatException,
    );
    expect(
      () => HomeFeed.fromJson({
        'deliverable': true,
        'verticals': const <Object?>[],
        'stores': [
          {..._store(), 'deliveryFeeCents': 2.99},
        ],
      }),
      throwsFormatException,
    );
  });

  test('sends a point as plain decimals', () {
    expect(const GeoPoint(lat: 30.26721234, lng: -97.7431).toQuery(), {
      'lat': '30.26721',
      'lng': '-97.74310',
    });
    expect(const GeoPoint(lat: 1e-9, lng: 0).toQuery()['lat'], '0.00000');
  });
}
