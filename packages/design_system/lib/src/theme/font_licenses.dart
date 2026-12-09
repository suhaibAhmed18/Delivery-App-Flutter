import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Adds the SIL Open Font License texts of the bundled fonts to the app's
/// licences page, as the licence requires. Call once from `main()`.
void registerFontLicenses() {
  LicenseRegistry.addLicense(() async* {
    for (final (family, file) in const [
      ('Manrope', 'OFL-Manrope.txt'),
      ('Bricolage Grotesque', 'OFL-BricolageGrotesque.txt'),
    ]) {
      final text = await rootBundle.loadString(
        'packages/design_system/fonts/$file',
      );
      yield LicenseEntryWithLineBreaks([family], text);
    }
  });
}
