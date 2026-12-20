import { expect, test, type Page } from '@playwright/test';

const WORKSPACE_KEY = 'ef_ent_test_standardized_forms_key';

async function setupWorkspace(
  page: Page,
  path: string,
  options?: {
    datasets?: Array<{ id: string; name: string; description?: string; visibility?: string; status: string; created_at: string }>;
    policies?: Array<{ id: string; name: string; description?: string; is_active: boolean; created_at: string }>;
  }
) {
  const datasets = [...(options?.datasets ?? [])];
  const policies = [...(options?.policies ?? [])];

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;

    if (pathname === '/api/v1/connection') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { organization_id: 'org-1' } }),
      });
    }

    if (pathname === '/api/v1/projects' && req.method() === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: 'proj-1',
                name: 'Primary Workspace',
                status: 'active',
                created_at: '2026-12-01T00:00:00Z',
              },
            ],
            meta: { total_items: 1 },
          },
        }),
      });
    }

    if (pathname === '/api/v1/datasets/' && req.method() === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { items: datasets, meta: { total_items: datasets.length } },
        }),
      });
    }

    if (pathname === '/api/v1/policies' && req.method() === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { items: policies, meta: { total_items: policies.length } },
        }),
      });
    }

    if (pathname === '/api/v1/providers' && req.method() === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [{ id: 'prov-1', name: 'Google Gemini', key: 'gemini', description: 'Gemini' }],
            meta: { total_items: 1 },
          },
        }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { items: [], meta: { total_items: 0 } } }),
    });
  });

  await page.addInitScript((key) => {
    sessionStorage.setItem('evalforge_connection', key);
  }, WORKSPACE_KEY);

  await page.goto(path);
  return { datasets, policies };
}

test('dataset modal validates required, whitespace, max-length, and creates with toast persistence', async ({
  page,
}) => {
  const state = await setupWorkspace(page, '/projects/proj-1/datasets');
  let postCount = 0;

  await page.route('**/api/v1/datasets/?*', async (route) => {
    if (route.request().method() === 'POST') {
      postCount++;
      const body = route.request().postDataJSON();
      const created = {
        id: `ds-${postCount}`,
        name: body.name,
        description: body.description ?? '',
        visibility: 'private',
        status: 'active',
        created_at: '2026-12-20T00:00:00Z',
      };
      state.datasets.unshift(created);
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: created }),
      });
    }
    return route.fallback();
  });

  await page.getByRole('button', { name: 'New dataset', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Create dataset' })).toBeVisible();

  // Empty & whitespace-only validation
  await dialog.getByRole('button', { name: 'Create dataset', exact: true }).click();
  await expect(dialog.getByText('Dataset name is required.')).toBeVisible();
  await expect(dialog.getByLabel(/Dataset name/)).toBeFocused();
  expect(postCount).toBe(0);

  await dialog.getByLabel(/Dataset name/).fill('   ');
  await dialog.getByRole('button', { name: 'Create dataset', exact: true }).click();
  await expect(dialog.getByText('Dataset name is required.')).toBeVisible();
  expect(postCount).toBe(0);

  // Max length 255 / 2000 enforcement and counters
  await dialog.getByLabel(/Dataset name/).fill('d'.repeat(260));
  await expect(dialog.getByLabel(/Dataset name/)).toHaveValue('d'.repeat(255));
  await expect(dialog.getByText('255/255')).toBeVisible();

  await dialog.getByLabel(/Description/).fill('x'.repeat(2010));
  await expect(dialog.getByLabel(/Description/)).toHaveValue('x'.repeat(2000));
  await expect(dialog.getByText('2000/2000')).toBeVisible();

  // Valid creation
  await dialog.getByLabel(/Dataset name/).fill('Support QA Golden Set');
  await dialog.getByLabel(/Description/).fill('Prompt and reference pairs');
  await dialog.getByRole('button', { name: 'Create dataset', exact: true }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText('Dataset created')).toBeVisible();
  await expect(page.getByText('Support QA Golden Set', { exact: true })).toBeVisible();
  expect(postCount).toBe(1);

  // Toast survives route transition inside WorkspaceShell
  await page.getByRole('link', { name: 'Evaluations' }).first().click();
  await expect(page.getByText('Dataset created')).toBeVisible();
});

