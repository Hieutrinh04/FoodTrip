export async function openSection(page, label) {
  const picker = page.locator('select[aria-controls="portal-content"]')
  await picker.waitFor({ state: 'attached' })
  if (await picker.isVisible()) await picker.selectOption({ label })
  else await page.locator('nav').getByRole('button', { name: label, exact: true }).click()
}
