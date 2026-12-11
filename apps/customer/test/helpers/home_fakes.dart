import 'dart:convert';

import 'package:api_client/api_client.dart';
import 'package:customer_app/features/home/data/device_location.dart';
import 'package:customer_app/features/home/data/home_repository.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// Downtown Austin, where the demo restaurants are.
const austin = GeoPoint(lat: 30.2672, lng: -97.7431);

/// A phone whose location answers are set by the test.
class FakeLocation implements DeviceLocation {
  new({
    this.status = LocationAccess.granted,
    LocationAccess? afterRequest,
    this.point = austin,
  }) : afterRequest = afterRequest ?? status;

  /// What [access] answers.
  LocationAccess status;

  /// What the system prompt answers.
  LocationAccess afterRequest;

  /// The position, or null when none comes back.
  GeoPoint? point;

  int requests = 0;
  final List<LocationAccess> settingsOpened = [];

  @override
  Future<LocationAccess> access() async => status;

  @override
  Future<LocationAccess> request() async {
    requests++;
    return status = afterRequest;
  }

  @override
  Future<GeoPoint?> current() async => point;

  @override
  Future<void> openSettings(LocationAccess access) async =>
      settingsOpened.add(access);
}

/// A server that answers `GET /v1/home` with [respond], and records what
/// was asked.
class FakeHomeServer {
  new([http.Response Function(http.Request)? respond])
    : respond = respond ?? ((_) => ok(feedJson()));

  http.Response Function(http.Request) respond;
  final List<Uri> asked = [];

  HomeRepository get repository => HomeRepository(
    ApiClient(
      baseUrl: Uri.parse('http://api.test/'),
      client: MockClient((request) async {
        asked.add(request.url);
        return respond(request);
      }),
    ),
  );

  static http.Response ok(Object? body) => http.Response(
    jsonEncode(body),
    200,
    headers: {'content-type': 'application/json'},
  );

  static http.Response error(int status, String code) => http.Response(
    jsonEncode({'code': code}),
    status,
    headers: {'content-type': 'application/json'},
  );
}

const _verticals = [
  'restaurants',
  'pickup',
  'shops',
  'grocery',
  'parcel',
  'dine_in',
];

/// The service's answer for a point.
Map<String, Object?> feedJson({
  bool deliverable = true,
  List<Map<String, Object?>>? stores,
}) => {
  'deliverable': deliverable,
  'verticals': [
    for (final vertical in _verticals)
      {
        'vertical': vertical,
        'status': deliverable && vertical == 'restaurants'
            ? 'live'
            : 'coming_soon',
      },
  ],
  'stores': deliverable ? stores ?? [storeJson()] : const <Object?>[],
};

/// One store in the service's answer.
Map<String, Object?> storeJson({
  String id = 'store-1',
  String name = 'Osteria Lucia',
  bool isOpen = true,
  bool acceptingOrders = true,
  int distanceM = 1287,
  int deliveryFeeCents = 299,
  int serviceFeeBps = 1000,
  int etaMin = 25,
}) => {
  'id': id,
  'name': name,
  'imageUrl': null,
  'isOpen': isOpen,
  'acceptingOrders': acceptingOrders,
  'distanceM': distanceM,
  'deliveryFeeCents': deliveryFeeCents,
  'serviceFeeBps': serviceFeeBps,
  'eta': {'min': etaMin, 'max': etaMin + 10},
};
