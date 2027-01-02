import * as Notifications from 'expo-notifications'
import type { IReminderScheduler } from '@/domain/schedule/ports/IReminderScheduler'

const CHANNEL = 'schedules'

// Without a handler nothing shows while the app is in front.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

/** Android asks for the permission only once there is a channel. iOS ignores this. */
const prepareChannel = () =>
  Notifications.setNotificationChannelAsync(CHANNEL, {
    name: '일정 알림',
    importance: Notifications.AndroidImportance.HIGH,
  })

/** Shows the system question only the first time, and answers by itself afterwards. */
async function requestPermission(): Promise<boolean> {
  await prepareChannel()
  return (await Notifications.requestPermissionsAsync()).granted
}

export const deviceReminders: IReminderScheduler = {
  requestPermission,

  async replaceAll(reminders) {
    await Notifications.cancelAllScheduledNotificationsAsync()
    if (reminders.length === 0 || !(await requestPermission())) return
    // One that is refused, because its time has just passed, must not stop the others.
    const results = await Promise.allSettled(
      reminders.map(({ at, title, body }) =>
        Notifications.scheduleNotificationAsync({
          content: { title, body, sound: true },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: at,
            channelId: CHANNEL,
          },
        })
      )
    )
    for (const result of results) if (result.status === 'rejected') console.error(result.reason)
  },
}
