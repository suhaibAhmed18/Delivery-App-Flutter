import 'package:design_system/design_system.dart';
import 'package:material_ui/material_ui.dart';

/// The shared layout of the auth screens: the ambient backdrop with one thick
/// glass card, centred, scrolling when the text is large or the keyboard is
/// up.
class AuthFrame extends StatelessWidget {
  const new({required this.title, required this.children, super.key});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: AmbientBackdrop(
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(AppSpace.s20),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: GlassSurface(
                  thickness: GlassThickness.thick,
                  borderRadius: const BorderRadius.all(
                    Radius.circular(AppRadius.xl),
                  ),
                  padding: const EdgeInsets.all(AppSpace.s24),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Semantics(
                        header: true,
                        child: Text(title, style: AppText.title1),
                      ),
                      const SizedBox(height: AppSpace.s12),
                      ...children,
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// A problem the user should read, on a solid surface so its colour keeps
/// its tested contrast over any glass. Screen readers announce it.
class AuthAlert extends StatelessWidget {
  const new(this.message, {super.key});

  final String message;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Semantics(
      liveRegion: true,
      child: DecoratedBox(
        decoration: ShapeDecoration(
          color: c.surface,
          shape: RoundedSuperellipseBorder(
            borderRadius: const BorderRadius.all(Radius.circular(AppRadius.sm)),
            side: BorderSide(color: c.danger),
          ),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpace.s12,
            vertical: AppSpace.s12,
          ),
          child: Text(
            message,
            style: AppText.callout.copyWith(color: c.danger),
          ),
        ),
      ),
    );
  }
}

/// A small text action inside the card, at least 48 by 48.
class AuthTextAction extends StatelessWidget {
  const new({required this.label, required this.onPressed, super.key});

  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final color = DefaultTextStyle.of(context).style.color;
    return Pressable(
      onPressed: onPressed,
      child: Opacity(
        opacity: onPressed == null ? 0.6 : 1,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: AppSize.minTarget),
          child: Center(
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: AppText.button.copyWith(
                color: color,
                decoration: TextDecoration.underline,
                decorationColor: color,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
