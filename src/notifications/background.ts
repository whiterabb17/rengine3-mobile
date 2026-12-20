import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { announce } from './local';
import { pollServerNotifications } from './poll';

export const NOTIFICATION_TASK = 'rengine3-notification-poll';

// Must run at module load so the OS can start the task without the app UI.
TaskManager.defineTask(NOTIFICATION_TASK, async () => {
  try {
    const { serverId, items } = await pollServerNotifications();
    if (items.length) await announce(items, serverId);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerNotificationTask(minutes: number): Promise<void> {
  const status = await BackgroundTask.getStatusAsync();
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) return;
  if (await TaskManager.isTaskRegisteredAsync(NOTIFICATION_TASK)) {
    await BackgroundTask.unregisterTaskAsync(NOTIFICATION_TASK);
  }
  await BackgroundTask.registerTaskAsync(NOTIFICATION_TASK, { minimumInterval: minutes });
}

export async function unregisterNotificationTask(): Promise<void> {
  if (await TaskManager.isTaskRegisteredAsync(NOTIFICATION_TASK)) {
    await BackgroundTask.unregisterTaskAsync(NOTIFICATION_TASK);
  }
}
