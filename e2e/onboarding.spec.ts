import { expect, test } from '@playwright/test';
import { LOADS } from '../src/content/loads';
import {
  activeRifle,
  collectErrors,
  itemIds,
  sceneField,
  tapItem,
  waitForScene,
  type RifleProbe,
} from './helpers';

// A new player's three steps, by touch: Mirage's hello, the load, the scope. What the
// title is reached with is the rifle that was picked.

for (const load of LOADS) {
  test(`onboarding: ${load.name} becomes the rifle`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/?mute&save=fresh');
    await waitForScene(page, 'OnboardingScene');
    await tapItem(page, 'OnboardingScene', 'next');
    await tapItem(page, 'OnboardingScene', `load-${load.id}`);
    await tapItem(page, 'OnboardingScene', 'done');
    await waitForScene(page, 'TitleScene');

    const rifle = await activeRifle(page);
    expect(rifle.name).toBe(load.name);
    expect(rifle.system).toBe('imperial');
    expect(rifle.mv).toBe(load.mv);
    expect(rifle.bc).toBe(load.bc);
    expect(rifle.weight).toBe(load.weight);
    expect(rifle.scope.unit).toBe('mil');
    expect(errors).toEqual([]);
  });
}

test('onboarding: metres, and a scope in MOA, are what the title is reached with', async ({
  page,
}) => {
  const errors = collectErrors(page);
  const load = LOADS[1];
  if (!load) throw new Error('no second load');
  await page.goto('/?mute&save=fresh');
  await tapItem(page, 'OnboardingScene', 'next');
  // UNITS sits with the loads, so the first card is in the player's own units.
  await tapItem(page, 'OnboardingScene', 'system');
  await expect
    .poll(async () => (await sceneField<RifleProbe>(page, 'draft')).system)
    .toBe('metric');
  await tapItem(page, 'OnboardingScene', `load-${load.id}`);

  // BACK returns to the loads with the pick kept; the load again goes on to the scope.
  await tapItem(page, 'OnboardingScene', 'back');
  await expect.poll(() => itemIds(page)).toContain('custom');
  await tapItem(page, 'OnboardingScene', `load-${load.id}`);

  const before = (await sceneField<RifleProbe>(page, 'draft')).scope;
  await tapItem(page, 'OnboardingScene', 'unit');
  await expect
    .poll(async () => (await sceneField<RifleProbe>(page, 'draft')).scope.unit)
    .not.toBe(before.unit);
  await tapItem(page, 'OnboardingScene', 'plane');
  await expect
    .poll(async () => (await sceneField<RifleProbe>(page, 'draft')).scope.plane)
    .not.toBe(before.plane);
  const picked = (await sceneField<RifleProbe>(page, 'draft')).scope;
  expect(picked.unit).toBe('moa');
  expect(picked.plane).toBe('sfp');
  // The pattern always belongs to the unit.
  expect(picked.pattern).toMatch(/^moa/);

  await tapItem(page, 'OnboardingScene', 'done');
  await waitForScene(page, 'TitleScene');
  const rifle = await activeRifle(page);
  expect(rifle.name).toBe(load.name);
  expect(rifle.system).toBe('metric');
  // Metres a second, from the preset's feet a second.
  expect(rifle.mv).toBeGreaterThan(load.mv / 3.4);
  expect(rifle.mv).toBeLessThan(load.mv / 3.2);
  expect(rifle.scope).toEqual(picked);
  expect(errors).toEqual([]);
});

test('onboarding: ENTER MY OWN goes on to the rifle screen', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=fresh');
  await tapItem(page, 'OnboardingScene', 'next');
  await tapItem(page, 'OnboardingScene', 'custom');
  await tapItem(page, 'OnboardingScene', 'done');
  await waitForScene(page, 'RifleScene');
  await tapItem(page, 'RifleScene', 'back');
  await waitForScene(page, 'TitleScene');
  expect(errors).toEqual([]);
});
