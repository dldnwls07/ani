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

export const deviceReminders: IReminderScheduler = {
  async requestPermission() {
    await prepareChannel()
    return (await Notifications.requestPermissionsAsync()).granted
  },

  async replaceAll(reminders) {
    await Notifications.cancelAllScheduledNotificationsAsync()
    if (reminders.length === 0 || !(await Notifications.getPermissionsAsync()).granted) return
    await prepareChannel()
    for (const { at, title, body } of reminders) {
      await Notifications.scheduleNotificationAsync({
        content: { title, body, sound: true },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: at,
          channelId: CHANNEL,
        },
      })
    }
  },
}
