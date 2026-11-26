'use strict';

const assert = require('node:assert/strict');
const ROUTE_HEADING_SELECTOR = '#root .wrap h1, #root .wrap h2, #root .wrap h3, #root .wrap h4, #root .wrap h5, #root .wrap h6, #root .wrap [role="heading"]';

async function tabToControl(page, control, description, key = 'Tab') {
  assert.ok(key === 'Tab' || key === 'Shift+Tab', `${description}: unsupported keyboard traversal key`);
  assert.equal(await control.count(), 1, `${description}: expected one keyboard target`);
  assert.equal(await control.isVisible(), true, `${description}: keyboard target must be visible`);
  if (await control.evaluate(element => document.activeElement === element)) return;

  const limit = (await page.locator('a[href], button:not([disabled]), summary, input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])').count()) + 1;
  for (let step = 0; step < limit; step += 1) {
    await page.keyboard.press(key);
    if (await control.evaluate(element => document.activeElement === element)) return;
  }
  assert.fail(`${description}: Tab order did not reach the visible control`);
}

async function openDisclosureByUser(disclosure) {
  assert.equal(await disclosure.count(), 1, 'expected one disclosure control');
  assert.equal(await disclosure.isVisible(), true, 'disclosure must be visible before interaction');
  const summary = disclosure.locator(':scope > summary');
  assert.equal(await summary.isVisible(), true, 'disclosure summary must be visible');
  if (!(await disclosure.evaluate(element => element.open))) await summary.click();
  assert.equal(await disclosure.evaluate(element => element.open), true, 'disclosure must be open after user interaction');
  const body = disclosure.locator(':scope > :not(summary)').first();
  if (await body.count()) assert.equal(await body.isVisible(), true, 'expanded disclosure content must be visible');
  return disclosure;
}

async function navigateToVisibleRoute(page, route) {
  assert.match(route, /^[a-z0-9-]+$/, 'route must be a canonical navigation key');
  const width = page.viewportSize().width;
  let surface = width >= 1181 ? '.tabs-desktop' : width > 620 ? '.tabs-mobile' : '#investBottomNav';
  let visibleAction = page.locator(`${surface} [onclick*="go('${route}')"]`).first();

  if (width <= 620 && !(await visibleAction.count())) {
    const drawer = page.locator('#investMenuDrawer');
    if (await drawer.getAttribute('aria-hidden') !== 'false') {
      const more = page.getByRole('button', { name: 'Abrir navegação complementar' });
      assert.equal(await more.isVisible(), true, `${route}: Mais must be visible before opening secondary navigation`);
      await more.click();
      await page.waitForFunction(() => document.querySelector('#investMenuDrawer')?.getAttribute('aria-hidden') === 'false');
    }
    surface = '#investMenuDrawer';
    visibleAction = page.locator(`${surface} [onclick*="go('${route}')"]`).first();
  }

  assert.equal(await visibleAction.count(), 1, `${route}: expected one navigation control in the active navigation surface`);
  const group = visibleAction.locator('xpath=ancestor::details[1]');
  if (await group.count()) {
    await openDisclosureByUser(group);
  }

  assert.equal(await visibleAction.isVisible(), true, `${route}: route must be visible after opening its navigation group`);
  assert.equal(await visibleAction.isEnabled(), true, `${route}: route must be enabled`);
  await visibleAction.click();
  await page.waitForFunction(key => S?.tab === key, route);
  await page.waitForFunction(selector => document.activeElement?.matches(selector), ROUTE_HEADING_SELECTOR);
  assert.equal(await visibleAction.getAttribute('aria-current'), 'page', `${route}: selected destination must be announced`);

  const content = page.locator('#root .wrap');
  assert.equal(await content.isVisible(), true, `${route}: route content must be visible`);
  assert.ok((await content.innerText()).trim().length > 20, `${route}: route content must not be empty`);
  const heading = content.getByRole('heading').first();
  assert.ok(await heading.count(), `${route}: route title must be present`);
  assert.ok((await heading.innerText()).trim().length > 0, `${route}: route title must not be empty`);
  assert.equal(await heading.evaluate(element => document.activeElement === element), true, `${route}: navigation must move focus to the new route title`);
  return { content, heading, action: visibleAction };
}

