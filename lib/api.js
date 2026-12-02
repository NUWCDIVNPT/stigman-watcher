import got from 'got'
import { options } from './args.js'
import { getToken, tokens } from './auth.js'
import { logger, redactUrl } from './logger.js'
import Alarm from './alarm.js'
import * as CONSTANTS from './consts.js'

const component = 'api'
const cache = {
  collection: null,
  assets: null,
  user: null,
  definition: null,
  scapBenchmarkMap: null,
  stigs: null
}
export {cache}

/**
 * Sends requests to the STIG Manager API and returns the response
 * @async
 * @function apiRequest
 * @param {Object} options
 * @property {'GET'|'POST'|'PATCH'} [options.method='GET'] optional, HTTP method
 * @property {string} options.endpoint required, API endpoint
 * @property {Object=} options.json optional, object to be stringified into request body
 * @property {boolean} [options.authorize=true] optional, whether the request should be authorized with a JWT
 * @property {boolean} [options.fullResponse=false] optional, whether to return the response body or the got response object
 * @returns {Promise<Object>} the response body as a JS object or the got response object
 * @throws {Error} If there was an error making the request
 */
async function apiRequest({method = 'GET', endpoint, json, authorize = true, fullResponse = false}) {
  const requestOptions = {
    method,
    responseType: 'json',
    retry: {
      errorCodes: [
        'ECONNRESET',
        'EADDRINUSE',
        'ECONNREFUSED',
        'EPIPE',
        'ENOTFOUND',
        'ENETUNREACH',
        'EAI_AGAIN'
      ]
    },
    timeout: {
      response: options.responseTimeout
    }  
  }
  
  if (authorize) {
    try {
      await getToken()
    }
    catch (e) {
      e.component = 'api'
      logError(e)
      throw(e)
    }
    requestOptions.headers = {
      Authorization: `Bearer ${tokens.access_token}`
    }
  }

  if (json) requestOptions.json = json

  try {
    const response = await got(`${options.api}${endpoint}`, requestOptions)
    logResponse (response )
    return fullResponse ? response : response.body
  }
  catch (e) {
    // accept a client error for POST /assets if it reports a duplicate name
    if (e.response?.statusCode === 422 && e.response?.body?.message === 'Duplicate name exists') {
      logResponse(e.response)
      return fullResponse ? e?.response : e?.response?.body
    }
    e.component = 'api'
    logError(e)
    // grant problem
    if (e.response?.statusCode === 403) {
      Alarm.noGrant(true)
    }
    else if (e.code !== 'ERR_NON_2XX_3XX_RESPONSE') {
      Alarm.apiOffline(true)
    }
    throw (e)
  }
}

async function apiGetRequestsParallel({endpoints, authorize = true}) {
  const requestOptions = {
    responseType: 'json',
    retry: {
      errorCodes: [
        'ECONNRESET',
        'EADDRINUSE',
        'ECONNREFUSED',
        'EPIPE',
        'ENOTFOUND',
        'ENETUNREACH',
        'EAI_AGAIN'
      ]
    },
    timeout: {
      response: options.responseTimeout
    }  
  }
  if (authorize) {
    try {
      await getToken()
    }
    catch (e) {
      e.component = 'api'
      logError(e)
      throw(e)
    }
    requestOptions.headers = {
      Authorization: `Bearer ${tokens.access_token}`
    }
  }
  const requests = []
  for (const endpoint of endpoints) {
    requests.push(got.get(endpoint, requestOptions))
  }
  return Promise.all(requests)
}

export async function getScapBenchmarkMap() {
  const body = await apiRequest({endpoint: '/stigs/scap-maps'})
  cache.scapBenchmarkMap = new Map(body.map(apiScapMap => [apiScapMap.scapBenchmarkId, apiScapMap.benchmarkId]))
  return cache.scapBenchmarkMap
}

