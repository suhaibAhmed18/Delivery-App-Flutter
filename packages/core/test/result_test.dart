import 'package:core/core.dart';
import 'package:test/test.dart';

void main() {
  group('Result', () {
    test('maps a success and passes a failure through', () {
      const Result<int> ok = Ok(2);
      const Result<int> err = Err(ConflictFailure());

      expect(ok.map((v) => v * 10), const Ok(20));
      expect(err.map((v) => v * 10), const Err<int>(ConflictFailure()));
    });

    test('forces both outcomes to be handled', () {
      String describe(Result<int> result) => result.when(
        ok: (v) => 'ok $v',
        err: (f) => switch (f) {
          NetworkFailure() => 'offline',
          UnauthenticatedFailure() => 'sign in',
          ConflictFailure() => 'refresh',
          ServerFailure(:final code) => 'server $code',
          UnexpectedFailure() => 'unexpected',
        },
      );

      expect(describe(const Ok(1)), 'ok 1');
      expect(describe(const Err(NetworkFailure())), 'offline');
      expect(
        describe(const Err(ServerFailure('not_allowed'))),
        'server not_allowed',
      );
    });
  });
}
