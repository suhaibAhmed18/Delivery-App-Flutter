import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:auth/auth.dart';
import 'package:core/core.dart';
import 'package:customer_app/features/home/cubit/home_cubit.dart';
import 'package:customer_app/features/home/data/device_location.dart';
import 'package:customer_app/features/home/data/home_repository.dart';
import 'package:customer_app/features/home/view/restaurant_card.dart';
import 'package:customer_app/l10n/app_localizations.dart';
import 'package:design_system/design_system.dart';
import 'package:domain/domain.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

const _side = EdgeInsets.symmetric(horizontal: AppSpace.s16);

/// The customer's home: the services, and the restaurants that deliver to
/// where the phone is.
class HomeScreen extends StatelessWidget {
  const new({required this.repository, required this.location, super.key});

  final HomeRepository repository;
  final DeviceLocation location;

  @override
  Widget build(BuildContext context) => BlocProvider(
    create: (_) {
      final cubit = HomeCubit(repository: repository, location: location);
      unawaited(cubit.start());
      return cubit;
    },
    child: const HomeView(),
  );
}

/// [HomeScreen] for the [HomeCubit] above it.
class HomeView extends StatefulWidget {
  const new({super.key});

  @override
  State<HomeView> createState() => _HomeViewState();
}

class _HomeViewState extends State<HomeView> {
  late final AppLifecycleListener _lifecycle;
  final GlobalKey _restaurantsKey = GlobalKey();

