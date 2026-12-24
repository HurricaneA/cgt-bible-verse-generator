/*
 * A minimal PDF writer: one full-bleed image per page, A4 portrait unless
 * asked for another size (a runsheet can print A4 landscape).
 *
 * Pixels are stored losslessly. Each RGB row gets the PNG "Up" predictor and
 * the whole image is zlib-compressed with the browser's CompressionStream,
 * which is exactly what PDF's FlateDecode with /Predictor 15 expects. At 300
 * DPI that prints and zooms as crisply as the canvas it came from. Browsers
 * without CompressionStream get a high-quality JPEG instead.
 */

export const A4_PT = { width: 595.28, height: 841.89 }

const enc = new TextEncoder()

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** RGBA canvas pixels → RGB rows, each prefixed with PNG filter type 2 (Up). */
function upFiltered(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const stride = w * 3
  const out = new Uint8Array((stride + 1) * h)
  let prev = new Uint8Array(stride)
  let row = new Uint8Array(stride)
  for (let y = 0; y < h; y++) {
    for (let x = 0, s = y * w * 4, i = 0; x < w; x++, s += 4, i += 3) {
      row[i] = rgba[s]
      row[i + 1] = rgba[s + 1]
      row[i + 2] = rgba[s + 2]
    }
    const o = y * (stride + 1)
    out[o] = 2
    for (let i = 0; i < stride; i++) out[o + 1 + i] = (row[i] - prev[i]) & 255
    ;[prev, row] = [row, prev]
  }
  return out
}

interface EncodedImage {
  width: number
  height: number
  dict: string
  data: Uint8Array
}

async function encodeCanvas(canvas: HTMLCanvasElement): Promise<EncodedImage> {
  const { width, height } = canvas
  if (typeof CompressionStream !== 'undefined') {
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
    const data = await deflate(upFiltered(pixels, width, height))
    return {
      width,
      height,
      data,
      dict:
        `/Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 ` +
        `/BitsPerComponent 8 /Columns ${width} >>`,
    }
  }
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.95))
  if (!blob) throw new Error('Could not encode the page')
  return { width, height, data: new Uint8Array(await blob.arrayBuffer()), dict: '/Filter /DCTDecode' }
}

/** PDF text string as UTF-16BE hex, so any title (Tamil included) survives. */
function pdfText(s: string): string {
  let hex = 'FEFF'
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, '0')
  return `<${hex.toUpperCase()}>`
}

/** PDF literal string, for ASCII-only values like a file name. */
function pdfLiteral(s: string): string {
  return `(${s.replace(/[^\x20-\x7e]/g, '_').replace(/[\\()]/g, '\\$&')})`
}

/** A file carried inside the PDF, listed in a reader's attachments panel. */
export interface PdfAttachment {
  name: string
  /** MIME type, e.g. application/json. */
  mime: string
  description: string
  data: Uint8Array
}

export interface PdfOptions {
  /** Every page's size in points; A4 portrait by default. Landscape is the same size turned. */
  pageSize?: { width: number; height: number }
  /** The /Creator in the document's info: the tool that made it. */
  creator?: string
}

/**
 * Builds a PDF from pages painted on demand, one at a time, so only one
 * 300 DPI canvas is ever in memory (phones have tight canvas budgets).
 *
 * An attachment is embedded as the document's source data (PDF 2.0's
 * /AFRelationship /Source), the way draw.io keeps an editable copy of a
 * diagram inside its PDF export.
 */
export async function buildPdf(
  pageCount: number,
  paint: (i: number) => HTMLCanvasElement,
  title: string,
  attachment?: PdfAttachment,
  { pageSize = A4_PT, creator = 'MD checklist' }: PdfOptions = {},
): Promise<Blob> {
  const chunks: Uint8Array[] = []
  const offsets: number[] = []
  let offset = 0
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? enc.encode(part) : part
    chunks.push(bytes)
    offset += bytes.length
  }
  const object = (n: number, ...parts: (string | Uint8Array)[]) => {
    offsets[n] = offset
    push(`${n} 0 obj\n`)
    parts.forEach(push)
    push('\nendobj\n')
  }

  // Header, with the customary binary comment so tools treat it as binary.
  push('%PDF-1.7\n')
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))

  const pageIds = Array.from({ length: pageCount }, (_, i) => 4 + i * 3)
  // The attachment's two objects come after the pages.
  const fileId = 4 + pageCount * 3
  const specId = fileId + 1
  const names = attachment
    ? ` /Names << /EmbeddedFiles << /Names [${pdfLiteral(attachment.name)} ${specId} 0 R] >> >>` +
      ` /AF [${specId} 0 R]`
    : ''
  object(1, `<< /Type /Catalog /Pages 2 0 R${names} >>`)
  object(2, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>`)
  // An ASCII name stays a plain literal, as every earlier file had it.
  const creatorText = /^[\x20-\x7e]*$/.test(creator) ? pdfLiteral(creator) : pdfText(creator)
  object(3, `<< /Title ${pdfText(title)} /Creator ${creatorText} >>`)

  const { width: W, height: H } = pageSize
  for (let i = 0; i < pageCount; i++) {
    const canvas = paint(i)
    const img = await encodeCanvas(canvas)
    // Release the bitmap now rather than whenever GC gets round to it.
    canvas.width = 0
    canvas.height = 0

    const [pageId, contentId, imageId] = [pageIds[i], pageIds[i] + 1, pageIds[i] + 2]
    const content = `q\n${W} 0 0 ${H} 0 0 cm\n/Im0 Do\nQ\n`
    object(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] ` +
        `/Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    )
    object(contentId, `<< /Length ${content.length} >>\nstream\n${content}endstream`)
    object(
      imageId,
      `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 ${img.dict} /Length ${img.data.length} >>\nstream\n`,
      img.data,
      '\nendstream',
    )
  }

  if (attachment) {
    const { name, mime, description, data } = attachment
    object(
      fileId,
      `<< /Type /EmbeddedFile /Subtype /${mime.replace('/', '#2F')} /Length ${data.length} ` +
        `/Params << /Size ${data.length} >> >>\nstream\n`,
      data,
      '\nendstream',
    )
    object(
      specId,
      `<< /Type /Filespec /F ${pdfLiteral(name)} /UF ${pdfText(name)} /Desc ${pdfText(description)} ` +
        `/AFRelationship /Source /EF << /F ${fileId} 0 R /UF ${fileId} 0 R >> >>`,
    )
  }

  const size = attachment ? specId + 1 : 4 + pageCount * 3
  const xref = offset
  let table = `xref\n0 ${size}\n0000000000 65535 f \n`
  for (let n = 1; n < size; n++) table += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`
  push(table)
  push(`trailer\n<< /Size ${size} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`)

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' })
}
