import { Device } from "./Device.js"
import { OutputMode } from "./OutputMode.js"

export class Group {
    private _id: number
    private _name: string
    private _devices: Array<Device>
    private _outputMode!: OutputMode

    constructor(id: number, name: string, devices: Array<Device>, outputMode: OutputMode = 'raw') {
        this._id = id
        this._name = name
        this._devices = devices
        Object.defineProperty(this, '_outputMode', { value: outputMode, enumerable: false })
    }

    get devices(): Array<Device> {
        return this._devices
    }

    get id(): number {
        return this._id
    }

    get name(): string {
        return this._name
    }

    toJSON(): Record<string, unknown> {
        if (this._outputMode === 'raw') {
            return { ...(this as object) }
        }

        return {
            id: this.id,
            name: this.name,
            devices: this.devices,
        }
    }
}
