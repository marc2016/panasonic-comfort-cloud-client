import axios from 'axios'
import crypto from 'crypto'
import { ComfortCloudClient, InteractiveLoginRequiredError } from '../src/index.js'
import { OAuthClient } from '../src/OAuthClient.js'

jest.mock('axios')
jest.mock('axios-cookiejar-support', () => ({ wrapper: (instance: any) => instance }))
const mockedAxios = axios as jest.Mocked<typeof axios>

const CALLBACK = 'panasonic-iot-cfc://authglb.digital.panasonic.com/android/com.panasonic.ACCsmart/callback'

describe('browser login', () => {
  const post = jest.fn()
  const get = jest.fn()

  beforeEach(() => {
    jest.resetAllMocks()
    mockedAxios.create = jest.fn(() => ({ post, get } as any))
    post.mockResolvedValue({ status: 200, data: { access_token: 'token', refresh_token: 'refresh' } })
  })

  test('the address carries the challenge but not the verifier', () => {
    const client = new ComfortCloudClient()
    const login = client.startBrowserLogin()
    const params = new URL(login.url).searchParams

    expect(login.url.startsWith('https://authglb.digital.panasonic.com/authorize?')).toBe(true)
    expect(params.get('code_challenge')).toBe(crypto.createHash('sha256').update(login.codeVerifier).digest('base64url'))
    expect(params.get('state')).toBe(login.state)
    expect(params.get('redirect_uri')).toBe(CALLBACK)
    expect(params.get('scope')).toContain('offline_access')
    expect(login.url).not.toContain(login.codeVerifier)
    expect(client.startBrowserLogin().state).not.toBe(login.state)
  })

  test('redeems the callback and returns the refresh token', async () => {
    const onTokenChange = jest.fn()
    const client = new ComfortCloudClient(undefined, undefined, { onTokenChange })
    const login = client.startBrowserLogin()

    await expect(client.completeBrowserLogin(login, ` ${CALLBACK}?code=abc&state=${login.state}\n`)).resolves.toBe('refresh')
    client.dispose()

    expect(post).toHaveBeenCalledTimes(1)
    expect(post.mock.calls[0][1]).toMatchObject({ code: 'abc', code_verifier: login.codeVerifier, redirect_uri: CALLBACK })
    expect(onTokenChange).toHaveBeenCalledWith({ token: 'token', refreshToken: 'refresh' })
  })

  test.each([
    ['nonsense', 'not a valid URL'],
    ['https://example.com/callback?code=abc&state=STATE', 'must start with'],
    [`${CALLBACK}?code=abc&state=other`, 'different login'],
    [`${CALLBACK}?state=STATE`, 'no code'],
    [`${CALLBACK}?error=access_denied&error_description=Denied&state=STATE`, 'Denied'],
  ])('rejects %s without a request', async (url, message) => {
    const client = new ComfortCloudClient()
    const login = client.startBrowserLogin()

    await expect(client.completeBrowserLogin(login, url.replace('STATE', login.state))).rejects.toThrow(message)
    expect(post).not.toHaveBeenCalled()
  })
})

describe('login that needs another step', () => {
  const get = jest.fn()

  function clientWithLoginLocation(location: string | undefined) {
    mockedAxios.create = jest.fn(() => ({ get } as any))
    const client = new OAuthClient('5.1.0', false)
    const internals = client as any
    jest.spyOn(internals, 'authorize').mockResolvedValue(['location', 'state'])
    jest.spyOn(internals, 'authorizeRedirect').mockResolvedValue('csrf')
    jest.spyOn(internals, 'login').mockResolvedValue({})
    jest.spyOn(internals, 'loginCallback').mockResolvedValue(location)
    return client
  }

  test.each([
    ['redirect to the verification page', '/authorize/resume', { location: '/u/mfa-sms-challenge?state=x' }],
    ['page without redirect', '/authorize/resume', {}],
    ['no redirect after the password', undefined, {}],
  ])('%s', async (_name, location, headers) => {
    get.mockResolvedValue({ status: 200, headers })

    await expect(clientWithLoginLocation(location).oAuthProcess('user', 'password'))
      .rejects.toBeInstanceOf(InteractiveLoginRequiredError)
  })
})

test('keeps the refresh token if the server sends no new one', async () => {
  mockedAxios.create = jest.fn(() => ({ post: jest.fn().mockResolvedValue({ status: 200, data: { access_token: 'token' } }) } as any))
  const client = new OAuthClient('5.1.0', false)

  await client.refreshToken('old')

  expect(client.tokenRefresh).toBe('old')
})
