import { test, expect } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';

test('IEOIR smoke test: login -> create incident -> ack -> resolve', async ({ page }) => {
  // 1. Login as Command Operator
  await page.goto(`${BASE_URL}/login`);
  await page.fill('#login-phone', '+919861000002');
  await page.fill('#login-pin', '1234');
  await page.click('button[type="submit"]');

  await expect(page).toHaveURL(/\/command\/evt_bhubaneswar_2025/);
  await expect(page.getByText('IEOIR by Team Kinetix')).toBeVisible();

  // 2. Navigate to Field App and create an incident
  await page.click('a[href="/field/evt_bhubaneswar_2025"]');
  await expect(page).toHaveURL(/\/field\/evt_bhubaneswar_2025/);
  await page.getByRole('button', { name: 'Report Incident' }).first().click();

  const title = `Smoke Test Incident ${Date.now()}`;
  await page.fill('#field-title', title);
  await page.getByRole('button', { name: 'Submit Incident' }).click();
  await expect(page.getByText('Incident reported and dispatched')).toBeVisible();

  // 3. Return to Command Center, open the incident, ack, and resolve
  await page.click('a[href="/command/evt_bhubaneswar_2025"]');
  await expect(page.getByText(title)).toBeVisible({ timeout: 5000 });
  await page.getByText(title).click();

  await expect(page).toHaveURL(/\/command\/evt_bhubaneswar_2025\/incidents\//);
  await page.getByRole('button', { name: 'Acknowledge Incident' }).click();
  await expect(page.getByRole('button', { name: 'Resolve Incident' })).toBeVisible();

  await page.fill(
    '#resolution-note',
    'Verified on site by response team and cleared safely.'
  );
  await page.getByRole('button', { name: 'Resolve Incident' }).click();
  await expect(page.getByText('Resolution Note')).toBeVisible();
});
