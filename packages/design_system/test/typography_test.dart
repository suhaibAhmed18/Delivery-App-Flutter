import 'dart:io';

import 'package:design_system/src/tokens/tokens.g.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'helpers/fonts.dart';

double _width(String text, TextStyle style) {
  final painter = TextPainter(
    text: TextSpan(text: text, style: style),
    textDirection: TextDirection.ltr,
  )..layout();
  final width = painter.width;
  painter.dispose();
  return width;
}

void main() {
  setUpAll(loadBrandFonts);

  test('the bundled fonts are the files the licence covers', () {
    for (final file in [
      'fonts/Manrope-Variable.ttf',
      'fonts/BricolageGrotesque-Variable.ttf',
      'fonts/OFL-Manrope.txt',
      'fonts/OFL-BricolageGrotesque.txt',
    ]) {
      expect(File(file).existsSync(), isTrue, reason: file);
    }
    expect(
      File('fonts/OFL-Manrope.txt').readAsStringSync(),
      contains('SIL Open Font License, Version 1.1'),
    );
  });

  test('weight reaches the variable font alongside the optical size axis', () {
    const sample = 'Picked today, at your door tonight.';
    final regular = _width(
      sample,
      AppText.title1.copyWith(fontWeight: FontWeight.w400),
    );
    final bold = _width(sample, AppText.title1);
    expect(bold, greaterThan(regular));
  });

  test('Manrope draws at the requested weight, not its 200 default', () {
    const sample = 'Search groceries, dishes, shops';
    final light = _width(
      sample,
      AppText.callout.copyWith(fontWeight: FontWeight.w200),
    );
    final medium = _width(sample, AppText.callout);
    expect(medium, greaterThan(light));
  });

  test('prices use tabular figures, running text does not', () {
    expect(
      _width(r'$11.11', AppText.price),
      moreOrLessEquals(_width(r'$88.88', AppText.price)),
    );
    expect(
      _width('1111', AppText.callout),
      isNot(moreOrLessEquals(_width('8888', AppText.callout))),
    );
  });
}
