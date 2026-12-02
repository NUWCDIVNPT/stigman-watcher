import { createLogger, format, transports } from 'winston'
import { serializeError as serialize } from 'serialize-error'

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
 * Serializes an error for a log record.
 * A got error carries its request options, which include the Authorization header, so they are left out.
 * @param {Error} e - The error to serialize.
 * @returns {Object} - The serialized error without `options`.
 */
const serializeError = (e) => {
  const { options, ...serialized } = serialize(e)
  return serialized
}

export { logger, addConsoleTransport, addFileTransport, serializeError }