async function navigateToGroupedRouteByKeyboard(page, route) {
  assert.match(route, /^[a-z0-9-]+$/, 'route must be a canonical navigation key');
  const width = page.viewportSize().width;
  let surface = width >= 1181 ? '.tabs-desktop' : width > 620 ? '.tabs-mobile' : '#investBottomNav';
  let action = page.locator(`${surface} [onclick*="go('${route}')"]`).first();

  if (width <= 620 && !(await action.count())) {
    const more = page.getByRole('button', { name: 'Abrir navegação complementar' });
    await tabToControl(page, more, `${route}: Mais`);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#investMenuDrawer')?.getAttribute('aria-hidden') === 'false');
    surface = '#investMenuDrawer';
    action = page.locator(`${surface} [onclick*="go('${route}')"]`).first();
  }

  assert.equal(await action.count(), 1, `${route}: expected one keyboard navigation control`);
  const group = action.locator('xpath=ancestor::details[1]');
  assert.equal(await group.count(), 1, `${route}: keyboard route must belong to a disclosure group`);
  const summary = group.locator(':scope > summary');
  await tabToControl(page, summary, `${route}: group summary`);
  assert.equal(await summary.evaluate(element => document.activeElement === element), true, `${route}: group summary must receive keyboard focus`);

  if (await group.evaluate(element => element.open)) {
    await page.keyboard.press('Enter');
    assert.equal(await group.evaluate(element => element.open), false, `${route}: Enter must close an open group`);
    assert.equal(await summary.evaluate(element => document.activeElement === element), true, `${route}: closing group must retain focus on summary`);
    assert.equal(await action.isVisible(), false, `${route}: route must be hidden while group is closed`);
  }

  await page.keyboard.press('Enter');
  assert.equal(await group.evaluate(element => element.open), true, `${route}: Enter must open the group`);
  assert.equal(await summary.evaluate(element => document.activeElement === element), true, `${route}: opening group must retain focus on summary`);

  const focusableCount = await group.locator('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])').count();
  let reached = false;
  for (let step = 0; step <= focusableCount; step += 1) {
    await page.keyboard.press('Tab');
    if (await action.evaluate(element => document.activeElement === element)) {
      reached = true;
      break;
    }
    assert.equal(await group.evaluate(element => element.contains(document.activeElement)), true, `${route}: keyboard focus must traverse group controls in order`);
  }
  assert.equal(reached, true, `${route}: Tab order must reach nested navigation control`);
  assert.equal(await action.isVisible(), true, `${route}: keyboard-reached destination must be visible`);
  assert.equal(await action.isEnabled(), true, `${route}: keyboard-reached destination must be enabled`);
  await page.keyboard.press('Enter');
  await page.waitForFunction(key => S?.tab === key, route);
  await page.waitForFunction(selector => document.activeElement?.matches(selector), ROUTE_HEADING_SELECTOR);
  assert.equal(await action.getAttribute('aria-current'), 'page', `${route}: keyboard activation must announce selected destination`);

  const content = page.locator('#root .wrap');
  assert.equal(await content.isVisible(), true, `${route}: route content must be visible after keyboard activation`);
  assert.ok((await content.innerText()).trim().length > 20, `${route}: route content must not be empty after keyboard activation`);
  const heading = content.getByRole('heading').first();
  assert.ok(await heading.count(), `${route}: route title must be present after keyboard activation`);
  assert.equal(await heading.evaluate(element => document.activeElement === element), true, `${route}: keyboard navigation must move focus to the new route title`);
  return { group, summary, action, content };
}

module.exports = { navigateToVisibleRoute, navigateToGroupedRouteByKeyboard, openDisclosureByUser, tabToControl };
