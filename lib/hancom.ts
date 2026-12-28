import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'

const token = /\{\{\s*([^{}]+?)\s*\}\}/g
const section = /^Contents\/section\d+\.xml$/
const limit = 16 * 1024 * 1024

function unpack(bytes: Uint8Array) {
  if (bytes.length > limit) throw Error('16MB 이하의 HWPX를 선택하세요.')
  let total = 0
  const entries = unzipSync(bytes, {
    filter(file) {
      total += file.originalSize
      if (total > 48 * 1024 * 1024 || /(^\/|\.\.|\\|^Scripts\/|\.ole$)/i.test(file.name))
        throw Error('압축 해제 크기 또는 포함 개체가 허용 범위를 벗어납니다.')
      return true
    },
  })
  if (
    !entries.mimetype ||
    strFromU8(entries.mimetype).trim() !== 'application/hwp+zip' ||
    !entries['Contents/section0.xml']
  )
    throw Error('한글에서 다른 이름으로 저장한 HWPX를 선택하세요.')
  return entries
}

function parse(bytes: Uint8Array) {
  const xml = new DOMParser().parseFromString(strFromU8(bytes), 'application/xml')
  if (xml.doctype || xml.querySelector('parsererror')) throw Error('양식 XML을 읽을 수 없습니다.')
  return xml
}

function texts(root: Document | Element) {
  return Array.from(root.getElementsByTagNameNS('*', 't'))
}

export function readHwpx(bytes: Uint8Array) {
  return Object.entries(unpack(bytes))
    .filter(([name]) => section.test(name))
    .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
    .map(([, data]) =>
      Array.from(parse(data).getElementsByTagNameNS('*', 'p'))
        .map((p) =>
          texts(p)
            .filter((t) => t.closest('p') === p || t.parentElement?.parentElement === p)
            .map((t) => t.textContent)
            .join(''),
        )
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n')
}

export function renderHwpx(bytes: Uint8Array, fields: Record<string, string>) {
  const files = unpack(bytes)
  let bodies = 0
  for (const name of Object.keys(files).filter((n) => section.test(n))) {
    const xml = parse(files[name])
    for (const p of Array.from(xml.getElementsByTagNameNS('*', 'p'))) {
      const nodes = texts(p).filter((t) => t.parentElement?.parentElement === p)
      const raw = nodes.map((t) => t.textContent).join('')
      const matches = Array.from(raw.matchAll(token))
      if (!matches.length) continue
      for (const lines of Array.from(p.children).filter((x) => x.localName === 'linesegarray')) lines.remove()
      if (
        raw.trim() === '{{본문}}' &&
        nodes.length === 1 &&
        !nodes[0].children.length &&
        !p.getElementsByTagNameNS('*', 'tbl').length &&
        !p.getElementsByTagNameNS('*', 'secPr').length
      ) {
        bodies++
        const lines = fields.본문.split(/\r?\n/)
        nodes[0].textContent = lines[0]
        let prev = p
        for (const line of lines.slice(1)) {
          const next = p.cloneNode(true) as Element
          next.setAttribute('id', '2147483648')
          next.setAttribute('pageBreak', '0')
          texts(next)[0].textContent = line
          prev.after(next)
          prev = next
        }
        continue
      }
      for (const match of matches.reverse()) {
        const key = match[1].trim()
        if (key === '본문') bodies++
        const value = (Object.hasOwn(fields, key) && fields[key]?.trim()) || '[확인 필요 · ' + key + ']'
        const start = match.index!,
          end = start + match[0].length
        let offset = 0
        for (const node of nodes) {
          const content = node.textContent || ''
          const left = offset
          offset += content.length
          if (left >= end || offset <= start) continue
          if (node.children.length) throw Error('변수 내부의 줄바꿈 또는 특수 개체를 제거하세요.')
          const parts = (
            content.slice(0, Math.max(0, start - left)) +
            (left <= start ? value : '') +
            content.slice(Math.max(0, end - left))
          ).split(/\r?\n/)
          node.textContent = parts[0]
          for (const line of parts.slice(1))
            node.append(xml.createElementNS(node.namespaceURI, 'hp:lineBreak'), line)
        }
      }
    }
    files[name] = strToU8(new XMLSerializer().serializeToString(xml))
  }
  if (bodies !== 1) throw Error('양식 본문에 {{본문}}을 한 번만 입력하세요.')
  files['Preview/PrvText.txt'] = strToU8(fields.제목 + '\n' + fields.본문)
  delete files['Preview/PrvImage.png']
  const { mimetype, ...rest } = files
  return zipSync({ mimetype: [mimetype, { level: 0 }], ...rest })
}
