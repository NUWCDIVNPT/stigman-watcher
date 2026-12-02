import { expect } from 'chai'
import got from 'got'
import { serializeError } from '../../lib/logger.js'

describe('serializeError', function () {
  it('keeps the fields of an ordinary error', function () {
    const serialized = serializeError(Object.assign(new TypeError('boom'), { code: 'E_BOOM' }))
    expect(serialized).to.include({ name: 'TypeError', message: 'boom', code: 'E_BOOM' })
    expect(serialized.stack).to.be.a('string')
  })

  it('leaves the request options, and so the Authorization header, out of a got error', async function () {
    let error
    try {
      await got('http://localhost:1/api', { headers: { authorization: 'Bearer s3cret-token' }, retry: { limit: 0 } })
    }
    catch (e) {
      error = e
    }
    expect(error.options.headers.authorization).to.equal('Bearer s3cret-token')
    const serialized = serializeError(error)
    expect(serialized).to.include({ name: 'RequestError', code: 'ECONNREFUSED' })
    expect(serialized).to.not.have.property('options')
    expect(JSON.stringify(serialized)).to.not.include('s3cret-token')
  })
})
