import 'package:api_client/api_client.dart';
import 'package:core/core.dart';
import 'package:customer_app/features/home/data/device_location.dart';
import 'package:customer_app/features/home/data/home_repository.dart';
import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

/// Why home cannot list stores for where the phone is.
enum LocationProblem {
  /// Location is not allowed yet; the app can ask.
  notAllowed,

  /// Location was refused for good; only Settings can change it.
  blocked,

  /// The phone's location is switched off.
  off,

  /// Allowed, but no position came back in time.
  notFound,
}

/// What the home screen shows.
sealed class HomeState extends Equatable {
  const new();

  @override
  List<Object?> get props => const [];
}

/// Finding the phone, then the stores.
final class HomeLoading extends HomeState {
  const new();
}

/// Waiting on location, for the given reason.
final class HomeNeedsLocation extends HomeState {
  const new(this.problem);

  final LocationProblem problem;

  @override
  List<Object?> get props => [problem];
}

/// The services and stores for where the phone is.
final class HomeReady extends HomeState {
  const new(this.feed);

  final HomeFeed feed;

  @override
  List<Object?> get props => [feed];
}

/// The stores could not be loaded.
final class HomeFailed extends HomeState {
  const new(this.failure);

  final Failure failure;

  @override
  List<Object?> get props => [failure];
}

/// Finds the phone, then the stores that deliver there.
class HomeCubit extends Cubit<HomeState> {
  new({required this._repository, required this._location})
    : super(const HomeLoading());

  final HomeRepository _repository;
  final DeviceLocation _location;

  /// Lists the stores for where the phone is, if location is allowed.
  /// Never shows the permission prompt.
  Future<void> start() async {
    await _show(await _location.access());
  }

  /// Asks for location, from the user's tap, then lists the stores.
  Future<void> allowLocation() async {
    await _show(await _location.request());
  }

  /// Opens the settings that can turn location back on.
  Future<void> openSettings() => _location.openSettings(
    state == const HomeNeedsLocation(LocationProblem.off)
        ? LocationAccess.off
        : LocationAccess.blocked,
  );

  /// Loads again. A list already on screen stays until the new one arrives.
  Future<void> refresh() => start();

  Future<void> _show(LocationAccess access) async {
    if (isClosed) return;
    final problem = switch (access) {
      LocationAccess.granted => null,
      LocationAccess.denied => LocationProblem.notAllowed,
      LocationAccess.blocked => LocationProblem.blocked,
      LocationAccess.off => LocationProblem.off,
    };
    if (problem != null) {
      emit(HomeNeedsLocation(problem));
      return;
    }
    // A list already on screen stays while it reloads.
    if (state case HomeNeedsLocation() || HomeFailed()) {
      emit(const HomeLoading());
    }
    final point = await _location.current();
    if (isClosed) return;
    if (point == null) {
      emit(const HomeNeedsLocation(LocationProblem.notFound));
      return;
    }
    final result = await _repository.load(point);
    if (isClosed) return;
    emit(result.when(ok: HomeReady.new, err: HomeFailed.new));
  }
}
