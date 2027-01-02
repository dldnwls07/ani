import { fireEvent, render, screen } from '@testing-library/react-native'
import { processColor, Text } from 'react-native'
import { ChipRow } from '../src/ui/ChipRow'
import { Card } from '../src/ui/primitives'
import { colors } from '../src/ui/theme'

const row = () => screen.getByLabelText('칩')
const edge = (side: 'start' | 'end') => screen.queryByTestId(`chip-fade-${side}`, { includeHiddenElements: true })

async function measure(viewport: number, content: number) {
  await fireEvent(row(), 'layout', { nativeEvent: { layout: { width: viewport } } })
  await fireEvent(row(), 'contentSizeChange', content, 40)
}

const scrollTo = (x: number) => fireEvent.scroll(row(), { nativeEvent: { contentOffset: { x } } })

const chips = (
  <ChipRow accessibilityLabel="칩">
    <Text>카페</Text>
  </ChipRow>
)

describe('ChipRow edge fade', () => {
  it('waits for both sizes before fading', async () => {
    await render(chips)
    await fireEvent(row(), 'contentSizeChange', 500, 40)
    expect(edge('end')).toBeNull()
  })

  it('fades only the sides that hide more chips', async () => {
    await render(chips)
    await measure(300, 500)
    expect(edge('start')).toBeNull()
    expect(edge('end')).toBeOnTheScreen()

    await scrollTo(100)
    expect(edge('start')).toBeOnTheScreen()
    expect(edge('end')).toBeOnTheScreen()

    await scrollTo(200)
    expect(edge('start')).toBeOnTheScreen()
    expect(edge('end')).toBeNull()
  })

  it('has no fade when every chip fits', async () => {
    await render(chips)
    await measure(300, 300)
    for (const x of [0, 30, -30]) {
      await scrollTo(x)
      expect(edge('start')).toBeNull()
      expect(edge('end')).toBeNull()
    }
  })

  it.each([
    ['a card', <Card key="card">{chips}</Card>, colors.card],
    ['the screen', chips, colors.surface],
  ])('fades into the color of %s', async (_name, element, color) => {
    await render(element)
    await measure(300, 500)
    // Native gradient stops are [offset, argb, ...], so the transparent stop is the bare RGB.
    const rgb = Number(processColor(color)) & 0xffffff
    expect(JSON.stringify(screen.toJSON())).toContain(`"gradient":[0,${rgb},1,`)
  })
})
