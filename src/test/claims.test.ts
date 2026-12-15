// The claims audit, run as a test. It walks what ships and fails with the file
// and line of anything the site is not allowed to say. Lead-owned.
import { readdirSync, readFileSync } from 'node:fs'
import { PHONES, EMAIL, siteConfig } from '../site.config'

declare const process: { cwd(): string }

const ROOT = process.cwd()
const SCAN_DIRS = ['src', 'public', 'scripts', 'netlify']
const SCAN_FILES = ['index.html', 'netlify.toml', 'README.md', 'package.json']
const SKIP_DIRS = ['node_modules', 'dist', '.git', '.netlify']
const BINARY = /\.(png|jpe?g|gif|ico|webp|avif|woff2?|ttf|otf|eot|mp4|pdf|zip|bin)$/i
const SELF = 'src/test/claims.test.ts'

interface ScannedFile {
  path: string
  lines: string[]
}

function walk(dir: string, out: ScannedFile[]): void {
  for (const entry of readdirSync(`${ROOT}/${dir}`, { withFileTypes: true })) {
    const child = `${dir}/${entry.name}`
    if (entry.isDirectory()) {
      if (SKIP_DIRS.indexOf(entry.name) === -1) walk(child, out)
    } else if (entry.isFile() && !BINARY.test(child)) {
      out.push({ path: child, lines: readFileSync(`${ROOT}/${child}`, 'utf8').split('\n') })
    }
  }
}

const FILES: ScannedFile[] = []
for (const dir of SCAN_DIRS) walk(dir, FILES)
for (const file of SCAN_FILES) FILES.push({ path: file, lines: readFileSync(`${ROOT}/${file}`, 'utf8').split('\n') })

const OTHERS = FILES.filter((f) => f.path !== SELF)
/** What ships to visitors: no tests, no build scripts. */
const SHIPPED = OTHERS.filter(
  (f) => !/\.test\.(ts|tsx)$/.test(f.path) && !/(^|\/)test\//.test(f.path) && !f.path.startsWith('scripts/'),
)

function hits(files: ScannedFile[], match: (line: string) => string | null): string[] {
  const found: string[] = []
  for (const file of files) {
    file.lines.forEach((line, i) => {
      const label = match(line)
      if (label !== null) found.push(`${file.path}:${i + 1}: ${label} in ${line.trim().slice(0, 160)}`)
    })
  }
  return found
}

/** Assembled from halves so this file never writes the words it bans. */
const j = (parts: string[][]) => parts.map((p) => p.join(''))

const BANNED_CLAIMS = j([
  ['insur', 'ance'], ['insur', 'ed'], ['insur', 'e'], ['cover', 'age'], ['cover', 'ed'],
  ['protec', 'tion'], ['protec', 't'], ['veri', 'fied'], ['veri', 'fy'], ['veri', 'fication'],
  ['background ', 'check'], ['guaran', 'tee'], ['vet', 'ted'], ['scree', 'ned'], ['trus', 'ted'],
  ['certi', 'fied'], ['licen', 'sed'], ['peace of ', 'mind'],
])

/** The old marketplace, and anything never on the site. */
const BANNED_OLD = j([
  ['peer-to-', 'peer'], ['peer to ', 'peer'], ['market', 'place'], ['sample ', 'listing'], ['your neigh', 'bors'],
  ['host your ', 'car'], ['list your ', 'car'], ['golf ', 'cart'], ['commis', 'sion'], ['coming soon to the ', 'app store'],
  ['google ', 'play'], ['convert', 'ible'], ['years in ', 'business'], ['award', '-winning'], ['open ', '24/7'],
  ['free ', 'delivery'], ['we ', 'deliver'],
])

/** Other rental platforms and companies. Never named, not even in reviews or data. */
const BANNED_PLATFORMS = j([
  ['tu', 'ro'], ['get', 'around'], ['hyre', 'car'], ['zip', 'car'], ['her', 'tz'], ['av', 'is '],
  ['enter', 'prise rent'], ['ala', 'mo rent'], ['six', 't '], ['thrif', 'ty'], ['fox rent', ' a car'],
  ['kay', 'ak'], ['expe', 'dia'], ['price', 'line'], ['air', 'bnb'], ['vr', 'bo'], ['up', 'side car'],
])

const EM_DASH = String.fromCharCode(0x2014)
const EN_DASH = String.fromCharCode(0x2013)

const word = (w: string) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i')

describe('the scan itself', () => {
  it('reaches the files that ship', () => {
    const paths = FILES.map((f) => f.path)
    for (const p of ['src/site.config.ts', 'src/data/fleet.ts', 'src/data/reviews.ts', 'src/App.tsx', 'index.html', 'netlify.toml', 'public/robots.txt', SELF]) {
      expect(paths).toContain(p)
    }
    expect(FILES.every((f) => f.lines.length > 0)).toBe(true)
  })
})

