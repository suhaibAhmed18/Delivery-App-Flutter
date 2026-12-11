import 'package:flutter/widgets.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

/// The one icon set (Lucide, ISC licence). Feature code uses these names, never
/// the icon package directly, so the set stays consistent and swappable.
///
/// Apps call `LucideIcons.forceCompileTimeTreeShaking()` at the start of
/// `main()` so release builds drop the stroke weights that are not used.
abstract final class AppIcons {
  // Navigation.
  static const IconData home = LucideIcons.house;
  static const IconData search = LucideIcons.search;
  static const IconData orders = LucideIcons.receiptText;
  static const IconData account = LucideIcons.circleUser;
  static const IconData back = LucideIcons.chevronLeft;
  static const IconData close = LucideIcons.x;
  static const IconData forward = LucideIcons.arrowRight;
  static const IconData filter = LucideIcons.slidersHorizontal;

  // Actions.
  static const IconData add = LucideIcons.plus;
  static const IconData remove = LucideIcons.minus;
  static const IconData check = LucideIcons.check;
  static const IconData show = LucideIcons.eye;
  static const IconData hide = LucideIcons.eyeOff;
  static const IconData favourite = LucideIcons.heart;
  static const IconData call = LucideIcons.phone;
  static const IconData chat = LucideIcons.messageCircle;

  // Services, one per vertical.
  static const IconData grocery = LucideIcons.shoppingBasket;
  static const IconData restaurants = LucideIcons.utensils;
  static const IconData shops = LucideIcons.store;
  static const IconData pickUp = LucideIcons.shoppingBag;
  static const IconData parcels = LucideIcons.package;
  static const IconData dineIn = LucideIcons.ticketPercent;

  // Status and details.
  static const IconData rating = LucideIcons.star;
  static const IconData time = LucideIcons.clock;
  static const IconData location = LucideIcons.mapPin;
  static const IconData courier = LucideIcons.bike;
  static const IconData info = LucideIcons.info;
  static const IconData alert = LucideIcons.circleAlert;

  // Account and settings.
  static const IconData email = LucideIcons.mail;
  static const IconData appearance = LucideIcons.sunMoon;
  static const IconData language = LucideIcons.languages;
  static const IconData document = LucideIcons.fileText;
  static const IconData privacy = LucideIcons.shieldCheck;
  static const IconData licences = LucideIcons.scrollText;
  static const IconData external = LucideIcons.externalLink;
  static const IconData next = LucideIcons.chevronRight;
  static const IconData signOut = LucideIcons.logOut;
  static const IconData delete = LucideIcons.trash2;
}