async function getDefinition(jsonPath) {
  cache.definition = await apiRequest({
    endpoint: `/op/definition${jsonPath ? '?jsonpath=' + encodeURIComponent(jsonPath) : ''}`,
    authorize: false
  }) 
  return cache.definition
}
export {getDefinition}

export async function getCollection(collectionId) {
  cache.collection = await apiRequest({endpoint: `/collections/${collectionId}`})
  return cache.collection
}

export async function getCollectionAssets({ collectionId }) {
  cache.assets = await apiRequest({endpoint: `/assets?collectionId=${collectionId}&projection=stigs`})
  return cache.assets
}

export async function getInstalledStigs() {
  cache.stigs = await apiRequest({endpoint: '/stigs'})
  return cache.stigs
}

export async function createOrGetAsset(asset) {
  const response = await apiRequest({
    method: 'POST',
    endpoint: '/assets?projection=stigs',
    json: asset,
    fullResponse: true
  })
  const created = response.statusCode === 201
  return { created, apiAsset: response.body }
}

export function patchAsset(assetId, assetProperties) {
  return apiRequest({
    method: 'PATCH',
    endpoint: `/assets/${assetId}?projection=stigs`,
    json: assetProperties
  })
}

export function postReviews(collectionId, assetId, reviews) {
  return apiRequest({
    method: 'POST',
    endpoint: `/collections/${collectionId}/reviews/${assetId}`,
    json: reviews
  })
}

export async function getUser() {
  const user = await apiRequest({endpoint: '/user'})

  user.collectionGrants = user.collectionGrants?.map(({ accessLevel, ...grant }) => ({
    ...grant,
    roleId: grant.roleId ?? accessLevel
  })) || []

  cache.user = user
  return cache.user
}

export function canUserAccept() {
  const curUser = cache.user
  const apiCollection = cache.collection
  const userGrant = curUser.collectionGrants.find( i => i.collection.collectionId === apiCollection.collectionId )?.roleId
  const allowAccept = apiCollection.settings.status.canAccept && (userGrant >= apiCollection.settings.status.minAcceptGrant)
  return allowAccept
}

function logResponse (response) {
  logger.http({
    component,
    message: 'query',
    request: {
      method: response.request.options?.method,
      url: response.request.requestUrl
    } ,
    response: {
      status: response.statusCode
    }
  })
  logger.debug({
    component,
    message: 'query bodies',
    request: {
      method: response.request.options?.method,
      url: response.request.requestUrl,
      body: response.request.options?.body
    },
    response: {
      status: response.statusCode,
      body: response.body
    }
  })
}

function logError (e) {
  const logObject = {
    component,
    code: e.code,
    // a refused dual-stack connection is an AggregateError with an empty message
    message: e.message || e.code,
    request: {
      method: e.request?.options?.method,
      url: redactUrl(e.request?.requestUrl)
    } 
  }
  if (e.code === 'ERR_NON_2XX_3XX_RESPONSE') {
    logObject.response = {
      status: e.response?.statusCode,
      body: e.response?.body
    }
  }
  logger.error(logObject)
}

/**
 * Handler for when 'apiOffline' alarm is raised.
 * Uses options.retryInterval (ms) and options.retryCount (0 = forever)
 */
let apiAlarmAttempts = 0
function offlineRetryHandler() {
  apiAlarmAttempts++
  logger.info({
    component,
    message: 'Testing if API is online',
    attempt: apiAlarmAttempts
  })
  getDefinition('$.info.version')
  .then(() => {
    apiAlarmAttempts = 0
    Alarm.apiOffline(false)
  })
  .catch(() => {
    if (options.retryCount > 0 && apiAlarmAttempts >= options.retryCount) {
      logger.info({
        component,
        message: 'API connectivity maximum tries reached, requesting shutdown',
        attempts: apiAlarmAttempts
      })
      Alarm.shutdown(CONSTANTS.ERR_APIOFFLINE)
    }
    else {
      setTimeout(offlineRetryHandler, options.retryInterval)
    }
  })
}
export {offlineRetryHandler}

