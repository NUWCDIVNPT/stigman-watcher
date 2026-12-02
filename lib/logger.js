import { createLogger, format, transports } from 'winston'

class JsonFieldOrder {
  constructor(enabled = true) {
      this.enabled = enabled
  }
  transform(obj) {
      if (this.enabled) {
          return {
            timestamp: obj.timestamp,
            level: obj.level,
            component: obj.component,
            message: obj.message,
            ...obj
          }
      }
      return obj
  }
}


const colorFormat = format.colorize({ 
  all: true,
  colors: {
    error: 'red',
    warn: 'yellow',
    info: 'green',
    http: 'cyan',
    verbose: 'cyan',
    debug: 'cyan',
    silly: 'grey'
  }
})

const logger = createLogger({
  level: 'silly',
  format: format.combine(
    format.timestamp(),
    new JsonFieldOrder(),
    format.printf(info => JSON.stringify(info))
  ),
  transports: []
})

const addConsoleTransport = ( level, colorize, silent ) => {
  const options = {
    level: level,
    silent: silent
  }
  if (colorize) {
    options.format = colorFormat
  }
  logger.add(new transports.Console(options))
  logger.log({
    level: 'debug',
    component: 'logger',
    message: 'added console',
    logLevel: options.logLevel
  })  
}
const addFileTransport = ( level, filename ) => {
  logger.add(new transports.File({ level: level, filename: filename }))
  logger.log({
    level: 'debug',
    component: 'logger',
    message: 'added log file',
    logFile: filename,
    logLevel: level
  })

}

/**
 * Returns a request URL as a string with any userinfo removed.
 * got puts the OIDC client credentials in the URL of a token request.
 * @param {string|URL} [url] - The request URL.
 * @returns {string|undefined} - The URL without username and password.
 */
const redactUrl = (url) => {
  if (!url) return undefined
  try {
    const redacted = new URL(url)
    redacted.username = ''
    redacted.password = ''
    return redacted.href
  }
  catch {
    return undefined
  }
}

export { logger, addConsoleTransport, addFileTransport, redactUrl }