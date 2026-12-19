import { Check, Eraser, Signature } from '@phosphor-icons/react'
import { useRef, useState, type PointerEvent } from 'react'
import { Button } from './ui'

interface Props {
  onConfirm: (signaturePng: string) => void
  saving: boolean
}

/** Use a fixed drawing buffer so a change in viewport width never erases a signature. */
export function SignaturePad({ onConfirm, saving }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stroke = useRef<{ id: number; x: number; y: number } | null>(null)
  const [hasInk, setHasInk] = useState(false)
  const [drawing, setDrawing] = useState(false)

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const surface = event.currentTarget
    const rect = surface.getBoundingClientRect()
    return {
      x: (event.clientX - rect.left) * surface.width / rect.width,
      y: (event.clientY - rect.top) * surface.height / rect.height,
    }
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (saving || stroke.current || !event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    stroke.current = { id: event.pointerId, ...point(event) }
    setDrawing(true)
  }

  function draw(event: PointerEvent<HTMLCanvasElement>) {
    const from = stroke.current
    if (saving || !from || from.id !== event.pointerId) return
    const context = event.currentTarget.getContext('2d')
    if (!context) return
    const to = point(event)
    if (Math.hypot(to.x - from.x, to.y - from.y) < 2) return
    context.beginPath()
    context.lineWidth = 5
    context.strokeStyle = '#0b1e3c'
    context.lineCap = 'round'
    context.moveTo(from.x, from.y)
    context.lineTo(to.x, to.y)
    context.stroke()
    stroke.current = { id: event.pointerId, ...to }
    setHasInk(true)
  }

  function finish(event: PointerEvent<HTMLCanvasElement>) {
    if (stroke.current?.id !== event.pointerId) return
    if (event.type === 'pointerup') draw(event)
    stroke.current = null
    setDrawing(false)
  }

  function clear() {
    const surface = canvas.current
    if (surface) surface.getContext('2d')?.clearRect(0, 0, surface.width, surface.height)
    setHasInk(false)
  }

  function confirm() {
    if (!canvas.current || !hasInk || drawing || saving) return
    onConfirm(canvas.current.toDataURL('image/png').split(',')[1])
  }

  return (
    <div className="mt-4 border-t border-gray-200 pt-3">
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="text-base font-semibold">Your signature</h3>
        <Button variant="ghost" size="sm" disabled={saving || drawing || !hasInk} onClick={clear} className="-mr-2 min-h-11">
          <Eraser size={18} aria-hidden />Clear
        </Button>
      </div>
      <div className="relative overflow-hidden rounded-xl border border-dashed border-brand-300 bg-brand-50/40">
        <div aria-hidden className="pointer-events-none absolute inset-x-4 bottom-1/4 border-b border-brand-200" />
        {!hasInk && !drawing && (
          <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-gray-600">
            <Signature size={24} />Sign here
          </div>
        )}
        <canvas
          ref={canvas}
          width={960}
          height={420}
          aria-label="Draw your signature with a finger, pen or mouse"
          className="relative block w-full cursor-crosshair touch-none select-none"
          onPointerDown={start}
          onPointerMove={draw}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
        />
      </div>
      <p className="mt-3 mb-4 text-sm text-gray-600">By signing, you confirm the enrolment details above. You can’t change your signature after you confirm.</p>
      <Button block disabled={drawing || !hasInk} loading={saving} onClick={confirm}>
        {!saving && <Check size={19} weight="bold" aria-hidden />}
        {saving ? 'Saving signature…' : 'Confirm signature'}
      </Button>
    </div>
  )
}