describe('claim language', () => {
  it('says none of the banned claim words', () => {
    expect(BANNED_CLAIMS.length).toBe(18)
    const found = hits(OTHERS, (line) => {
      const lower = line.toLowerCase()
      const w = BANNED_CLAIMS.find((c) => lower.indexOf(c) !== -1)
      return w ? `banned word "${w}"` : null
    })
    expect(found).toEqual([])
  })

  it('carries none of the old marketplace phrases', () => {
    const found = hits(OTHERS, (line) => {
      const lower = line.toLowerCase()
      const w = BANNED_OLD.find((c) => lower.indexOf(c) !== -1)
      return w ? `old phrase "${w}"` : null
    })
    expect(found).toEqual([])
  })

  it('names no other rental platform', () => {
    const found = hits(OTHERS, (line) => {
      const w = BANNED_PLATFORMS.find((c) => word(c).test(line))
      return w ? `platform name "${w.trim()}"` : null
    })
    expect(found).toEqual([])
  })
})

describe('dashes', () => {
  it('uses no em dash and no en dash anywhere', () => {
    expect(hits(FILES, (l) => (l.indexOf(EM_DASH) !== -1 ? 'em dash' : null))).toEqual([])
    expect(hits(FILES, (l) => (l.indexOf(EN_DASH) !== -1 ? 'en dash' : null))).toEqual([])
  })
})

describe('contact details', () => {
  const allowedPhones = new Set<string>(PHONES.flatMap((p) => [p.display, p.e164]))
  const PHONE_SHAPED = /\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}/g
  const E164_SHAPED = /\+1\d{10}\b/g
  const EMAIL_SHAPED = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g

  it('publishes no phone number but the two in site.config.ts', () => {
    const found = hits(SHIPPED, (line) => {
      const all = [...(line.match(PHONE_SHAPED) ?? []), ...(line.match(E164_SHAPED) ?? [])]
      const bad = all.find((p) => !allowedPhones.has(p.trim()))
      return bad ? `phone "${bad}"` : null
    })
    expect(found).toEqual([])
  })

  it('publishes no email address but the one in site.config.ts', () => {
    const found = hits(SHIPPED, (line) => {
      const bad = (line.match(EMAIL_SHAPED) ?? []).find((e) => e !== EMAIL)
      return bad ? `email "${bad}"` : null
    })
    expect(found).toEqual([])
  })

  it('types each contact detail only in site.config.ts', () => {
    const found = hits(
      SHIPPED.filter((f) => f.path !== 'src/site.config.ts'),
      (line) => {
        const typed = [EMAIL, ...PHONES.flatMap((p) => [p.display, p.e164])].find((c) => line.indexOf(c) !== -1)
        return typed ? `inline contact "${typed}"` : null
      },
    )
    expect(found).toEqual([])
  })

  it('puts no house number on Palm Street', () => {
    expect(hits(OTHERS, (l) => (/\d+\s+palm\s+st/i.test(l) ? 'Palm Street address' : null))).toEqual([])
  })
})

describe('the preview switch', () => {
  const toml = readFileSync(`${ROOT}/netlify.toml`, 'utf8')
  const noindexHeader = /X-Robots-Tag\s*=\s*"noindex, nofollow"/.test(toml)

  it('agrees with the noindex header in netlify.toml', () => {
    expect(noindexHeader).toBe(siteConfig.preview)
  })

  it('sends the header on every path when on', () => {
    if (!siteConfig.preview) return
    expect(toml).toMatch(/for = "\/\*"\s*\n\s*\[headers\.values\]\s*\n\s*X-Robots-Tag = "noindex, nofollow"/)
  })

  it('leaves robots.txt open', () => {
    const robots = readFileSync(`${ROOT}/public/robots.txt`, 'utf8')
    expect(robots).toMatch(/Allow: \//)
    expect(robots).not.toMatch(/Disallow: \/\s*$/m)
  })
})

describe('the API is not swallowed by the SPA fallback', () => {
  it('serves /api/* from the function path, and nothing redirects /api', () => {
    const fn = readFileSync(`${ROOT}/netlify/functions/api.mts`, 'utf8')
    expect(fn).toMatch(/path:\s*['"]\/api\/\*['"]/)
    const toml = readFileSync(`${ROOT}/netlify.toml`, 'utf8')
    expect(toml).not.toMatch(/from\s*=\s*"\/api/)
  })
})

describe('secrets', () => {
  it('holds no secret values, only the two variable names', () => {
    const found = hits(OTHERS, (line) =>
      /whsec_[A-Za-z0-9]{8,}|sk_(live|test)_[A-Za-z0-9]{8,}|rk_(live|test)_[A-Za-z0-9]{8,}/.test(line) ? 'secret-shaped value' : null,
    )
    expect(found).toEqual([])
  })
})
