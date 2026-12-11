/// Domain vocabulary shared by the apps.
///
/// Values mirror backend/contracts/openapi.yaml; a test fails if they drift.
/// The service decides which transitions are allowed; apps only display
/// states and send requests.
library;

export 'src/browse.dart';
export 'src/delivery_job.dart';
export 'src/order.dart';
export 'src/wire.dart' show WireValue;