  @override
  void initState() {
    super.initState();
    // Back from Settings with location turned on: carry on without a tap.
    _lifecycle = AppLifecycleListener(onResume: _recheckLocation);
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  void _recheckLocation() {
    final cubit = context.read<HomeCubit>();
    // Only after Settings. The permission prompt also pauses the app, and
    // a reload then would race the tap that showed it.
    if (cubit.state case HomeNeedsLocation(
      problem: LocationProblem.blocked || LocationProblem.off,
    )) {
      unawaited(cubit.start());
    }
  }

  void _showRestaurants() {
    final target = _restaurantsKey.currentContext;
    if (target == null) return;
    Scrollable.ensureVisible(
      target,
      duration: MediaQuery.disableAnimationsOf(context)
          ? Duration.zero
          : AppMotion.base,
      curve: Curves.easeOutCubic,
    );
  }

  @override
  Widget build(BuildContext context) {
    final pad = MediaQuery.paddingOf(context);
    final cubit = context.read<HomeCubit>();
    final state = context.watch<HomeCubit>().state;
    return Scaffold(
      body: BackdropGroup(
        child: AmbientBackdrop(
          child: RefreshIndicator(
            onRefresh: cubit.refresh,
            edgeOffset: pad.top,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: EdgeInsets.only(
                top: pad.top + AppSpace.s16,
                bottom: pad.bottom + AppSpace.s24,
              ),
              children: [
                Padding(
                  padding: _side,
                  child: _Header(showDeliverTo: state is HomeReady),
                ),
                const SizedBox(height: AppSpace.s16),
                ...switch (state) {
                  HomeLoading() => [const _Loading()],
                  HomeNeedsLocation(:final problem) => [
                    _LocationPrompt(problem: problem),
                  ],
                  HomeFailed(:final failure) => [
                    _LoadFailed(failure: failure, onRetry: cubit.start),
                  ],
                  HomeReady(:final feed) => _ready(feed),
                },
              ],
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _ready(HomeFeed feed) {
    final l10n = AppLocalizations.of(context);
    final c = AppColors.of(context);
    return [
      Padding(
        padding: _side,
        child: ServiceTileGrid(
          tiles: [for (final tile in feed.verticals) _tile(tile, l10n)],
        ),
      ),
      const SizedBox(height: AppSpace.s24),
      if (!feed.deliverable)
        _Message(
          icon: AppIcons.location,
          title: l10n.notDeliverableTitle,
          body: l10n.notDeliverableBody,
        )
      else if (feed.stores.isEmpty)
        _Message(
          icon: AppIcons.restaurants,
          title: l10n.noStoresTitle,
          body: l10n.noStoresBody,
        )
      else ...[
        Padding(
          key: _restaurantsKey,
          padding: _side,
          child: Semantics(
            header: true,
            child: Text(
              l10n.restaurantsNearYou,
              style: AppText.title3.copyWith(color: c.text),
            ),
          ),
        ),
        const SizedBox(height: AppSpace.s12),
        for (final store in feed.stores)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, AppSpace.s16),
            child: RestaurantCard(store: store),
          ),
      ],
    ];
  }

  ServiceTile _tile(VerticalTile tile, AppLocalizations l10n) {
    final (icon, label) = switch (tile.vertical) {
      Vertical.restaurants => (AppIcons.restaurants, l10n.verticalRestaurants),
      Vertical.pickup => (AppIcons.pickUp, l10n.verticalPickup),
      Vertical.shops => (AppIcons.shops, l10n.verticalShops),
      Vertical.grocery => (AppIcons.grocery, l10n.verticalGrocery),
      Vertical.parcel => (AppIcons.parcels, l10n.verticalParcels),
      Vertical.dineIn => (AppIcons.dineIn, l10n.verticalDineIn),
    };
    // Restaurants is the one service this version of the app can order from.
    final open = tile.live && tile.vertical == Vertical.restaurants;
    return ServiceTile(
      icon: icon,
      label: label,
      accent: open,
      onPressed: open ? _showRestaurants : null,
      badge: open ? null : l10n.comingSoon,
      semanticLabel: open ? null : l10n.comingSoonLabel(label),
    );
  }
}

/// Where we deliver, the greeting, and the account button.
class _Header extends StatelessWidget {
  const new({required this.showDeliverTo});

  final bool showDeliverTo;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final c = AppColors.of(context);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (showDeliverTo) ...[
                Row(
                  children: [
                    Icon(AppIcons.location, size: 14, color: c.primary),
                    const SizedBox(width: AppSpace.s4),
                    Flexible(
                      child: Text(
                        l10n.deliverToCurrentLocation,
                        style: AppText.caption.copyWith(color: c.text),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
              ],
              Semantics(
                header: true,
                child: Text(
                  l10n.homeTitle,
                  style: AppText.title1.copyWith(color: c.text),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: AppSpace.s12),
        GlassIconButton(
          icon: AppIcons.account,
          semanticLabel: l10n.account,
          onPressed: () => _showAccount(context),
        ),
      ],
    );
  }

  void _showAccount(BuildContext context) {
    final session = context.read<SessionCubit>();
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      elevation: 0,
      builder: (sheetContext) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpace.s12),
          child: GlassSheet(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Semantics(
                  header: true,
                  child: Text(
                    AppLocalizations.of(sheetContext).account,
                    style: AppText.title3,
                  ),
                ),
                const SizedBox(height: AppSpace.s16),
                AppButton(
                  label: AuthLocalizations.of(sheetContext).signOut,
                  kind: AppButtonKind.ghost,
                  onPressed: () {
                    // Close first: the sheet sits above the screen that
                    // signing out replaces.
                    Navigator.of(sheetContext).pop();
                    unawaited(session.signOut());
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Shapes of tiles and cards while home loads.
class _Loading extends StatelessWidget {
  const new();

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    Widget block(double height, double radius) => Container(
      height: height,
      decoration: ShapeDecoration(
        color: c.tintPrimary,
        shape: RoundedSuperellipseBorder(
          borderRadius: BorderRadius.all(Radius.circular(radius)),
        ),
      ),
    );
    Widget tiles() => Row(
      children: [
        for (var i = 0; i < 3; i++) ...[
          if (i > 0) const SizedBox(width: AppSpace.s8),
          Expanded(child: block(76, AppRadius.md)),
        ],
      ],
    );
    return Semantics(
      label: AppLocalizations.of(context).loadingRestaurants,
      child: ExcludeSemantics(
        child: Padding(
          padding: _side,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              tiles(),
              const SizedBox(height: AppSpace.s8),
              tiles(),
              const SizedBox(height: AppSpace.s24),
              block(200, AppRadius.lg),
              const SizedBox(height: AppSpace.s16),
              block(200, AppRadius.lg),
            ],
          ),
        ),
      ),
    );
  }
}

/// Explains why location is needed, with the one action that fixes it.
class _LocationPrompt extends StatelessWidget {
  const new({required this.problem});

  final LocationProblem problem;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final cubit = context.read<HomeCubit>();
    return switch (problem) {
      LocationProblem.notAllowed => _Message(
        icon: AppIcons.location,
        title: l10n.locationAskTitle,
        body: l10n.locationAskBody,
        action: l10n.locationAskAction,
        onAction: cubit.allowLocation,
      ),
      LocationProblem.blocked => _Message(
        icon: AppIcons.location,
        title: l10n.locationBlockedTitle,
        body: l10n.locationBlockedBody,
        action: l10n.openSettings,
        onAction: cubit.openSettings,
      ),
      LocationProblem.off => _Message(
        icon: AppIcons.location,
        title: l10n.locationOffTitle,
        body: l10n.locationOffBody,
        action: l10n.openSettings,
        onAction: cubit.openSettings,
      ),
      LocationProblem.notFound => _Message(
        icon: AppIcons.location,
        title: l10n.locationNotFoundTitle,
        body: l10n.locationNotFoundBody,
        action: l10n.tryAgain,
        onAction: cubit.start,
      ),
    };
  }
}

/// The stores could not be loaded: says why, and offers to try again.
class _LoadFailed extends StatelessWidget {
  const new({required this.failure, required this.onRetry});

  final Failure failure;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return _Message(
      icon: AppIcons.alert,
      title: l10n.loadFailedTitle,
      body: failure is NetworkFailure
          ? l10n.loadFailedNetwork
          : l10n.loadFailedServer,
      action: l10n.tryAgain,
      onAction: onRetry,
    );
  }
}

/// A short message on a solid card, with an optional action.
class _Message extends StatelessWidget {
  const new({
    required this.icon,
    required this.title,
    required this.body,
    this.action,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String body;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Padding(
      padding: _side,
      child: DecoratedBox(
        decoration: ShapeDecoration(
          color: c.surface,
          shape: const RoundedSuperellipseBorder(
            borderRadius: BorderRadius.all(Radius.circular(AppRadius.lg)),
          ),
          shadows: AppMaterials.of(context).cardShadows,
        ),
        child: Padding(
          padding: const EdgeInsets.all(AppSpace.s20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, size: 28, color: c.primary),
              const SizedBox(height: AppSpace.s12),
              Semantics(
                header: true,
                child: Text(
                  title,
                  style: AppText.title3.copyWith(color: c.text),
                ),
              ),
              const SizedBox(height: 6),
              Text(body, style: AppText.body.copyWith(color: c.textMuted)),
              if (action case final action?) ...[
                const SizedBox(height: AppSpace.s16),
                AppButton(label: action, onPressed: onAction),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
