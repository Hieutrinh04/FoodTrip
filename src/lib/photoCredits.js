// Who took the freely licensed photos FoodTrip ships in public/media, read
// from the CREDITS.md next to them. CC BY and CC BY-SA require the author and
// licence wherever a photo is shown, so the galleries caption each one.

export const CREDIT_FILES = ['/media/tours/CREDITS.md', '/media/cities/CREDITS.md', '/media/stays/CREDITS.md']

const LINK = /^\[([^\]]*)\]\((\S+)\)$/

function cell(text) {
  const t = text.trim()
  const m = t.match(LINK)
  return m ? { text: m[1].trim(), url: m[2] } : { text: t, url: null }
}

/**
 * Parses the credits table of one CREDITS.md. Columns are found by their
 * header, so the tours file (File | Sight | Author | Licence | Source) and the
 * cities file (Tệp | Ảnh gốc | Tác giả | Giấy phép) both read.
 * Returns path → { file, author, licence, licenceUrl, source }.
 */
export function parseCredits(markdown, folder) {
  const rows = String(markdown ?? '').split(/\r?\n/).filter((l) => l.trim().startsWith('|'))
  if (rows.length < 3) return new Map()
  // Links hold no pipes in these tables, so a plain split is enough.
  const split = (line) => line.trim().replace(/^\||\|$/g, '').split('|')
  const header = split(rows[0]).map((h) => h.trim().toLowerCase())
  const col = (...names) => header.findIndex((h) => names.includes(h))
  const iFile = col('file', 'tệp'), iAuthor = col('author', 'tác giả'), iLicence = col('licence', 'license', 'giấy phép')
  const iSource = col('source', 'ảnh gốc')
  if (iFile < 0 || iAuthor < 0 || iLicence < 0) return new Map()
  const out = new Map()
  for (const line of rows.slice(2)) {
    const cells = split(line)
    const file = cells[iFile]?.trim()
    if (!file || !/\.(jpe?g|png|webp)$/i.test(file)) continue
    const licence = cell(cells[iLicence] ?? '')
    const source = iSource >= 0 ? cell(cells[iSource] ?? '') : { url: null }
    out.set(`${folder}/${file}`, {
      file,
      // Commons signatures arrive as "[Tycho] talk , http://…": keep the name and site.
      author: cell(cells[iAuthor] ?? '').text.replace(/[[\]]/g, '').replace(/\s+talk\s*,/i, ',').replace(/\s+,/g, ',').trim() || null,
      licence: licence.text || null,
      licenceUrl: licence.url,
      source: source.url,
    })
  }
  return out
}

let cache = null

/** Every shipped photo's credit, fetched once per page load. Empty when unreadable. */
export function loadCredits(fetcher = globalThis.fetch) {
  if (!cache) {
    cache = Promise.all(CREDIT_FILES.map(async (path) => {
      try {
        const res = await fetcher(path)
        return res.ok ? parseCredits(await res.text(), path.replace(/\/CREDITS\.md$/, '')) : new Map()
      } catch {
        return new Map()
      }
    })).then((maps) => new Map(maps.flatMap((m) => [...m])))
  }
  return cache
}

/** The local media path of a photo URL, or null when it is not one of ours. */
export function mediaPath(src) {
  if (typeof src !== 'string') return null
  try {
    const url = new URL(src, 'https://foodtrip.invalid')
    const here = typeof location !== 'undefined' ? location.origin : null
    if (url.origin !== 'https://foodtrip.invalid' && url.origin !== here) return null
    return url.pathname.startsWith('/media/') ? decodeURI(url.pathname) : null
  } catch {
    return null
  }
}
