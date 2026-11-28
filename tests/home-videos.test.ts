import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

describe('home how-to videos', () => {
  it('ships compressed videos, posters, and captions', () => {
    for (const file of [
      'public/videos/operator.mp4',
      'public/videos/operator.jpg',
      'public/videos/operator.en.vtt',
      'public/videos/technician.mp4',
      'public/videos/technician.jpg',
      'public/videos/technician.en.vtt',
    ]) {
      assert.ok(existsSync(join(root, file)), `missing ${file}`)
    }
  })

  it('home page embeds both videos without autoplay', () => {
    const page = readFileSync(join(root, 'app/page.tsx'), 'utf8')
    const component = readFileSync(join(root, 'components/how-to-video.tsx'), 'utf8')
    const source = `${page}
${component}`
    assert.match(page, /See how it works/)
    assert.match(page, /For operators/)
    assert.match(page, /For technicians/)
    assert.match(component, /preload="metadata"/)
    assert.match(component, /playsInline/)
    assert.match(component, /kind="captions"/)
    assert.doesNotMatch(source, /autoPlay|autoplay/)
  })
})
