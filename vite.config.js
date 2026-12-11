import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fetchPortfolioFromDb } from './netlify/functions/_lib/portfolioService.mjs'

function localPortfolioApiPlugin(env) {
  return {
    name: 'local-portfolio-api',
    configureServer(server) {
      server.middlewares.use('/api/portfolio', async (req, res, next) => {
        if (req.method !== 'GET') {
          if (req.method === 'OPTIONS') {
            res.statusCode = 204
            res.end()
            return
          }
          res.statusCode = 405
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: 'Method not allowed' }))
          return
        }

        const databaseUrl = env.DATABASE_URL || process.env.DATABASE_URL
        if (!databaseUrl) {
          res.statusCode = 503
          res.setHeader('Content-Type', 'application/json')
          res.end(
            JSON.stringify({
              error: 'DATABASE_URL is not configured in .env',
            })
          )
          return
        }

        try {
          const data = await fetchPortfolioFromDb(databaseUrl)
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-cache')
          res.setHeader('X-Data-Source', 'neon-db')
          res.end(JSON.stringify(data))
        } catch (err) {
          console.error('Local /api/portfolio error:', err)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: 'Failed to load portfolio data from database.' }))
        }
        void next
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
