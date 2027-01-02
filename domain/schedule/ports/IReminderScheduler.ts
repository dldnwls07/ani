// IReminderScheduler - Port for the alerts a device shows by itself (Dependency Inversion)

export interface DeviceReminder {
  readonly at: Date
  readonly title: string
  readonly body: string
}

export interface IReminderScheduler {
  /** Asks at most once. Answers whether alerts may be shown. */
  requestPermission(): Promise<boolean>
  /** Everything scheduled before is dropped. */
  replaceAll(reminders: readonly DeviceReminder[]): Promise<void>
}
