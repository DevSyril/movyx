package com.devsyril.movyx;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class DownloadForegroundService extends Service {

    private static final String CHANNEL_ID = "download_channel";
    private static final int NOTIFICATION_ID = 1001;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_STICKY;
        }

        String title = intent.getStringExtra("title");
        String description = intent.getStringExtra("description");
        int progress = intent.getIntExtra("progress", 0);
        boolean isIndeterminate = intent.getBooleanExtra("indeterminate", false);

        Notification notification = buildNotification(title, description, progress, isIndeterminate);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            int serviceType = ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC;
            startForeground(NOTIFICATION_ID, notification, serviceType);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }

        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    getString(R.string.download_notification_channel_name),
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription(getString(R.string.download_notification_channel_description));
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildNotification(String title, String description, int progress, boolean isIndeterminate) {
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title != null ? title : getString(R.string.download_notification_title))
                .setContentText(description != null ? description : getString(R.string.download_notification_description))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(NotificationCompat.CATEGORY_PROGRESS);

        if (isIndeterminate) {
            builder.setProgress(100, 0, true);
        } else {
            builder.setProgress(100, progress, false);
        }

        return builder.build();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    public static void startDownloadService(Context context, String title, String description) {
        Intent intent = new Intent(context, DownloadForegroundService.class);
        intent.putExtra("title", title);
        intent.putExtra("description", description);
        intent.putExtra("progress", 0);
        intent.putExtra("indeterminate", true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(intent);
        } else {
            context.startService(intent);
        }
    }

    public static void updateDownloadProgress(Context context, int progress) {
        Intent intent = new Intent(context, DownloadForegroundService.class);
        intent.putExtra("progress", progress);
        intent.putExtra("indeterminate", false);
        context.startService(intent);
    }

    public static void stopDownloadService(Context context) {
        Intent intent = new Intent(context, DownloadForegroundService.class);
        context.stopService(intent);
    }
}