test('dataset modal handles API errors, preserves input, and blocks duplicate submit & Escape while pending', async ({
  page,
}) => {
  await setupWorkspace(page, '/projects/proj-1/datasets');
  let postCount = 0;

  await page.route('**/api/v1/datasets/?*', async (route) => {
    if (route.request().method() === 'POST') {
      postCount++;
      if (postCount === 1) {
        return route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Forbidden for this workspace.' }),
        });
      }
      await new Promise((r) => setTimeout(r, 250));
      return route.abort('failed');
    }
    return route.fallback();
  });

  const openBtn = page.getByRole('button', { name: 'New dataset', exact: true });
  await openBtn.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/Dataset name/).fill('Safety Regression Set');
  await dialog.getByLabel(/Description/).fill('Preserved description');

  // 403 error preserves inputs
  await dialog.getByRole('button', { name: 'Create dataset', exact: true }).click();
  await expect(dialog.getByText('Forbidden for this workspace.')).toBeVisible();
  await expect(dialog.getByLabel(/Dataset name/)).toHaveValue('Safety Regression Set');
  await expect(dialog.getByLabel(/Description/)).toHaveValue('Preserved description');

  // Editing clears API error
  await dialog.getByLabel(/Dataset name/).fill('Safety Regression Set v2');
  await expect(dialog.getByText('Forbidden for this workspace.')).toBeHidden();

  // Pending request blocks Escape and duplicate clicks, then shows network error
  const submitBtn = dialog.getByRole('button', { name: /Create dataset|Creating dataset/ });
  await submitBtn.click();
  await expect(dialog.getByRole('button', { name: 'Creating dataset…' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Unable to reach the backend/)).toBeVisible();
  expect(postCount).toBe(2);

  // Escape works when idle and restores focus
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(openBtn).toBeFocused();
});

test('policy modal validates JSON object and ConfirmModal handles delete confirmation safely', async ({
  page,
}) => {
  const state = await setupWorkspace(page, '/projects/proj-1/policy', {
    policies: [
      {
        id: 'pol-1',
        name: 'Existing Policy',
        description: 'Baseline',
        is_active: true,
        created_at: '2026-12-01T00:00:00Z',
      },
    ],
  });

  await page.route('**/api/v1/policies/pol-1', async (route) => {
    if (route.request().method() === 'DELETE') {
      state.policies.length = 0;
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fallback();
  });

  // Policy JSON validation
  await page.getByRole('button', { name: 'New policy', exact: true }).click();
  const createDialog = page.getByRole('dialog');
  await createDialog.getByLabel(/Policy name/).fill('Release Gate');
  await createDialog.getByLabel(/Policy rules/).fill('{invalid json');
  await createDialog.getByRole('button', { name: 'Create policy', exact: true }).click();
  await expect(createDialog.getByText(/Enter valid JSON in policy rules/i)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(createDialog).toBeHidden();

  // Delete confirmation via ConfirmModal
  await page.getByRole('button', { name: 'View Existing Policy' }).click();
  const detailsDialog = page.getByRole('dialog');
  await expect(detailsDialog.getByRole('heading', { name: 'Existing Policy' })).toBeVisible();
  await detailsDialog.getByRole('button', { name: 'Delete', exact: true }).click();

  const confirmDialog = page.getByRole('dialog');
  await expect(confirmDialog.getByRole('heading', { name: 'Delete this record?' })).toBeVisible();
  await expect(confirmDialog.getByText('This action cannot be undone.')).toBeVisible();
  await confirmDialog.getByRole('button', { name: 'Delete record', exact: true }).click();

  await expect(confirmDialog).toBeHidden();
  await expect(page.getByText('Record deleted')).toBeVisible();
});

test('dataset modal supports dark theme and mobile viewport without overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await setupWorkspace(page, '/projects/proj-1/datasets');
  await page.getByLabel('Color theme').selectOption('system');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('button', { name: 'New dataset', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeLessThanOrEqual(390);
  expect(box!.height).toBeLessThanOrEqual(844);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
  ).toBeTruthy();
});
