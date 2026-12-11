import process from 'node:process'
import { Buffer } from 'node:buffer'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { handler as portfolioHandler } from './netlify/functions/portfolio.mjs'

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
    req.on('error', reject)
  })
}

function localPortfolioApiPlugin(env) {
  return {
    name: 'local-portfolio-api',
    configureServer(server) {
      server.middlewares.use('/api/portfolio', async (req, res) => {
        if (env.DATABASE_URL && !process.env.DATABASE_URL) {
          process.env.DATABASE_URL = env.DATABASE_URL
        }
        if (env.ADMIN_PASSWORD && !process.env.ADMIN_PASSWORD) {
          process.env.ADMIN_PASSWORD = env.ADMIN_PASSWORD
        }

        try {
          const body =
            req.method === 'PUT' || req.method === 'POST'
              ? await readRequestBody(req)
              : ''

          const result = await portfolioHandler({
            httpMethod: req.method,
            headers: req.headers,
            body,
          })

          res.statusCode = result.statusCode || 200
          if (result.headers) {
            for (const [key, value] of Object.entries(result.headers)) {
              res.setHeader(key, value)
            }
          }
          res.end(result.body || '')
        } catch (err) {
          console.error('Local /api/portfolio middleware error:', err)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: 'Local API middleware error.' }))
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), localPortfolioApiPlugin(env)],
  }
})
