import 'package:core/src/failure.dart';
import 'package:meta/meta.dart';

/// The outcome of an operation that can fail in an expected way.
///
/// Repositories return a [Result] instead of throwing, so every caller has
/// to handle the failure case.
@immutable
sealed class Result<T> {
  const new();

  /// Calls [ok] or [err] depending on the outcome.
  R when<R>({
    required R Function(T value) ok,
    required R Function(Failure failure) err,
  }) => switch (this) {
    Ok<T>(:final value) => ok(value),
    Err<T>(:final failure) => err(failure),
  };

  /// Transforms a successful value; failures pass through unchanged.
  Result<R> map<R>(R Function(T value) transform) => switch (this) {
    Ok<T>(:final value) => Ok(transform(value)),
    Err<T>(:final failure) => Err(failure),
  };
}

/// A successful outcome.
final class Ok<T> extends Result<T> {
  /// Wraps [value].
  const new(this.value);

  /// The value produced.
  final T value;

  @override
  bool operator ==(Object other) => other is Ok<T> && other.value == value;

  @override
  int get hashCode => value.hashCode;

  @override
  String toString() => 'Ok($value)';
}

/// A failed outcome.
final class Err<T> extends Result<T> {
  /// Wraps [failure].
  const new(this.failure);

  /// Why it failed.
  final Failure failure;

  @override
  bool operator ==(Object other) => other is Err<T> && other.failure == failure;

  @override
  int get hashCode => failure.hashCode;

  @override
  String toString() => 'Err($failure)';
}
