/**
 * TGG Browser Agent — the task/orchestration layer on top of the engine.
 *
 * A task is a named list of declarative steps. Each step is executed in order
 * against one browser session; assertions decide pass/fail from the live page,
 * never from an assumption. A step may opt into `continueOnError` for
 * exploratory work, but any failed step fails the task unless `optional` is set.
 */
import { join } from 'node:path';

export class StepFailure extends Error {}

function describe(target) {
  return typeof target === 'string' ? target : JSON.stringify(target);
}

export class TggBrowserAgent {
  constructor({ baseURL, engine, evidenceDir }) {
    this.baseURL = baseURL;
    this.engine = engine;
    this.evidenceDir = evidenceDir;
    this.results = [];
  }

  url(pathname) {
    if (/^https?:\/\//.test(pathname)) return pathname;
    return new URL(pathname, this.baseURL).toString();
  }

  /**
   * Run one task.
   * @param {object} task
   * @param {string} task.name
   * @param {string} [task.viewport]
   * @param {boolean} [task.video]
   * @param {Array<object>} task.steps
   * @param {Function} [task.setup] runs once after the session opens
   */
  async run(task) {
    const { name, viewport = 'desktop', video = false, steps = [], setup } = task;
    const session = await this.engine.session({ name, viewport, video });
    const values = {};
    const stepResults = [];
    const startedAt = Date.now();
    let failure = null;

    const record = (step, status, detail, error = null, extra = {}) => {
      stepResults.push({
        index: stepResults.length,
        action: Object.keys(step).find((key) => !['optional', 'continueOnError', 'label', 'note'].includes(key)) || 'step',
        label: step.label || null,
        status,
        detail: detail ?? null,
        error,
        at: Date.now(),
        ...extra,
      });
    };

    try {
      if (setup) await setup({ session, values, agent: this });
      for (const step of steps) {
        const optional = Boolean(step.optional);
        try {
          const detail = await this.#execute(step, { session, values });
          record(step, optional ? 'optional' : 'passed', detail);
        } catch (error) {
          const message = String(error?.message || error).split('\n')[0];
          record(step, optional ? 'optional-failed' : 'failed', null, message);
          if (!optional && !step.continueOnError) {
            failure = message;
            break;
          }
        }
      }
    } catch (error) {
      failure = String(error?.message || error).split('\n')[0];
    }

    const evidence = session.evidence();
    const screenshots = stepResults.map((step) => step.screenshot).filter(Boolean);
    const result = {
      name,
      viewport: session.viewport,
      baseURL: this.baseURL,
      status: failure ? 'failed' : stepResults.some((step) => step.status === 'failed') ? 'failed' : 'passed',
      failure,
      startedAt,
      durationMs: Date.now() - startedAt,
      steps: stepResults,
      screenshots,
      values,
      evidence,
      video: session.video,
    };
    const closed = await session.close();
    if (closed.video) result.video = closed.video;
    this.results.push(result);
    return result;
  }

  /** A step's assertion runs after its action; `goto` used to swallow it. */
  async #check(step, context) {
    const fn = step.check;
    if (typeof fn !== 'function') throw new StepFailure('assert step needs a check function');
    const verdict = await fn({ session: context.session, values: context.values, page: context.session.page, agent: this });
    if (verdict === false || verdict == null) throw new StepFailure(step.assert || 'assertion failed');
    if (typeof verdict === 'object') {
      if (verdict.ok === false) throw new StepFailure(verdict.detail || step.assert || 'assertion failed');
      return verdict.detail ?? step.assert ?? 'assertion passed';
    }
    return typeof verdict === 'string' ? verdict : step.assert || 'assertion passed';
  }

  async #execute(step, context) {
    const { session, values } = context;
    if ('goto' in step) {
      const result = await session.goto(this.url(step.goto));
      if (step.expectStatus != null && result.status !== step.expectStatus) {
        throw new StepFailure(`expected HTTP ${step.expectStatus}, got ${result.status} for ${step.goto}`);
      }
      const navigation = `${step.goto} → HTTP ${result.status ?? 'n/a'}`;
      if (!step.check && !('assert' in step)) return navigation;
      return `${navigation} · ${await this.#check(step, context)}`;
    }
    if ('click' in step) {
      await session.click(step.click);
      return `clicked ${describe(step.click)}`;
    }
    if ('tap' in step) {
      await session.tap(step.tap);
      return `tapped ${describe(step.tap)}`;
    }
    if ('fill' in step) {
      await session.fill(step.fill, step.value ?? '');
      return `filled ${describe(step.fill)}`;
    }
    if ('press' in step) {
      await session.press(step.press);
      return `pressed ${step.press}`;
    }
    if ('hold' in step) {
      await session.hold(step.hold, step.ms ?? 600);
      return `held ${step.hold} for ${step.ms ?? 600}ms`;
    }
    if ('scroll' in step) {
      await session.scroll(step.scroll, step.x ?? 0);
      return `scrolled ${step.scroll}px`;
    }
    if ('waitFor' in step) {
      await session.waitFor(step.waitFor, { timeout: step.timeout ?? 20000 });
      return `visible: ${describe(step.waitFor)}`;
    }
    if ('waitForFunction' in step) {
      const fn = step.waitForFunction;
      await session.waitForFunction(new Function(`return (${fn})`), step.arg ?? null, step.timeout ?? 20000);
      return 'function satisfied';
    }
    if ('screenshot' in step) {
      const file = await session.screenshot(step.screenshot, { fullPage: Boolean(step.fullPage) });
      return file;
    }
    if ('saveAs' in step) {
      if (!('evaluate' in step)) throw new StepFailure('saveAs requires evaluate');
      values[step.saveAs] = await session.evaluate(new Function(`return (${step.evaluate})`), step.arg ?? null);
      return `${step.saveAs} = ${JSON.stringify(values[step.saveAs]).slice(0, 300)}`;
    }
    if ('evaluate' in step) {
      const value = await session.evaluate(new Function(`return (${step.evaluate})`), step.arg ?? null);
      return JSON.stringify(value).slice(0, 800);
    }
    if ('assert' in step || 'check' in step) {
      return this.#check(step, context);
    }
    if (typeof step.run === 'function') {
      const value = await step.run({ session, values, page: session.page, agent: this });
      return typeof value === 'string' ? value : JSON.stringify(value ?? null).slice(0, 500);
    }
    throw new StepFailure(`unknown step: ${describe(Object.keys(step))}`);
  }
}

/** Assertion helper: throws a readable message when the condition is false. */
export function expect(condition, message) {
  if (!condition) throw new StepFailure(message);
  return message;
}

export function evidencePath(evidenceDir, ...parts) {
  return join(evidenceDir, ...parts);
}
