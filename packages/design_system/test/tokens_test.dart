import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import '../tool/generate_tokens.dart' as generator;

String _read(String path) =>
    File(path).readAsStringSync().replaceAll('\r\n', '\n');

void main() {
  final tokens = generator.readTokens();

  test('the Flutter tokens match tokens.json', () {
    expect(
      _read(generator.dartOutPath),
      generator.renderDart(tokens),
      reason: 'Run `dart run tool/generate_tokens.dart` in design_system.',
    );
  });

  test("the admin's CSS variables match tokens.json", () {
    expect(
      _read(generator.cssOutPath),
      generator.renderCss(tokens),
      reason: 'Run `dart run tool/generate_tokens.dart` in design_system.',
    );
  });
}
