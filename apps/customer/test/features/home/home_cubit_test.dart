import 'package:api_client/api_client.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:core/core.dart';
import 'package:customer_app/features/home/cubit/home_cubit.dart';
import 'package:customer_app/features/home/data/device_location.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../../helpers/home_fakes.dart';

Matcher _readyWith(String storeName) => isA<HomeReady>().having(
  (s) => s.feed.stores.map((store) => store.name),
  'store names',
  [storeName],
);

void main() {
  late FakeLocation location;
  late FakeHomeServer server;

  setUp(() {
    location = FakeLocation();
    server = FakeHomeServer();
  });

  HomeCubit build() =>
      HomeCubit(repository: server.repository, location: location);

  group('start', () {
    blocTest<HomeCubit, HomeState>(
      'lists the stores for where the phone is',
      build: build,
      act: (cubit) => cubit.start(),
      expect: () => [_readyWith('Osteria Lucia')],
      verify: (_) {
        expect(server.asked.single.path, '/v1/home');
        expect(server.asked.single.queryParameters, {
          'lat': '30.26720',
          'lng': '-97.74310',
        });
      },
    );

    blocTest<HomeCubit, HomeState>(
      'never shows the permission prompt by itself',
      build: build,
      setUp: () => location.status = LocationAccess.denied,
      act: (cubit) => cubit.start(),
      expect: () => [const HomeNeedsLocation(LocationProblem.notAllowed)],
      verify: (_) {
        expect(location.requests, 0);
        expect(server.asked, isEmpty);
      },
    );

    for (final (access, problem) in [
      (LocationAccess.blocked, LocationProblem.blocked),
      (LocationAccess.off, LocationProblem.off),
    ]) {
      blocTest<HomeCubit, HomeState>(
        'asks for Settings when location is ${access.name}',
        build: build,
        setUp: () => location.status = access,
        act: (cubit) async {
          await cubit.start();
          await cubit.openSettings();
        },
        expect: () => [HomeNeedsLocation(problem)],
        verify: (_) => expect(location.settingsOpened, [access]),
      );
    }

    blocTest<HomeCubit, HomeState>(
      'says when the phone finds no position',
      build: build,
      setUp: () => location.point = null,
      act: (cubit) => cubit.start(),
      expect: () => [const HomeNeedsLocation(LocationProblem.notFound)],
      verify: (_) => expect(server.asked, isEmpty),
    );

    blocTest<HomeCubit, HomeState>(
      'reports a server error by its code',
      build: build,
      setUp: () =>
          server.respond = (_) => FakeHomeServer.error(500, 'internal'),
      act: (cubit) => cubit.start(),
      expect: () => [const HomeFailed(ServerFailure('internal'))],
    );

    blocTest<HomeCubit, HomeState>(
      'reports a lost connection',
      build: build,
      setUp: () => server.respond = (_) => throw http.ClientException('down'),
      act: (cubit) => cubit.start(),
      expect: () => [const HomeFailed(NetworkFailure())],
    );
  });

  blocTest<HomeCubit, HomeState>(
    'asks for location on the tap, then lists the stores',
    build: build,
    setUp: () => location
      ..status = LocationAccess.denied
      ..afterRequest = LocationAccess.granted,
    seed: () => const HomeNeedsLocation(LocationProblem.notAllowed),
    act: (cubit) => cubit.allowLocation(),
    expect: () => [const HomeLoading(), _readyWith('Osteria Lucia')],
    verify: (_) => expect(location.requests, 1),
  );

  blocTest<HomeCubit, HomeState>(
    'keeps the list on screen while it refreshes',
    build: build,
    setUp: () => server.respond = (_) =>
        FakeHomeServer.ok(feedJson(stores: [storeJson(name: 'Taqueria Sol')])),
    seed: () =>
        const HomeReady(HomeFeed(deliverable: true, verticals: [], stores: [])),
    act: (cubit) => cubit.refresh(),
    expect: () => [_readyWith('Taqueria Sol')],
  );

  test('a cubit closed mid-load emits nothing more', () async {
    final cubit = build();
    final load = cubit.start();
    await cubit.close();
    await load;
    expect(cubit.state, const HomeLoading());
  });
}
