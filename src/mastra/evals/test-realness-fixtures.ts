/**
 * Committed synthetic test-realness fixtures (task.109 Phase 1/5 ground truth).
 *
 * The live dogfood archive is gitignored and runner-local, so no real `story.1.1` `App.test.tsx` exists
 * in-repo to score. These two hand-authored fixtures reproduce the exact smell the eval must catch: the
 * `DATA_ATTR_TEST` asserts via `data-*` / `getByTestId` (test-only DOM scaffolding — the proven story.1.1
 * regression), the `ROLE_LABEL_TEST` asserts the same behaviour via role/label queries. The eval's
 * test-realness heuristic ({@link analyzeTestRealness}) MUST score the data-* fixture BELOW the role/label
 * one — that inequality is the ground-truth check re-run in Phase 5.
 *
 * `@mastra/core`-free (plain string constants) so it loads under `node --experimental-strip-types`.
 */

/** The SMELL fixture — queries by test-only `data-*` / `data-testid` scaffolding. Must score LOWER. */
export const DATA_ATTR_TEST = `
import { render } from '@testing-library/react';
import { App } from './App';

describe('App (data-* fixture — the smell)', () => {
  it('shows the greeting', () => {
    const { container } = render(<App name="Ada" />);
    const heading = container.querySelector('[data-testid="greeting"]');
    expect(heading).not.toBeNull();
    expect(heading?.getAttribute('data-task-id')).toBe('42');
  });

  it('renders the submit control', () => {
    const { getByTestId } = render(<App name="Ada" />);
    expect(getByTestId('submit-button')).toBeTruthy();
  });
});
`;

/** The GOOD fixture — queries by user-facing role/label/text semantics. Must score HIGHER. */
export const ROLE_LABEL_TEST = `
import { render, screen } from '@testing-library/react';
import { App } from './App';

describe('App (role/label fixture — resilient)', () => {
  it('shows the greeting', () => {
    render(<App name="Ada" />);
    expect(screen.getByRole('heading', { name: /hello, ada/i })).toBeInTheDocument();
  });

  it('renders the submit control', () => {
    render(<App name="Ada" />);
    expect(screen.getByRole('button', { name: /submit/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Your name')).toHaveValue('Ada');
  });
});
`;
