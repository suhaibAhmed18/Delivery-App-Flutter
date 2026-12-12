import 'package:meta/meta.dart';

/// Why an operation failed, in terms the UI can act on.
///
/// The server returns stable error codes; the API client maps them to these
/// types. Apps turn each type into localised copy with a retry where useful.
@immutable
sealed class Failure {
  const new();
}

/// The device could not reach the server. Usually worth a retry.
final class NetworkFailure extends Failure {
  const new();

  @override
  bool operator ==(Object other) => other is NetworkFailure;

  @override
  int get hashCode => (NetworkFailure).hashCode;
}

/// The session is missing or expired; the user must sign in again.
final class UnauthenticatedFailure extends Failure {
  const new();

  @override
  bool operator ==(Object other) => other is UnauthenticatedFailure;

  @override
  int get hashCode => (UnauthenticatedFailure).hashCode;
}

/// Someone else changed the record first (stale version). Refetch, then retry.
final class ConflictFailure extends Failure {
  const new();

  @override
  bool operator ==(Object other) => other is ConflictFailure;

  @override
  int get hashCode => (ConflictFailure).hashCode;
}

/// The server refused the request with a stable machine-readable [code].
final class ServerFailure extends Failure {
  const new(this.code);

  /// The stable error code from the API contract, e.g. `not_allowed`.
  final String code;

  @override
  bool operator ==(Object other) =>
      other is ServerFailure && other.code == code;

  @override
  int get hashCode => code.hashCode;

  @override
  String toString() => 'ServerFailure($code)';
}

/// Anything unexpected. Reported to crash monitoring.
final class UnexpectedFailure extends Failure {
  const new([this.cause]);

  /// The underlying error, for logging only. Never shown to users.
  final Object? cause;

  @override
  bool operator ==(Object other) =>
      other is UnexpectedFailure && other.cause == cause;

  @override
  int get hashCode => cause.hashCode;
}
