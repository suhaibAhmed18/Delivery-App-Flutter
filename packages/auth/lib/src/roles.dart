import 'package:equatable/equatable.dart';

/// A role a user can hold. Matches the service and the database.
enum AppRole {
  customer('customer'),
  courier('courier'),
  merchantOwner('merchant_owner'),
  merchantStaff('merchant_staff'),
  support('support'),
  admin('admin');

  new(this.wire);

  /// The spelling used by the service and the database.
  final String wire;

  /// The role spelled [wire], or null for one this app does not know yet.
  static AppRole? fromWire(String wire) =>
      values.where((role) => role.wire == wire).firstOrNull;
}

/// One role held by the user; merchant roles name their store.
final class RoleGrant extends Equatable {
  const new(this.role, {this.storeId});

  final AppRole role;
  final String? storeId;

  @override
  List<Object?> get props => [role, storeId];
}

/// Who may use an app. This only picks the screen to show: the service and
/// the database check roles again on every request.
final class RoleRequirement {
  /// Any signed-in user, as in the customer app.
  const new anySignedIn() : roles = null;

  /// Users holding at least one of [roles].
  const new anyOf(Set<AppRole> this.roles);

  final Set<AppRole>? roles;

  bool isMetBy(Iterable<RoleGrant> grants) {
    final required = roles;
    return required == null || grants.any((g) => required.contains(g.role));
  }
}
