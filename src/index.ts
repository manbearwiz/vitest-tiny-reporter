import c from 'tinyrainbow';
import type { SerializedError } from 'vitest';
import type {
  Reporter,
  TestModule,
  TestRunEndReason,
  Vitest,
} from 'vitest/node';

type Outcome = 'passed' | 'failed' | 'skipped' | 'todo' | 'pending' | 'queued';

export default class TinyReporter implements Reporter {
  // biome-ignore lint/style/noNonNullAssertion: Non-null assertion is allowed here because the onInit method is called before any other method
  ctx: Vitest = undefined!;
  protected verbose = false;

  onInit(ctx: Vitest) {
    this.ctx = ctx;
  }

  onTestRunEnd(
    testModules: ReadonlyArray<TestModule>,
    unhandledErrors: ReadonlyArray<SerializedError>,
    reason: TestRunEndReason,
  ) {
    const tests = testModules.flatMap((testModule) =>
      Array.from(testModule.children.allTests()),
    );

    this.printSummary(
      testModules.map((testModule) => testModule.state()),
      tests.map((test) =>
        test.options.mode === 'todo' ? 'todo' : test.result().state,
      ),
      unhandledErrors.length,
      reason,
    );
  }

  private printSummary(
    files: Outcome[],
    tests: Outcome[],
    errorCount: number,
    reason: TestRunEndReason,
  ) {
    const { logger } = this.ctx;
    const failure = this.describeFailure(files, tests, errorCount, reason);

    const passed = !failure;
    const status = passed ? '\u2714 PASS' : '\u2716 FAIL';
    const statusColor = passed ? c.green : c.red;

    logger.log(
      `${statusColor(c.bold(c.inverse(` ${status} `)))} ${statusColor(
        failure ?? 'All tests passed',
      )}`,
    );
    logger.log(this.padTitle('Test Files'), this.formatOutcomes(files));
    logger.log(this.padTitle('Tests'), this.formatOutcomes(tests));

    if (errorCount) {
      logger.log(
        this.padTitle('Errors'),
        c.bold(c.red(this.pluralize(errorCount, 'error'))),
      );
    }

    if (!passed) {
      process.exitCode ||= 1;
    }
  }

  private describeFailure(
    files: Outcome[],
    tests: Outcome[],
    errorCount: number,
    reason: TestRunEndReason,
  ): string | undefined {
    const failedTests = tests.filter((i) => i === 'failed').length;
    if (failedTests) {
      return `${this.pluralize(failedTests, 'test')} failed`;
    }

    // A file can fail without a failed test, e.g. on import, syntax or hook errors.
    const failedFiles = files.filter((i) => i === 'failed').length;
    if (failedFiles) {
      return `${this.pluralize(failedFiles, 'test file')} failed`;
    }

    if (errorCount) {
      return this.pluralize(errorCount, 'error');
    }

    if (reason === 'interrupted') {
      return 'Test run interrupted';
    }

    const unfinishedFiles = files.filter(
      (i) => i === 'pending' || i === 'queued',
    ).length;
    if (unfinishedFiles) {
      return `${this.pluralize(unfinishedFiles, 'test file')} did not finish`;
    }

    // Only trust a 'failed' reason when there are no files: Vitest 3.0 derives it
    // from process.exitCode, which stays set after a failed run in watch mode.
    if (!files.length && reason === 'failed') {
      return 'No test files found';
    }

    return undefined;
  }

  private pluralize(count: number, noun: string) {
    return `${count} ${noun}${count > 1 ? 's' : ''}`;
  }

  padTitle = (str: string) => c.dim(`${str.padStart(11)} `);

  private formatOutcomes(outcomes: Outcome[]) {
    if (!outcomes.length) {
      return c.dim('no tests');
    }

    const passed = outcomes.filter((i) => i === 'passed').length;
    const failed = outcomes.filter((i) => i === 'failed').length;
    const skipped = outcomes.filter((i) => i === 'skipped').length;
    const todo = outcomes.filter((i) => i === 'todo').length;

    return (
      [
        failed && c.bold(c.red(`${failed} failed`)),
        passed && c.bold(c.green(`${passed} passed`)),
        skipped && c.yellow(`${skipped} skipped`),
        todo && c.gray(`${todo} todo`),
      ]
        .filter(Boolean)
        .join(c.dim(' | ')) + c.gray(` (${outcomes.length})`)
    );
  }
}
