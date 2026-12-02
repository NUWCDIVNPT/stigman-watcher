import { expect } from 'chai'
import { redactUrl } from '../../lib/logger.js'

describe('redactUrl', function () {
  it('removes client credentials from a string URL', function () {
    expect(redactUrl('http://cid:s3cret@localhost:8080/token?a=1')).to.equal('http://localhost:8080/token?a=1')
  })

  it('removes client credentials from a URL object without changing it', function () {
    const url = new URL('https://cid:s3cret@idp.example/realms/x/token')
    expect(redactUrl(url)).to.equal('https://idp.example/realms/x/token')
    expect(url.password).to.equal('s3cret')
  })

  it('returns a URL without credentials unchanged', function () {
    expect(redactUrl('http://localhost:54000/api/user')).to.equal('http://localhost:54000/api/user')
  })

  it('returns undefined for a missing or unparseable URL', function () {
    expect(redactUrl(undefined)).to.equal(undefined)
    expect(redactUrl('not a url')).to.equal(undefined)
  })
})
