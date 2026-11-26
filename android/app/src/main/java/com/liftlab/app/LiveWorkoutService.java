package com.liftlab.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;

public class LiveWorkoutService extends Service {
    public static final String CHANNEL_ID = "liftlab_live_workout";
    public static final int NOTIFICATION_ID = 9001;

    public static final String EXTRA_EXERCISE_NAME = "exercise_name";
    public static final String EXTRA_SET_INFO = "set_info";
    public static final String EXTRA_REST_SECONDS = "rest_seconds";
    public static final String EXTRA_IS_RESTING = "is_resting";
    public static final String EXTRA_SET_NUMBER = "set_number";
    public static final String EXTRA_TOTAL_SETS = "total_sets";
    public static final String EXTRA_DEFAULT_REST = "default_rest_seconds";
    public static final String EXTRA_TARGET_WEIGHT_REPS = "target_weight_reps";
    public static final String EXTRA_IS_REST_FINISHED = "is_rest_finished";

    private static LiveWorkoutService instance;
    private NotificationManager notificationManager;
    private Handler timerHandler;
    private Runnable timerRunnable;

    private String currentExercise = "Live Workout";
    private String currentSetInfo = "In corso";
    private int restRemainingSeconds = 0;
    private long restEndAtMs = 0L;
    private boolean isResting = false;
    private boolean isRestFinished = false;
    private int currentSetNumber = 1;
    private int totalSets = 3;
    private int defaultRestSeconds = 90;
    private String targetWeightReps = "";

    public static LiveWorkoutService getInstance() {
        return instance;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        notificationManager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        timerHandler = new Handler(Looper.getMainLooper());
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            if (intent.hasExtra(EXTRA_EXERCISE_NAME)) {
                currentExercise = intent.getStringExtra(EXTRA_EXERCISE_NAME);
            }
            if (intent.hasExtra(EXTRA_SET_INFO)) {
                currentSetInfo = intent.getStringExtra(EXTRA_SET_INFO);
                parseSetInfoFallback(currentSetInfo);
            }
            if (intent.hasExtra(EXTRA_REST_SECONDS)) {
                restRemainingSeconds = intent.getIntExtra(EXTRA_REST_SECONDS, 0);
            }
            if (intent.hasExtra(EXTRA_IS_RESTING)) {
                isResting = intent.getBooleanExtra(EXTRA_IS_RESTING, false);
            }
            if (intent.hasExtra(EXTRA_SET_NUMBER)) {
                currentSetNumber = intent.getIntExtra(EXTRA_SET_NUMBER, currentSetNumber);
            }
            if (intent.hasExtra(EXTRA_TOTAL_SETS)) {
                totalSets = intent.getIntExtra(EXTRA_TOTAL_SETS, totalSets);
            }
            if (intent.hasExtra(EXTRA_DEFAULT_REST)) {
                defaultRestSeconds = intent.getIntExtra(EXTRA_DEFAULT_REST, defaultRestSeconds);
            }
            if (intent.hasExtra(EXTRA_TARGET_WEIGHT_REPS)) {
                String twr = intent.getStringExtra(EXTRA_TARGET_WEIGHT_REPS);
                if (twr != null) targetWeightReps = twr;
            }
            if (intent.hasExtra(EXTRA_IS_REST_FINISHED)) {
                isRestFinished = intent.getBooleanExtra(EXTRA_IS_REST_FINISHED, false);
            }
            if (isResting && restRemainingSeconds > 0) {
                restEndAtMs = System.currentTimeMillis() + restRemainingSeconds * 1000L;
            } else {
                restEndAtMs = 0L;
            }
            persistState();
        } else if (!restoreState()) {
            startForegroundCompat(buildNotification());
            stopSelf();
            return START_NOT_STICKY;
        }

        startForegroundCompat(buildNotification());

        if (isResting && restRemainingSeconds > 0) {
            startRestCountdown();
        } else {
            stopRestCountdown();
        }

