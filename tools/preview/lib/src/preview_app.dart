import 'package:design_preview/src/sample_data.dart';
import 'package:design_preview/src/screens/aisle_screen.dart';
import 'package:design_preview/src/screens/home_screen.dart';
import 'package:design_preview/src/screens/restaurant_screen.dart';
import 'package:design_preview/src/screens/tracking_screen.dart';
import 'package:design_system/design_system.dart';
import 'package:material_ui/material_ui.dart';

enum PreviewScreen {
  home('Home'),
  aisle('Aisle'),
  restaurant('Restaurant'),
  tracking('Tracking');

  new(this.label);

  final String label;
}

/// The reference screens under every theme, glass mode and text size.
class PreviewApp extends StatefulWidget {
  const new({
    this.screen = PreviewScreen.home,
    this.dark = false,
    this.glass = GlassMode.full,
    this.textScale = 1,
    super.key,
  });

  final PreviewScreen screen;
  final bool dark;
  final GlassMode glass;
  final double textScale;

  @override
  State<PreviewApp> createState() => _PreviewAppState();
}

class _PreviewAppState extends State<PreviewApp> {
  late PreviewScreen _screen = widget.screen;
  late bool _dark = widget.dark;
  late GlassMode _glass = widget.glass;
  late double _textScale = widget.textScale;

  final _grocery = Basket(byId(groceries), {
    'avocado': 2,
    'strawberries': 1,
    'bread': 1,
    'milk': 1,
  });
  final _dinner = Basket(byId(menu), {'ragu': 1, 'bowl': 1});

  @override
  void dispose() {
    _grocery.dispose();
    _dinner.dispose();
    super.dispose();
  }

  void _go(PreviewScreen screen) => setState(() => _screen = screen);

  Widget _buildScreen() {
    void home() => _go(PreviewScreen.home);
    return KeyedSubtree(
      key: ValueKey(_screen),
      child: switch (_screen) {
        PreviewScreen.home => HomeScreen(
          basket: _grocery,
          onOpenAisle: () => _go(PreviewScreen.aisle),
          onOpenRestaurant: () => _go(PreviewScreen.restaurant),
        ),
        PreviewScreen.aisle => AisleScreen(basket: _grocery, onBack: home),
        PreviewScreen.restaurant => RestaurantScreen(
          basket: _dinner,
          onBack: home,
        ),
        PreviewScreen.tracking => TrackingScreen(onBack: home),
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final controls = _Controls(
      screen: _screen,
      dark: _dark,
      glass: _glass,
      textScale: _textScale,
      onScreen: _go,
      onDark: (value) => setState(() => _dark = value),
      onGlass: (value) => setState(() => _glass = value),
      onTextScale: (value) => setState(() => _textScale = value),
    );

    return MaterialApp(
      title: 'Greenhouse preview',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: _dark ? ThemeMode.dark : ThemeMode.light,
      home: GlassScope(
        mode: _glass,
        child: Scaffold(
          body: BackdropGroup(
            child: AmbientBackdrop(
              child: LayoutBuilder(
                builder: (context, box) {
                  final wide = box.maxWidth >= 760 && box.maxHeight >= 640;
                  final media = MediaQuery.of(context);
                  final scaler = TextScaler.linear(_textScale);
                  if (wide) {
                    return SafeArea(
                      child: Column(
                        children: [
                          Padding(
                            padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
                            child: controls,
                          ),
                          Expanded(
                            child: Padding(
                              padding: const EdgeInsets.only(bottom: 24),
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                child: _PhoneFrame(
                                  media: media,
                                  textScaler: scaler,
                                  child: _buildScreen(),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    );
                  }
                  return Column(
                    children: [
                      SafeArea(
                        bottom: false,
                        child: SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
                          child: controls,
                        ),
                      ),
                      Expanded(
                        child: MediaQuery(
                          data: media
                              .removePadding(removeTop: true)
                              .copyWith(textScaler: scaler),
                          child: _buildScreen(),
                        ),
                      ),
                    ],
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// A phone-sized frame for wide windows, with a status bar and home
/// indicator inset.
class _PhoneFrame extends StatelessWidget {
  const new({
    required this.media,
    required this.textScaler,
    required this.child,
  });

  final MediaQueryData media;
  final TextScaler textScaler;
  final Widget child;

  static const _screen = Size(390, 844);
  static const _insets = EdgeInsets.only(top: 47, bottom: 34);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(9),
      decoration: const ShapeDecoration(
        color: Color(0xFF0B110D),
        shape: RoundedSuperellipseBorder(
          borderRadius: BorderRadius.all(Radius.circular(58)),
          side: BorderSide(color: Color(0x1FFFFFFF)),
        ),
        shadows: [
          BoxShadow(
            color: Color(0x8C0E1712),
            offset: Offset(0, 40),
            blurRadius: 80,
            spreadRadius: -40,
          ),
        ],
      ),
      child: ClipRSuperellipse(
        borderRadius: const BorderRadius.all(Radius.circular(49)),
        child: SizedBox.fromSize(
          size: _screen,
          child: MediaQuery(
            data: media.copyWith(
              size: _screen,
              padding: _insets,
              viewPadding: _insets,
              viewInsets: EdgeInsets.zero,
              textScaler: textScaler,
            ),
            child: Material(type: MaterialType.transparency, child: child),
          ),
        ),
      ),
    );
  }
}

class _Controls extends StatelessWidget {
  const new({
    required this.screen,
    required this.dark,
    required this.glass,
    required this.textScale,
    required this.onScreen,
    required this.onDark,
    required this.onGlass,
    required this.onTextScale,
  });

  final PreviewScreen screen;
  final bool dark;
  final GlassMode glass;
  final double textScale;
  final ValueChanged<PreviewScreen> onScreen;
  final ValueChanged<bool> onDark;
  final ValueChanged<GlassMode> onGlass;
  final ValueChanged<double> onTextScale;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    Widget control(String label, Widget child) => Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: AppText.caption.copyWith(
            color: c.text,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 6),
        child,
      ],
    );
    // The controls keep their own size; only the screens follow the text
    // size being previewed.
    return MediaQuery.withNoTextScaling(
      child: Wrap(
        spacing: 20,
        runSpacing: 14,
        crossAxisAlignment: WrapCrossAlignment.end,
        children: [
          Padding(
            padding: const EdgeInsets.only(right: 12, bottom: 8),
            child: Semantics(
              header: true,
              child: Text(
                'Greenhouse, in glass',
                style: AppText.title2.copyWith(color: c.text),
              ),
            ),
          ),
          control(
            'Screen',
            GlassSegmentedSwitch<PreviewScreen>(
              options: [for (final s in PreviewScreen.values) (s, s.label)],
              selected: screen,
              onChanged: onScreen,
            ),
          ),
          control(
            'Theme',
            GlassSegmentedSwitch<bool>(
              options: const [(false, 'Light'), (true, 'Dark')],
              selected: dark,
              onChanged: onDark,
            ),
          ),
          control(
            'Glass',
            GlassSegmentedSwitch<GlassMode>(
              options: const [
                (GlassMode.full, 'Full'),
                (GlassMode.reduced, 'Reduced'),
                (GlassMode.solid, 'Solid'),
              ],
              selected: glass,
              onChanged: onGlass,
            ),
          ),
          control(
            'Text size',
            GlassSegmentedSwitch<double>(
              options: const [(1.0, '100%'), (1.3, '130%'), (2.0, '200%')],
              selected: textScale,
              onChanged: onTextScale,
            ),
          ),
        ],
      ),
    );
  }
}
