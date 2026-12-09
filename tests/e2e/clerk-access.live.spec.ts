import { expect, test } from '@playwright/test';

test('a visitor can open the Clerk sign-in form from the public board', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Sign in to lend or borrow' }).click();
  await expect(page).toHaveURL(/\/sign-in(?:[/?]|$)/);
  await expect(page.getByRole('textbox', { name: /email/i })).toBeVisible();
});

test('a visitor who opens the catalog is redirected to sign in', async ({ page }) => {
  await page.goto('/tools');
  await expect(page).toHaveURL(/\/sign-in(?:[/?]|$)/);
  await expect(page.getByRole('textbox', { name: /email/i })).toBeVisible();
});
