import { useEffect, useState } from 'react'
import { PanResponder } from 'react-native'

interface BlockDragOptions {
  /** Turns the way the finger went, in points, into where the block would start. */
  toStart: (distance: number) => number
  onDrop: (start: number) => void
  onDragChange: (isDragging: boolean) => void
}

/** A PanResponder forgets a running gesture when it is made again, so this one reads its options late. */
function createDrag() {
  let options: (BlockDragOptions & { show: (start: number | null) => void }) | null = null
  let isLifted = false
  let isMoving = false

  const end = () => {
    isLifted = false
    isMoving = false
    options?.show(null)
    options?.onDragChange(false)
  }
  const { panHandlers } = PanResponder.create({
    onMoveShouldSetPanResponderCapture: () => isLifted,
    // The press below ends as soon as the drag takes over, which must not put the block down.
    onPanResponderGrant: () => {
      isMoving = true
    },
    onPanResponderMove: (_event, { dy }) => options?.show(options.toStart(dy)),
    onPanResponderRelease: (_event, { dy }) => {
      options?.onDrop(options.toStart(dy))
      end()
    },
    onPanResponderTerminate: end,
    onPanResponderTerminationRequest: () => false,
  })

  return {
    update: (next: typeof options) => {
      options = next
    },
    panHandlers,
    lift: () => {
      isLifted = true
      options?.show(options.toStart(0))
      options?.onDragChange(true)
    },
    /** The finger left without having moved. */
    release: () => {
      if (isLifted && !isMoving) end()
    },
    /** The block is gone, and no gesture will say so. */
    cancel: () => {
      if (isLifted) end()
    },
  }
}

/** Lifts a block with a long press and moves it with the finger, until it is let go. */
export function useBlockDrag({ toStart, onDrop, onDragChange }: BlockDragOptions) {
  const [movedStart, setMovedStart] = useState<number | null>(null)
  const [drag] = useState(createDrag)
  useEffect(() => {
    drag.update({ toStart, onDrop, onDragChange, show: setMovedStart })
  }, [drag, toStart, onDrop, onDragChange])
  useEffect(() => drag.cancel, [drag])
  const { panHandlers, lift, release } = drag
  return { movedStart, panHandlers, lift, release }
}