        return START_STICKY;
    }

    private void startForegroundCompat(Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void runOnMainThread(Runnable action) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            action.run();
        } else if (timerHandler != null) {
            timerHandler.post(action);
        } else {
            new Handler(Looper.getMainLooper()).post(action);
        }
    }

    private void parseSetInfoFallback(String info) {
        if (info == null) return;
        try {
            // e.g. "Serie 2 di 4 (80 kg × 8 reps)"
            if (info.startsWith("Serie ")) {
                int diPos = info.indexOf(" di ");
                if (diPos != -1) {
                    String curStr = info.substring(6, diPos).trim();
                    currentSetNumber = Integer.parseInt(curStr);
                    int openParen = info.indexOf('(', diPos);
                    String totStr;
                    if (openParen != -1) {
                        totStr = info.substring(diPos + 4, openParen).trim();
                        int closeParen = info.lastIndexOf(')');
                        if (closeParen > openParen) {
                            targetWeightReps = info.substring(openParen + 1, closeParen).trim();
                        }
                    } else {
                        totStr = info.substring(diPos + 4).trim();
                    }
                    totalSets = Integer.parseInt(totStr);
                }
            }
        } catch (Exception ignored) {}
    }

    public void updateState(
            String exercise,
            String setInfo,
            int restSeconds,
            boolean resting,
            int setNum,
            int total,
            int defaultRest,
            String weightReps,
            boolean restFinished
    ) {
        runOnMainThread(() -> {
            this.currentExercise = exercise != null ? exercise : this.currentExercise;
            this.currentSetInfo = setInfo != null ? setInfo : this.currentSetInfo;
            if (setNum > 0) this.currentSetNumber = setNum;
            if (total > 0) this.totalSets = total;
            if (defaultRest > 0) this.defaultRestSeconds = defaultRest;
            if (weightReps != null) this.targetWeightReps = weightReps;
            parseSetInfoFallback(this.currentSetInfo);

            this.restRemainingSeconds = restSeconds;
            this.isResting = resting;
            this.isRestFinished = restFinished;

            if (isResting && restRemainingSeconds > 0) {
                this.restEndAtMs = System.currentTimeMillis() + restRemainingSeconds * 1000L;
                startRestCountdown();
            } else {
                this.restEndAtMs = 0L;
                stopRestCountdown();
            }
            persistState();

            if (notificationManager != null) {
                notificationManager.notify(NOTIFICATION_ID, buildNotification());
            }
        });
    }

    /**
     * Natively advances set and triggers rest countdown immediately (<5ms response).
     */
    public void completeSet() {
        runOnMainThread(() -> {
            stopRestCountdown();
            isRestFinished = false;

            boolean hasMoreSets = currentSetNumber < totalSets;

            // Advance set counter
            if (hasMoreSets) {
                currentSetNumber++;
                currentSetInfo = "Serie " + currentSetNumber + " di " + totalSets +
                        (targetWeightReps != null && !targetWeightReps.isEmpty() ? " (" + targetWeightReps + ")" : "");
                int restToUse = (defaultRestSeconds > 0) ? defaultRestSeconds : 90;
                this.restRemainingSeconds = restToUse;
                this.restEndAtMs = System.currentTimeMillis() + restToUse * 1000L;
                this.isResting = true;
                startRestCountdown();
            } else {
                if (totalSets > 0) {
                    currentSetInfo = "Tutte le serie completate (" + totalSets + "/" + totalSets + ")";
                }
                this.isResting = false;
                this.restRemainingSeconds = 0;
                this.restEndAtMs = 0L;
                stopRestCountdown();
            }

            persistState();

            if (notificationManager != null) {
                notificationManager.notify(NOTIFICATION_ID, buildNotification());
            }
        });
    }

    public void addRestSeconds(int deltaSeconds) {
        runOnMainThread(() -> {
            long now = System.currentTimeMillis();
            if (this.isResting && this.restEndAtMs > now) {
                long newEndAtMs = this.restEndAtMs + deltaSeconds * 1000L;
                long remainingMs = Math.max(0L, newEndAtMs - now);
                this.restRemainingSeconds = (int) Math.ceil(remainingMs / 1000.0);
                this.restEndAtMs = remainingMs > 0 ? newEndAtMs : 0L;
            } else {
                this.restRemainingSeconds = Math.max(0, this.restRemainingSeconds + deltaSeconds);
                this.restEndAtMs = this.restRemainingSeconds > 0 ? now + this.restRemainingSeconds * 1000L : 0L;
            }
            this.isResting = this.restRemainingSeconds > 0;
            this.isRestFinished = false;
            if (this.isResting) {
                startRestCountdown();
            } else {
                stopRestCountdown();
            }
            if (notificationManager != null) {
                notificationManager.notify(NOTIFICATION_ID, buildNotification());
            }
            persistState();
        });
    }

    public void skipRest() {
        runOnMainThread(() -> {
            this.restRemainingSeconds = 0;
            this.restEndAtMs = 0L;
            this.isResting = false;
            this.isRestFinished = false;
            stopRestCountdown();
            if (notificationManager != null) {
                notificationManager.notify(NOTIFICATION_ID, buildNotification());
            }
            persistState();
        });
    }

    private void startRestCountdown() {
        stopRestCountdown();
        if (restEndAtMs <= 0L && restRemainingSeconds > 0) {
            restEndAtMs = System.currentTimeMillis() + restRemainingSeconds * 1000L;
        }
        timerRunnable = new Runnable() {
            @Override
            public void run() {
                long remainingMs = restEndAtMs - System.currentTimeMillis();
                if (remainingMs > 0) {
                    restRemainingSeconds = (int) Math.ceil(remainingMs / 1000.0);
                    if (notificationManager != null) {
                        notificationManager.notify(NOTIFICATION_ID, buildNotification());
                    }
                    timerHandler.postDelayed(this, Math.min(1000L, remainingMs));
                } else {
                    restRemainingSeconds = 0;
                    restEndAtMs = 0L;
                    isResting = false;
                    isRestFinished = true;
                    triggerRestFinishedAlert();
                    persistState();
                    if (notificationManager != null) {
                        notificationManager.notify(NOTIFICATION_ID, buildNotification());
                    }
                }
            }
        };
        timerHandler.postDelayed(timerRunnable, 1000);
    }

    private void stopRestCountdown() {
        if (timerRunnable != null && timerHandler != null) {
            timerHandler.removeCallbacks(timerRunnable);
            timerRunnable = null;
        }
    }

    private void triggerRestFinishedAlert() {
        try {
            android.net.Uri notificationSound = android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION);
            android.media.Ringtone ringtone = android.media.RingtoneManager.getRingtone(getApplicationContext(), notificationSound);
            if (ringtone != null) {
                ringtone.play();
            }
        } catch (Exception ignored) {}

        try {
            Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    if (vibrator.areAllPrimitivesSupported(
                            VibrationEffect.Composition.PRIMITIVE_CLICK,
                            VibrationEffect.Composition.PRIMITIVE_TICK)) {
                        VibrationEffect effect = VibrationEffect.startComposition()
                                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f)
                                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.8f, 100)
                                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f, 150)
                                .compose();
                        vibrator.vibrate(effect);
                        return;
                    }
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    long[] timings = {0, 200, 100, 200, 100, 300};
                    int[] amplitudes = {0, 255, 0, 255, 0, 255};
                    vibrator.vibrate(VibrationEffect.createWaveform(timings, amplitudes, -1));
                } else {
                    vibrator.vibrate(new long[]{0, 200, 100, 200, 100, 300}, -1);
                }
            }
        } catch (Exception ignored) {}
    }

    private Notification buildNotification() {
        Intent appIntent = new Intent(this, MainActivity.class);
        appIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
                this,
                0,
                appIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
        );

        String title;
        String contentText;
        String subText;
        String bigText;
        String shortChip;

        if (isResting && restRemainingSeconds > 0) {
            int mins = restRemainingSeconds / 60;
            int secs = restRemainingSeconds % 60;
            String timeFormatted = String.format("%02d:%02d", mins, secs);

            subText = "Recupero • Serie " + currentSetNumber + "/" + totalSets;
            title = "Recupero " + timeFormatted;
            contentText = currentExercise + (targetWeightReps.isEmpty() ? "" : " • " + targetWeightReps);
            bigText = "Tempo rimanente: " + timeFormatted + "\n"
                    + "Prossimo esercizio: " + currentExercise + (targetWeightReps.isEmpty() ? "" : "\nCarico target: " + targetWeightReps);
            shortChip = timeFormatted;
        } else if (isRestFinished) {
            subText = "Pronto • Serie " + currentSetNumber + "/" + totalSets;
            title = "Recupero completato";
            contentText = currentExercise + (targetWeightReps.isEmpty() ? "" : " • " + targetWeightReps);
            bigText = "Inizia la serie su " + currentExercise + "\n"
                    + (targetWeightReps.isEmpty() ? "" : "Carico target: " + targetWeightReps);
            shortChip = "VIA";
        } else {
            subText = "Serie " + currentSetNumber + "/" + totalSets;
            title = currentExercise;
            contentText = targetWeightReps.isEmpty() ? "Serie attiva" : targetWeightReps;
            bigText = "Esercizio: " + currentExercise + "\n"
                    + "Serie: " + currentSetNumber + " di " + totalSets
                    + (targetWeightReps.isEmpty() ? "" : "\nCarico: " + targetWeightReps);
            shortChip = "S" + currentSetNumber;
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_liftlab)
                .setColor(0xFF30D158) // Apple Emerald Green
                .setContentTitle(title)
                .setContentText(contentText)
                .setSubText(subText)
                .setContentIntent(contentIntent)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(bigText));

        // Android 16/17 Live Updates & Promoted Ongoing Notification
        builder.getExtras().putBoolean("android.requestPromotedOngoing", true);
        try {
            java.lang.reflect.Method setPromoted = builder.getClass().getMethod("setRequestPromotedOngoing", boolean.class);
            setPromoted.invoke(builder, true);
        } catch (Exception ignored) {}

        // Android 16/17 Status Bar Chip critical text & Chronometer
        builder.getExtras().putCharSequence("android.shortCriticalText", shortChip);
        try {
            java.lang.reflect.Method setShortText = builder.getClass().getMethod("setShortCriticalText", CharSequence.class);
            setShortText.invoke(builder, shortChip);
        } catch (Exception ignored) {}

        // Single clean timer display in Title - disable OS header chronometer to prevent duplicate timers
        builder.setShowWhen(false);
        builder.setUsesChronometer(false);

        // Action Buttons
        if (isResting && restRemainingSeconds > 0) {
            // Action +30s
            Intent add30sIntent = new Intent(this, LiveWorkoutReceiver.class);
            add30sIntent.setAction(LiveWorkoutReceiver.ACTION_ADD_REST_30S);
            PendingIntent add30sPending = PendingIntent.getBroadcast(
                    this,
                    1,
                    add30sIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
            );
            builder.addAction(0, "+30s", add30sPending);

            // Action Skip Rest
            Intent skipIntent = new Intent(this, LiveWorkoutReceiver.class);
            skipIntent.setAction(LiveWorkoutReceiver.ACTION_SKIP_REST);
            PendingIntent skipPending = PendingIntent.getBroadcast(
                    this,
                    2,
                    skipIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
            );
            builder.addAction(0, "Salta", skipPending);
        } else {
            // Action Complete Set (for active set or rest finished)
            Intent completeIntent = new Intent(this, LiveWorkoutReceiver.class);
            completeIntent.setAction(LiveWorkoutReceiver.ACTION_COMPLETE_SET);
            PendingIntent completePending = PendingIntent.getBroadcast(
                    this,
                    3,
                    completeIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
            );
            builder.addAction(0, "Completa Serie", completePending);
        }

        return builder.build();
    }

    private void persistState() {
        SharedPreferences.Editor editor = getSharedPreferences(LiveWorkoutPlugin.PREFS_NAME, MODE_PRIVATE).edit();
        editor.putBoolean(LiveWorkoutPlugin.KEY_ACTIVE, true);
        editor.putString(LiveWorkoutPlugin.KEY_EXERCISE, currentExercise);
        editor.putString(LiveWorkoutPlugin.KEY_SET_INFO, currentSetInfo);
        editor.putInt(LiveWorkoutPlugin.KEY_REST_SECONDS, restRemainingSeconds);
        editor.putBoolean(LiveWorkoutPlugin.KEY_IS_RESTING, isResting);
        editor.putBoolean(LiveWorkoutPlugin.KEY_IS_REST_FINISHED, isRestFinished);
        editor.putInt(LiveWorkoutPlugin.KEY_SET_NUMBER, currentSetNumber);
        editor.putInt(LiveWorkoutPlugin.KEY_TOTAL_SETS, totalSets);
        editor.putInt(LiveWorkoutPlugin.KEY_DEFAULT_REST, defaultRestSeconds);
        editor.putString(LiveWorkoutPlugin.KEY_TARGET_WEIGHT_REPS, targetWeightReps);
        if (isResting && restEndAtMs > 0L) {
            editor.putLong(LiveWorkoutPlugin.KEY_REST_END_AT, restEndAtMs);
        } else {
            editor.putLong(LiveWorkoutPlugin.KEY_REST_END_AT, 0);
        }
        editor.apply();
        LiftLabWidgetProvider.updateAllWidgets(this);
    }

    private boolean restoreState() {
        SharedPreferences prefs = getSharedPreferences(LiveWorkoutPlugin.PREFS_NAME, MODE_PRIVATE);
        if (!prefs.getBoolean(LiveWorkoutPlugin.KEY_ACTIVE, false)) {
            return false;
        }
        currentExercise = prefs.getString(LiveWorkoutPlugin.KEY_EXERCISE, currentExercise);
        currentSetInfo = prefs.getString(LiveWorkoutPlugin.KEY_SET_INFO, currentSetInfo);
        isRestFinished = prefs.getBoolean(LiveWorkoutPlugin.KEY_IS_REST_FINISHED, false);
        currentSetNumber = prefs.getInt(LiveWorkoutPlugin.KEY_SET_NUMBER, currentSetNumber);
        totalSets = prefs.getInt(LiveWorkoutPlugin.KEY_TOTAL_SETS, totalSets);
        defaultRestSeconds = prefs.getInt(LiveWorkoutPlugin.KEY_DEFAULT_REST, defaultRestSeconds);
        targetWeightReps = prefs.getString(LiveWorkoutPlugin.KEY_TARGET_WEIGHT_REPS, targetWeightReps);

        long restEndAt = prefs.getLong(LiveWorkoutPlugin.KEY_REST_END_AT, 0);
        if (restEndAt > System.currentTimeMillis()) {
            restEndAtMs = restEndAt;
            restRemainingSeconds = (int) Math.ceil((restEndAt - System.currentTimeMillis()) / 1000.0);
            isResting = true;
            isRestFinished = false;
        } else {
            restEndAtMs = 0L;
            restRemainingSeconds = prefs.getInt(LiveWorkoutPlugin.KEY_REST_SECONDS, 0);
            isResting = false;
            if (restEndAt > 0) {
                restRemainingSeconds = 0;
                isRestFinished = true;
            }
        }
        return true;
    }

    private void clearPersistedState() {
        LiveWorkoutPlugin.clearWorkoutState(this);
        LiftLabWidgetProvider.updateAllWidgets(this);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Allenamento in Corso",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Mostra il progresso dell'allenamento e il timer di recupero");
            channel.enableVibration(true);
            channel.setShowBadge(false);
            if (notificationManager != null) {
                notificationManager.createNotificationChannel(channel);
            }
        }
    }

    @Override
    public void onDestroy() {
        stopRestCountdown();
        clearPersistedState();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        if (notificationManager != null) {
            notificationManager.cancel(NOTIFICATION_ID);
        }
        instance = null;
        super.onDestroy();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopRestCountdown();
        clearPersistedState();
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    // Android 15+ (API 35) FGS Timeout Handling
    @Override
    public void onTimeout(int startId, int fgsType) {
        try {
            super.onTimeout(startId, fgsType);
        } catch (Throwable ignored) {}
        stopRestCountdown();
        stopSelf();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
