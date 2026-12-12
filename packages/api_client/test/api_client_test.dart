import 'dart:async';
import 'dart:convert';

import 'package:api_client/api_client.dart';
import 'package:core/core.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:test/test.dart';

final Uri _base = Uri.parse('https://api.example.com');

ApiClient _client(Future<http.Response> Function(http.Request) handler) =>
    ApiClient(
      baseUrl: _base,
      client: MockClient(handler),
      timeout: const Duration(milliseconds: 200),
    );

http.Response _json(Object body, int status) => http.Response(
  jsonEncode(body),
  status,
  headers: {'content-type': 'application/json; charset=utf-8'},
);

Object? _same(Object? json) => json;

void main() {
  test('sends the query and reads the answer', () async {
    late Uri asked;
    final api = _client((request) async {
      asked = request.url;
      expect(request.headers['Accept'], 'application/json');
      return _json({'ok': true}, 200);
    });

    final result = await api.get('/v1/home', _same, query: {'lat': '30.1'});

    expect(result, isA<Ok<Object?>>());
    expect((result as Ok<Object?>).value, {'ok': true});
    expect(asked.toString(), 'https://api.example.com/v1/home?lat=30.1');
  });

  test('turns the service error code into a failure', () async {
    final api = _client((_) async => _json({'code': 'bad_request'}, 400));

    expect(
      await api.get('/v1/home', _same),
      const Err<Object?>(ServerFailure('bad_request')),
    );
  });

  test('marks an expired session and a stale record', () async {
    expect(
      await _client((_) async => _json({'code': 'unauthenticated'}, 401))
          .get('/v1/me', _same),
      const Err<Object?>(UnauthenticatedFailure()),
    );
    expect(
      await _client((_) async => _json({'code': 'stale_version'}, 409))
          .get('/v1/orders/1', _same),
      const Err<Object?>(ConflictFailure()),
    );
  });

  test('treats a page that is not the service as a server failure', () async {
    final api = _client((_) async => http.Response('<html>Bad gateway', 502));

    expect(
      await api.get('/v1/home', _same),
      const Err<Object?>(ServerFailure('internal')),
    );
  });

  test('reports no connection and a timeout as network failures', () async {
    final offline = _client(
      (_) async => throw http.ClientException('Connection refused'),
    );
    expect(
      await offline.get('/v1/home', _same),
      const Err<Object?>(NetworkFailure()),
    );

    final slow = _client((_) => Completer<http.Response>().future);
    expect(
      await slow.get('/v1/home', _same),
      const Err<Object?>(NetworkFailure()),
    );
  });

  test('reports an answer it cannot read as unexpected', () async {
    final api = _client((_) async => _json({'stores': 'none'}, 200));

    final result = await api.get('/v1/home', HomeFeed.fromJson);

    expect(result, isA<Err<HomeFeed>>());
    expect(
      (result as Err<HomeFeed>).failure,
      isA<UnexpectedFailure>().having(
        (f) => f.cause,
        'cause',
        isA<FormatException>(),
      ),
    );
  });
}
