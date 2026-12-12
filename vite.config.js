import process from 'node:process'
import { Buffer } from 'node:buffer'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { handler as portfolioHandler } from './netlify/functions/portfolio.mjs'
import { handler as mediaHandler } from './netlify/functions/media.mjs'

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function mountNetlifyHandler(server, routePrefix, handler, { binaryBody = false } = {}) {
  server.middlewares.use(routePrefix, async (req, res) => {
    try {
      const fullUrl = new URL(req.originalUrl || req.url || '/', 'http://localhost')
      const queryStringParameters = {}
      for (const [k, v] of fullUrl.searchParams.entries()) {
        queryStringParameters[k] = v
      }

      const rawBuffer =
        req.method === 'PUT' || req.method === 'POST'
          ? await readRawBody(req)
          : Buffer.alloc(0)

      const result = await handler({
        httpMethod: req.method,
        path: fullUrl.pathname,
        headers: req.headers,
        queryStringParameters,
        body: binaryBody ? rawBuffer.toString('base64') : rawBuffer.toString('utf-8'),
        isBase64Encoded: binaryBody && rawBuffer.length > 0,
      })

      res.statusCode = result.statusCode || 200
      if (result.headers) {
        for (const [key, value] of Object.entries(result.headers)) {
          res.setHeader(key, value)
        }
      }

      if (result.isBase64Encoded) {
        res.end(Buffer.from(result.body || '', 'base64'))
      } else {
        res.end(result.body || '')
      }
    } catch (err) {
      console.error(`Local ${routePrefix} middleware error:`, err)
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: 'Local API middleware error.' }))
    }
  })
}

function localApiPlugin(env) {
  return {
    name: 'local-portfolio-api',
    configureServer(server) {
      if (env.DATABASE_URL && !process.env.DATABASE_URL) {
        process.env.DATABASE_URL = env.DATABASE_URL
      }
      if (env.ADMIN_PASSWORD && !process.env.ADMIN_PASSWORD) {
        process.env.ADMIN_PASSWORD = env.ADMIN_PASSWORD
      }

      mountNetlifyHandler(server, '/api/portfolio', portfolioHandler)
      mountNetlifyHandler(server, '/api/media', mediaHandler, { binaryBody: true })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), localApiPlugin(env)],
  }
})
