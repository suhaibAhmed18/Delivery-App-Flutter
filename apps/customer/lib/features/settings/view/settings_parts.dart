import 'package:design_system/design_system.dart';
import 'package:material_ui/material_ui.dart';

/// A back button and the screen's title, over the backdrop.
class ScreenHeader extends StatelessWidget {
  const new({required this.title, super.key});

  final String title;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Row(
      children: [
        GlassIconButton(
          icon: AppIcons.back,
          semanticLabel: MaterialLocalizations.of(context).backButtonTooltip,
          onPressed: () => Navigator.of(context).maybePop(),
        ),
        const SizedBox(width: AppSpace.s12),
        Expanded(
          child: Semantics(
            header: true,
            child: Text(title, style: AppText.title1.copyWith(color: c.text)),
          ),
        ),
      ],
    );
  }
}

/// A group of settings on one solid card, under its [title] if it has one.
class SettingsSection extends StatelessWidget {
  const new({required this.children, this.title, super.key});

  final String? title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpace.s20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (title case final title?)
            Padding(
              padding: const EdgeInsets.only(
                left: AppSpace.s4,
                bottom: AppSpace.s8,
              ),
              child: Semantics(
                header: true,
                child: Text(
                  title,
                  style: AppText.label.copyWith(color: c.text),
                ),
              ),
            ),
          DecoratedBox(
            decoration: ShapeDecoration(
              color: c.surface,
              shape: const RoundedSuperellipseBorder(
                borderRadius: BorderRadius.all(Radius.circular(AppRadius.lg)),
              ),
              shadows: AppMaterials.of(context).cardShadows,
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: AppSpace.s4),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final (i, child) in children.indexed) ...[
                    if (i > 0)
                      Divider(
                        height: 1,
                        thickness: 1,
                        indent: 52,
                        endIndent: AppSpace.s16,
                        color: c.border.withValues(alpha: 0.25),
                      ),
                    child,
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One setting: an icon, its name and its current value. With [onPressed]
/// it is a button that ends in [trailing] (a chevron by default); an
/// [action] such as signing out ends in nothing. A [destructive] row is red.
class SettingsRow extends StatelessWidget {
  const new({
    required this.icon,
    required this.label,
    this.value,
    this.trailing,
    this.onPressed,
    this.action = false,
    this.destructive = false,
    super.key,
  });

  final IconData icon;
  final String label;
  final String? value;
  final IconData? trailing;
  final VoidCallback? onPressed;
  final bool action;
  final bool destructive;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final value = this.value;
    final onPressed = this.onPressed;
    final ink = destructive ? c.danger : c.text;
    final content = Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpace.s16,
        vertical: AppSpace.s12,
      ),
      child: Row(
        children: [
          Icon(icon, size: 20, color: destructive ? c.danger : c.primary),
          const SizedBox(width: AppSpace.s16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: AppText.body.copyWith(color: ink)),
                if (value != null && value.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(
                    value,
                    style: AppText.caption.copyWith(color: c.textMuted),
                  ),
                ],
              ],
            ),
          ),
          if (onPressed != null && !action) ...[
            const SizedBox(width: AppSpace.s8),
            Icon(trailing ?? AppIcons.next, size: 18, color: c.textMuted),
          ],
        ],
      ),
    );
    if (onPressed == null) {
      // Read out as one line: "Email, sam@example.com".
      return MergeSemantics(child: content);
    }
    return Pressable(onPressed: onPressed, child: content);
  }
}

/// A setting with a few exclusive choices shown as chips.
class SettingsChoice<T> extends StatelessWidget {
  const new({
    required this.icon,
    required this.label,
    required this.options,
    required this.selected,
    required this.onChanged,
    super.key,
  });

  final IconData icon;
  final String label;
  final List<(T, String)> options;
  final T selected;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpace.s16,
        AppSpace.s12,
        AppSpace.s16,
        AppSpace.s12,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 20, color: c.primary),
              const SizedBox(width: AppSpace.s16),
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    label,
                    style: AppText.body.copyWith(color: c.text),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpace.s12),
          AppChoiceChips<T>(
            wrap: true,
            options: options,
            selected: selected,
            onChanged: onChanged,
          ),
        ],
      ),
    );
  }
}
