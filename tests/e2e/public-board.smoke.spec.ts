import { expect, test } from '@playwright/test';

test('visitors see the public board and a way to sign in', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'LendLoop', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Available tools' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in to lend or borrow' })).toBeVisible();
});

test('visitors can open sign-in with the keyboard and recover when services are unavailable', async ({
  page,
}) => {
  await page.goto('/');
  const signIn = page.getByRole('link', { name: 'Sign in to lend or borrow' });

  await page.keyboard.press('Tab');
  await expect(signIn).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('heading', { name: 'Board unavailable' })).toBeVisible();

  await page.getByRole('link', { name: 'Return to LendLoop' }).click();
  await expect(page.getByRole('heading', { name: 'LendLoop', level: 1 })).toBeVisible();
});

test('direct links to the lending board explain when services are unavailable', async ({
  page,
}) => {
  await page.goto('/tools');
  await expect(page.getByRole('heading', { name: 'Board unavailable' })).toBeVisible();
  await expect(page.getByText('Sign-in and lending are currently unavailable.')).toBeVisible();
});
