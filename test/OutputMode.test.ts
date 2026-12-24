import axios from 'axios'
import { ComfortCloudClient } from '../src/ComfortCloudClient.js'
import { Device } from '../src/model/Device.js'
import { Group } from '../src/model/Group.js'
import { AirSwingUD, FanSpeed, OperationMode, Power } from '../src/domain/enums.js'
import { mockGroupResponse, mockDeviceResponse } from './fixtures.js'

jest.mock('axios')
jest.mock('../src/OAuthClient.js')
const mockedAxios = axios as jest.Mocked<typeof axios>

const toPlain = (value: unknown) => JSON.parse(JSON.stringify(value))

describe('Device enum keys', () => {
  test('setters and constructor accept enum keys', () => {
    const device = new Device('', '', { airSwingUD: AirSwingUD.DownMid, operate: 'On' }, 'pretty')
    device.operationMode = OperationMode.Cool
    device.fanSpeed = 'HighMid'
    device.temperatureSet = 20

    expect(device.operate).toBe(Power.On)
    expect(device.airSwingUD).toBe(AirSwingUD.DownMid)
    expect(device.operationMode).toBe(OperationMode.Cool)
    expect(device.fanSpeed).toBe(FanSpeed.HighMid)
    expect(toPlain(device)).toMatchObject({
      operate: 'On',
      operationMode: 'Cool',
      fanSpeed: 'HighMid',
      airSwingUD: 'DownMid',
      temperatureSet: 20,
    })
  })

  test('ignores strings that are not enum keys', () => {
    const device = new Device('', '', { operate: 'On' })
    device.operate = 'Unknown' as any
    device.operate = '0' as any
    expect(device.operate).toBe(Power.On)
  })

  test('copy of a device is independent and uses its own output mode', () => {
    const device = new Device('guid', 'name', { operate: 'On' }, 'pretty')
    const copy = new Device('', '', device, 'raw')
    copy.operationMode = 'Heat'

    expect(copy.guid).toBe('guid')
    expect(copy.operate).toBe(Power.On)
    expect(device.operationMode).toBe(OperationMode.Auto)
    expect(toPlain(copy)).toMatchObject({ _operate: 1, _operationMode: 3 })
  })
})

describe('JSON output', () => {
  let client: ComfortCloudClient

  beforeEach(() => {
    mockedAxios.create = jest.fn(() => mockedAxios) as any
    client = new ComfortCloudClient()
    ;(client as any).oauthClient = { token: 'token' }
  })

  test('raw is the default and does not change the previous output', async () => {
    mockedAxios.get.mockResolvedValueOnce({ status: 200, data: toPlain(mockDeviceResponse) })
    const device = await client.getDevice('guid', 'name')
    const json = toPlain(device)
    expect(json).toMatchObject({ _guid: 'guid', _name: 'name', _operate: device!.operate, _insideTemperature: device!.insideTemperature })
    expect(json).not.toHaveProperty('_outputMode')
    expect(toPlain(new Device('', ''))).toMatchObject({ _insideTemperature: 0, _outTemperature: 0 })

    mockedAxios.get.mockResolvedValueOnce({ status: 200, data: toPlain(mockGroupResponse) })
    const [group] = await client.getGroups()
    const source = mockGroupResponse.groupList[0]
    expect(toPlain(group)).toEqual({
      _id: source.groupId,
      _name: source.groupName,
      _devices: source.deviceList.map(d => ({ ...toPlain(d.parameters), guid: d.deviceGuid, name: d.deviceName })),
    })
  })

  test('pretty uses property names and enum keys', async () => {
    client.outputMode = 'pretty'
    mockedAxios.get.mockResolvedValueOnce({
      status: 200,
      data: { groupList: [{ groupId: 1, groupName: 'Home', deviceList: [
        { deviceGuid: 'guid', deviceName: 'name', parameters: { operate: 1, operationMode: 3, fanSpeed: 99, actualNanoe: 2 } },
        { deviceGuid: 'no-parameters' },
      ] }] },
    })
    const [group] = await client.getGroups()
    const json = toPlain(group)
    expect(group).toBeInstanceOf(Group)
    expect(group.devices[0].operate).toBe(Power.On)
    expect(json).toMatchObject({ id: 1, name: 'Home' })
    expect(json.devices).toHaveLength(1)
    expect(json.devices[0]).toMatchObject({ guid: 'guid', name: 'name', operate: 'On', operationMode: 'Heat', fanSpeed: 99, actualNanoe: 'On' })
    // the group list contains no temperatures
    expect(json.devices[0]).not.toHaveProperty('insideTemperature')

    mockedAxios.get.mockResolvedValueOnce({ status: 200, data: { parameters: { operate: 0, insideTemperature: 21 } } })
    expect(toPlain(await client.getDevice('guid', 'name'))).toMatchObject({ guid: 'guid', operate: 'Off', insideTemperature: 21 })
  })
})
