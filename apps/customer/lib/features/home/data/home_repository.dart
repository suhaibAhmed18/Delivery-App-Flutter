import 'package:api_client/api_client.dart';
import 'package:core/core.dart';

/// The home screen's data, from the delivery service.
final class HomeRepository {
  const new(this._api);

  final ApiClient _api;

  /// The services and the stores that deliver to [point].
  Future<Result<HomeFeed>> load(GeoPoint point) =>
      _api.get('/v1/home', HomeFeed.fromJson, query: point.toQuery());
}
