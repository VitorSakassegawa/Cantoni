import type { MetadataRoute } from 'next'

// Private portal for enrolled students: keep every crawler out.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', disallow: '/' }],
  }
}
