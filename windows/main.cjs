'use strict'

const { app, BrowserWindow, Menu, protocol, session } = require('electron')
const { readFile } = require('node:fs/promises')
const path = require('node:path')

const title = '第八聖徒'
const startURL = 'saint://game/index.html'
let game

// A fixed origin keeps saves in the user's profile when the game folder moves.
protocol.registerSchemesAsPrivileged([{
  scheme: 'saint',
  privileges: { standard: true, secure: true, supportFetchAPI: true }
}])

async function openGame() {
  app.setAppUserModelId('saint.villages.game')
  Menu.setApplicationMenu(null)
  protocol.handle('saint', async request => {
    if (request.url !== startURL) return new Response(null, { status: 404 })
    const html = await readFile(path.join(__dirname, 'index.html'))
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=UTF-8',
        'Content-Security-Policy': [
          "default-src 'none'",
          "script-src 'unsafe-inline' blob: data:",
          "style-src 'unsafe-inline' data: blob:",
          "img-src data: blob:",
          "font-src data: blob:",
          "media-src data: blob:",
          "connect-src data: blob:",
          "worker-src data: blob:",
          "form-action 'none'",
          "frame-ancestors 'none'"
        ].join('; ')
      }
    })
  })
  const ses = session.defaultSession
  ses.setPermissionCheckHandler(() => false)
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  ses.webRequest.onBeforeRequest(({ url }, callback) => {
    const local = url === startURL || url.startsWith('data:') || url.startsWith('blob:')
    callback({ cancel: !local })
  })

  game = new BrowserWindow({
    title, width: 1440, height: 900, minWidth: 900, minHeight: 540,
    backgroundColor: '#090b10', show: false,
    webPreferences: {
      nodeIntegration: false, contextIsolation: true, sandbox: true, webgl: true,
      webSecurity: true, devTools: false, navigateOnDragDrop: false
    }
  })
  game.on('page-title-updated', event => event.preventDefault())
  game.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  game.webContents.on('will-navigate', event => event.preventDefault())
  game.webContents.on('before-input-event', (event, key) => {
    if (key.type !== 'keyDown' || key.isAutoRepeat || key.key !== 'F11') return
    event.preventDefault()
    game.setFullScreen(!game.isFullScreen())
  })
  game.maximize()
  await game.loadURL(startURL)
  game.show()
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!game) return
    if (game.isMinimized()) game.restore()
    game.focus()
  })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(openGame).catch(error => {
    console.error(error)
    app.quit()
  })
}
