import { chartValues, type RegulationVisual, visualLabels } from './regulationVisuals'

export const visualWidth = 1280
export const visualHeight = 900

function wrap(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, width: number, lineHeight: number, maxLines: number) {
  const lines: string[] = []
  let line = ''
  for (const char of value) {
    if (line && ctx.measureText(line + char).width > width) { lines.push(line); line = char }
    else line += char
  }
  if (line) lines.push(line)
  lines.slice(0, maxLines).forEach((part, i) => ctx.fillText(
    i === maxLines - 1 && lines.length > maxLines ? part.slice(0, -1) + '…' : part, x, y + i * lineHeight,
  ))
}

export function drawVisual(canvas: HTMLCanvasElement, visual: RegulationVisual, active = -1) {
  canvas.width = visualWidth
  canvas.height = visualHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('시각자료를 표시할 수 없습니다.')
  const text = (color: string, font: string) => { ctx.fillStyle = color; ctx.font = font + ' Pretendard, sans-serif' }
  ctx.fillStyle = '#f1f5f9'
  ctx.fillRect(0, 0, visualWidth, visualHeight)
  text('#0f766e', 'bold 25px')
  ctx.fillText([visual.criterion, visualLabels[visual.kind], '검토용 초안'].filter(Boolean).join(' · '), 60, 58)
  text('#0f172a', 'bold 42px')
  wrap(ctx, visual.title || '[제목 입력]', 60, 115, 1160, 50, 2)
  const values = chartValues(visual)
  if (visual.kind === 'bar') {
    if (!values) {
      text('#475569', '32px')
      ctx.fillText('항목·실제 집계값·단위를 모두 입력하세요.', 60, 425)
    } else {
      const max = Math.max(...values, visual.unit.trim() === '%' ? 100 : 1)
      const stride = 570 / visual.rows.length
      visual.rows.forEach((row, i) => {
        const y = 185 + i * stride
        text('#334155', 'bold 27px')
        wrap(ctx, row.label, 60, y + 30, 285, 31, 2)
        ctx.fillStyle = '#e2e8f0'
        ctx.fillRect(365, y + 8, 600, 42)
        ctx.fillStyle = '#0f766e'
        ctx.fillRect(365, y + 8, 600 * values[i] / max, 42)
        text('#0f172a', 'bold 26px')
        wrap(ctx, values[i] + ' ' + visual.unit, 985, y + 38, 235, 30, 2)
      })
    }
  } else {
    const stride = Math.min(146, 570 / visual.rows.length)
    visual.rows.forEach((row, i) => {
      const y = 177 + i * stride
      const highlighted = i === active
      ctx.fillStyle = highlighted ? '#0f766e' : '#ffffff'
      ctx.fillRect(90, y, 1100, stride - 21)
      text(highlighted ? '#ffffff' : '#0f172a', 'bold 31px')
      wrap(ctx, (i + 1) + '. ' + (row.label || '[단계 입력]'), 120, y + 33, 1030, 34, 2)
      if (i < visual.rows.length - 1) {
        text('#0f766e', 'bold 22px')
        ctx.fillText('↓', 628, y + stride - 3)
      }
    })
  }
  text('#475569', '24px')
  wrap(ctx, '근거/자료 기간: ' + (visual.source || '[미확인]'), 60, 798, 1160, 28, 2)
  text('#475569', '22px')
  ctx.fillText('기관 승인 절차 및 실제 기록 대조 필요', 60, 875)
}

export async function visualPng(visual: RegulationVisual) {
  const canvas = document.createElement('canvas')
  drawVisual(canvas, visual)
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((result) => result ? resolve(result) : reject(Error('PNG 생성에 실패했습니다.')), 'image/png'),
  )
  return new Uint8Array(await blob.arrayBuffer())
}
