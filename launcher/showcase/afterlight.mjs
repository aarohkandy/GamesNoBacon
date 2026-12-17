// Start in a fresh browser context at the game's title screen. Everything
// before play() is normal unrecorded traversal of the opening chapters.
async function advance(page, ...scenes) {
  for (const id of scenes) {
    const scene = page.locator(`#screen[data-scene="${id}"]`)
    const line = scene.locator('.dialogue')
    await line.waitFor({ timeout: 10_000 })
    for (let count = 0; await line.isVisible(); count++) {
      if (count >= 16) throw new Error(`Stuck in Afterlight dialogue at ${id}`)
      const index = await scene.getAttribute('data-line')
      await line.click()
      await page.locator(`#screen[data-scene="${id}"][data-line="${index}"] .dialogue`)
        .waitFor({ state: 'detached', timeout: 3000 })
    }
  }
}

export async function prepareLantern(page) {
  await page.locator('[data-do="new"]').click()
  await advance(page, 'returns')
  await page.locator('[data-object="pencil"]').click()
  await page.locator('[data-take="seam"]').click()
  await advance(page, 'notebook', 'wick')
  await page.locator('.lantern-world.ready').waitFor({ timeout: 25_000 })
  await page.locator('[data-inspect="0"][aria-pressed="true"]').waitFor()
  await page.waitForTimeout(700)
}

export async function playLantern(page) {
  const { width, height } = page.viewportSize()
  await page.waitForTimeout(650)
  await page.mouse.move(width * .66, height * .54)
  await page.mouse.down()
  try {
    await page.mouse.move(width * .53, height * .61, { steps: 44 })
  } finally {
    await page.mouse.up()
  }
  await page.waitForTimeout(900)
  for (const [detail, hold] of [[1, 2200], [0, 1200], [2, 2250]]) {
    await page.locator(`[data-inspect="${detail}"]`).click()
    await page.locator(`[data-inspect="${detail}"][aria-pressed="true"]`).waitFor()
    await page.waitForTimeout(hold)
  }
  await page.locator('[data-choice="listen"]').click()
  await page.locator('#screen[data-scene="recording"] .dialogue').waitFor()
  await page.waitForTimeout(1600)
}

export async function prepare(page) {
  await prepareLantern(page)
  await page.locator('[data-choice="listen"]').click()
  await advance(page, 'recording', 'wake')
  await page.locator('[data-choice="ours"]').click()
  await advance(page, 'home', 'call')
  await page.locator('.at-auto').click()
  await advance(page, 'answer', 'passage')
  await page.locator('.harbor-world.ready').waitFor({ timeout: 35_000 })
  await page.locator('[data-sail]').waitFor()
  // Center the helm view after hovering the tuner and wait for the scene fade.
  const { width, height } = page.viewportSize()
  await page.mouse.move(width / 2, height / 2)
  await page.waitForTimeout(850)
}

export async function play(page) {
  await page.waitForTimeout(650)
  await page.locator('[data-sail]').click()
  const onCourse = page.locator('.gate-message span').filter({ hasText: 'Hold course' })
  await page.keyboard.down('w')
  try {
    // Use the pilot's actual cues, so speed and frame rate can vary. A missed
    // gate must fail this take rather than silently showing a failed crossing.
    for (const [gate, key] of ['a', 'd'].entries()) {
      await page.keyboard.down(key)
      try {
        await onCourse.waitFor({ timeout: 6500 })
      } finally {
        await page.keyboard.up(key)
      }
      await page.locator('.gate-progress .passed').nth(gate)
        .waitFor({ state: 'attached', timeout: 10_000 })
    }
    await page.waitForTimeout(850)
  } finally {
    await page.keyboard.up('w')
  }
}
