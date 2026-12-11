/// Calls the delivery service. Requests answer with a `Result`: the
/// service's stable error codes become `Failure`s, and nothing throws.
///
/// Response types mirror backend/contracts/openapi.yaml.
library;

export 'src/api_client.dart';
export 'src/home_feed.dart';
