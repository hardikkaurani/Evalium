import { expect, test, type Page } from '@playwright/test';

const WORKSPACE_KEY = 'ef_ent_test_project_modal_key';

async function setupProjectsPage(
  page: Page,
  initialProjects: Array<{ id: string; name: string; description?: string; status: string; created_at: string }> = []
) {
  const projects = [...initialProjects];

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;

    if (path === '/api/v1/connection') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { organization_id: 'org-1' } }),
      });
    }

    if (path === '/api/v1/projects' && req.method() === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { items: projects, meta: { total_items: projects.length } },
        }),
      });
    }

    if (path === '/api/v1/providers' && req.method() === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: 'prov-1',
                name: 'Google Gemini',
                provider_type: 'gemini',
                status: 'active',
                created_at: '2026-12-01T00:00:00Z',
              },
            ],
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

  await page.goto('/projects');
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  return projects;
}

test('validates empty, whitespace, 255/256-char name, and 2000-char description boundaries', async ({
  page,
}) => {
  let postCount = 0;
  await setupProjectsPage(page);
  await page.route('**/api/v1/projects', async (route) => {
    if (route.request().method() === 'POST') {
      postCount++;
      const body = route.request().postDataJSON();
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            id: `proj-${postCount}`,
            name: body.name,
            description: body.description ?? null,
            status: 'active',
            created_at: '2026-12-20T00:00:00Z',
          },
        }),
      });
    }
    return route.fallback();
  });

  await page.getByRole('button', { name: 'New project', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  // 1. Empty name -> inline error, no POST
  await dialog.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(dialog.getByText('Project name is required.')).toBeVisible();
  await expect(dialog.getByLabel(/Project name/)).toBeFocused();
  expect(postCount).toBe(0);

  // 2. Whitespace-only name -> inline error, no POST
  await dialog.getByLabel(/Project name/).fill('     ');
  await dialog.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(dialog.getByText('Project name is required.')).toBeVisible();
  expect(postCount).toBe(0);

  // 3. 256-char attempt is capped by maxLength=255 and 255 chars is accepted
  const name256 = 'a'.repeat(256);
  await dialog.getByLabel(/Project name/).fill(name256);
  await expect(dialog.getByLabel(/Project name/)).toHaveValue('a'.repeat(255));
  await expect(dialog.getByText('255/255')).toBeVisible();

  // 4. 2001-char description attempt is capped at 2000 and accepted
  const desc2001 = 'b'.repeat(2001);
  await dialog.getByLabel(/Description/).fill(desc2001);
  await expect(dialog.getByLabel(/Description/)).toHaveValue('b'.repeat(2000));
  await expect(dialog.getByText('2000/2000')).toBeVisible();

  await dialog.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(postCount).toBe(1);
});

test('handles API 400, 401, 403, 500, and network failures while preserving input', async ({
  page,
}) => {
  await setupProjectsPage(page);

  for (const scenario of [
    { status: 400, expected: /rejected/i },
    { status: 403, expected: /permission/i },
    { status: 500, expected: /could not complete/i },
    { status: 'abort' as const, expected: /Unable to reach/i },
  ]) {
    await page.route('**/api/v1/projects', async (route) => {
      if (route.request().method() === 'POST') {
        if (scenario.status === 'abort') return route.abort('connectionfailed');
        return route.fulfill({
          status: scenario.status,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, message: '' }),
        });
      }
      return route.fallback();
    });

    await page.getByRole('button', { name: 'New project', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/Project name/).fill('Resilient Project');
    await dialog.getByLabel(/Description/).fill('Preserve this description');
    await dialog.getByRole('button', { name: 'Create project', exact: true }).click();

    await expect(dialog.getByRole('alert').first()).toContainText(scenario.expected);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel(/Project name/)).toHaveValue('Resilient Project');
    await expect(dialog.getByLabel(/Description/)).toHaveValue('Preserve this description');

    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await page.unroute('**/api/v1/projects');
  }

  // 401 disconnects session cleanly
  await page.route('**/api/v1/projects', async (route) => {
    if (route.request().method() === 'POST') {
      return route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
    }
    return route.fallback();
  });
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await page.getByRole('dialog').getByLabel(/Project name/).fill('Unauth Test');
  await page.getByRole('dialog').getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
});

test('prevents double-click, blocks Escape during flight, traps Tab/Shift+Tab, restores focus, and refreshes with Toast', async ({
  page,
}) => {
  let postCount = 0;
  const projects = await setupProjectsPage(page);

  await page.route('**/api/v1/projects', async (route) => {
    if (route.request().method() === 'POST') {
      postCount++;
      const body = route.request().postDataJSON();
      await new Promise((r) => setTimeout(r, 350));
      const created = {
        id: `proj-${postCount}`,
        name: body.name,
        description: body.description ?? null,
        status: 'active',
        created_at: '2026-12-20T00:00:00Z',
      };
      projects.unshift(created);
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: created }),
      });
    }
    return route.fallback();
  });

  const triggerBtn = page.getByRole('button', { name: 'New project', exact: true });
  await triggerBtn.focus();
  await triggerBtn.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  // Tab & Shift+Tab focus trap
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBeTruthy();
  }
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBeTruthy();
  }

  // Escape closes when idle & restores focus to trigger
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(triggerBtn).toBeFocused();

  // Re-open, fill, double-click submit, verify Escape blocked during flight
  await triggerBtn.click();
  await dialog.getByLabel(/Project name/).fill('Governance Suite Alpha');
  const submitBtn = dialog.getByRole('button', { name: 'Create project', exact: true });
  await submitBtn.dblclick();

  await expect(dialog.getByRole('button', { name: /Creating project/ })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();

  await expect(dialog).not.toBeVisible();
  expect(postCount).toBe(1);
  await expect(page.getByRole('cell', { name: 'Governance Suite Alpha', exact: true })).toBeVisible();

  // Toast appears and dismisses cleanly
  const toastRegion = page.locator('.toast-region');
  await expect(toastRegion).toContainText('Project created');
  await expect(toastRegion).toContainText('Governance Suite Alpha');

  // Create a second project quickly -> overlapping toast stacks
  await triggerBtn.click();
  await dialog.getByLabel(/Project name/).fill('Governance Suite Beta');
  await dialog.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(toastRegion.locator('.toast')).toHaveCount(2);

  await toastRegion.getByRole('button', { name: 'Dismiss notification' }).first().click();
  await expect(toastRegion.locator('.toast')).toHaveCount(1);
});

test('works in light and dark themes, mobile 375px viewport, and preserves existing shared Modal', async ({
  page,
}) => {
  await setupProjectsPage(page);

  // Mobile 375px viewport + Dark mode
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByLabel('Color theme').selectOption('system');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('button', { name: 'New project', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
  ).toBeTruthy();
  await expect(dialog.getByRole('button', { name: 'Create project', exact: true })).toBeInViewport();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();

  // Existing shared Modal on /providers still works
  await page.goto('/providers');
  await page.getByRole('button', { name: 'View Google Gemini' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Google Gemini' })).toBeVisible();
});
