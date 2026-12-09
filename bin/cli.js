#!/usr/bin/env node

import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createReadStream } from 'node:fs'
import { readFile, realpath, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const loopbackHosts = ['127.0.0.1', '::1']
const unavailableHostCodes = ['EADDRNOTAVAIL', 'EAFNOSUPPORT', 'EPROTONOSUPPORT']
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

async function findFile(directory, pathname) {
  const path = resolve(directory, `.${pathname}`)
  if (!path.startsWith(directory + sep)) return null

  try {
    const target = await realpath(path)
    if (!target.startsWith(directory + sep)) return null
    const details = await stat(target)
    return details.isFile() ? { target, size: details.size } : null
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null
    throw error
  }
}

async function serve(request, response, directory) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }

  let pathname
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
  } catch {
    response.writeHead(400).end()
    return
  }

  if (pathname.includes('\0') || pathname.includes('\\')) {
    response.writeHead(400).end()
    return
  }

  let requestedPath = pathname === '/' ? '/index.html' : pathname
  let file = await findFile(directory, requestedPath)
  const useFallback = !file && !extname(pathname) && !pathname.startsWith('/assets/')

  if (useFallback) {
    requestedPath = '/index.html'
    file = await findFile(directory, requestedPath)
  }

  if (!file) {
    response.writeHead(404).end()
    return
  }

  // Resolve relative build assets from the server root on deep routes.
  const fallbackPage = useFallback
    ? Buffer.from((await readFile(file.target, 'utf8')).replace('<head>', '<head><base href="/">'))
    : undefined

  response.writeHead(200, {
    'Content-Type': contentTypes[extname(requestedPath)] ?? 'application/octet-stream',
    'Content-Length': fallbackPage?.length ?? file.size,
    'X-Content-Type-Options': 'nosniff',
  })

  if (request.method === 'HEAD') {
    response.end()
    return
  }

  if (fallbackPage) {
    response.end(fallbackPage)
    return
  }

  createReadStream(file.target)
    .on('error', (error) => response.destroy(error))
    .pipe(response)
}

async function listenFrom(port, handleRequest) {
  for (let candidate = port; candidate <= 65535; candidate += 1) {
    const listeners = []
    try {
      for (const host of loopbackHosts) {
        const server = createServer(handleRequest)
        try {
          await once(server.listen(candidate, host), 'listening')
          listeners.push(server)
        } catch (error) {
          if (!unavailableHostCodes.includes(error.code)) throw error
        }
      }

      if (listeners.length === 0) throw new Error('No loopback interface is available.')
      return candidate
    } catch (error) {
      for (const server of listeners) server.close()
      if (error.code !== 'EADDRINUSE') throw error
    }
  }
  throw new Error(`No free port between ${port} and 65535.`)
}

function openBrowser(url) {
  const openers = {
    darwin: ['open', [url]],
    win32: ['rundll32.exe', ['url.dll,FileProtocolHandler', url]],
  }
  const [command, args] = openers[process.platform] ?? ['xdg-open', [url]]
  const child = spawn(command, args, { stdio: 'ignore', windowsHide: true })
  const warn = () => console.error(`Could not open the browser. Open ${url} manually.`)
  child.once('error', warn)
  child.once('exit', (code) => {
    if (code !== 0) warn()
  })
  child.unref()
}

async function main() {
  const { values } = parseArgs({
    options: {
      port: { type: 'string', default: '4173' },
      'no-open': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })

  if (values.help) {
    console.log('Usage: stackatlas [--port <port>] [--no-open]\n\nServes the bundled app on localhost. Default port: 4173.')
    return
  }

  const port = Number(values.port)
  if (!/^\d+$/.test(values.port) || port < 1 || port > 65535) {
    throw new Error('--port must be an integer from 1 to 65535.')
  }

  const directory = await realpath(fileURLToPath(new URL('../dist/', import.meta.url))).catch(() => null)
  if (!directory || !await findFile(directory, '/index.html')) {
    throw new Error('The StackAtlas build is missing. Run npm run build in a source checkout or reinstall the npm package.')
  }

  const actualPort = await listenFrom(port, (request, response) => {
    serve(request, response, directory).catch((error) => {
      if (response.headersSent) response.destroy(error)
      else response.writeHead(500).end('Unable to read StackAtlas files.')
    })
  })

  const url = `http://localhost:${actualPort}`
  console.log(`StackAtlas is running at ${url}`)
  if (!values['no-open']) openBrowser(url)
}

main().catch((error) => {
  console.error(`StackAtlas: ${error.message}`)
  process.exitCode = 1
})
