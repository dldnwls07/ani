// IDeviceStorage - Port for small settings that belong to one phone

export interface IDeviceStorage {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
}
