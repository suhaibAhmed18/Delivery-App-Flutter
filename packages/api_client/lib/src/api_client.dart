import 'dart:async';
import 'dart:convert';

import 'package:core/core.dart';
import 'package:http/http.dart' as http;

/// Calls the delivery service at [baseUrl].
final class ApiClient {
  new({
    required this.baseUrl,
    http.Client? client,
    this.timeout = const Duration(seconds: 15),
  }) : _client = client ?? http.Client();

  /// The service's origin, from the build's server settings.
  final Uri baseUrl;

  /// How long a request may take before it counts as a network failure.
  final Duration timeout;

  final http.Client _client;

  /// GETs [path] and reads the JSON answer with [decode], which throws a
  /// [FormatException] when the answer is not what the contract promises.
  Future<Result<T>> get<T>(
    String path,
    T Function(Object? json) decode, {
    Map<String, String>? query,
  }) async {
    final http.Response response;
    try {
      response = await _client
          .get(
            baseUrl.resolve(path).replace(queryParameters: query),
            headers: const {'Accept': 'application/json'},
          )
          .timeout(timeout);
    } on TimeoutException {
      return const Err(NetworkFailure());
    } on http.ClientException {
      return const Err(NetworkFailure());
    }
    return _read(response, decode);
  }

  static Result<T> _read<T>(
    http.Response response,
    T Function(Object? json) decode,
  ) {
    final status = response.statusCode;
    if (status >= 200 && status < 300) {
      try {
        return Ok(decode(jsonDecode(response.body)));
      } on Object catch (error) {
        return Err(UnexpectedFailure(error));
      }
    }
    if (status == 401) return const Err(UnauthenticatedFailure());
    final code = _codeOf(response.body);
    if (code == 'stale_version') return const Err(ConflictFailure());
    return Err(ServerFailure(code ?? (status >= 500 ? 'internal' : 'unknown')));
  }

  /// The contract's `{ "code": ... }` error body, if that is what came back.
  static String? _codeOf(String body) {
    try {
      if (jsonDecode(body) case {'code': final String code}) return code;
    } on FormatException {
      // A proxy or load balancer page, not the service.
    }
    return null;
  }
}
