/// Sign-in by email and password, the session kept in the Keychain or
/// Keystore, and a gate that shows each app only to the roles it is for.
library;

export 'l10n/auth_localizations.dart';
export 'src/auth_config.dart';
export 'src/auth_repository.dart';
export 'src/roles.dart';
export 'src/session_cubit.dart';
export 'src/sign_in_cubit.dart';
export 'src/view/auth_gate.dart';
export 'src/view/sign_in_screen.dart' show PasswordField, SignInScreen;
